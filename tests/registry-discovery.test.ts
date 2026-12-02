import { afterEach, expect, spyOn, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { activeAgentsInRepo, discoverAgents, type Agent } from "../src/core/registry.ts";
import { isoMsAgo, newId, nowIso } from "../src/core/util.ts";
import { getDb } from "../src/storage/db.ts";
import { runMigrations } from "../src/storage/migrate.ts";
import { agents, capabilities } from "../src/storage/schema.ts";

getDb(join(mkdtempSync(join(tmpdir(), "ripple-discovery-")), "test.db"));
runMigrations();
const created: string[] = [];

function insertAgent(overrides: Partial<Agent> = {}, caps: string[] = []): string {
  const id = newId("agent");
  getDb().insert(agents).values({
    id, name: id, status: "available", registeredAt: nowIso(), lastSeenAt: nowIso(), ...overrides,
  }).run();
  for (const capability of caps) getDb().insert(capabilities).values({ agentId: id, capability }).run();
  created.push(id);
  return id;
}

afterEach(() => {
  for (const id of created.splice(0)) {
    getDb().delete(capabilities).where(eq(capabilities.agentId, id)).run();
    getDb().delete(agents).where(eq(agents.id, id)).run();
  }
});

test("discovery composes repo, service, computed status and capability filters", () => {
  const repoId = newId("repo");
  const serviceId = newId("service");
  const wanted = insertAgent({ repoId, serviceId, status: "in_progress" }, ["typescript", "review"]);
  insertAgent({ repoId, serviceId, status: "blocked" }, ["typescript"]);
  insertAgent({ repoId, serviceId }, ["python"]);
  insertAgent({ repoId, serviceId: "elsewhere", status: "in_progress" }, ["typescript"]);
  insertAgent({ repoId: "elsewhere", serviceId, status: "in_progress" }, ["typescript"]);
  expect(discoverAgents({ repoId, serviceId, status: "in_progress", capability: "typescript" }).map((a) => a.id)).toEqual([wanted]);
  expect(discoverAgents({ repoId, capability: "absent" })).toEqual([]);
});

test("discovery and repo fanout compute PID and TTL liveness without writing status", () => {
  const repoId = newId("repo");
  const fresh = insertAgent({ repoId, status: "blocked" });
  const stale = insertAgent({ repoId, lastSeenAt: isoMsAgo(24 * 60 * 60_000) });
  const deadPid = insertAgent({ repoId, connectionPid: 999_999 });
  const alivePid = insertAgent({ repoId, connectionPid: process.pid, lastSeenAt: isoMsAgo(60 * 60_000) });
  const revived = insertAgent({ repoId, status: "offline", connectionPid: process.pid });
  const before = getDb().select().from(agents).where(eq(agents.repoId, repoId)).all();

  expect(activeAgentsInRepo(repoId).map((a) => a.id)).toEqual([fresh, alivePid, revived]);
  expect(activeAgentsInRepo(repoId, fresh).map((a) => a.id)).toEqual([alivePid, revived]);
  expect(discoverAgents({ repoId, includeOffline: true, status: "offline" }).map((a) => a.id)).toEqual([stale, deadPid]);
  expect(discoverAgents({ repoId }).find((a) => a.id === revived)?.status).toBe("available");
  expect(discoverAgents({ repoId }).find((a) => a.id === fresh)?.status).toBe("blocked");
  expect(getDb().select().from(agents).where(eq(agents.repoId, repoId)).all()).toEqual(before);
});

test("capabilities are loaded in batches for discovery and repo fanout", () => {
  const repoId = newId("repo");
  for (let i = 0; i < 12; i++) insertAgent({ repoId }, i % 2 ? ["review"] : []);
  const select = spyOn(getDb(), "select");
  try {
    const found = discoverAgents({ repoId, capability: "review" });
    expect(found).toHaveLength(6);
    expect(select).toHaveBeenCalledTimes(2);
    select.mockClear();
    expect(activeAgentsInRepo(repoId)).toHaveLength(12);
    expect(select).toHaveBeenCalledTimes(2);
  } finally {
    select.mockRestore();
  }
});

test("capability batches remain correct beyond one bind-count chunk", () => {
  const repoId = newId("repo");
  for (let i = 0; i < 501; i++) insertAgent({ repoId }, i === 500 ? ["last-batch"] : []);
  const found = discoverAgents({ repoId, capability: "last-batch" });
  expect(found).toHaveLength(1);
  expect(found[0]?.capabilities).toEqual(["last-batch"]);
});
