import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recentDecisions } from "../src/core/decisions.ts";
import { broadcast } from "../src/core/inbox.ts";
import { buildJoinPacket } from "../src/core/join.ts";
import { isoMsAgo, nowIso } from "../src/core/util.ts";
import { buildApi } from "../src/http/api.ts";
import { closeDb, getDb } from "../src/storage/db.ts";
import { runMigrations } from "../src/storage/migrate.ts";
import { agents, decisions, messages } from "../src/storage/schema.ts";

const api = buildApi();

beforeEach(() => {
  closeDb();
  getDb(join(mkdtempSync(join(tmpdir(), "ripple-dashboard-state-")), "test.db"));
  runMigrations();
});

afterEach(() => closeDb());

function insertAgent(id: string, overrides: Partial<typeof agents.$inferSelect> = {}) {
  getDb().insert(agents).values({
    id, name: id, status: "available", registeredAt: nowIso(), lastSeenAt: nowIso(), ...overrides,
  }).run();
}

test("dashboard includes draft and retired decisions while onboarding stays active-only", async () => {
  const statuses = ["draft", "active", "rejected", "superseded"] as const;
  for (const [index, status] of statuses.entries()) {
    getDb().insert(decisions).values({
      id: status, title: `${status} decision`, status, ownerVerified: status === "active",
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
    }).run();
  }

  const response = await api.request("/dashboard");
  expect(response.status).toBe(200);
  const snapshot = await response.json() as { decisions: typeof decisions.$inferSelect[] };
  expect(snapshot.decisions.map((decision) => decision.status)).toEqual([...statuses].reverse());
  expect(snapshot.decisions.filter((decision) => decision.status === "draft")).toHaveLength(1);
  expect(snapshot.decisions.find((decision) => decision.id === "active")?.ownerVerified).toBe(true);
  expect(snapshot.decisions.find((decision) => decision.id === "draft")?.ownerVerified).toBe(false);
  expect(recentDecisions(50).map((decision) => decision.id)).toEqual(["active"]);
  expect(buildJoinPacket("operator").recent_decisions.map((decision) => decision.id)).toEqual(["active"]);
});

test("dashboard decision history stays bounded to the latest fifty across statuses", async () => {
  for (let index = 0; index < 51; index++) {
    getDb().insert(decisions).values({
      id: `decision-${index}`, title: `Decision ${index}`, status: index % 2 ? "draft" : "active",
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
    }).run();
  }
  const response = await api.request("/dashboard");
  const snapshot = await response.json() as { decisions: typeof decisions.$inferSelect[] };
  expect(snapshot.decisions).toHaveLength(50);
  expect(snapshot.decisions[0]?.id).toBe("decision-50");
  expect(snapshot.decisions.at(-1)?.id).toBe("decision-1");
});

test("broadcast uses computed TTL and PID liveness without changing stored agent status", () => {
  insertAgent("fresh");
  insertAgent("revived", { status: "offline", connectionPid: process.pid });
  insertAgent("expired", { lastSeenAt: isoMsAgo(24 * 60 * 60_000) });
  insertAgent("dead-pid", { connectionPid: 999_999 });
  insertAgent("expired-session", { connectionPid: process.pid, lastSeenAt: isoMsAgo(48 * 60 * 60_000) });
  insertAgent("operator");
  const before = getDb().select().from(agents).all();

  expect(broadcast({ from: "operator", subject: "Heads up", body: "Deployment freeze", priority: "high" })).toBe(2);
  const delivered = getDb().select().from(messages).all();
  expect(delivered.map((message) => message.recipientAgentId)).toEqual(["fresh", "revived"]);
  expect(delivered.every((message) => message.senderAgentId === "operator" && message.priority === "high" && message.subject === "Heads up")).toBe(true);
  expect(getDb().select().from(agents).all()).toEqual(before);
});

test("announcement API reports the number of currently live recipients", async () => {
  insertAgent("fresh");
  insertAgent("revived", { status: "offline", connectionPid: process.pid });
  insertAgent("expired", { lastSeenAt: isoMsAgo(24 * 60 * 60_000) });
  const response = await api.request("/announce", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ body: "Check the updated contract", priority: "high" }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, sent: 2 });
  expect(getDb().select().from(messages).all().map((message) => message.recipientAgentId)).toEqual(["fresh", "revived"]);
});
