# MCP tool reference

Ripple exposes exactly eight tools: `register`, `sync`, `publish`, `task`,
`decision`, `discover`, `chat`, and `memory`. They connect an agent session to
the same evidence and explicit actions shown in the change-impact workbench.
This is the `0.1.0-dev.0` development-preview interface.

Use `ripple mcp` for stdio, or configure an MCP client for the local `/mcp`
Streamable HTTP endpoint. These are MCP transports, not eight REST routes
named after tools. The [HTTP API](http-api.md) exposes the underlying route
families separately.

## Transport, results, and casing

Successful tool calls return MCP `content` containing a text item whose `text`
is JSON. Parse that text as JSON before reading the result. For example, an
event publish result is wrapped as:

```json
{
  "content": [
    {
      "type": "text",
      "text": "{\n  \"kind\": \"event\",\n  \"event_id\": \"evt_example\",\n  \"recipients\": 2\n}"
    }
  ]
}
```

Examples below show the **decoded text payload**, with illustrative IDs and
timestamps. Request properties are generally snake_case, but returned rows
use camelCase: `agent_id` beside `agent.repoId`, `join_packet` beside
`recent_decisions[].createdAt`, and `threadId`, `ownerVerified`, `createdAt`.
Do not translate those result fields to snake_case.

The tool schema validates primitive types and enums, but many action-specific
requirements are checked only when the action runs. A schema-optional `body`,
`title`, `id`, or `task_id` can still be required for the selected action.
Do not assume a TypeScript type in the implementation is additional runtime
input validation.

The two transports share tool definitions but have verified behavioral
differences; read [transport limitations](#transport-limitations) before relying
on filters, error markers, or outbound scanning.

## `register`

Create or resume the session before editing.

**Required:** `name: string`.

**Optional:**

- `capabilities: string[]`: exact capability labels for discovery/routing.
- `repo_path: string`: absolute path to the repository/worktree.
- `worktree_path: string`: actual worktree identity; defaults to `repo_path`.
- `branch: string`, `base_branch: string`: session branch context.
- `task: string`: initial task title.
- `role: "interactive" | "worker"`: omit for normal interactive sessions.
  `worker` is the internal headless-worker registration path.

```json
{
  "name": "checkout-agent",
  "capabilities": ["typescript", "checkout"],
  "repo_path": "/work/checkout",
  "worktree_path": "/work/checkout",
  "branch": "change/billing-adapter",
  "base_branch": "main",
  "task": "Adapt checkout to the billing response"
}
```

Use paths that exist on the daemon's machine. Supply the branch context rather
than assuming every field is inferred from Git.

**Result:** `{ agent_id, agent, join_packet }`. `agent` contains `id`, `name`,
`displayName`, `status`, `currentTaskId`, `repoId`, `serviceId`, `worktreePath`,
`branch`, `baseBranch`, `cwd`, `metadata`, `connectionPid`, `registeredAt`,
`lastSeenAt`, and `capabilities`.

`join_packet` has:

- `active_agents`: peers with `id`, `name`, `status`, `capabilities`, `branch`.
- `open_tasks`: `id`, `title`, `status`, `owner`.
- `recent_decisions`: `id`, `title`, `createdAt`.
- `open_blockers`: `taskId`, `title`, `blockers`.
- `relevant_conflicts`: currently an empty array; call `sync` for open warnings.
- `suggested_next_actions`: strings, not executable authorization.

The join packet is a workspace overview, not a perfectly repository-filtered
plan. Read returned tasks and decisions in context.

**Writes and execution boundary:** registration upserts repository/session
state, refreshes presence, and replaces capabilities if supplied. Sessions
deduplicate by known worktree path regardless of name; without a worktree,
the implementation falls back to name. An initial `task` attempts a task claim
and emits its event; task-claim failure is nonfatal to registration. The returned
agent row is read before that convenience claim, so its `currentTaskId` may lag
the join packet.

In a running daemon, normal registration can automatically enroll the worktree
and start a supervised worker: auto-enrollment defaults to **true**. It is not
a read-only handshake. Configure this deliberately before connecting agents;
see [configuration](configuration.md#worker-enrollment-and-execution).

## `sync`

**Required:** `agent_id: string`.

```json
{"agent_id": "agent_checkout"}
```

Representative empty result:

```json
{
  "agentId": "agent_checkout",
  "since": null,
  "now": "2026-12-04T10:00:00.000Z",
  "updates": [],
  "messages": [],
  "conflicts": []
}
```

`updates` contain `eventId`, `type`, `severity`, delivery `priority`, `summary`,
`body`, `affectedFiles`, `affectedContracts`, routing `reason`, `requiredAction`,
and `createdAt`. `messages` contain `id`, `threadId`, `from`, `subject`, `body`,
`priority`, and `createdAt`. `conflicts` are full warning rows with `agentIds`,
`repoScope`, `serviceScope`, `evidence`, `suggestedAction`, and `status`.

**Writes:** refreshes presence, acknowledges returned unread routed deliveries
and messages, and advances the sync marker. The MCP schema has no `ack: false`
option. For a non-acknowledging inbox snapshot use the HTTP sync route with
`ack: false`, but that route still refreshes presence.

`since` is the prior sync marker. Updates/messages are selected by unread state,
not only by timestamp. Open conflicts remain in the result until resolved or
dismissed; receiving them does not resolve them. Acknowledgment means delivered
context was consumed by the interface, not that a person reviewed or acted on it.

## `publish`

**Required:** `producer_agent_id: string`.

**Optional shared fields:** `kind: "event" | "message"` (default `event`),
`body: string`, `severity`, and `subject: string`.

Severity values are `info`, `low`, `medium`, `high`, and `blocking`.

### Event publication

Supply `type: string` and `summary: string`. Optional event fields are
`affected_files: string[]` and `required_action: string`.

```json
{
  "producer_agent_id": "agent_billing",
  "kind": "event",
  "type": "api_contract_changed",
  "severity": "high",
  "summary": "Billing response review needed before checkout handoff",
  "body": "The candidate response removes the legacy total field.",
  "affected_files": ["api/billing.yaml"],
  "required_action": "Review checkout compatibility and acceptance fixtures"
}
```

Result:

```json
{"kind": "event", "event_id": "evt_example", "recipients": 2}
```

This appends an event, creates routed deliveries, and emits a live signal.
`recipients` is a count, not agent IDs or read receipts. No recipient is a valid
routing outcome. High/blocking routed events can wake enrolled workers.

Useful implemented event names include `api_contract_changed`,
`event_schema_changed`, `db_migration_added`, `schema_changed`,
`test_failure_reported`, and `branch_ready`. The schema accepts a string, not
a closed event enum. A type name is not evidence that Ripple compared a file
or verified the publisher's claim.

The MCP schema does not expose REST's repository/service scopes, explicit
recipient IDs, affected contract IDs, or task routing hints. If an exact
recipient matters, use `chat` or the documented REST routing fields rather
than inventing MCP parameters.

### Direct message publication

Supply `kind: "message"`, `recipient_agent_id: string`, and `body: string`.
`subject` is optional.

```json
{
  "producer_agent_id": "agent_billing",
  "kind": "message",
  "recipient_agent_id": "agent_checkout",
  "subject": "Billing response candidate",
  "body": "Please confirm whether checkout still reads total."
}
```

Result: `{ "kind": "message", "id": "msg_example" }`.

A direct message writes inbox state and can wake a worker. It does not establish
authorization. Prefer `chat send` for conversation use: it returns the thread
ID and has a consistent `priority` field across transports.

## `task`

**Required:** `agent_id: string`, `action: "claim" | "update" | "handoff" | "review"`.

**Optional schema fields:** `task_id`, `title`, `description` (strings),
`status`, `blockers: string[]`, `required_capabilities: string[]`.

Allowed statuses: `planned`, `claimed`, `in_progress`, `blocked`, `needs_review`,
`ready_to_merge`, `merged`, `abandoned`.

Action behavior:

- **`claim`**: provide `task_id` to claim an existing task, or `title` to create
  and claim one. New tasks can use `description` and `required_capabilities`.
  Updates the owner and agent's current task/status, and emits `task_claimed`.
- **`update`**: requires `task_id`; accepts `status` and `blockers`. Omitted
  values preserve existing values; an empty blocker array clears blockers.
  Blocked/review/ready transitions can emit events. `required_capabilities` is
  in the shared schema but is not forwarded by this MCP update path.
- **`handoff`**: requires `task_id`; `required_capabilities` selects routing
  candidates, default `[]`. Emits `task_handoff_requested`.
- **`review`**: requires `task_id`; optional capabilities route a
  `review_requested` event.

Handoff and review are requests, not an owner transfer or an implicit status
change. Update status explicitly when necessary.

```json
{
  "agent_id": "agent_checkout",
  "action": "update",
  "task_id": "task_example",
  "status": "blocked",
  "blockers": ["Awaiting the final billing response fixture"]
}
```

All actions return `{ task: ... }`, with camelCase row fields such as
`ownerAgentId`, `requesterAgentId`, `requiredCapabilities`, `repoScope`,
`serviceScope`, `outputArtifacts`, `createdAt`, and `updatedAt`.
Missing tasks throw `task not found: <id>`; creation without a title throws
`title required to create a task`.

The preview does not enforce a complete ownership/transition policy on these
actions. A task row is coordination state, not proof of exclusive authority.
MCP has no task-list action; inspect `join_packet`, the workbench, or `GET /tasks`.

## `decision`

**Optional `action`:** `record` (default) or `query`.

### Record

Supply `title: string`; optional fields are `description: string`,
`created_by: string`, and `scope: object`. The object can retain repository,
file, service, or task context:

```json
{
  "action": "record",
  "title": "Keep the legacy billing total during the rollout",
  "description": "Checkout migration is incomplete; acceptance must cover both shapes.",
  "created_by": "agent_checkout",
  "scope": {
    "repos": ["repo_checkout"],
    "files": ["src/billing-adapter.ts"],
    "services": ["billing"],
    "tasks": ["task_example"]
  }
}
```

Returns `{ decision: ... }` with `id`, `title`, `description`, `scope`, `status`,
`createdBy`, `supersedes`, `relatedArtifacts`, `ownerVerified`, and `createdAt`.
Recording writes a durable active decision and emits `decision_recorded`.
The MCP schema has no owner token, supersession, or status-setting field.

An MCP-recorded decision has **`ownerVerified: false`**. Choosing
`created_by: "owner"`, quoting approval, or setting a record active does not
make it verified. Use the human-controlled `ripple authorize` flow for owner
provenance, not a secret in an MCP call.

### Query

```json
{"action": "query", "repo_id": "repo_checkout", "file": "src/billing-adapter.ts"}
```

Only `repo_id` and `file` are exposed as query filters. There is no MCP
`service_id`, `task_id`, `status`, or `limit` query property in this snapshot,
despite broader tool-description wording. Use HTTP if you need its additional
filters.

Returns `{ decisions: [...] }`, newest first, at most 50. With no filters it
includes all statuses. When filters are present, matching is an OR-style
substring search against serialized scope, not exact typed scope membership.
For example, a matching `file` can select a decision even if `repo_id` does
not match. Inspect scope before treating a result as relevant.

## `discover`

All inputs optional: `capability: string`, `repo_id: string`, `status: string`.

```json
{"capability": "checkout"}
```

Returns `{ agents: [...] }` with full agent rows plus `capabilities`. Discovery
computes liveness without writing it back, excludes offline agents by default,
and matches capability labels exactly. Status values are `available`,
`in_progress`, `blocked`, `needs_review`, `idle`, `offline`, `error`.

MCP does not expose `includeOffline`, so `status: "offline"` does not override
the default offline exclusion. Use HTTP `includeOffline=true` for offline
inventory. The stdio `repo_id` filter has a transport limitation below;
capability discovery plus checking returned `repoId` is a usable workaround.

## `chat`

**Required:** `agent_id: string`, `action`.

All actions share optional schema fields `to`, `thread_id`, `subject`, `body`
(strings), `priority` (severity enum), and `timeout_ms` (number). Each action
uses only its relevant fields:

- **`send`**: provide `to` and `body`; optionally `subject`, `priority`, and
  `thread_id`. A normal pair gets a deterministic thread ID. Returns
  `{ id, threadId }`.
- **`reply`**: requires `thread_id` and `body`; optionally `subject`, `priority`.
  Resolves every other addressable participant from full thread history and
  returns `{ ids, threadId, recipients }`. It can create several messages.
- **`wait`**: optionally filter `thread_id`; `timeout_ms` defaults to `25000`
  and is clamped to 1000–50000. Returns `{ messages, timedOut }`.
- **`threads`**: returns `{ threads }` for conversations involving this agent.
- **`history`**: provide `thread_id`; returns `{ messages }` for its latest
  200 messages in chronological order.

```json
{
  "agent_id": "agent_checkout",
  "action": "send",
  "to": "agent_billing",
  "subject": "Billing compatibility check",
  "body": "Will the response retain total until acceptance passes?",
  "priority": "high"
}
```

Representative result:

```json
{"id": "msg_example", "threadId": "thr_agent_billing__agent_checkout"}
```

Use that returned `threadId` as request `thread_id`, rather than reconstructing
opaque IDs.

```json
{
  "agent_id": "agent_checkout",
  "action": "wait",
  "thread_id": "thr_agent_billing__agent_checkout",
  "timeout_ms": 25000
}
```

Timeout is successful: `{ "messages": [], "timedOut": true }`.
**Wait is not read-only**: it refreshes presence and marks returned messages
read, including already-unread messages found immediately.

Thread summaries contain `threadId`, `participants`, `lastMessage`, `unread`,
and `messageCount`. `lastMessage`/wait messages use the inbox shape with `from`;
history uses stored rows with `senderAgentId`, `recipientAgentId`,
`recipientGroup`, `relatedEventId`, and `readAt` instead. Reading history or
thread summaries does not acknowledge messages.

Reply errors include missing `agent_id`/`thread_id`, unknown thread, and no
other addressable participants. Visible history is capped, but reply participant
discovery is not limited to that window. This local API does not provide
multi-user thread access control.

A message can appear live in the workbench without waking a parked interactive
client. Optional workers are the separate unattended-execution path.

## `memory`

**Required:** `action: "remember" | "recall" | "list" | "forget"`.

Optional schema fields:

- `agent_id: string`: author on remember, not a recall author filter.
- `kind: "fact" | "episode" | "note"`: defaults to `note` for remember.
- `title`, `body`, `query`, `repo_id`, `task_id`, `file`: strings.
- `tags: string[]`, `pinned: boolean`, `supersedes: string`.
- `id: string`: memory ID for forget.
- `limit: number`: retrieval size; keyword defaults to 20 and clamps to 1–100.

### Remember and supersede

```json
{
  "agent_id": "agent_checkout",
  "action": "remember",
  "kind": "episode",
  "repo_id": "repo_checkout",
  "task_id": "task_example",
  "title": "Billing adapter handoff",
  "body": "Updated adapter; unit checks pass. Next: run acceptance with the v2 response fixture.",
  "tags": ["billing", "handoff"],
  "pinned": false
}
```

Nonblank `body` is required by core behavior; it is trimmed. Returns
`{ memory }` with camelCase fields:

```json
{
  "memory": {
    "id": "mem_example",
    "authorAgentId": "agent_checkout",
    "kind": "episode",
    "title": "Billing adapter handoff",
    "body": "Updated adapter; unit checks pass. Next: run acceptance with the v2 response fixture.",
    "repoId": "repo_checkout",
    "taskId": "task_example",
    "tags": ["billing", "handoff"],
    "pinned": false,
    "createdAt": "2026-12-04T10:00:00.000Z",
    "updatedAt": "2026-12-04T10:00:00.000Z"
  }
}
```

Unset optional memory properties are omitted rather than necessarily `null`.
`supersedes` expires the older record so it stops appearing in normal recall;
it does not rewrite history. Writes always save SQLite state, and may also
index text through an optional external embedder.

### Recall and list

`recall` uses `query` with optional `repo_id`, `task_id`, `kind`, `file`,
and `limit`; no query behaves as a list. `list` ignores query and always reads
the keyword store. Both return `{ memories: [...] }`. Keyword search results
can include `score` (BM25, lower is better); do not assume every backend emits
the same score.

Keyword filters combine with AND. Semantic scope handling differs; for an exact
filtered inventory, use `list`. See
[memory configuration](configuration.md#keyword-semantic-and-hybrid-memory)
for extension requirements and fallback behavior.

### Forget

Provide `id`; returns `{ ok: true }` when a SQLite record was deleted and
`{ ok: false }` when none matched. Vector cleanup is best-effort. Forget is
deletion, not an acknowledgment or archive.

## Transport limitations

These are current implementation differences, not alternative input spellings
to mix into tool requests:

- **Repository discovery:** HTTP-MCP direct context applies `repo_id`.
  The stdio proxy sends that spelling as a query key, but REST discovery reads
  `repoId`; consequently the stdio tool can return agents outside the requested
  repository. Check returned `repoId` yourself, or call
  `GET /api/v1/agents?repoId=...` through HTTP.
- **Published-message priority:** direct HTTP-MCP maps tool `severity` to a
  message's priority. The stdio REST proxy forwards `severity` but the REST
  message branch reads `priority`, so it defaults to `info`. Use `chat send`
  with `priority` for consistent conversation priority.
- **Sensitive-text guard:** stdio publish/chat calls pass through the REST
  scanner. HTTP-MCP invokes core directly and does not run that REST guard.
  Never treat scanner coverage as uniform across transports or put credentials
  in memories/decisions/messages.
- **Errors:** thrown direct-context errors become MCP `isError: true` with
  a text message. The stdio proxy returns REST response data without converting
  every non-2xx status into a thrown error; inspect decoded payloads for
  `error`/`ok: false`, not only MCP `isError`.
- **Presence:** stdio stamps its persistent bridge PID on relevant writes and
  sync calls. HTTP-MCP has no such bridge PID and uses heartbeat fallback.

Tool exposure is not a sandbox or an authenticated multi-user boundary. A
same-user local process can access workspace state and make explicit actions;
owner verification is a narrower provenance check, not host isolation.

For an integration sequence, connect only after deciding enrollment behavior:
register → read join context → recall → sync → inspect impact separately →
make explicit task/chat/decision actions → save the handoff. See
[connect agents](../workflows/connect-agents.md) and
[local trust](../architecture/local-trust.md).
