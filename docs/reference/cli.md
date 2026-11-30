# CLI Reference

All commands talk to the user-level daemon over its local REST API and auto-start it if needed.

## Daemon

| Command | Description |
|---|---|
| `ripple daemon` | Run the coordination daemon in the foreground (`127.0.0.1:7735`). |
| `ripple status` | Show daemon status and health. |
| `ripple stop` | Stop the running daemon. |

## Setup

| Command | Description |
|---|---|
| `ripple setup` | One-time machine setup: global Claude Code hooks + login service + register this repo. Flags: `--no-service`, `--print`. |
| `ripple install claude-code` | Install Claude Code hooks + agent instructions. Flags: `--global` (user scope `~/.claude`, applies to all repos), `--with-mcp` (write a project `.mcp.json`), `--print` (dry run). |
| `ripple init` | (Optional) register the current repo. Agents auto-register via the SessionStart hook and the `register` tool, so this is rarely needed. |

## Project

| Command | Description |
|---|---|
| `ripple agents` | List active agents (status, branch, capabilities). |
| `ripple events` | Show recent coordination events. |
| `ripple conflicts` | List open conflict warnings. |
| `ripple conflicts resolve <id>` | Mark a conflict resolved. |
| `ripple conflicts dismiss <id>` | Dismiss a conflict and suppress its re-raise. |

## Services & contracts

| Command | Description |
|---|---|
| `ripple service scan [path]` | Load a `services.yaml` into the service graph (defaults to `./services.yaml`). |
| `ripple services` | List registered services and contracts. |

## Dashboard & evaluation

| Command | Description |
|---|---|
| `ripple dashboard` | Open the live web dashboard in your browser. |
| `ripple eval` | Run the deterministic conflict-detection eval (prints precision/recall/noise). |

## Integration entrypoints

Usually invoked by tools, not humans:

| Command | Description |
|---|---|
| `ripple mcp` | Run the stdio MCP server (spawned by Claude Code / Cursor / Codex). |
| `ripple hook` | `PreToolUse` hook entrypoint (reads JSON on stdin). |
| `ripple session-start` | `SessionStart` hook entrypoint — auto-registers the agent for the current worktree. |

> During development, prefix with `bun run src/index.ts` (e.g. `bun run src/index.ts agents`). A compiled binary (`bun run build`) exposes them directly as `ripple <command>`.

State lives under `~/.ripple/` — override with the `RIPPLE_HOME` environment variable.
