# Connect an agent to Ripple

Agents add live ownership and an action path to the evidence you inspect in the
workbench. Ripple exposes eight MCP tools over stdio and Streamable HTTP. A client
that speaks MCP can register, sync, record work, and exchange messages; no specific
model is required for the impact graph.

## Inspect before installing

```sh
ripple install claude-code --print
ripple install codex --print
ripple install opencode --print
ripple doctor
```

Dry runs show the intended changes without writing configuration. Installing an
adapter is a separate action from scanning a service graph or opening Impact lab.
Provider command flags and result shapes depend on the installed CLI version.

## Choose the integration

| Client | Ripple setup | Session instructions | Lifecycle hooks |
|---|---|---|---|
| Claude Code | `ripple install claude-code` | `CLAUDE.md` import | SessionStart, PreToolUse, Stop |
| Codex | `ripple install codex` | `AGENTS.md` | Not installed by Ripple |
| opencode | `ripple install opencode` | `AGENTS.md` | Not installed by Ripple |
| Another MCP client | Register `ripple mcp` or `/mcp` | Client-managed | Client-managed |

For Claude Code, register the server as well:

```sh
claude mcp add --scope user ripple -- ripple mcp
```

Codex configuration uses `[mcp_servers.ripple]` under `~/.codex/config.toml`;
opencode uses `mcp.ripple` in its configuration. Generated instructions explain
Ripple's register → inspect → handoff workflow without claiming hook behavior on
clients where hooks are not installed.

## First session

1. Register the actual repository, worktree, branch, and capabilities.
2. Read the join packet and scoped memories before editing.
3. Sync for current signals. Use Impact lab to inspect declared downstream reach.
4. Publish concrete intent when another agent needs to act; use a thread for a question.
5. Record a decision or save a scoped episode before handing work off.

Only owner-verified decisions are verified owner directives. Messages and memories
cannot grant that authority.

## Check a provider deliberately

`ripple doctor` inspects installation. `ripple doctor --agent codex --run` starts a
real provider turn and may need credentials or incur usage; it is not a passive
health check. The same applies to the other provider IDs.

See [Claude hooks](/workflows/claude-hooks) for injection behavior and
[worker sessions](/workflows/worker-sessions) before enabling unattended turns.
