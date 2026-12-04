import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nowIso } from "../src/core/util.ts";
import { contractForChangedFile, getContract, invalidateGraphCache, listContracts, listServices, scanServiceGraph } from "../src/impact/contracts.ts";
import { closeDb, getDb, getRawSqlite } from "../src/storage/db.ts";
import { runMigrations } from "../src/storage/migrate.ts";
import { contracts, events, repos } from "../src/storage/schema.ts";

let dir: string;
beforeEach(() => {
  closeDb();
  dir = mkdtempSync(join(tmpdir(), "ripple-contract-id-"));
  getDb(join(dir, "test.db"));
  runMigrations();
  invalidateGraphCache();
});
afterEach(() => {
  invalidateGraphCache();
  closeDb();
});

function scan(text: string) {
  const path = join(dir, "services.yaml");
  writeFileSync(path, text);
  return scanServiceGraph(path);
}

const COLLIDING_CONTRACTS = `services:
  provider:
    repo: git@github.com:org/provider.git
    provides:
      - openapi: v1/common.yaml
      - graphql: v1/common.graphql
      - openapi: v2/common.yaml
  consumer:
    consumes: [{service: provider}]
`;

test("same-basename contracts across types and paths have stable distinct lookup IDs", () => {
  expect(scan(COLLIDING_CONTRACTS)).toEqual({ services: 2, contracts: 3 });
  getDb().insert(repos).values({ id: "repo", name: "provider", remoteUrl: "https://github.com/org/provider" }).run();
  const first = listContracts();
  expect(first).toHaveLength(3);
  expect(new Set(first.map((row) => row.id)).size).toBe(3);
  for (const row of first) {
    expect(row.consumerServiceIds).toEqual(["consumer"]);
    const matched = contractForChangedFile("repo", row.path!);
    expect(matched?.contractId).toBe(row.id);
    expect(row.type).toBe(matched!.type);
    expect(matched?.name).toBe("common");
    expect(row.path).toBe(matched!.path);
    expect(matched?.providerService).toBe("provider");
    expect(getContract(row.id)).toEqual(row);
  }
  scan(COLLIDING_CONTRACTS);
  invalidateGraphCache();
  expect(listContracts().map((row) => row.id)).toEqual(first.map((row) => row.id));
  expect(contractForChangedFile("repo", "v1/common.graphql")?.contractId).toBe(first.find((row) => row.type === "graphql")?.id);
});

test("encoded contract IDs remain unambiguous for delimiter, percent and unicode characters", () => {
  scan(`services:
  "api:α":
    provides:
      - openapi: "specs/common: 100%.yaml"
  "api%3Aα":
    provides:
      - openapi: "specs/common: 100%.yaml"
      - openapi: "specs/common%3A 100%.yaml"
`);
  const rows = listContracts();
  expect(rows).toHaveLength(3);
  expect(new Set(rows.map((row) => row.id)).size).toBe(3);
  for (const row of rows) {
    const [prefix, service, type, path] = row.id.split(":");
    expect(prefix).toBe("contract");
    expect(decodeURIComponent(service!)).toBe(row.serviceId!);
    expect(type).toBe(row.type);
    expect(decodeURIComponent(path!)).toBe(row.path!);
  }
});

test("rescanning removes the matching legacy collision without rewriting historical references", () => {
  const legacy = "contract_provider_common";
  getDb().insert(contracts).values({
    id: legacy, type: "openapi", name: "common", serviceId: "provider",
    providerServiceId: "provider", path: "v1/common.graphql", consumerServiceIds: [],
  }).run();
  getDb().insert(events).values({
    id: "historical", type: "api_contract_changed", severity: "high", summary: "previous change",
    affectedContracts: [legacy], createdAt: nowIso(),
  }).run();
  scan(COLLIDING_CONTRACTS);
  expect(getContract(legacy)).toBeUndefined();
  expect(listContracts()).toHaveLength(3);
  expect(getDb().select().from(events).all()[0]?.affectedContracts).toEqual([legacy]);
});

test("legacy cleanup preserves unrelated records even when old ID delimiters collide", () => {
  getDb().insert(contracts).values({
    id: "contract_a_b_common", type: "openapi", name: "common", serviceId: "a_b",
    providerServiceId: "a_b", path: "common.yaml",
  }).run();
  getDb().insert(contracts).values({
    id: "contract_provider_removed", type: "openapi", name: "removed", serviceId: "provider",
    providerServiceId: "provider", path: "removed.yaml",
  }).run();
  scan(`services:
  a:
    provides:
      - openapi: b_common.yaml
`);
  expect(getContract("contract_a_b_common")?.serviceId).toBe("a_b");
  expect(getContract("contract_provider_removed")?.path).toBe("removed.yaml");
  expect(listContracts()).toHaveLength(3);
});

test("a failed contract scan rolls back services, contract upserts and legacy cleanup", () => {
  getDb().insert(contracts).values({
    id: "contract_provider_common", type: "openapi", name: "common", serviceId: "provider", path: "common.yaml",
  }).run();
  const beforeContracts = listContracts();
  const beforeServices = listServices();
  getRawSqlite().exec(`CREATE TRIGGER reject_graphql BEFORE INSERT ON contracts
    WHEN NEW.type = 'graphql' BEGIN SELECT RAISE(ABORT, 'reject fixture'); END;`);
  expect(() => scan(COLLIDING_CONTRACTS)).toThrow("reject fixture");
  expect(listContracts()).toEqual(beforeContracts);
  expect(listServices()).toEqual(beforeServices);
});
