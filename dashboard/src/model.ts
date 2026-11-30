import type { AgentWithCaps } from "../../src/core/registry.ts";
import type { ThreadSummary } from "../../src/core/chat.ts";
import type { ChatMessage } from "../../src/core/events.ts";
import type { ImpactPreview } from "../../src/services/impact.ts";
import type { openTasks } from "../../src/core/tasks.ts";
import type { recentEvents } from "../../src/core/events.ts";
import type { listConflicts } from "../../src/core/conflicts.ts";
import type { recentDecisions } from "../../src/core/decisions.ts";
import type { listServices, listContracts } from "../../src/services/contracts.ts";

export type { ImpactPreview, ThreadSummary, ChatMessage };
export interface Snapshot {
  agents: AgentWithCaps[];
  tasks: ReturnType<typeof openTasks>;
  events: ReturnType<typeof recentEvents>;
  conflicts: ReturnType<typeof listConflicts>;
  decisions: ReturnType<typeof recentDecisions>;
  services: ReturnType<typeof listServices>;
  contracts: ReturnType<typeof listContracts>;
}

export const emptySnapshot = (): Snapshot => ({
  agents: [], tasks: [], events: [], conflicts: [], decisions: [], services: [], contracts: [],
});
