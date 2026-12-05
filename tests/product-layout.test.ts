import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pkg from "../package.json";
import { parseServiceGraph } from "../src/impact/graph.ts";

const root = join(import.meta.dir, "..");

test("package metadata identifies the current Ripple author", () => {
  expect(pkg.author).toBe("Aaryan Muku");
});

test("packaging and verification use the Ripple workbench layout", () => {
  expect(pkg.files).toContain("workbench/dist");
  expect(pkg.files).toContain("extensions");
  expect(pkg.scripts["build:workbench"]).toContain("cd workbench");
  expect(pkg.scripts["test:workbench"]).toContain("scripts/verify-workbench.mjs");
  for (const path of [
    "workbench/dist/index.html",
    "scripts/fixtures/workbench-server.ts",
    "extensions/semantic-memory/mem0-sidecar.mjs",
    "docs/workflows/first-impact.md",
    "docs/architecture/evidence-model.md",
    "docs/reference/cli.md",
  ]) expect(existsSync(join(root, path))).toBe(true);
  const extension = readFileSync(join(root, "extensions/semantic-memory/mem0-sidecar.mjs"), "utf8");
  const supervisor = readFileSync(join(root, "src/memory/sidecar.ts"), "utf8");
  expect(extension).toContain("RIPPLE_MEMORY_PORT");
  expect(supervisor).toContain("../../extensions/semantic-memory/mem0-sidecar.mjs");
  expect(supervisor).toContain("RIPPLE_MEMORY_PORT");
});

test("the commerce example demonstrates direct, transitive, and test-owner reach", () => {
  const graph = parseServiceGraph(readFileSync(join(root, "examples/commerce-map/services.yaml"), "utf8"));
  expect(graph.resolveConsumers("billing").map(({ service, kind }) => ({ service, kind }))).toEqual([
    { service: "checkout", kind: "direct" },
    { service: "storefront", kind: "indirect" },
    { service: "acceptance", kind: "test_owner" },
  ]);
  expect(graph.resolveConsumers("catalog")).toEqual([]);
});
