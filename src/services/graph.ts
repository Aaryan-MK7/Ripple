import { parse as parseYaml } from "yaml";

/**
 * Service graph (spec §16.1). Maps services → repo + provided/consumed
 * contracts, and derives who consumes whom so a provider-side contract change
 * can be routed to consumer-side agents across repos (the M3 wedge).
 */

export type ContractType = "openapi" | "graphql" | "protobuf" | "asyncapi" | "json_schema" | "event";

export interface ProvidedContract {
  type: ContractType;
  name: string; // contract name (event name, or derived from the spec path)
  path?: string; // in-repo spec file path (for file-backed contracts)
}

export interface ServiceNode {
  name: string;
  repo: string | null; // git remote URL
  provides: ProvidedContract[];
  consumes: { service?: string; api?: string; event?: string }[];
  consumedBy: string[]; // explicit reverse edges from `consumed_by`
  ownsTestsFor: string[];
}

export type ConsumerKind = "direct" | "indirect" | "test_owner";
export interface ResolvedConsumer {
  service: string;
  repo: string | null;
  kind: ConsumerKind;
  reason: string;
}

export class ServiceGraph {
  private readonly consumersByService = new Map<string, Set<string>>();
  private readonly servicesByRemote = new Map<string, ServiceNode>();
  private readonly testOwnersByService = new Map<string, Set<string>>();
  private readonly serviceOrder = new Map<string, number>();

  constructor(readonly services: ReadonlyMap<string, ServiceNode>) {
    for (const node of services.values()) {
      this.serviceOrder.set(node.name, this.serviceOrder.size);
      if (node.repo) {
        const remote = normalizeRemote(node.repo);
        if (!this.servicesByRemote.has(remote)) this.servicesByRemote.set(remote, node);
      }
      // Explicit reverse edges precede inferred consumers, as in the original resolver.
      this.consumersByService.set(node.name, new Set(node.consumedBy.filter((name) => name !== node.name)));
      for (const target of node.ownsTestsFor) {
        if (!this.testOwnersByService.has(target)) this.testOwnersByService.set(target, new Set());
        this.testOwnersByService.get(target)!.add(node.name);
      }
    }
    for (const node of services.values()) {
      for (const consumed of node.consumes) {
        if (!consumed.service || consumed.service === node.name) continue;
        if (!this.consumersByService.has(consumed.service)) this.consumersByService.set(consumed.service, new Set());
        this.consumersByService.get(consumed.service)!.add(node.name);
      }
    }
  }

  byName(name: string): ServiceNode | undefined {
    return this.services.get(name);
  }

  /** Service whose repo remote matches `remoteUrl` (normalized). */
  byRepoRemote(remoteUrl: string | null): ServiceNode | undefined {
    if (!remoteUrl) return undefined;
    return this.servicesByRemote.get(normalizeRemote(remoteUrl));
  }

  /** Direct consumers of a service (union of their `consumes` and the provider's `consumed_by`). */
  private directConsumers(serviceName: string): ReadonlySet<string> {
    return this.consumersByService.get(serviceName) ?? new Set();
  }

  /**
   * All services affected by a change to `providerService`: direct consumers,
   * transitive (indirect) consumers, and integration-test owners — each tagged
   * with the reason it was selected (spec §16.4).
   */
  resolveConsumers(providerService: string): ResolvedConsumer[] {
    if (!this.services.has(providerService)) return [];
    const result = new Map<string, ResolvedConsumer>();
    const direct = this.directConsumers(providerService);

    for (const name of direct) {
      result.set(name, { service: name, repo: this.repoOf(name), kind: "direct", reason: `directly consumes ${providerService}` });
    }

    // BFS for transitive consumers.
    const queue = [...direct];
    const visited = new Set<string>([providerService, ...direct]);
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const cur = queue[cursor]!;
      for (const next of this.directConsumers(cur)) {
        if (visited.has(next)) continue;
        visited.add(next);
        queue.push(next);
        if (!result.has(next)) {
          result.set(next, { service: next, repo: this.repoOf(next), kind: "indirect", reason: `transitively consumes ${providerService} via ${cur}` });
        }
      }
    }

    // Integration-test owners for the provider or any affected consumer.
    const affected = new Set<string>([providerService, ...result.keys()]);
    const owners = new Set<string>();
    for (const name of affected) {
      for (const owner of this.testOwnersByService.get(name) ?? []) {
        if (owner !== providerService && !result.has(owner)) owners.add(owner);
      }
    }
    const orderedOwners = [...owners].sort((a, b) => this.serviceOrder.get(a)! - this.serviceOrder.get(b)!);
    for (const owner of orderedOwners) {
      const s = this.services.get(owner)!;
      const owns = s.ownsTestsFor.filter((t) => affected.has(t));
      result.set(s.name, { service: s.name, repo: this.repoOf(s.name), kind: "test_owner", reason: `owns integration tests for ${owns.join(", ")}` });
    }

    return [...result.values()];
  }

  private repoOf(name: string): string | null {
    return this.services.get(name)?.repo ?? null;
  }
}

/** Normalize a git remote so ssh/https forms of the same repo compare equal. */
export function normalizeRemote(url: string): string {
  return url
    .trim()
    .replace(/\.git$/, "")
    .replace(/^git@([^:]+):/, "https://$1/")
    .replace(/^ssh:\/\/git@/, "https://")
    .toLowerCase();
}

function contractNameFromPath(path: string): string {
  return path.split("/").pop()!.replace(/\.(ya?ml|json|graphql|gql|proto)$/i, "");
}

/** Parse a services.yaml (spec §16.1) into a ServiceGraph. */
export function parseServiceGraph(yamlText: string): ServiceGraph {
  const doc = (parseYaml(yamlText) ?? {}) as { services?: Record<string, RawService> };
  const services = new Map<string, ServiceNode>();

  for (const [name, raw] of Object.entries(doc.services ?? {})) {
    const provides: ProvidedContract[] = [];
    for (const p of raw.provides ?? []) {
      if (p.openapi) provides.push({ type: "openapi", name: contractNameFromPath(p.openapi), path: p.openapi });
      else if (p.graphql) provides.push({ type: "graphql", name: contractNameFromPath(p.graphql), path: p.graphql });
      else if (p.protobuf) provides.push({ type: "protobuf", name: contractNameFromPath(p.protobuf), path: p.protobuf });
      else if (p.asyncapi) provides.push({ type: "asyncapi", name: contractNameFromPath(p.asyncapi), path: p.asyncapi });
      else if (p.event) provides.push({ type: "event", name: p.event });
    }
    services.set(name, {
      name,
      repo: raw.repo ?? null,
      provides,
      consumes: (raw.consumes ?? []).map((c) => ({ service: c.service, api: c.api, event: c.event })),
      consumedBy: raw.consumed_by ?? [],
      ownsTestsFor: raw.owns_integration_tests_for ?? [],
    });
  }
  return new ServiceGraph(services);
}

interface RawService {
  repo?: string;
  provides?: { openapi?: string; graphql?: string; protobuf?: string; asyncapi?: string; event?: string }[];
  consumes?: { service?: string; api?: string; event?: string }[];
  consumed_by?: string[];
  owns_integration_tests_for?: string[];
}
