import { discoverAgents } from "../core/registry.ts";
import { listRepos } from "../core/repos.ts";
import type { AgentStatus } from "../storage/schema.ts";
import { getServiceGraph } from "./contracts.ts";
import { normalizeRemote, type ResolvedConsumer } from "./graph.ts";

export interface ImpactAgent {
  id: string;
  name: string;
  status: AgentStatus;
  branch: string | null;
}

export interface ImpactPreview {
  provider: { name: string; repo: string | null };
  consumers: (ResolvedConsumer & { agents: ImpactAgent[] })[];
  summary: { direct: number; indirect: number; testOwners: number; affectedAgents: number };
}

export class ImpactPreviewError extends Error {}

/**
 * Explain a provider's blast radius using registered graph and presence data.
 * Deliberately does not route events, update presence, or start any workers.
 */
export function previewImpact(serviceName: string): ImpactPreview {
  const graph = getServiceGraph();
  if (!graph?.services.size) {
    throw new ImpactPreviewError("No service graph is registered. Scan a services.yaml file with POST /api/v1/services/scan to preview change impact.");
  }
  const provider = graph.byName(serviceName);
  if (!provider) {
    throw new ImpactPreviewError(`Unknown service "${serviceName}". Choose a registered service from GET /api/v1/services.`);
  }

  const resolved = graph.resolveConsumers(provider.name);
  const summary = { direct: 0, indirect: 0, testOwners: 0, affectedAgents: 0 };
  if (!resolved.length) return { provider: { name: provider.name, repo: provider.repo }, consumers: [], summary };

  const remoteByRepo = new Map<string, string>();
  for (const repo of listRepos()) {
    if (repo.remoteUrl) remoteByRepo.set(repo.id, normalizeRemote(repo.remoteUrl));
  }
  const agentsByRemote = new Map<string, ImpactAgent[]>();
  for (const agent of discoverAgents()) {
    const remote = agent.repoId ? remoteByRepo.get(agent.repoId) : undefined;
    if (!remote) continue;
    if (!agentsByRemote.has(remote)) agentsByRemote.set(remote, []);
    agentsByRemote.get(remote)!.push({ id: agent.id, name: agent.name, status: agent.status, branch: agent.branch });
  }

  const affectedAgentIds = new Set<string>();
  const consumers = resolved.map((consumer) => {
    const agents = consumer.repo ? agentsByRemote.get(normalizeRemote(consumer.repo)) ?? [] : [];
    for (const agent of agents) affectedAgentIds.add(agent.id);
    if (consumer.kind === "test_owner") summary.testOwners++;
    else summary[consumer.kind]++;
    return { ...consumer, agents };
  });
  summary.affectedAgents = affectedAgentIds.size;
  return { provider: { name: provider.name, repo: provider.repo }, consumers, summary };
}
