# Bring evidence into Claude Code at the right moment

MCP gives a Claude Code session Ripple tools. Lifecycle hooks address a different
problem: the session may not remember to inspect current signals before editing
or leave a useful handoff before stopping. Ripple installs three hooks for those
boundaries. They are context delivery and checkpoint mechanisms, not a sandbox
or a general-purpose edit gate.

## Prerequisites and scope

Use a working source CLI, Claude Code, and a repository/worktree you are willing
to register. Follow [connect an agent](connect-agents.md) first, especially the
shared environment and **worker auto-enrollment** section.

For an interactive-only evaluation, run this **before restarting Claude Code
with the new SessionStart hook**:

```sh
ripple worker auto off
ripple workers
```

Check for existing enrolled repositories as well. Auto off prevents future
automatic enrollment; it is not a blanket stop for already enabled workers.

Choose project scope for a limited trial. Global hooks apply to future sessions
across repositories, making the registration boundary substantially broader.

## 1. Inspect the proposed writes

From the target worktree:

```sh
ripple install claude-code --with-mcp --print
```

The dry run lists the project files it would write:

- `.claude/settings.json`: SessionStart, PreToolUse, and Stop command entries.
- `.claude/ripple-instructions.md`: the session's evidence and handoff workflow.
- `CLAUDE.md`: an import of that instructions file, unless already present.
- `.mcp.json`: the Ripple stdio server when `--with-mcp` is requested.

Review and back up customized settings before continuing. The installer
preserves other settings but assigns the three lifecycle hook keys listed above;
do not assume it merges every existing hook entry within those keys. Malformed
JSON is not a safe input to an installer—fix it before proceeding.

The generated commands prefer an available `ripple` executable, otherwise the
source runtime invocation. Keep that path available after installation, and
verify that it points to the checkout you intend to run.

## 2. Install only the chosen scope

For project hooks and file-based MCP:

```sh
ripple install claude-code --with-mcp
```

Alternatively, omit `--with-mcp` and use the `claude mcp add ...` command printed
by the installer. If `ripple` is deliberately linked and on the client `PATH`,
the project registration form is:

```sh
claude mcp add ripple -- ripple mcp
```

Do not install duplicate server entries just to be safe. Choose the client's
native registration or project `.mcp.json`, then inspect the resulting setup.

For user scope, first preview `ripple install claude-code --global --print`.
That targets `~/.claude/settings.json`, `~/.claude/ripple-instructions.md`, and
`~/.claude/CLAUDE.md`. MCP registration is still separate; `--with-mcp` writes
a project file only in project scope. The printed global registration command
uses Claude's user scope.

`ripple setup --print` previews a broader machine setup. Running setup without
the dry-run flag can register the repository and install a login-service file
in addition to global hooks. It is not required for this project-scoped journey.

## 3. Restart and check each boundary

Restart Claude Code with the intended `RIPPLE_HOME` and `RIPPLE_PORT` environment.
Changing variables only in another terminal does not reconfigure a running
desktop client.

### SessionStart: identify the worktree and recall context

The hook reads the client's working directory and registers a session using that
path. This can start the daemon on first use, persist repository/session records,
and trigger worker enrollment if auto-enrollment is enabled. Its context asks the
agent to enrich registration with capabilities and the current task.

The hook also attempts repository-scoped memory recall. It reports the number
of available memories, a short example, and a resume excerpt from an episode
when one is available. It does not inject every stored memory or guarantee that
the client follows the reminder.

Check **Agents & work** or `ripple agents`. A later register call from the same
worktree should enrich/reconcile the row rather than create a second owner.

### PreToolUse: surface unread items before supported edits

The configured matcher is `Edit|Write|MultiEdit`. Before those tool calls, the
hook finds the registered agent for the working directory and requests unread
updates at high severity or above, plus unread direct messages.

This request refreshes presence and **acknowledges the surfaced items**. The
acknowledgment prevents repeated injection before every edit. A later sync may
therefore omit an update that was already shown by the hook. Direct messages are
not restricted to high severity, and the message peek is capped.

The hook's output is additional context, not a rejection of the edit. It exits
successfully on failures and does not cover every command or every way a client
can change a file. In particular, do not treat this matcher as an enforcement
layer around shell edits.

### Stop: answer pending messages or leave a checkpoint

At the end of a turn, the Stop hook first checks unread direct messages. If
present, it acknowledges those messages and returns a continuation nudge so the
session can reply on the appropriate thread.

If no messages are waiting, it checks for memory-worthy work without a saved
checkpoint: a recorded decision, a task handoff, or enough sensed file changes.
It can ask for a scoped episode describing the stopping point. The checkpoint
cursor and the client's `stop_hook_active` guard prevent the same condition from
continually blocking a stop.

A Stop nudge is not evidence that a reply or memory was actually written. Verify
the thread or record. It also cannot wake a client that has already parked;
unattended provider execution belongs to [worker sessions](worker-sessions.md).

## A controlled handoff check

With auto-enrollment off and an interactive session open:

1. Confirm the session appears in the roster with the correct worktree.
2. In Conversations, send it a short question tied to a real review.
3. Let the session take its next supported edit or reach its turn-end boundary.
4. Verify that it received the question and replied in the same thread.
5. Ask it to save a scoped episode and inspect it with
   `ripple memory list --repo REPO_ID`, substituting its returned repository ID.

Do not send synthetic “owner approved” instructions. Message delivery and owner
authorization are separate evidence channels.

## Diagnose silence without expanding permissions

- **No roster entry:** ensure the client restarted, the hook command resolves,
  and its working directory is a real accessible Git worktree.
- **Roster exists but no warning before an edit:** the item may be below high
  severity, already acknowledged, or the action may not match the supported
  edit tools. Inspect the signal/thread and current conflicts rather than
  expecting every warning to repeat.
- **Hook reminder exists but tools are missing:** check MCP registration
  independently. Hook configuration alone does not install the MCP server.
- **No saved memory:** the nudge is conditional and best-effort; explicitly
  call `memory` when a handoff is important.
- **No reply after the client stopped:** keep the work interactive or separately
  review automation. Installing more hooks does not create a background loop.

To back out, review your configuration diff and remove only Ripple's hook
entries, import, and server registration, preserving unrelated configuration.
There is no general adapter-uninstall command in this preview. Removing hooks
does not erase existing SQLite records or disable a worker that was already
enrolled; inspect both separately.
