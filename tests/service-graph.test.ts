import { expect, test } from "bun:test";
import { parseServiceGraph, ServiceGraph, type ServiceNode } from "../src/services/graph.ts";

test("reverse traversal preserves explicit, inferred, BFS and test-owner ordering", () => {
  const graph = parseServiceGraph(`services:
  provider:
    repo: git@github.com:org/provider.git
    consumed_by: [second, second, provider]
    owns_integration_tests_for: [provider, leaf]
  first:
    consumes: [{service: provider}, {service: provider}]
  second:
    consumes: [{service: provider}]
  leaf:
    consumes: [{service: first}, {service: second}]
  suite-z:
    owns_integration_tests_for: [leaf, provider]
  suite-a:
    owns_integration_tests_for: [provider]
  unrelated:
    consumes: [{service: missing}]
`);
  expect(graph.resolveConsumers("provider")).toEqual([
    { service: "second", repo: null, kind: "direct", reason: "directly consumes provider" },
    { service: "first", repo: null, kind: "direct", reason: "directly consumes provider" },
    { service: "leaf", repo: null, kind: "indirect", reason: "transitively consumes provider via second" },
    { service: "suite-z", repo: null, kind: "test_owner", reason: "owns integration tests for leaf, provider" },
    { service: "suite-a", repo: null, kind: "test_owner", reason: "owns integration tests for provider" },
  ]);
  expect(graph.resolveConsumers("missing")).toEqual([]);
  expect(graph.resolveConsumers("unrelated")).toEqual([]);
  expect(graph.byRepoRemote("https://github.com/org/provider")).toBe(graph.byName("provider"));
});

test("cycles never include the provider, and consumers take precedence over test ownership", () => {
  const graph = parseServiceGraph(`services:
  a:
    consumes: [{service: c}, {service: a}]
    owns_integration_tests_for: [a, b, c]
  b:
    consumes: [{service: a}]
    owns_integration_tests_for: [a]
  c:
    consumes: [{service: b}]
  test-owner:
    owns_integration_tests_for: [b]
  disconnected: {}
`);
  expect(graph.resolveConsumers("a").map(({ service, kind }) => [service, kind])).toEqual([
    ["b", "direct"], ["c", "indirect"], ["test-owner", "test_owner"],
  ]);
  expect(graph.resolveConsumers("disconnected")).toEqual([]);
});

test("a deterministic 10,000-service chain resolves every consumer once in BFS order", () => {
  const nodes = new Map<string, ServiceNode>();
  for (let i = 0; i < 10_000; i++) {
    const name = `service-${i}`;
    nodes.set(name, {
      name, repo: null, provides: [], consumedBy: [],
      consumes: i ? [{ service: `service-${i - 1}` }, { service: `service-${i - 1}` }] : [],
      ownsTestsFor: i === 0 ? ["service-9999"] : [],
    });
  }
  const consumers = new ServiceGraph(nodes).resolveConsumers("service-0");
  expect(consumers).toHaveLength(9_999);
  expect(new Set(consumers.map((consumer) => consumer.service)).size).toBe(9_999);
  expect(consumers[0]?.kind).toBe("direct");
  for (let i = 1; i < consumers.length; i++) {
    expect(consumers[i]).toMatchObject({ service: `service-${i + 1}`, kind: "indirect" });
  }
});
