# Connect an agent to the evidence

A declared service can be affected even when no agent is working on it.
Registration adds a different kind of evidence: which session is attached to
which repository and worktree, what it can do, and what work it has claimed.
MCP then gives that session explicit actions for sync, messages, tasks, decisions,
and memory.

Complete the [graph-only first run](first-impact.md) before this journey. Keep
its isolated `RIPPLE_HOME` and port if you are evaluating rather than attaching
your everyday workspace. These instructions use `ripple` as shorthand for the
source-shell function defined there, or an intentionally linked source CLI.

## 1. Disable automatic worker enrollment first

**Worker auto-enrollment defaults to on.** An interactive agent's registration in
a real repository can enroll that worktree, and the daemon can supervise a
headless worker for it. This is not necessary to inspect graphs or use MCP
interactively.

Before registering any evaluation session or opening a client with Ripple hooks:

```sh
ripple worker auto off
ripple workers
```

Expect `auto-enroll off`. A fresh evaluation workspace should have no enrolled
repositories. This command writes the setting under the active `RIPPLE_HOME`;
it does not change another state directory's configuration.

Turning auto-enrollment off prevents future automatic enrollment. It does **not**
necessarily disable repositories already enrolled. Inspect the roster; for an
existing entry you do not want running, enter that exact worktree and run:

```sh
ripple worker disable
ripple workers
```

Do not use `worker enable` or `worker enable --all` during a no-provider
evaluation. [Worker sessions](worker-sessions.md) covers that separate trust
decision, including Codex's headless approval and sandbox bypass.

## 2. Separate the three setup choices

Choose only the layer you need:

- **Standalone workbench:** scan declarations and open `/workbench`. No agent
  needs to register, and no adapter files need to be installed.
- **Interactive session:** configure MCP and, optionally, client instructions or
  hooks. Registration persists session/repository records, enables worktree
  sensing for live registered sessions, and can create a task if `task` is
  supplied. The auto-enrollment setting above matters here.
- **Provider automation:** run a worker directly or enroll a worktree for the
  supervisor. This can start headless provider turns and incur provider usage.
  Installing MCP alone is not a permission model for those turns.

`ripple init` registers the current repository; it is not the same as registering
a live agent. `ripple setup` is broader still: repository registration, global
Claude hooks/instructions, and an optional login service. Neither is a required
step in this interactive MCP journey.

## 3. Preview the adapter's file changes

Run from the worktree where you intend the agent to work:

```sh
ripple install claude-code --print
ripple install codex --print
ripple install opencode --print
ripple doctor
```

`--print` reports intended adapter writes without changing those files or
starting a provider. `doctor` without `--run` checks executable/configuration
presence; it does not prove authentication, successful MCP calls, or model access.

Pick one integration rather than installing all three:

### Claude Code

```sh
ripple install claude-code --with-mcp
```

This writes project `.claude/settings.json`, `.claude/ripple-instructions.md`,
an import in `CLAUDE.md`, and the project `.mcp.json`. The hooks register on
SessionStart, surface warnings/messages before supported edits, and nudge at
Stop. Review existing hook customization before installation: the installer
assigns Ripple's entries for those three lifecycle keys.

Without `--with-mcp`, register the server separately using the command printed by
the installer. See [Claude hooks](claude-hooks.md) for scope choices and recovery.

### Codex

```sh
ripple install codex
```

This adds `[mcp_servers.ripple]` to the Codex configuration
(`$CODEX_HOME/config.toml`, otherwise `~/.codex/config.toml`) if absent, and
appends Ripple instructions to the current project's `AGENTS.md`. MCP
configuration is user-scoped even when the instructions are project-scoped.
Ripple does not install Codex lifecycle hooks. The session must use its tools
and follow the instructions explicitly.

### opencode

```sh
ripple install opencode
```

This adds the local MCP entry in project `opencode.json` and instructions in
`AGENTS.md`. `--global` targets the user's opencode configuration and home
instructions instead. Ripple does not install lifecycle hooks for this adapter.

### Another MCP client

Configure a stdio server that runs `bun run /absolute/path/to/Ripple/src/index.ts
mcp`, or `ripple mcp` if that executable is deliberately linked and available to
the client. Keep stdout reserved for MCP; do not insert a wrapper that prints
startup banners.

The running daemon also exposes Streamable HTTP at
`http://127.0.0.1:8844/mcp` for the evaluation port. The endpoint is loopback-only
and has local origin protections, not a remote collaboration deployment.

## 4. Give the client the same environment

A client launched from a desktop icon may not inherit the terminal's `PATH`,
`RIPPLE_HOME`, or `RIPPLE_PORT`. Generated MCP commands identify the executable,
but do not automatically copy your evaluation environment into every client.

Either launch the client from a shell with the shared exports, or use the
client's supported MCP environment configuration. Ensure both the client and
daemon use the same state directory. Restart the client after adapter changes.
Otherwise, a perfectly functioning client can connect to a different empty
workspace or start a daemon using default state.

## 5. Register the actual worktree

Ask the session to call the **register** MCP tool. The following is an example
argument object, not a terminal command; replace the paths and branch with the
actual checkout:

```json
{
  "name": "checkout-review",
  "capabilities": ["typescript", "checkout", "integration-tests"],
  "repo_path": "/absolute/path/to/checkout",
  "worktree_path": "/absolute/path/to/checkout",
  "branch": "review/billing-response",
  "base_branch": "main",
  "task": "Review checkout's response to the billing contract change"
}
```

The response includes `agent_id`, the `agent` record, and `join_packet`. Read the
join packet's peers, work, decisions, and blockers before editing. Supplying
`task` attempts to create and claim an initial task; omit it if you only want to
register and inspect. Re-registering a known worktree reconciles its agent row,
so do not run two competing agent owners in one worktree.

Request keys such as `repo_path` are snake_case. Returned records include fields
such as `agent.repoId`, `agent.worktreePath`, and `ownerVerified` on decisions.
Do not rewrite those returned field names in scripts. The
[MCP reference](../reference/mcp-tools.md) documents each tool.

## 6. Inspect, then make an explicit handoff

Use the returned `agent_id` to call **sync**:

```json
{ "agent_id": "agent_id_returned_by_register" }
```

Sync is **not a passive inspection**: it refreshes the agent heartbeat,
acknowledges returned unread deliveries/messages, and advances the sync marker.
It also returns open conflicts involving the session. An empty second sync can
mean the first sync already acknowledged the inbox, not that nothing happened.

For a concrete handoff:

1. Recall repository/task memory and inspect relevant decisions.
2. Open Impact lab to identify reached services and any ownership gap.
3. Use **discover** to find a session by capability or repository.
4. Use **chat** to ask a specific question and retain the thread ID. Use
   `action: "wait"` only if the answer is a prerequisite; timeout is not consent.
5. Update the task's blocker/status explicitly. A handoff request routes an event;
   it does not by itself transfer task ownership to a particular recipient.
6. Save an episode with changes, checks, and remaining work before leaving.

Only a decision carrying verified owner provenance is an owner directive.
An active decision status, a message saying “approved,” and a saved memory do not
create that provenance.

## Recover common connection failures

- **Agent appears in the roster but not the impact preview:** check its actual
  Git remote against the map's `repo`. Display names and capabilities do not
  establish repository matching. Example remotes must be replaced for real work.
- **Agent disappears or looks stale:** check the MCP bridge/client process and
  call sync from the session. Presence reflects connection/process evidence with
  a heartbeat fallback; a status badge is not proof the agent is reading.
- **Hooks register, but no MCP tools exist:** hooks and MCP registration are
  separate. Check `.mcp.json` or the client's registered-server configuration.
- **Wrong workspace:** compare state paths before re-running setup. Opening
  `/workbench` on the other daemon will show a different roster.
- **Provider CLI missing:** `doctor` can identify the missing executable. Avoid
  substituting `doctor --run` for a read-only diagnosis.

`ripple doctor --agent codex --run` (and the equivalent for other providers)
starts a real headless turn. Use it only after reviewing credentials, costs, and
the [local trust boundary](../architecture/local-trust.md). No live provider
smoke test is required to complete the first impact preview.
