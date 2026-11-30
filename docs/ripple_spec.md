# Ripple architecture

## Product boundary

Ripple is a local-first change-impact workbench. Its primary question is:
**if this service changes, which declared consumers, test owners, and live agents
are affected, and why?** A preview is an explanation, not an approval or notification.

## Data flow

1. A service scan parses declared providers, consumers, test ownership, and contracts.
2. A cached service graph indexes reverse dependencies and repository remotes.
3. The impact API performs cycle-safe breadth-first traversal from one known provider.
4. Test-owner edges are added for the provider and all affected consumers.
5. Registered repository remotes are matched to actually live agent sessions.
6. The dashboard renders the results and evidence. It does not emit coordination
   events, mutate status, create deliveries, or wake workers for a preview.

The graph is declared, not inferred from arbitrary code or database schemas.

## Surfaces

- `GET /api/v1/impact?service=<name>`: read-only impact preview. Missing service:
  `400`; unknown service or unavailable graph: `404`.
- `GET /api/v1/dashboard`: current agents, tasks, recent events, open conflicts,
  decisions, services, and contracts.
- `/events`: SSE notifications; the dashboard coalesces snapshot refreshes.
- `/mcp`: Streamable HTTP tools; the CLI also supports a stdio bridge.
- `/dashboard`: one self-contained Svelte build embedded in the local daemon.

Impact results contain a provider, classified consumers with selection reasons and
live-agent ownership, and summary counts. Agent totals are deduplicated by agent ID.
No numerical risk/readiness score is inferred from these counts.

## Runtime and storage

Bun serves the Hono API. Drizzle accesses local SQLite in WAL mode. Durable
coordination records include repositories, agents, capabilities, tasks, events,
deliveries, messages, decisions, service contracts, and memories. Embedded SQL
migrations make development and compiled startup use the same schema.

The state directory defaults to `~/.ripple/`; the database is `ripple.db`, and the
HTTP bind defaults to `127.0.0.1:7735`. `RIPPLE_HOME` and `RIPPLE_PORT` allow isolated
sessions. There is no automatic migration of another application's state.

## Coordination is separate from inspection

The existing sensing loop observes worktree changes and detects file/package or
contract conflicts. Its explicit event path performs routing and delivery. This
write path is deliberately not called by impact previews. Worker enrollment,
agent CLI execution, and installation of hooks remain separate operations.

## Performance properties

Reverse dependencies, test ownership, and normalized remotes are indexed once per
graph. Traversal uses a queue cursor rather than repeated array shifts. Capability
sets are loaded in bounded batches rather than one SQL query for every agent.
These structural improvements are tested; they are not a universal latency guarantee.

## Local trust model

The HTTP surface accepts loopback hosts and rejects cross-origin browser access.
This mitigates browser-origin and DNS-rebinding access to a developer's local API;
it is not authentication against local processes. Owner directives use a local
secret kept in a protected file or environment variable. Initialization does not
print the secret. Outbound message subjects, bodies, and operator announcements
pass the configured sensitive-content scanner, whose findings do not echo denied text.

The FSL-1.1-MIT terms and inherited copyright notices remain in `LICENSE`.
