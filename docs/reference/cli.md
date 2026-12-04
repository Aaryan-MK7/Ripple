# Ripple CLI commands

Run `ripple --help` for the current executable's command list. During source
work, `bun run src/index.ts <command>` exposes the same interface. Commands that
need the runtime can start it; help, version, and print-only inspection do not
need to create a workspace session.

## Start and inspect

| Command | Effect |
|---|---|
| `ripple daemon` | Start the foreground local runtime at the configured loopback port. |
| `ripple status` | Inspect the lock, health, memory mode, and service installation. |
| `ripple stop` | Ask the current local runtime to stop. |
| `ripple workbench` | Open the browser workbench. |
| `ripple workbench --print` | Print its URL without starting a runtime or browser. |
| `ripple watch [--once]` | Follow the terminal view, or print one snapshot. |

Existing `dashboard` commands and `/dashboard` bookmarks remain aliases; the
canonical operator entry point is `/workbench`.

## Map reach and review work

| Command | Effect |
|---|---|
| `ripple service scan [path]` | Scan a service graph; default path is `./services.yaml`. |
| `ripple services` | List registered services and contracts. |
| `ripple agents` | Show live sessions and capabilities. |
| `ripple events` | Read recent workspace signals. |
| `ripple conflicts` | Inspect open warnings; a terminal can offer a picker. |
| `ripple conflicts resolve <id>` | Mark the selected warning resolved. |
| `ripple conflicts dismiss <id>` | Dismiss and suppress the warning fingerprint. |
| `ripple eval` | Run the deterministic detection precision/recall/noise gate. |

Impact preview is available through the workbench and `GET /api/v1/impact`; there
is no separate CLI impact subcommand in this snapshot.

## Connect tools deliberately

`ripple install <claude-code|codex|opencode> --print` previews adapter changes.
Remove `--print` to install. Claude supports `--global` and `--with-mcp`.
`ripple doctor` inspects setup; adding `--run` performs a live provider turn.

`ripple setup --print` previews machine-wide setup, including hooks and optional
login service registration. `ripple init` registers the current repository.
`ripple service install` and `ripple service uninstall` manage the login service.

## Provenance, memory, and workers

- `ripple owner init`: create a protected secret without displaying it.
- `ripple authorize "<title>" [-m "<detail>"] [--repo <id>|--all]`: record a verified
  owner decision; current-repository scope is the default.
- `ripple memory setup`, `recall "<query>"`, `list [--repo <id>] [--task <id>]`:
  configure or inspect recall.
- `ripple worker --agent <id> --print`: inspect a headless invocation.
- `ripple worker enable`, `disable`, `auto <on|off>`, and `ripple workers`:
  manage and inspect enrollment.

Read [worker sessions](/workflows/worker-sessions) before running a provider and
[local trust](/architecture/local-trust) before widening its permissions.

## Integration entry points

`mcp`, `hook`, `session-start`, and `stop-check` are usually started by clients or
hooks rather than typed manually. They share the same local state under
`~/.ripple/`. `RIPPLE_HOME` and `RIPPLE_PORT` provide isolated overrides.
