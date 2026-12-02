# Bring Ripple context into Claude Code

The Claude Code adapter can surface Ripple context at three session boundaries.
MCP supplies the tools; hooks decide when the session is reminded to use them.

## Project-scoped setup

```sh
ripple install claude-code --print
ripple install claude-code
claude mcp add ripple -- ripple mcp
```

Restart the client after setup. `--with-mcp` writes a project `.mcp.json` when a
file-based registration is preferable. `--global` writes under `~/.claude` instead
of the current project. `ripple setup --print` previews the broader machine setup,
which can also include a login service; review it before running without `--print`.

## What each hook does

- **SessionStart** registers the worktree session and supplies available repository
  context, including scoped memories. The agent can enrich capabilities with `register`.
- **PreToolUse** surfaces unread high-priority warnings and direct messages before
  supported edit tools. It does not block every unsafe edit or sandbox the agent.
- **Stop** can ask the agent to handle unread direct messages or save missing
  progress. Loop guards prevent repeated stop handling from becoming an endless cycle.

A hook cannot make a fully parked client take a new turn. Use an explicitly
enabled [worker session](/workflows/worker-sessions) if unattended replies are required.

## Files written

The installer writes hook settings and `ripple-instructions.md` under the chosen
`.claude` directory, and imports those instructions from `CLAUDE.md`. The generated
text covers Ripple's evidence, handoff, and owner-provenance boundaries. Re-running
the installer does not append duplicate imports.

The local HTTP MCP endpoint is `http://127.0.0.1:7735/mcp`. Other MCP clients use
their own registration and lifecycle behavior; see [connect agents](/workflows/connect-agents).
