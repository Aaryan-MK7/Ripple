# CLI reference

Ripple's CLI connects to the same local runtime as the change-impact workbench.
This reference describes `0.1.0-dev.0`, an unpublished development preview, not
an npm release or a production-ready service.

## Invocation and startup behavior

From a source checkout with dependencies installed:

```sh
bun run src/index.ts --help
bun run src/index.ts --version
bun run src/index.ts service scan "$PWD/services.yaml"
```

The rest of this page uses `ripple` as shorthand for that source invocation
or an executable linked from your checkout. There is no npm-install prerequisite.
Use Bun `>=1.2.0`; running the TypeScript entry point with Node is not supported.

Commands making daemon API requests automatically start a detached daemon when
no healthy instance is available. This includes apparently observational commands
such as `services`, `agents`, `events`, `workers`, and memory listing. Startup
reconciles **existing worker enrollments**, so “lists records” does not mean
“cannot start optional background execution.”

The client uses `$RIPPLE_HOME/daemon.lock` to find the live runtime. When spawning,
it prefers `ripple` on `PATH`, otherwise the current Bun/source invocation.
If you have several checkouts, confirm which executable is on `PATH` before
assuming an auto-start uses the source you just edited.

These do not auto-start a daemon:

- Help and version.
- `status` and `stop`.
- `workbench --print`.
- `setup --print`, `install ... --print`, and `worker ... --print`.
- `doctor` without `--run`.
- `owner init` (it writes local owner state).
- `memory setup` (it can stop an existing daemon).
- `service install`/`uninstall` (they write/remove service units).
- `eval` (it creates a temporary evaluation database instead).

`mcp` waits on stdio; its proxied tool calls can start the daemon. Hook entry
points have integration-specific behavior and should not be treated as generic
inspection commands.

## Help and version

```sh
ripple --help
ripple -h
ripple help
ripple --version
ripple -v
ripple version
```

Running without a command also displays help. This snapshot prints
`0.1.0-dev.0` for version.
Options are parsed per command rather than through a uniform option parser.
Do not assume every subcommand has its own `--help`, that unknown flags are
rejected, or that GNU-style `--flag=value` is accepted. Use the separated forms
shown here.

## Daemon and workbench

### `daemon`

```sh
RIPPLE_HOME=/tmp/ripple-review RIPPLE_PORT=8844 ripple daemon
```

Starts the foreground runtime on `127.0.0.1`, port `7735` by default.
It opens/migrates state, starts sensing/presence handling, and reconciles
enrolled workers. Keep it in a dedicated terminal when you want to control
its lifetime explicitly. `Ctrl-C` stops this foreground runtime.

Use a fresh state directory for examples rather than connecting a demo to
your everyday workspace. Do not launch several independent homes on the same
port.

### `status`

Inspects the current home's live lock, attempts a health request, and reports
PID, URL, version, uptime, resolved memory choice, and whether a login service
unit exists. It does not launch the daemon. When none is running it prints:

```text
ripple: daemon not running
```

Service “installed” means the service file exists, not that the service manager
has loaded it. The displayed memory choice is resolved by the CLI process;
after changing environment/configuration, it can differ from the choice an
already-running daemon loaded at startup.

### `stop`

Sends `SIGTERM` to the PID in the current home's live lock and waits up to
five seconds for it to disappear. No running daemon is a successful no-op.
Failure to stop in that window returns exit code 1.

Stopping a daemon also stops its supervised pool, but does not erase enrollments
or disable a login service. Future client use or a service manager may start it
again. It does not stop unrelated manually launched foreground workers.

### `workbench [--print]`

```sh
ripple workbench
ripple workbench --print
```

Without `--print`, ensures the daemon is running and invokes the operating
system browser opener for `/workbench`. With `--print`, only prints the URL;
it does not start a daemon or a browser. With no live lock the printed default
is `http://127.0.0.1:7735/workbench`, respecting `RIPPLE_PORT`.

`dashboard` is a compatibility CLI alias; `/dashboard` remains a browser alias.
Use `workbench` and `/workbench` in new instructions.

### `watch [--once]`

`watch` opens the full-screen terminal monitor of agents, conflicts, signals,
and chat. `--once` prints a snapshot and exits. `monitor` is an alias.
These use the runtime rather than creating a separate workspace. See
[terminal watch](../workflows/terminal-watch.md) for navigation and terminal
requirements.

## Service-map and evidence commands

### `service scan [path]`

```sh
ripple service scan
ripple service scan "$PWD/maps/services.yaml"
ripple services
```

The default path is the caller's absolute `./services.yaml`. An explicit
relative path is sent as supplied and resolved by the daemon process, whose
working directory may differ from yours. Prefer an absolute path.

Reads and parses the YAML on the daemon's machine and upserts service and
file-contract records. It is a write, not a dry-run validation command. A
successful result has this format:

```text
ripple: loaded 5 services, 4 contracts from /work/maps/services.yaml
```

The numbers describe the scanned file. Event-name declarations do not count as
file contracts. Removing declarations does not remove older persisted rows.
See the complete [service-map reference](service-map.md), especially additive
scan behavior.

### `services`

Lists persisted service names, then contract type/name/path/service ID. An empty
database prints a suggestion to run `service scan`. This does not provide a
graph visualization or impact traversal by itself.

There is **no `impact` CLI subcommand** in this preview. Use the workbench or
the [read-only impact API](http-api.md#service-map-and-impact):

```sh
curl --get --data-urlencode 'service=billing' \
  http://127.0.0.1:7735/api/v1/impact
```

`curl` does not start a daemon. Use the URL reported by `status` if your port
differs.

### `agents`

Lists registered agents, including computed offline sessions, with status,
name, branch, capabilities, and ID. The command requests
`includeOffline=true`; despite “active agents” shorthand in help, it is not
limited to live sessions.

### `events`

Prints the latest 30 workspace events with timestamp, severity, type, and
summary. There is no CLI `--limit` option for this command; use the HTTP API
for a different count.

### `conflicts [resolve|dismiss <id>]`

```sh
ripple conflicts
ripple conflicts resolve conflict_example
ripple conflicts dismiss conflict_example
```

Without a subcommand, reads open conflict warnings. A TTY can offer selection
and resolve/dismiss actions, so opening the interactive command can lead to
writes if you choose one. Noninteractive output is a plain list with IDs and
suggested actions.

`resolve` changes the record to resolved. `dismiss` also suppresses its
fingerprint so the same warning is not recreated in the ordinary detection
path. Neither command edits source or demonstrates that a conflict was fixed.
An unknown ID returns failure rather than creating a record. The HTTP dismiss
route additionally accepts a reason; this CLI has no reason flag.

### `eval`

Runs deterministic conflict-detection fixtures in a throwaway database and
prints per-scenario true positives, false positives, false negatives, and the
aggregate precision/recall/noise gate. It exits nonzero when the detection gate
fails. It does not start live providers or establish production readiness.

## Setup and provider adapters

### `setup [--no-service] [--print]`

`setup` is a machine-setup convenience, **not** the graph-only first run. Without
`--print`, it starts the daemon, registers the current repository, installs
global Claude hooks/instructions, and writes a login service unit unless
`--no-service` is present. It prints the separate MCP registration command.

```sh
ripple setup --print
ripple setup --no-service --print
```

These are dry runs; omit `--print` only when you intend those changes.
`--no-service` skips the service unit, not the global hook installation.
Writing a service unit is separate from loading it: follow the printed
platform-specific command if that is what you intend.

### `install <claude|codex|opencode> [options]`

```sh
ripple install claude --print
ripple install claude --with-mcp --print
ripple install codex --print
ripple install opencode --global --print
```

`claude-code` is an accepted legacy alias for `claude`. With no provider, a TTY
offers a picker; noninteractive use requires the provider argument.

Shared options:

- `--print`: report intended file changes without writing them or starting a
  provider.
- `--global`: request user-level instruction/configuration placement.
- `--with-mcp`: for Claude project installs, also write `.mcp.json`.
  It has no extra effect on adapters that already configure MCP.

Actual files and scope:

- **Claude:** project `.claude/settings.json`, `.claude/ripple-instructions.md`,
  and an import in `CLAUDE.md`; global mode uses `~/.claude/`. Project
  `--with-mcp` writes `.mcp.json`. Otherwise register MCP separately using the
  command printed by the installer.
- **Codex:** MCP entry in `$CODEX_HOME/config.toml` or
  `~/.codex/config.toml` even for a project install; project `AGENTS.md`, or
  `~/AGENTS.md` for `--global`.
- **opencode:** project `opencode.json`, or
  `~/.config/opencode/opencode.json` for `--global`; project `AGENTS.md`, or
  `~/AGENTS.md` for global instructions.

Review existing hook configuration first. Claude installation replaces the
`PreToolUse`, `SessionStart`, and `Stop` hook arrays it manages; it is not an
append-only merge of those hook definitions. Existing instruction imports are
detected to avoid appending duplicates. Codex/opencode skip adding an MCP entry
when their expected Ripple key is already present rather than upgrading it.

Claude lifecycle hooks can register sessions and answer/nudge at turn
boundaries. Codex/opencode installs in this preview are MCP plus instructions,
not equivalent lifecycle-hook installations.

### `doctor [--agent <id>] [--run]`

Without `--run`, inspects provider executable availability and expected MCP
configuration entries. This is a local setup inspection, not proof that a
provider can authenticate or invoke tools.

`--run` **requires** `--agent`; it starts the daemon and runs one real headless
provider turn asking it to call `discover`. It can use credentials, incur
provider costs, and uses the adapter's headless permissions. In particular,
the Codex invocation bypasses approvals and its sandbox. Do not put `--run`
into a no-provider verification sequence.

### `init`

Registers or refreshes the current repository through `/repos/register`.
It reads Git metadata and writes a repository record, but does not itself
register an agent. Agent `register` can do repository registration automatically.

### `service install` and `service uninstall`

These manage a user login service unit for the daemon:

- macOS: `~/Library/LaunchAgents/dev.ripple.daemon.plist`.
- Linux path: `~/.config/systemd/user/ripple.service`.

Installation writes a unit and prints how to load it. Uninstallation removes
the file and prints how to stop a previously loaded service; it does not
execute that stop command for you. No `--print` option is implemented for
these two subcommands. Use `setup --print` to preview the setup intent instead.
Do not assume service installation is supported on every operating system.

## Owner-verified decisions

### `owner init`

Creates the optional owner secret in the current `RIPPLE_HOME` if none exists,
with file mode `0600`, and prints its location but never the secret. A configured
`RIPPLE_OWNER_TOKEN` takes precedence. Follow the command's restart guidance
before recording verified decisions.

### `authorize "<title>" [-m "<description>"] [--repo <id>|--all]`

```sh
ripple owner init
ripple authorize "Keep the billing v1 response during rollout" \
  -m "Remove it only after checkout acceptance checks pass."
```

By default, this registers/resolves the current repository and scopes the
decision to it. `--repo <id>` scopes another registered repository; `--all`
records a global decision without repository scope. `--global` is also
accepted as an alias for the global choice.

The command submits the configured secret without printing it and succeeds
only if the returned decision has `ownerVerified: true`. If verification fails,
check the daemon and CLI state directory and secret source. Do not substitute
`created_by: "owner"` or changing a decision's status for verification.

## Shared memory

### `memory setup`

On a TTY, chooses `keyword`, `semantic`, or `hybrid`, and an embedder for the
last two, persists the selection, and stops a running daemon to apply it on
next use. In noninteractive use it prints the current resolved choice and
configuration path without changing the selection.

Keyword is the zero-configuration default. Optional semantic modes need the
extension's dependencies, Node, and a configured embedder. See
[configuration](configuration.md#keyword-semantic-and-hybrid-memory).

### `memory recall "<query>" [--repo <id>] [--task <id>] [--limit <n>]`

### `memory list [--repo <id>] [--task <id>] [--limit <n>]`

```sh
ripple memory recall "billing response" --repo repo_example --limit 5
ripple memory list --task task_example --limit 10
```

Use IDs returned by registration/task APIs, not local paths or service names.
These commands start the daemon if needed and display matching durable
memories. `list` uses the keyword store even when semantic recall is configured.
There is no CLI `remember` or `forget` subcommand; use MCP or HTTP for those
explicit writes. An empty list is not evidence that no work occurred.

## Workers and enrollment

Read [worker sessions](../workflows/worker-sessions.md) before using these.
They are optional execution controls, not required to inspect impact.

### `worker [options]`

```sh
ripple worker --agent claude --print
ripple worker --agent codex --print
```

`--print` shows the constructed invocation and spawns nothing. Without it,
`worker` registers the current worktree as a worker and runs a foreground
inbox loop. Incoming DMs or high/blocking routed updates can trigger real
headless provider turns.

Accepted options:

- `--agent <claude|codex|opencode>`: provider. A TTY offers a picker when
  omitted; noninteractive/default print behavior uses Claude.
- `--name <name>`: session name; default is the worktree directory basename.
- `--model <model>`: model forwarded to the provider.
- `--permission-mode <mode>`: passed by the Claude adapter; default `dontAsk`.
- `--allowed-tools <tools>`: passed by Claude; default `mcp__ripple`.
- `--mcp-config <json>`: inline MCP configuration for Claude. Otherwise it
  prefers the live daemon's HTTP endpoint when available.
- `--poll-ms <milliseconds>`: next-work long-poll timeout, default `45000`;
  the server clamps to 1000–50000 ms. This is not a tight poll interval.
- `--once`: process at most one loop iteration/turn, not a dry run.
- `--print`: show invocation without registering or executing.

Codex ignores the Claude-specific tool/permission overrides and always uses
`--dangerously-bypass-approvals-and-sandbox` in this adapter. It is not sandboxed
by Ripple. opencode's tool policy comes from its installed configuration.
Only Claude currently supports saved-session resume through this worker path.

### `worker enable [--agent <id>] [--model <model>] [--all]`

Enrolls the current worktree, or every registered repository path with `--all`,
and requests immediate reconciliation. This can start supervised workers.
The stored `--model` is not currently forwarded by the supervised pool spawn;
use manual `worker --model` when an exact model is required.

### `worker disable`

Unenrolls the current worktree and reconciles. It is not a global disable and
does not stop an independently launched foreground worker.

### `worker auto <on|off>`

Controls new automatic enrollment. The default is **on**. Use the exact
`off` argument to disable it; the current parser treats other arguments as on.
It does not clear existing enrollments.

### `workers`

Displays auto-enrollment, cap, and each enrolled worktree's provider, live
status, PID when available, and restart count. Defaults are `autoEnroll=true`,
`maxConcurrent=8`, `pruneDays=14`. The latter two are persisted configuration
fields, not CLI flags. States include `pending`, `running`, `crashed`, and
`stopped`; pending does not mean a turn is executing.

Pool administration starts the daemon before editing configuration. If an
existing home already contains enrollments, startup can reconcile them before
a disable command takes effect. For no-execution evaluation, use fresh state
prepared before startup, not a cleanup command after startup.

## Integration entry points

- **`mcp`**: stdio MCP server; keep stdout reserved for protocol traffic.
- **`hook`**: Claude PreToolUse JSON-stdin entry point for warnings/messages.
- **`session-start`**: Claude SessionStart entry point; can register an agent,
  recall context, and thereby trigger automatic enrollment.
- **`stop-check`**: Claude Stop entry point; can acknowledge messages/checkpoint
  nudges and ask the session to continue before idling.

These are installed into client configuration rather than invoked without
their expected input. See [Claude hooks](../workflows/claude-hooks.md) and
[MCP tools](mcp-tools.md) for the corresponding integration contracts.

## Useful graph-only sequence

Use one shell, an existing valid `services.yaml`, and an unused port:

```sh
export RIPPLE_HOME="$(mktemp -d "${TMPDIR:-/tmp}/ripple-cli.XXXXXX")"
export RIPPLE_PORT=8844
export RIPPLE_MEMORY=keyword
bun run src/index.ts service scan "$PWD/services.yaml"
bun run src/index.ts services
bun run src/index.ts workbench --print
curl --get --data-urlencode 'service=billing' \
  "http://127.0.0.1:$RIPPLE_PORT/api/v1/impact"
bun run src/index.ts stop
```

This writes the scanned map into isolated state, starts/stops its runtime,
and performs a read-only impact request. It does not register an agent,
install hooks, enroll a worktree, or run a provider. Keep its state directory
if you want to inspect it later; it is not an instruction to delete any
existing workspace.

## Exit codes and failure diagnosis

Successful commands normally return 0; usage failures, failed scans, missing
tasks/conflicts, provider failures, and uncaught errors normally return 1.
Not every listing checks HTTP status before formatting output: some failures
can appear as an empty list. For integration, inspect HTTP status and error
payloads directly instead of scraping human-oriented CLI output.

- **Daemon startup timeout:** inspect the selected port, live lock, executable
  on `PATH`, and state permissions.
- **Map path not found:** use an absolute path; a detached daemon can have
  another working directory.
- **Printed URL does not connect:** `--print` does not start a daemon.
- **Install succeeded but tools are absent:** restart the client and verify
  its actual MCP configuration; Claude's default install prints a separate
  registration step.
- **Unexpected execution:** inspect enrollments and hooks, not only the command
  most recently typed. Startup and registration have their own side effects.
