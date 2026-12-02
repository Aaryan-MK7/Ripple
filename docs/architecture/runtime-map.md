# How Ripple is arranged

Ripple runs one user-level Bun process with a local SQLite database. The browser,
CLI, MCP bridge, and hooks share that runtime rather than keeping separate copies
of task or session state.

## Source boundaries

- `workbench/` contains the six operator views, typed browser model, and coalesced
  refresh client. Vite emits one embedded HTML file with no external asset server.
- `src/impact/` owns graph parsing, reverse dependency indexes, contract identities,
  contract diff formats, and read-only impact results.
- `src/repo/` observes Git worktrees. `src/conflicts/` detects overlap;
  `src/routing/` chooses recipients for recorded events.
- `src/core/` owns sessions, tasks, messages, decisions, and durable memory records.
- `src/http/`, `src/mcp/`, and `src/cli/` expose those capabilities locally.
- `src/storage/` owns SQLite access and the embedded migration runner.
- `extensions/semantic-memory/` is optional Node-based vector recall.
- `labs/scenarios/` contains executable simulations and opt-in experiments.

## Inspecting is not emitting

`GET /api/v1/impact` reads the graph and live ownership. It never invokes event
routing, persists warnings, marks an agent live, or starts a worker.

Stateful signals follow a different path: sensing or `publish` records an event,
recipient selection creates deliveries, and the event bus wakes SSE listeners.
The browser treats SSE as a refresh signal and coalesces requests. A visible-tab
backup refresh reconciles presence even when no new event arrives.

## Local interfaces

- `/workbench`: self-contained operator UI. Existing `/dashboard` bookmarks work.
- `/api/v1`: REST access, including impact and the existing snapshot endpoint.
- `/events`: server-sent readiness, workspace signals, and named chat notifications.
- `/mcp`: Streamable HTTP MCP; `ripple mcp` provides a stdio bridge.
- `/health`: runtime identity and version.

The default bind is `127.0.0.1:7735`; the default state directory is `~/.ripple/`.
Embedded SQL migrations give source and compiled startup the same schema.

Read [change impact](/architecture/change-impact) for traversal details and
[local trust](/architecture/local-trust) for what the loopback boundary does not protect.
