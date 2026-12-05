import { writeFileSync } from "node:fs";
import { getDb } from "../../src/storage/db.ts";
import { runMigrations } from "../../src/storage/migrate.ts";
import { scanServiceGraph } from "../../src/impact/contracts.ts";
import { agents, repos, tasks, decisions, conflictWarnings, events } from "../../src/storage/schema.ts";
import { sendChat } from "../../src/core/chat.ts";
import { buildApp } from "../../src/http/app.ts";

if (!process.env.RIPPLE_HOME) {
  throw new Error("Ripple workbench verification requires an explicit temporary RIPPLE_HOME.");
}

runMigrations();
const db = getDb();
const now = new Date().toISOString();
if (process.env.RIPPLE_VERIFY_SEED === "1") {
  const path = `${process.env.RIPPLE_HOME}/services.yaml`;
  const extraServices = process.env.RIPPLE_VERIFY_DOCS === "1"
    ? "  catalog: {}"
    : '  isolated: {}\n  " spaced ": {}\n  "api+α/β%?&": {}';
  writeFileSync(path, `services:
  billing:
    repo: https://github.com/example/billing.git
    provides: [{openapi: contracts/billing.yaml}]
  checkout:
    repo: https://github.com/example/commerce.git
    consumes: [{service: billing}]
  storefront:
    repo: https://github.com/example/storefront.git
    consumes: [{service: checkout}]
  acceptance:
    repo: https://github.com/example/tests.git
    owns_integration_tests_for: [billing, checkout]
${extraServices}
`);
  scanServiceGraph(path);
  for (const [id, name, remoteUrl] of [
    ["repo-billing", "billing", "https://github.com/example/billing.git"],
    ["repo-commerce", "commerce", "https://github.com/example/commerce.git"],
    ["repo-storefront", "storefront", "https://github.com/example/storefront.git"],
  ]) db.insert(repos).values({ id: id!, name: name!, remoteUrl: remoteUrl! }).run();
  for (const agent of [
    { id: "agent-api", name: "API agent", repoId: "repo-billing", serviceId: "billing", status: "in_progress" as const, branch: "feat/billing-contract" },
    { id: "agent-web", name: "Checkout agent", repoId: "repo-commerce", serviceId: "checkout", status: "blocked" as const, branch: "feat/checkout-flow" },
    { id: "agent-ui", name: "Storefront agent", repoId: "repo-storefront", serviceId: "storefront", status: "available" as const, branch: "feat/storefront" },
  ]) db.insert(agents).values({ ...agent, connectionPid: process.pid, registeredAt: now, lastSeenAt: now }).run();
  db.insert(tasks).values({ id: "task-review", title: "Review billing contract update", status: "needs_review", ownerAgentId: "agent-api", createdAt: now, updatedAt: now }).run();
  db.insert(tasks).values({ id: "task-blocked", title: "Update checkout adapter", status: "blocked", ownerAgentId: "agent-web", blockers: ["Waiting on contract review"], createdAt: now, updatedAt: now }).run();
  db.insert(decisions).values({ id: "decision-1", title: "Version the billing response", description: "Keep v1 clients supported during the rollout.", status: "draft", ownerVerified: false, createdAt: now }).run();
  for (const [id, summary] of [["conflict-1", "Billing response overlaps checkout work"], ["conflict-2", "Storefront fixture needs review"]]) {
    db.insert(conflictWarnings).values({ id: id!, summary: summary!, type: "service_contract_conflict", severity: "high", status: "open", suggestedAction: "Coordinate the contract before merging.", evidence: { service: "billing", consumers: ["checkout"] }, createdAt: now }).run();
  }
  db.insert(events).values({ id: "event-1", type: "api_contract_changed", severity: "high", summary: "Billing contract changed; checkout and storefront are downstream.", createdAt: now }).run();
  sendChat({ senderAgentId: "agent-api", recipientAgentId: "operator", body: "The billing contract is ready to inspect." });
}
const server = Bun.serve({ hostname: "127.0.0.1", port: Number(process.env.RIPPLE_VERIFY_PORT ?? 0), idleTimeout: 60, fetch: buildApp().fetch });
console.log(`Ripple workbench verification fixture: http://127.0.0.1:${server.port}/workbench`);
