# Configuration reference

Ripple's default runtime is a single-user, loopback change-impact workbench.
Configuration chooses its state directory, port, memory backend, and optional
worker behavior. It is not a remote-hosting or multi-user access configuration.
This reference describes the unpublished `0.1.0-dev.0` development preview.

## Resolution and lifecycle

For memory settings that have both forms, precedence is:

1. A recognized environment value.
2. The corresponding value in `$RIPPLE_HOME/config.json`.
3. The built-in default.

`RIPPLE_HOME` defaults to `~/.ripple`. Most runtime constants are resolved when
the process starts. Changing an environment variable in a shell does not
reconfigure an existing daemon, and a CLI connecting to an already-running
daemon does not forward its environment to that daemon. Stop and restart the
intended instance to apply startup changes.

Worker settings are reread during reconciliation. Memory setup persists its
choice and sends a running daemon `SIGTERM`; the next client call starts it
again. This is not a seamless in-place backend switch.

Invalid memory mode/embedder strings are ignored in favor of the next recognized
source. Invalid or unreadable JSON is treated as an empty configuration. The
persisted file is not comprehensively schema-validated, so use the documented
types and positive numeric values rather than relying on coercion.

## State files

Under the selected state directory:

- **`ripple.db`**: SQLite workspace records and keyword memory index; SQLite
  may also create companion WAL/shared-memory files.
- **`daemon.lock`**: runtime PID, host, port, version, and startup time. Clients
  use the live lock to discover the actual address.
- **`daemon.log`**: a configured path constant, not a file the current
  foreground/detached daemon automatically writes. Foreground output goes to
  its terminal; auto-started detached output is ignored.
- **`config.json`**: persisted memory choices and worker enrollments.
- **`owner.token`**: optional owner-verification secret, created with mode
  `0600` by `ripple owner init`. Never print or place it in agent context.
- **`workers/<agent-id>.json`**: resumable provider-session metadata where the
  adapter supports resume.
- **`workers/<agent-id>.log`**: worker turn diagnostics, including excerpts of
  output and failures.
- **`sidecar.lock`**: optional semantic-memory sidecar PID and port.

The optional vector extension keeps its own index under this directory; SQLite
memory records remain the source of truth. Treat the whole directory as local
workspace data: messages, paths, contract evidence, memories, and logs may contain
project-sensitive text.

Login service units are an exception to isolation by `RIPPLE_HOME`. The current
installer writes user-level service files in the operating system's conventional
locations and does not serialize arbitrary `RIPPLE_*` environment values into
them. On macOS its stdout/stderr paths are `~/.ripple/daemon.out.log` and
`~/.ripple/daemon.err.log`. Do not run `setup` or `service install` as part of a
throwaway graph-only example.

## Environment variables

### Runtime and scanning

- **`RIPPLE_HOME`**: state directory; default `~/.ripple`. Use an absolute path
  to avoid process-working-directory ambiguity.
- **`RIPPLE_PORT`**: listening port; default `7735`. Parsed as a number at
  startup. Choose an unused port; the host is fixed to `127.0.0.1`.
- **`RIPPLE_SCAN`**: `block` (default), `warn`, or `off`. Other values resolve
  to `block`.
- **`RIPPLE_MEMORY_CHECKPOINT_MIN_FILES`**: default `3`. Minimum changed-file
  count that alone can trigger a Stop-hook memory-checkpoint nudge. Recorded
  decisions and handoff/review/ready events can trigger a nudge independently.
- **`RIPPLE_OWNER_TOKEN`**: optional secret override; a nonblank trimmed value
  takes precedence over `owner.token`. Do not put a literal secret in a shell
  command, documentation, or config file. Prefer the protected-file flow.

The scanner checks outbound summary/subject/body text on REST publish, chat
send/reply, and announcement routes. In `block`, high-severity findings return
HTTP 400; other findings warn. `warn` reports findings without blocking; `off`
skips this guard. This is not a complete data-loss prevention boundary:
decisions and memories do not use that REST guard, and direct HTTP-MCP core
calls do not pass through it. Never store credentials in any of these channels.

### Memory and embedding

- **`RIPPLE_MEMORY`**: `keyword` (default), `semantic`, or `hybrid`; overrides
  `memory.mode`.
- **`RIPPLE_EMBEDDER`**: `openai` or `ollama`; overrides `memory.embedder`.
  With neither configured, the resolved embedder is `none`.
- **`RIPPLE_EMBEDDER_MODEL`**: overrides `memory.embedderModel`. The extension
  defaults to `text-embedding-3-small` for OpenAI or `nomic-embed-text` for Ollama.
- **`RIPPLE_OLLAMA_URL`**: overrides `memory.ollamaUrl`; default
  `http://127.0.0.1:11434`.
- **`OPENAI_API_KEY`**: required in the daemon's environment if choosing the
  OpenAI embedder. It is not stored by the memory configuration picker.

The extension also reads `RIPPLE_MEMORY_PORT` when launched directly; the daemon
supervisor sets it to `0` to request an ephemeral loopback port. This is distinct
from the workbench's `RIPPLE_PORT`. `RIPPLE_LLM_MODEL` affects the extension's
required Ollama LLM configuration object, defaulting to `llama3.2`; writes use
`infer: false`, not LLM fact extraction.

`CODEX_HOME`, when set, changes the Codex adapter's config directory from
`~/.codex`. This belongs to provider configuration, not Ripple's state directory.
Other provider authentication and tool permissions remain provider concerns.

## Persisted `config.json`

This example deliberately disables new automatic enrollment and contains no
enrolled worktrees:

```json
{
  "memory": {
    "mode": "keyword"
  },
  "workers": {
    "autoEnroll": false,
    "maxConcurrent": 8,
    "pruneDays": 14,
    "enrolled": []
  }
}
```

Supported memory fields:

- `mode`: `keyword`, `semantic`, or `hybrid`.
- `embedder`: `openai` or `ollama`.
- `embedderModel`: string model override.
- `ollamaUrl`: string URL override.

Supported worker fields:

- `autoEnroll`: boolean, **default `true`**.
- `maxConcurrent`: number, **default `8`**, the supervised worker-process cap.
- `pruneDays`: number, **default `14`**, maximum age since an enrolled
  worktree's `lastSeenAt`.
- `enrolled`: array, default `[]`, of objects with required `repoPath` and
  optional `agent`, `model`, and `lastSeenAt`.

An enrollment looks like this:

```json
{
  "repoPath": "/work/checkout",
  "agent": "claude",
  "lastSeenAt": "2026-12-04T10:00:00.000Z"
}
```

`repoPath` should identify an existing worktree. Enrollment helpers canonicalize
it using the real filesystem path, including resolving symlinks when possible.
`lastSeenAt` is an ISO timestamp. Missing or invalid timestamps count as stale
and can be pruned immediately.

The implementation stores `model` on an enrollment but the current pool spawn
path passes only the provider ID, not that model. For a model-specific turn,
use the manual worker's `--model` option; do not assume `worker enable --model`
currently controls a supervised pool worker's invocation.

The config writer merges the top level and nested `memory`/`workers` objects.
An explicitly supplied `workers.enrolled` array replaces the whole array. Avoid
editing it concurrently with commands that perform enrollment read/modify/write.
There are no implemented `RIPPLE_WORKER_*` environment overrides for these
persisted pool settings.

## Keyword, semantic, and hybrid memory

**Keyword** requires no model, provider credential, Node sidecar, or vector
service. It stores records and an FTS5 index in Ripple's SQLite database.
Recall tokenizes the query into quoted OR terms, ranks matches with BM25,
boosts pinned records, and applies supplied scope filters. A query without
searchable terms becomes a scoped list.

**Semantic** uses an optional Node extension in
`extensions/semantic-memory`. It requires that extension's dependencies,
Node `>=22.12.0`, a configured embedder, and either a running Ollama service
with its embedding model available or an OpenAI credential. The root dependency
install alone does not install this optional extension.

**Hybrid** combines keyword and semantic ranks using reciprocal-rank fusion,
then boosts pinned records. It is not an LLM summary of the workspace.

Every remember operation still writes authoritative SQLite state first.
Semantic indexing is best-effort; an unavailable sidecar causes recall to fall
back to keyword. A healthy semantic search with no matches can return an empty
array rather than retrying as keyword. Switching from keyword does not
automatically backfill all old records into the vector index.

Plain `list` always uses the keyword backend. Exact `kind`/`file` scope filtering
is implemented there; the current semantic path forwards only its supported
vector scope and does not reapply every keyword filter. For exact filtered
inventory, use `list` instead of treating semantic recall as a complete listing.
See [memory workflows](../workflows/session-memory.md) for setup and handoffs.

## Worker enrollment and execution

Starting the daemon reconciles existing enrollments. With `autoEnroll: true`,
an interactive agent registering a repository/worktree in a live daemon enrolls
that worktree and triggers reconciliation. Worker registrations use
`role: "worker"` internally to avoid enrolling themselves again. Merely scanning
a service map does not register an agent.

The pool selects the most recently seen worktrees up to its cap. Others remain
pending. Reconciliation prunes stale enrollments and runs at startup, after
enrollment administration/registration, and on an hourly sweep. Workers keep a
process waiting for direct messages or high/blocking routed evidence; actionable
items can launch paid, unattended provider turns.

Important controls:

```sh
ripple worker auto off
ripple worker disable
ripple workers
```

These are state-changing commands and can start the daemon before changing
configuration. On an existing state directory, startup may reconcile already
enrolled worktrees first. If the goal is evaluation without execution, prepare
a fresh state directory with `workers.autoEnroll` false and an empty enrollment
list **before** starting its daemon.

Turning auto-enrollment off does not remove existing enrollments. `worker
disable` removes the current worktree, not every worktree. A manually started
`ripple worker` is a separate foreground process; stopping the daemon's pool is
not a substitute for stopping that foreground process.

Provider behavior is not uniform:

- Claude defaults to `--permission-mode dontAsk --allowedTools mcp__ripple`;
  manual `--permission-mode`/`--allowed-tools` can change that.
- Codex uses `--dangerously-bypass-approvals-and-sandbox`. This bypasses both
  approvals **and the sandbox**; it is not a Ripple-tools-only permission mode.
- opencode uses its installed configuration and version-dependent tool policy.

The pool may also install missing config-file MCP entries for non-inline
providers. Read [worker sessions](../workflows/worker-sessions.md) and
[local trust](../architecture/local-trust.md) before enabling this path.

## Fixed runtime intervals

These are implementation constants, not additional config-file fields:

- Repository sensing interval: **5 seconds**.
- Presence sweep interval: **60 seconds**.
- Heartbeat fallback liveness window: **15 minutes**.
- Maximum session age since last seen, including PID-backed sessions:
  **24 hours**.
- Worker pool stale-enrollment sweep: **1 hour**.
- Chat wait: **25 seconds** by default; worker next-work wait: **45 seconds**.
  Both clamp waits to **1–50 seconds**.

A live persistent stdio bridge PID is the primary presence signal. Clients
without a connection PID use the heartbeat fallback. These windows describe
current session handling, not an uptime or delivery guarantee.

## Isolated graph-only configuration

Use one shell and an unused port:

```sh
export RIPPLE_HOME="$(mktemp -d "${TMPDIR:-/tmp}/ripple-preview.XXXXXX")"
export RIPPLE_PORT=8844
export RIPPLE_MEMORY=keyword
bun run src/index.ts service scan "$PWD/services.yaml"
bun run src/index.ts workbench --print
curl "http://127.0.0.1:$RIPPLE_PORT/health"
bun run src/index.ts stop
```

A fresh directory has no enrollments, and this sequence registers no agents.
`workbench --print` only prints a URL; the preceding scan is what starts the
daemon. Do not add `setup`, agent registration, provider smoke tests, or workers
to a graph-only first run.

## Configuration troubleshooting

- **Port change has no effect:** a live daemon lock points clients to the
  existing address. Restart the intended state directory's daemon.
- **CLI and browser show different records:** compare `RIPPLE_HOME` and the
  live lock's URL in the shells that launched them.
- **Memory remains keyword:** inspect mode precedence, Node availability,
  extension dependencies, embedder configuration, and daemon logs. Choosing an
  embedder alone does not change `memory.mode`.
- **Setting vanished after login:** service units do not inherit the launching
  terminal's entire environment. Persist supported choices in `config.json`;
  manage provider credentials outside source/config examples.
- **Workers remain after `auto off`:** that stops new automatic enrollment,
  not existing enrolled worktrees.
- **Workers use the default model:** the current supervised pool does not pass
  persisted enrollment models to its spawn command.
- **Owner decision is unverified:** the CLI and daemon must resolve the same
  secret source and state directory. Status changes in the workbench cannot
  create owner provenance.
