# HTTP API reference

Ripple serves a local single-user API at `http://127.0.0.1:7735` by default.
The API supports the change-impact workbench, CLI, hooks, and stdio MCP bridge.
This is the unpublished `0.1.0-dev.0` development-preview interface; it is not
a hardened remote service or a stable production integration contract.

All REST paths below are relative to **`/api/v1`** unless a section explicitly
uses an outer path. The daemon must already be running: an HTTP request does
not auto-start it. Use the actual URL printed by `ripple status` when the port
is not the default.

## Request conventions and safety boundary

- Send JSON request bodies with `Content-Type: application/json`.
- URL-encode query values and IDs used as path components.
- The examples use snake_case JSON inputs. Selected routes also accept the
  camelCase aliases listed below; query parameters are not uniformly converted.
- Stored rows normally return **camelCase** properties, even after snake_case
  inputs. Registration and event publication are notable mixed envelopes:
  `agent_id`, `join_packet`, and `event_id` remain snake_case.
- Optional stored-row fields are often `null`; memory-record properties can
  instead be omitted.
- Successful handlers usually return HTTP 200, including creations. Do not
  assume every insert returns 201 or every missing record returns 404.
- There is no general pagination, bearer-token authentication, or multi-user
  authorization layer. Use the narrow limits each route actually supports.

The daemon binds to `127.0.0.1`. Its HTTP guard accepts loopback URL/Host names
(`localhost`, `127.0.0.1`, `[::1]`), rejects non-loopback hosts, requires any
`Origin` to match the request's exact origin, and rejects
`Sec-Fetch-Site: cross-site`. Even two loopback origins with different ports or
hostnames are not interchangeable browser origins.

CLI and MCP clients may omit `Origin`. That is not authentication: same-user
local processes can call the API. Do not expose it through a public reverse
proxy or assume CORS errors are a supported remote-deployment configuration.
Responses use `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: no-referrer`, and frame/base/object/form CSP restrictions.

### Errors

Explicitly handled failures return JSON, for example:

```json
{"error": "service query parameter is required"}
```

Several write routes cast request values rather than validating complete
schemas. Malformed JSON, missing required core fields, and database/core errors
can reach the framework's generic 500 response; do not rely on a uniform
JSON error envelope for every failure. Check status, then decode conditionally.
Nonexistent IDs on heartbeat/resolve/delete-style routes can return 200 with
`ok: false`.

Loopback/origin guard failures are HTTP 403:

- `Ripple only accepts loopback hosts`
- `Cross-origin access to Ripple is not allowed`

REST `/publish`, `/chat/send`, `/chat/reply`, and `/announce` scan outbound text.
With default `RIPPLE_SCAN=block`, high findings return HTTP 400 with
`{ error: "blocked by sensitive-content scan", findings: [...] }`.
This guard does not cover every stored field or the direct HTTP-MCP context.
Do not send credentials in any channel.

## Outer routes: health, workbench, MCP, live stream

These paths are **not** under `/api/v1`:

- **`GET /`**: plain text containing the runtime version and `/workbench` path.
- **`GET /health`**: `{ ok, service, version, ts }`, with `service: "ripple"`.
- **`GET /workbench`**: the self-contained browser workbench HTML.
  `GET /dashboard` is a compatibility alias. If the built workbench is
  unavailable, the handler returns 503 text.
- **`/mcp`**: Streamable HTTP MCP handled by the MCP SDK. The route accepts
  methods through the transport; it is not a JSON REST action endpoint.
  It uses stateless per-request transport rather than a durable MCP session ID.
- **`GET /events`**: server-sent events for live workspace updates.

Health example, with illustrative timestamp:

```sh
curl http://127.0.0.1:7735/health
```

```json
{
  "ok": true,
  "service": "ripple",
  "version": "0.1.0-dev.0",
  "ts": "2026-12-04T10:00:00.000Z"
}
```

For SSE:

```sh
curl --no-buffer http://127.0.0.1:7735/events
```

The stream sends a named `ready` event with `{}`, then:

- Default unnamed SSE messages: full camelCase event rows.
- Named `chat` events: full stored message rows, not the inbox `from` projection.
- Named `heartbeat` events: `{}` approximately every 25 seconds.

The stream has no persisted replay cursor or `Last-Event-ID` recovery path.
Fetch REST snapshots after reconnecting; receiving an SSE message does not
acknowledge an agent inbox. Do not confuse outer `/events` with
`GET /api/v1/events`, which returns stored history.

## Service map and impact

### `POST /services/scan`

Body: **`path: string`**, the YAML path on the daemon's filesystem. Use an
absolute path; a relative path resolves in the daemon's working directory.

```sh
curl -X POST http://127.0.0.1:7735/api/v1/services/scan \
  -H 'Content-Type: application/json' \
  --data '{"path":"/work/maps/services.yaml"}'
```

Success for the [full service-map example](service-map.md#full-valid-example):

```json
{"ok": true, "services": 5, "contracts": 4}
```

This parses declarations and **upserts** service/file-contract rows. It does
not clone repos, verify contract bodies, register agents, or run tests.
Counts describe this input, not the entire database. Omitted declarations are
not removed; the immediate last-scan graph cache and the persisted graph rebuilt
after restart can differ. See [additive persistence](service-map.md#additive-persistence-scan-is-not-replace).

File-read/parse/scan errors caught by this handler return 400 with
`{ ok: false, error: "<message>" }`. Request JSON parsing occurs before that
scan catch and is not part of this explicit error shape.

### `GET /services` and `GET /contracts`

`/services` returns `{ services, contracts }`; `/contracts` returns
`{ contracts }`. There are no query filters.

A service row has `id`, `name`, `repoId`, `owners`, `deploymentUnit`, and
`metadata`. Scanned declarations live at `metadata.node`:
`name`, `repo`, `provides`, `consumes`, `consumedBy`, `ownsTestsFor`.
The top-level `repoId` can remain null; use the node's declared remote when
understanding graph identity.

A contract row has `id`, `type`, `name`, `serviceId`, `path`, `version`,
`providerServiceId`, `consumerServiceIds`, `schemaHash`, and `lastChangedAt`.
Fresh scans persist file-backed contracts; event names are not file-contract
rows. Read returned IDs instead of reconstructing their encoding.

### `GET /impact?service=<exact-name>`

Read-only declared impact. Requires a nonblank `service` query value.
The exact key is preserved rather than trimmed before lookup.

```sh
curl --get --data-urlencode 'service=billing' \
  http://127.0.0.1:7735/api/v1/impact
```

For the service-map example with no live agents:

```json
{
  "provider": {
    "name": "billing",
    "repo": "git@github.com:example/billing.git"
  },
  "consumers": [
    {
      "service": "checkout",
      "repo": "https://github.com/example/checkout.git",
      "kind": "direct",
      "reason": "directly consumes billing",
      "agents": []
    },
    {
      "service": "storefront",
      "repo": "git@github.com:example/storefront.git",
      "kind": "indirect",
      "reason": "transitively consumes billing via checkout",
      "agents": []
    },
    {
      "service": "acceptance",
      "repo": "https://github.com/example/acceptance.git",
      "kind": "test_owner",
      "reason": "owns integration tests for billing, checkout",
      "agents": []
    }
  ],
  "summary": {
    "direct": 1,
    "indirect": 1,
    "testOwners": 1,
    "affectedAgents": 0
  }
}
```

Matched live agents have `id`, `name`, computed `status`, and nullable `branch`.
`affectedAgents` deduplicates agent IDs across services. A known disconnected
service returns 200 with `consumers: []` and zero summary counts.

Handled failures:

- **400:** missing, empty, or whitespace-only service:
  `service query parameter is required`.
- **404:** no usable registered graph:
  `No service graph is registered. Scan a services.yaml file with POST /api/v1/services/scan to preview change impact.`
- **404:** unknown exact service key:
  `Unknown service "<name>". Choose a registered service from GET /api/v1/services.`

This route writes no coordination state, emits no events/messages, refreshes
no presence, and starts no workers. It does not infer arbitrary source
dependencies or prove that a proposed merge is safe.

## Registration and repository inventory

### `POST /register`

Required by core behavior: `name`. Useful optional fields:

- `display_name`, `capabilities: string[]`.
- `repo_path`, `worktree_path`, `branch`, `base_branch`, `cwd`.
- `task`: convenience initial task title.
- `metadata: object`, `connection_pid: number`.
- `role`: `interactive` or internal `worker`.
- `service_name` is accepted by the handler but the current registry does not
  assign `serviceId` from it.

Aliases: `displayName`, `repoPath`, `serviceName`, `worktreePath`, `baseBranch`,
`connectionPid`.

```json
{
  "name": "checkout-agent",
  "capabilities": ["typescript", "checkout"],
  "repo_path": "/work/checkout",
  "worktree_path": "/work/checkout",
  "branch": "change/billing-adapter",
  "base_branch": "main"
}
```

Returns `{ agent_id, agent, join_packet }`; see
[MCP register](mcp-tools.md#register) for full field descriptions. Agent rows
return `repoId`, `currentTaskId`, `worktreePath`, `connectionPid`, `lastSeenAt`,
and other camelCase fields. Supplying `task` attempts a claim, nonfatally;
the returned agent row may precede that claim.

This is a **write and possible execution boundary**. It upserts repository and
session records, replaces capabilities when supplied, and refreshes presence.
With default auto-enrollment, normal registrations in a live daemon can enroll
the worktree and trigger worker startup. Do not use registration in a
graph-only inspection script.

`connection_pid` is a persistent same-host bridge/worker PID, not the PID of a
one-shot curl process. Reporting a short-lived PID makes liveness misleading.

### `GET /agents`

Query fields are **`capability`**, **`repoId`**, **`serviceId`**, **`status`**,
and **`includeOffline=true`**. These query names are camelCase where shown;
`repo_id` is not an alias here.

Returns `{ agents: [...] }`, with full agent rows plus `capabilities`.
Liveness is computed without writing to the database. Default discovery excludes
offline agents, even if `status=offline` is supplied; also set
`includeOffline=true` to query them.

Agent statuses: `available`, `in_progress`, `blocked`, `needs_review`, `idle`,
`offline`, `error`. Capabilities match exact labels.

### `GET /agents/:id`

Returns `{ agent }` or 404 `{ error: "not found" }`. This reads the stored
agent row plus capabilities; unlike list discovery, it does not project
computed liveness onto status.

### `GET /agent-by-worktree?path=<absolute-path>`

Requires `path`; missing/empty is 400 `{ error: "path required" }`.
Returns `{ agent: <row-or-null> }` for an exact worktree-path match, choosing
the most recently seen row. It does not apply the discovery liveness filter,
so a returned row is not by itself proof of an active session.

### `POST /repos/register`

Body: `path: string`. Upserts a repository by its Git root (or supplied path
fallback), reads Git metadata, and returns `{ repo }`. Re-registering refreshes
remote/default-branch metadata. It does not itself register an agent or enroll
a worker.

### `GET /repos`

Returns `{ repos: [...] }`. Rows contain `id`, `name`, `path`, `remoteUrl`,
`defaultBranch`, and `metadata`.

## Presence, inbox, and hook routes

These routes use an agent ID in the path. Except where noted, they return 200
even when an update finds no matching agent.

### `POST /agents/:id/heartbeat`

Optional body `{ status }`; updates `lastSeenAt` and optionally status.
Returns `{ ok: boolean }`.

### `POST /agents/:id/status`

Body `{ status }`; sets status and refreshes presence. Returns `{ ok }`.
Use the documented status enum; the handler is not a complete state-machine
validator.

### `POST /agents/:id/sync`

Body options: `ack: boolean` (default true), `connection_pid: number`.
A connection PID also updates connection state; otherwise the route heartbeats.
Returns:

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

With `ack: true`, marks unread routed updates/messages read and advances the
sync cursor. Open conflict warnings remain open. With `ack: false`, leaves
those read markers alone but **still writes presence**. This is not the
read-only impact endpoint.

Update items contain `eventId`, `type`, `severity`, `priority`, `summary`,
`body`, `affectedFiles`, `affectedContracts`, `reason`, `requiredAction`,
`createdAt`. Inbox messages contain `id`, `threadId`, `from`, `subject`,
`body`, `priority`, `createdAt`. Conflicts use stored warning rows.

### `POST /agents/:id/peek`

Body options: `min_severity` (default `high`), `ack` (default true).
Returns `{ updates, messages }`: unread routed updates at/above the threshold
and up to five newest unread DMs. Refreshes presence and, by default,
acknowledges just the returned items.

### `POST /agents/:id/peek-messages`

Body option `ack` (default true). Returns `{ messages }`, up to five newest
unread direct messages. Always refreshes presence; by default marks those read.

### `POST /agents/:id/memory-checkpoint`

Body option `ack` (default true). Returns `shouldNudge`, `decisions`,
`handoffs`, `changedFiles`, and `signals`. Refreshes presence. When a nudge is
returned and acknowledgment is enabled, advances its nudge cursor so the same
batch is not repeatedly injected. It does not save a memory for the agent.

### `POST /agents/:id/next`

Worker next-work long-poll. Body options `timeout_ms` (default `45000`,
clamped to 1000–50000) and `connection_pid`; `timeoutMs` is an accepted timeout
alias. Returns `{ messages, updates, timedOut }`.

Includes up to 50 unread direct messages and unread high/blocking routed
updates. Lower-severity routed updates do not wake the worker.
It **does not acknowledge** returned work, but does refresh presence and can
record a connection PID. Calling it is therefore not fully read-only.
It does not itself execute a provider turn; the worker client does that next.

### `POST /agents/:id/ack`

Body `message_ids: string[]` (`messageIds` alias), default empty.
Returns `{ acked: number }`. Marks the supplied stored message IDs read.
This route is not scoped by an ownership authorization check on the path ID;
it is an internal single-user acknowledgment operation, not a multi-user
message permission boundary.

## Event publication and history

### `POST /publish`

`kind` is `event` by default or `message`.

For **events**, provide `type` and `summary`; optional fields:

- `producer_agent_id`, `severity` (default `info`), `body`.
- `repo_scope: string[]`, `service_scope: string[]`.
- `affected_files: string[]`, `affected_contracts: string[]`.
- `required_action: string`.
- Routing hints: `task_id`, `required_capabilities: string[]`,
  `recipient_ids: string[]`.
- `connection_pid`: refreshes the producer bridge connection when present.

The named multiword fields above generally accept camelCase aliases:
`producerAgentId`, `repoScope`, `serviceScope`, `affectedFiles`,
`affectedContracts`, `requiredAction`, `taskId`, `requiredCapabilities`,
`recipientIds`. `connection_pid` is read in that spelling on this route.

```sh
curl -X POST http://127.0.0.1:7735/api/v1/publish \
  -H 'Content-Type: application/json' \
  --data '{
    "kind": "event",
    "producer_agent_id": "agent_billing",
    "type": "api_contract_changed",
    "severity": "high",
    "summary": "Billing response review needed",
    "repo_scope": ["repo_billing"],
    "affected_files": ["api/billing.yaml"],
    "required_action": "Check checkout compatibility",
    "recipient_ids": ["agent_checkout"]
  }'
```

The IDs must come from your workspace. This is an explicit action that can
notify/wake recipients, not a sample to run against unrelated live sessions.

Returns `{ kind: "event", event_id, recipients }`; `recipients` is a count.
The route persists an event/deliveries and broadcasts a live signal. Severity
is `info`, `low`, `medium`, `high`, or `blocking`.
The full implemented event-name vocabulary is:

`agent_joined`, `agent_left`, `agent_status_changed`, `task_claimed`,
`task_blocked`, `task_handoff_requested`, `review_requested`,
`api_contract_changed`, `event_schema_changed`, `db_migration_added`,
`schema_changed`, `test_failure_reported`, `branch_ready`, `decision_recorded`,
`semantic_conflict_detected`, `merge_risk_detected`,
`deployment_risk_detected`, `files_changed`.

Names do not prove the stated event occurred; this handler does not perform
the contract comparison or tests described in a supplied summary.

For **messages**, use `kind: "message"`, `body`, and `recipient_agent_id`;
optional `producer_agent_id`, `recipient_group`, `subject`, `priority`.
The ID/group fields accept their camelCase aliases. Returns
`{ kind: "message", id }`. Here message priority is **`priority`**, not
event `severity`; prefer `/chat/send` when you need its thread result.

### `GET /events?limit=<number>`

Returns `{ events: [...] }`, newest first; default limit 50. Rows have `id`,
`type`, `producerAgentId`, `severity`, `summary`, `body`, `repoScope`,
`serviceScope`, `affectedFiles`, `affectedContracts`, `artifacts`,
`requiredAction`, `routingReasons`, `createdAt`.

Use a modest positive integer; this route does not add general pagination or
a documented upper-limit clamp.

## Chat and explicit handoffs

### `POST /chat/send`

Provide `agent_id`, `to`, and `body`; optional `thread_id`, `subject`,
`priority`, `recipient_group`, `connection_pid`.

Sender aliases: `agentId`, `sender_agent_id`, `senderAgentId`.
Recipient aliases: `recipient_agent_id`, `recipientAgentId`.
Other aliases: `threadId`, `recipientGroup`.

Returns `{ id, threadId }`; writes a DM and emits a live chat signal. Pair
threads are deterministic unless a thread is supplied; group-only sends get
a new thread. A group label is stored, not expanded into a documented
capability-broadcast mechanism here. Use explicit recipients for addressable
handoffs.

### `POST /chat/reply`

Provide `agent_id`, `thread_id`, `body`; optionally `subject`, `priority`,
`connection_pid`. `agentId` and `threadId` aliases are accepted.
Returns `{ ids, threadId, recipients }`. Recipients are all other addressable
participants found across the full thread, independent of the bounded history
window.

Handled failures:

- 400 `agent_id is required to reply to a conversation`.
- 400 `thread_id is required to reply to a conversation`.
- 404 `Unknown chat thread "<id>"`.
- 400 `This conversation has no other addressable participants to reply to`.

### `POST /chat/wait`

Provide `agent_id`; optionally `thread_id`, `timeout_ms`, `connection_pid`.
Aliases: `agentId`, `threadId`, `timeoutMs`. Default 25000 ms, clamped to
1000–50000. Returns `{ messages, timedOut }`; timeout is a normal 200 response.

This call heartbeats and **marks returned messages read**, including immediate
unread results. It is not an observation-only long-poll. Messages use the inbox
shape with `from`, not `senderAgentId`.

### `GET /chat/threads`

Optional `agentId` or `agent_id` query filters to that agent's conversations.
With neither, returns all workspace threads. Result `{ threads }` entries have
`threadId`, `participants`, `lastMessage`, `unread`, `messageCount`.
Counts span stored thread rows, not just the visible latest-message window.

### `GET /chat/threads/:threadId`

Returns `{ messages }`: latest 200 stored messages in chronological order.
Rows include `id`, `threadId`, `senderAgentId`, `recipientAgentId`,
`recipientGroup`, `subject`, `body`, `relatedEventId`, `priority`, `readAt`,
and `createdAt`. Unknown thread history returns an empty array.

Neither thread-list nor history reading marks messages read. These are local
workspace views, not per-user access-controlled conversations.

## Tasks

### `POST /tasks`

Body `action` defaults to `claim`. All actions use `agent_id` (`agentId` alias)
and can include `connection_pid` to refresh a bridge.

- **`claim`**: `task_id` to claim an existing record, or `title` to create
  one; optional `description`, `required_capabilities: string[]`,
  `repo_scope: string[]`. Returns `{ task }`, updates owner/current-task state,
  and emits `task_claimed`.
- **`update`**: requires `task_id`; optional `status`, `blockers: string[]`,
  `output_artifacts: object[]`. Each artifact has `type` and optional `ref`,
  `summary`, `data`. Omitted values preserve existing values.
- **`handoff`** and **`review`**: require `task_id`; optional
  `required_capabilities` (default `[]`) routes an explicit request event.
  They do not transfer ownership or automatically change status.

Aliases: `taskId`, `requiredCapabilities`, `repoScope`, `outputArtifacts`.

Statuses: `planned`, `claimed`, `in_progress`, `blocked`, `needs_review`,
`ready_to_merge`, `merged`, `abandoned`. Updating to blocked, needs-review,
or ready-to-merge can emit the corresponding evidence/request event.

All supported actions return `{ task }`. Task rows include `id`, `title`,
`description`, `ownerAgentId`, `requesterAgentId`, `status`,
`requiredCapabilities`, `repoScope`, `serviceScope`, `dependencies`, `blockers`,
`inputArtifacts`, `outputArtifacts`, `createdAt`, `updatedAt`.
Unknown action is explicit HTTP 400 `{ error: "unknown task action: <action>" }`.
Missing task/title errors from core are not mapped to a dedicated 404/400 here.

The current API does not enforce a full task-owner authorization or transition
policy. Treat the record as shared handoff state rather than an exclusive lock.

### `GET /tasks`

Returns `{ tasks }`: up to 100 most recently updated rows, then excludes
`merged` and `abandoned`. No route query filters are implemented; terminal rows
within the first 100 can reduce the returned open count.

## Decisions and owner provenance

### `POST /decisions`

`action` defaults to `record`.

For **record**, provide `title`; optional `description`, `scope: object`,
`created_by`, `supersedes`, and `repo_scope: string[]`.
Aliases: `createdBy`, `repoScope`.
Returns `{ decision }`, appends an active decision, marks a superseded prior
ID if supplied, and emits `decision_recorded`. `scope` stores relevance;
`repo_scope` supplies event routing context. They are not interchangeable.

Owner provenance is computed by comparing optional `owner_token` or the
`x-ripple-owner-token` header with the configured secret. A supplied
`ownerVerified` or `owner_verified` boolean is **not** a supported substitute.
Prefer `ripple authorize` so the protected-file secret never appears in
manually composed curl commands or agent context.

For **query**, supply `action: "query"` with optional `repo_id`, `file`,
`service_id`, `task_id`, `status`. Aliases: `repoId`, `serviceId`, `taskId`.
Returns `{ decisions }`, newest first, at most 50. There is no exposed HTTP
`limit` option for this query route. Multiple relevance values use substring
OR matching against serialized scope; status is applied separately.

Decision rows contain `id`, `title`, `description`, `scope`, `status`,
`createdBy`, `supersedes`, `relatedArtifacts`, **`ownerVerified`**, and
`createdAt`. Query does not default to active-only.

### `POST /decisions/:id/status`

Body `{ status }`: `active`, `superseded`, `rejected`, or `draft`.
Returns `{ decision }` or 404 `{ error: "not found" }`.
Changes status only, not owner provenance; making a decision active does not
make it an owner-verified directive.

## Memory

### `POST /memory`

Requires `action`: `remember`, `recall`, `list`, or `forget`.

- **`remember`**: nonblank `body`; optional `agent_id`, `kind` (`fact`,
  `episode`, `note`, default note), `title`, `repo_id`, `task_id`, `file`,
  `tags: string[]`, `pinned: boolean`, `supersedes`. Returns `{ memory }`.
- **`recall`**: optional `query`, `repo_id`, `task_id`, `kind`, `file`, `limit`.
  Returns `{ memories }` using the configured backend.
- **`list`**: same scope/limit options, ignores query, always uses the keyword
  backend. Returns `{ memories }`.
- **`forget`**: `id`; deletes that SQLite record, with best-effort vector
  cleanup. Returns `{ ok: boolean }`.

Scope aliases: `repoId`, `taskId`. Author alias on remember is `authorAgentId`;
`agent_id` is the documented author input. `connection_pid` refreshes a
connection when `agent_id` is also supplied. `agent_id` does not act as an
author filter on recall.

Memory results use camelCase `authorAgentId`, `repoId`, `taskId`, `createdAt`,
`updatedAt`; unset optional properties may be omitted. `pinned` is boolean.
Keyword recall defaults to 20 results, clamps to 1–100, ANDs scope filters,
and can return BM25 `score`; list orders pinned first, then newest.

Supersession expires the old record from normal recall. Remember always writes
SQLite; optional semantic indexing can send text to the configured embedder.
Do not assume exact keyword filter/score behavior in semantic mode. See
[configuration](configuration.md#keyword-semantic-and-hybrid-memory).

Unknown action is HTTP 400 `{ error: "unknown memory action: <action>" }`.
A blank remember body throws `memory 'body' is required` from core; this
handler does not give it a dedicated validation status.

## Conflicts, snapshots, announcements, workers

### `GET /conflicts`

Query: `status` (`open` default, `resolved`, `dismissed`), `repoId`, `agentId`.
Returns `{ conflicts }`. Rows contain `id`, `type`, `severity`, `summary`,
`fingerprint`, `agentIds`, `repoScope`, `serviceScope`, `evidence`,
`suggestedAction`, `status`, `createdAt`.

### `POST /conflicts/:id/resolve`

No body fields required. Returns `{ ok }`; changes status to resolved.
It does not edit source, run checks, or certify resolution.

### `POST /conflicts/:id/dismiss`

Optional `{ reason }`. Returns `{ ok }`; marks dismissed and suppresses the
warning fingerprint. This changes future warning behavior, not only the UI.

### `GET /dashboard`

The existing snapshot API name is retained even though `/workbench` is the
canonical browser path. Returns `agents`, `tasks`, `events`, `conflicts`,
`decisions`, `services`, and `contracts`.

It includes computed offline agents, open tasks, latest 50 events, open
conflicts, and up to 50 decisions. It does not include full chat or memory
inventory; use their routes. There is no `/api/v1/workbench` alias in this
snapshot.

### `POST /announce`

Body: `body` plus optional `from`, `subject`, `priority`.
Returns `{ ok: true, sent: <count> }`. Creates a message for every currently
active agent except the matching `from` ID. This is a real broadcast that can
wake workers, not a draft or preview. Sender text alone does not prove owner
authority.

### `GET /workers`

Returns `autoEnroll`, `maxConcurrent`, `workers`. Each worker item contains
`repoPath`, `agent`, `status`, `restarts`, optional `pid`, and optional
`lastExit: { code, at }`. Status is `pending`, `running`, `crashed`, or `stopped`.

```json
{"autoEnroll": true, "maxConcurrent": 8, "workers": []}
```

This reads pool/config state. The daemon itself can already have reconciled
enrollments on startup.

### `POST /workers/reconcile`

No body fields required. Rereads enrollments and configuration, prunes stale
entries, stops out-of-cap/removed workers, and starts selected workers.
Returns the same shape as `/workers`.
**This route can launch unattended provider execution** and make provider
configuration changes; it is not a health check.

Enrollment is configured through CLI/config, not a separate REST enroll route.
Defaults are automatic enrollment on, cap 8, and prune after 14 days. See
[worker configuration](configuration.md#worker-enrollment-and-execution).

## Choosing an integration boundary

- Use **`GET /impact`** for read-only declared reach and live ownership evidence.
- Use **service scan** only when you intend to persist declarations.
- Use **sync/peek/wait** knowing their acknowledgment and heartbeat effects.
- Use **publish/chat/task/decision/memory** as explicit state-changing actions.
- Use **worker reconciliation** only after reviewing provider permissions.

No acknowledgment, status transition, routed delivery count, or remembered
statement is proof that tests passed or an owner approved the change.
For connected coding sessions, compare the narrower
[MCP tool schemas](mcp-tools.md) and their transport limitations rather than
assuming every REST field is exposed as an MCP argument.
