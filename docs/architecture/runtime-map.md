# How Ripple is arranged

Ripple uses one user-level Bun daemon as the shared local runtime. The workbench,
CLI, MCP clients, and lifecycle hooks read and act on the same SQLite-backed
records. A service map provides declared relationships; registered worktrees add
observed activity; explicit actions create messages, tasks, and decisions.

There is no hosted coordination service required for the graph-first workflow.
Optional provider workers and semantic-memory processes are additional execution
paths, not prerequisites for inspecting impact.

![The browser, CLI, and MCP clients connect to a loopback Ripple runtime backed by SQLite; graph and Git evidence feed it, while provider workers and semantic memory are separate optional paths.](../public/images/runtime-map.svg)

## The shared state boundary

The default runtime listens at `http://127.0.0.1:7735`. Durable state is under
`~/.ripple/`, or the directory selected by `RIPPLE_HOME`. This is user-level state
across projects, not a separate database automatically created in every repo.

The storage layer opens `ripple.db` using Bun's SQLite integration and Drizzle.
It enables write-ahead logging, foreign keys, and a busy timeout. WAL permits
readers alongside a writer; it does not turn SQLite into a distributed database
or eliminate contention under every workload.

Persistent records include:

- Repositories, registered agents, capabilities, and sensed worktree state.
- Services and file-backed contracts from scans.
- Tasks, decisions, events, deliveries, messages, and acknowledgment markers.
- Conflict warnings, dismissal suppressions, and memory records with a keyword
  search index.

The database is the durable source of these records. In-memory caches speed up
graph access, sensing comparisons, and subscriptions. They are not a second
replicated authority. Cache rebuilding can expose additive-scan history, so
changing a YAML file alone is not the same as replacing persisted graph state.

`src/storage/migrate.ts` imports the SQL migrations as text. Source execution
and compiled startup therefore use the same embedded migration sequence rather
than depending on the caller's current directory. Startup can change the
database schema; an HTTP read-only preview is not a promise that daemon startup
is itself filesystem-read-only.

## Four ways into the runtime

### Browser workbench

`/workbench` serves the operator interface. Vite builds its Svelte UI into one
HTML file with JavaScript and CSS inlined, which the runtime embeds. A separate
frontend development server is not required for ordinary use. `/dashboard`
remains a compatibility alias for the same page.

The six views are projections and actions over shared records:

- **Workspace pulse:** current totals and entry points.
- **Impact lab:** declared downstream reach and matching live sessions.
- **Attention:** open warnings, blocked/review work, and decisions.
- **Agents & work:** the roster, capabilities, tasks, and messaging entry points.
- **Signal log:** recent recorded events.
- **Conversations:** workspace threads, replies, direct messages, and announcements.

The snapshot is bounded, not an exhaustive historical export: for example, it
loads the latest fifty events and decisions and a bounded open-task query.
An empty filtered view or zero attention count should be read in that context.

### CLI

`src/cli/` supplies source-run and compiled commands. Many commands call the REST
client, which ensures a daemon is available and can auto-start it. That is useful
for normal operation but matters during diagnosis: a command that lists data may
start the runtime and its configured background processes.

`status` checks the local lock and health without that auto-start path.
`workbench --print` prints a URL without opening the browser or ensuring the
daemon. A `curl` GET against an already running endpoint similarly does not
launch a daemon. See the [CLI reference](../reference/cli.md) for individual
command behavior.

### MCP

`/mcp` exposes Streamable HTTP MCP. `ripple mcp` is a stdio bridge that proxies
to the local runtime. Both register the same eight tool schemas: `register`,
`sync`, `publish`, `task`, `decision`, `discover`, `chat`, and `memory`.

The transport backends differ: the HTTP MCP backend calls core functions
in-process, while the stdio bridge uses REST. Shared tool schemas do not mean
every REST-only field or route-level guard is available identically through
both paths. Request fields such as `agent_id` are often snake_case while nested
returned records use names such as `ownerVerified` and `repoId`.

Registration creates or resumes a durable session and returns a join packet.
If `task` was provided, it can also claim an initial task. `sync` refreshes
presence and acknowledges inbox items; it is not a passive status read.

### Lifecycle hooks

The Claude integration can invoke session-start, pre-tool, and stop hooks to
register presence, inject updates, acknowledge messages, and prompt for a
memory checkpoint. These hooks reduce dependence on an agent remembering to
check Ripple. They are not a sandbox, an operating-system policy boundary, or
the equivalent of lifecycle support in every provider adapter.

## Two evidence paths, deliberately separate

### Read-only impact

`GET /api/v1/impact` loads the service graph, traverses consumer relationships,
and attaches live registrations through normalized repository remotes. It
returns selection reasons and counts.

It does not emit an event, create deliveries, alter presence, write a conflict,
send a message, or start a worker. Opening and refreshing a preview remains
inspection even if the graph has a wide reach. See
[change-impact traversal](change-impact.md).

### Sensing and explicit writes

The daemon periodically senses live registered worktrees. It stores changed-file
sets, detects relevant overlaps, and checks declared contract changes against
Git baselines. Explicit tool actions can also record typed events, task changes,
or decisions.

When `src/core/events.ts` emits an event, the routing engine chooses recipients
using supplied context: explicit IDs, task ownership, same-repository sessions,
requested capabilities, or declared contract consumers. It deduplicates
recipient IDs and excludes the producer. The selected reason is retained in
the event/delivery evidence.

The event and its deliveries are stored before the in-process bus notifies
listeners. Direct messages use a separate message channel and table. A bus
notification is a prompt for a client to refresh or consume its inbox, not a
durable substitute for the stored row.

Task handoff and review actions are requests on this write path. They do not
automatically select and assign a new owner, execute tests, or merge code.

## How the browser stays current

The runtime exposes `/events` as server-sent events. It sends readiness and
heartbeat notifications, typed workspace events as ordinary messages, and direct
message notifications on a named `chat` channel.

The browser uses those notifications as refresh signals:

1. A refresh fetches the current snapshot or thread list.
2. Bursts are coalesced so one refresh runs at a time, with a trailing refresh
   when needed.
3. Selecting a service or thread makes a separate bounded request. Superseded
   requests can be aborted rather than rendering a result for an old selection.
4. A thirty-second backup refresh runs while the tab is visible; returning to
   the tab also triggers reconciliation.

Presence can expire without an event, which is why SSE alone is insufficient.
On a failed snapshot refresh, the UI can keep the last successful data visible
with an error. “Live channel connected” describes the transport, not the
completeness or freshness of every record.

## Background work and optional processes

Daemon boot applies migrations, binds HTTP, writes a lock, starts presence and
Git-sensing loops, and starts the worker-pool supervisor. The supervisor
reconciles already enrolled repositories immediately.

**Automatic worker enrollment defaults to on.** An interactive agent registration
inside the daemon can enroll its worktree and trigger reconciliation. The
defaults are a concurrency cap of eight and pruning after fourteen days without
a refreshed enrollment timestamp. Worker self-registration skips auto-enrollment.
The pool can restart workers and persists enrollment across daemon restarts.

A supervised worker waits for direct messages or sufficiently high-priority
updates, then invokes the selected provider's headless CLI. A message therefore
can lead to model execution and provider costs when workers are running. No
provider is needed for read-only graph use, but registration in reused state
must not be described as a guaranteed no-execution action.

Keyword memory runs in the main SQLite-backed runtime. Semantic and hybrid
memory can start an additional Node extension and use an OpenAI or Ollama
embedder. Memory records remain in Ripple's SQLite store, with keyword fallback
when the extension is unavailable.

Read [local trust](local-trust.md) before connecting agents, retaining enrolled
repositories, or choosing an embedder. In particular, the Codex headless adapter
bypasses provider approvals and its sandbox.

## Source guide for contributors

The boundaries are small enough to follow one question through the implementation:

- `src/impact/graph.ts`, `contracts.ts`, and `impact.ts`: declarations,
  persistence/cache, traversal, and preview matching.
- `src/impact/diff/` and `src/impact/detect.ts`: supported contract comparisons
  and the separate stateful detection path.
- `src/core/registry.ts`, `presence.ts`, and `repos.ts`: identity, liveness, and
  repository registration.
- `src/core/`: tasks, decisions, memory, chat, inboxes, and event persistence.
- `src/repo/`, `src/conflicts/`, and `src/routing/`: observed Git state, warnings,
  and recipient selection.
- `src/http/`, `src/mcp/`, and `src/cli/`: local interfaces and their
  transport-specific behavior.
- `src/storage/`: database connection, schema, and migrations.
- `src/daemon/worker-pool.ts`, `src/cli/worker.ts`, and `src/agents/`: enrollment,
  supervision, worker turns, and provider-specific arguments.
- `workbench/src/`: browser model, refresh client, and operator views.
- `extensions/semantic-memory/`: optional Node-based recall integration.

This is a local development preview, not an authenticated remote workspace.
Architecture boundaries make behavior inspectable; they are not a claim of
production readiness or complete isolation between same-user processes.
