import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bus } from "../src/core/events.ts";
import { isoMsAgo, nowIso } from "../src/core/util.ts";
import { buildApi } from "../src/http/api.ts";
import { invalidateGraphCache, scanServiceGraph } from "../src/services/contracts.ts";
import { ServiceGraph } from "../src/services/graph.ts";
import { ImpactPreviewError, previewImpact, type ImpactPreview } from "../src/services/impact.ts";
import { closeDb, getDb, getRawSqlite } from "../src/storage/db.ts";
import { runMigrations } from "../src/storage/migrate.ts";
import { agents, repos, services } from "../src/storage/schema.ts";

const api = buildApi();
let dir: string;

beforeEach(() => {
  closeDb();
  dir = mkdtempSync(join(tmpdir(), "np-impact-"));
  getDb(join(dir, "test.db"));
  runMigrations();
  invalidateGraphCache();
});

afterEach(() => {
  invalidateGraphCache();
  closeDb();
});

function scanFixture() {
  const yamlPath = join(dir, "services.yaml");
  writeFileSync(yamlPath, `services:
  billing:
    repo: git@github.com:org/billing.git
    provides:
      - openapi: api/billing.yaml
      - graphql: api/billing-admin.graphql
    consumed_by: [checkout, checkout]
    consumes: [{service: frontend}]
    owns_integration_tests_for: [billing, frontend]
  checkout:
    repo: https://github.com/org/commerce
    consumes: [{service: billing}, {service: billing}]
  frontend:
    repo: git@github.com:org/commerce.git
    consumes: [{service: checkout}]
  suite:
    repo: git@github.com:org/tests.git
    owns_integration_tests_for: [billing, checkout]
  disconnected:
    repo: git@github.com:org/unrelated.git
`);
  scanServiceGraph(yamlPath);
}

function insertRepo(id: string, remoteUrl: string) {
  getDb().insert(repos).values({ id, name: id, remoteUrl, path: join(dir, id) }).run();
}

function insertAgent(id: string, repoId: string, overrides: Partial<typeof agents.$inferSelect> = {}) {
  getDb().insert(agents).values({
    id, name: id, repoId, status: "in_progress", branch: `work/${id}`,
    registeredAt: nowIso(), lastSeenAt: nowIso(), ...overrides,
  }).run();
}

function insertAgents() {
  insertRepo("commerce-one", "git@github.com:org/commerce.git");
  insertRepo("commerce-two", "https://github.com/org/commerce");
  insertRepo("tests", "https://github.com/org/tests.git");
  insertRepo("billing", "https://github.com/org/billing");
  insertRepo("other", "git@github.com:org/unrelated.git");
  insertAgent("shared-one", "commerce-one", { name: "same-name" });
  insertAgent("shared-two", "commerce-two", { name: "same-name" });
  insertAgent("test-agent", "tests", { branch: null, status: "blocked" });
  insertAgent("revived", "commerce-two", { status: "offline", connectionPid: process.pid });
  insertAgent("ttl-stale", "commerce-one", { lastSeenAt: isoMsAgo(24 * 60 * 60_000) });
  insertAgent("pid-dead", "commerce-two", { connectionPid: 999_999 });
  insertAgent("session-expired", "commerce-one", { connectionPid: process.pid, lastSeenAt: isoMsAgo(48 * 60 * 60_000) });
  insertAgent("provider-agent", "billing");
  insertAgent("unrelated-agent", "other");
}

test("impact API requires a nonblank service and gives setup guidance without a graph", async () => {
  for (const path of ["/impact", "/impact?service=", "/impact?service=%20%20"]) {
    const response = await api.request(path);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "service query parameter is required" });
  }
  const response = await api.request("/impact?service=billing");
  expect(response.status).toBe(404);
  expect((await response.json() as { error: string }).error).toContain("services.yaml");
  expect(() => previewImpact("billing")).toThrow(ImpactPreviewError);

  getDb().insert(services).values({ id: "metadata-only", name: "metadata-only" }).run();
  invalidateGraphCache();
  const metadataOnly = await api.request("/impact?service=metadata-only");
  expect(metadataOnly.status).toBe(404);
  expect((await metadataOnly.json() as { error: string }).error).toContain("Scan a services.yaml");
});

test("impact API preserves exact encoded service keys including surrounding spaces", async () => {
  const names = [" spaced ", "spaced", "api+α/β%?&"];
  const path = join(dir, "services.yaml");
  writeFileSync(path, `services:\n${names.map((name) => `  ${JSON.stringify(name)}: {}`).join("\n")}\n`);
  scanServiceGraph(path);
  for (const name of names) {
    const response = await api.request(`/impact?service=${encodeURIComponent(name)}`);
    expect(response.status).toBe(200);
    expect((await response.json() as ImpactPreview).provider.name).toBe(name);
  }
});

test("impact preview returns direct, transitive and test-owner evidence with unique live-agent counts", async () => {
  scanFixture();
  insertAgents();
  // Exercise loading the graph from persisted metadata, not only the scan cache.
  invalidateGraphCache();
  const response = await api.request("/impact?service=billing");
  expect(response.status).toBe(200);
  const impact = await response.json() as ImpactPreview;
  expect(impact.provider).toEqual({ name: "billing", repo: "git@github.com:org/billing.git" });
  expect(impact.summary).toEqual({ direct: 1, indirect: 1, testOwners: 1, affectedAgents: 4 });
  expect(impact.consumers.map(({ service, kind, reason }) => ({ service, kind, reason }))).toEqual([
    { service: "checkout", kind: "direct", reason: "directly consumes billing" },
    { service: "frontend", kind: "indirect", reason: "transitively consumes billing via checkout" },
    { service: "suite", kind: "test_owner", reason: "owns integration tests for billing, checkout" },
  ]);
  for (const consumer of impact.consumers.slice(0, 2)) {
    expect(consumer.agents).toEqual([
      { id: "shared-one", name: "same-name", status: "in_progress", branch: "work/shared-one" },
      { id: "shared-two", name: "same-name", status: "in_progress", branch: "work/shared-two" },
      { id: "revived", name: "revived", status: "available", branch: "work/revived" },
    ]);
  }
  expect(impact.consumers[2]?.agents).toEqual([{ id: "test-agent", name: "test-agent", status: "blocked", branch: null }]);
});

test("unknown and disconnected services are distinct and missing repo registrations yield empty agents", async () => {
  scanFixture();
  const unknown = await api.request("/impact?service=not-registered");
  expect(unknown.status).toBe(404);
  expect((await unknown.json() as { error: string }).error).toContain('Unknown service "not-registered"');
  const disconnected = await api.request("/impact?service=disconnected");
  expect(disconnected.status).toBe(200);
  expect(await disconnected.json()).toEqual({
    provider: { name: "disconnected", repo: "git@github.com:org/unrelated.git" },
    consumers: [], summary: { direct: 0, indirect: 0, testOwners: 0, affectedAgents: 0 },
  });
  expect(previewImpact("billing").consumers.every((consumer) => consumer.agents.length === 0)).toBe(true);
  expect(previewImpact("billing").summary.affectedAgents).toBe(0);
});

test("impact preserves services without repository remotes", () => {
  const path = join(dir, "services.yaml");
  writeFileSync(path, `services:
  provider: {}
  consumer:
    consumes: [{service: provider}]
  suite:
    owns_integration_tests_for: [consumer]
`);
  scanServiceGraph(path);
  expect(previewImpact("provider")).toEqual({
    provider: { name: "provider", repo: null },
    consumers: [
      { service: "consumer", repo: null, kind: "direct", reason: "directly consumes provider", agents: [] },
      { service: "suite", repo: null, kind: "test_owner", reason: "owns integration tests for consumer", agents: [] },
    ],
    summary: { direct: 1, indirect: 0, testOwners: 1, affectedAgents: 0 },
  });
});

test("scanning multiple contracts resolves consumers once per provider", () => {
  const resolve = spyOn(ServiceGraph.prototype, "resolveConsumers");
  try {
    scanFixture();
    expect(resolve).toHaveBeenCalledTimes(1);
    const rows = getRawSqlite().query("SELECT consumer_service_ids_json FROM contracts").all();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(rows[1]);
  } finally {
    resolve.mockRestore();
  }
});

test("impact requests cannot write coordination state, emit events or spawn workers", async () => {
  scanFixture();
  insertAgents();
  invalidateGraphCache();
  const sqlite = getRawSqlite();
  const changes = () => (sqlite.query("SELECT total_changes() AS count").get() as { count: number }).count;
  const beforeChanges = changes();
  const beforeAgents = getDb().select().from(agents).all();
  const emitted: unknown[] = [];
  const unsubscribe = bus.subscribe((event) => emitted.push(event));
  const unsubscribeMessages = bus.onMessage((message) => emitted.push(message));
  const spawn = spyOn(Bun, "spawn");
  const spawnSync = spyOn(Bun, "spawnSync");
  sqlite.exec("PRAGMA query_only = ON");
  try {
    for (let i = 0; i < 3; i++) {
      const response = await api.request("/impact?service=billing");
      expect(response.status).toBe(200);
      expect((await response.json() as ImpactPreview).summary.affectedAgents).toBe(4);
    }
    expect(changes()).toBe(beforeChanges);
    expect(getDb().select().from(agents).all()).toEqual(beforeAgents);
    expect(emitted).toEqual([]);
    expect(spawn).not.toHaveBeenCalled();
    expect(spawnSync).not.toHaveBeenCalled();
  } finally {
    sqlite.exec("PRAGMA query_only = OFF");
    unsubscribe();
    unsubscribeMessages();
    spawn.mockRestore();
    spawnSync.mockRestore();
  }
});

test("the existing dashboard snapshot keeps its sections and reports computed presence", async () => {
  scanFixture();
  insertAgents();
  const response = await api.request("/dashboard");
  expect(response.status).toBe(200);
  const snapshot = await response.json() as Record<string, unknown>;
  for (const key of ["agents", "tasks", "events", "conflicts", "decisions", "services", "contracts"]) {
    expect(snapshot).toHaveProperty(key);
  }
  const dashboardAgents = snapshot.agents as { id: string; status: string }[];
  expect(dashboardAgents.find((agent) => agent.id === "ttl-stale")?.status).toBe("offline");
  expect(dashboardAgents.find((agent) => agent.id === "revived")?.status).toBe("available");
});
