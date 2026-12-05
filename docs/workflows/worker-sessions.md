# Run a worker only when unattended turns are intended

A worker waits for actionable Ripple inbox items, then starts a headless provider
turn. This is useful when a declared consumer needs to answer a handoff while its
interactive client is not taking turns. It is not required for the change-impact
workbench, graph scanning, memory inspection, or interactive MCP use.

This is an automation guide, not another first-run prerequisite. Read
[local trust](../architecture/local-trust.md) before choosing a provider.

## Know the defaults before registering agents

In this development preview, worker settings default to:

- `autoEnroll: true`: interactive registration in a repository can enroll its
  worktree for the daemon's supervisor.
- `maxConcurrent: 8`: the supervisor can run up to eight enrolled worker
  processes. This is not a token, request, or spending limit.
- `pruneDays: 14`: enrolled repositories not refreshed within the retention
  window are removed during reconciliation.

For an evaluation that must not start providers, use fresh `RIPPLE_HOME` state
and turn auto-enrollment off **before** registration or hook-enabled sessions:

```sh
ripple worker auto off
ripple workers
```

Auto off does not necessarily disable existing enrollment. From each unwanted
enrolled worktree, run `ripple worker disable`, then inspect the roster again.
Starting a daemon against existing state can reconcile previously enrolled
workers before you issue a new command; fresh state is the clearest boundary for
a no-worker evaluation.

## 1. Review prerequisites and the actual invocation

You need a dedicated Git worktree, the chosen provider CLI and credentials, a
working Ripple runtime/MCP configuration, and an environment where the provider
is allowed to operate unattended. Keep the source CLI and daemon on the intended
`RIPPLE_HOME` and port. Do not put a worker and an interactive agent in the same
worktree: registration reconciles by worktree, so they are not independent owners.

Inspect without starting a provider:

```sh
ripple worker --agent claude --print
ripple worker --agent codex --print
ripple worker --agent opencode --print
```

The output includes the worktree, label, and generated provider command. Explicit
`--agent` also avoids interactive pickers in scripts.

### Provider boundaries are different

**Claude Code** uses `--permission-mode dontAsk` and `--allowedTools mcp__ripple`
by default. It supports inline MCP configuration and resumed turns; once the
daemon URL is known, Ripple can pass its warm HTTP MCP endpoint. Review any
`--allowed-tools`, `--permission-mode`, or `--mcp-config` override as a change
to that execution boundary.

**Codex** runs `codex exec ... --json
--dangerously-bypass-approvals-and-sandbox`. The adapter bypasses both approvals
and the Codex sandbox. It is **not equivalent** to Claude's Ripple-tool allowlist.
Use a separately controlled execution environment if you choose this adapter.
Ripple's Claude-specific flags do not constrain this Codex invocation. Codex
reads MCP from its installed configuration and uses fresh worker turns here.

**opencode** runs its CLI with JSON output, reads installed MCP configuration,
and uses fresh turns. Exact provider permissions and result behavior depend on
the installed CLI version; inspect those independently rather than assuming
Claude's controls apply.

`ripple doctor` is a passive installation/configuration check.
`ripple doctor --agent PROVIDER --run` starts a real provider turn and can incur
usage; it is not a harmless connectivity probe.

## 2. Choose foreground or supervised operation

### Foreground: an explicit process you own

After reviewing the provider boundary, enter its dedicated worktree and run:

```sh
ripple worker --agent claude --name checkout-handoff
```

This starts the worker loop in the foreground, registers a worker-role agent,
and waits for inbox work. The worker's own registration does not auto-enroll
itself. No provider turn is needed until actionable work arrives, but a queued
message can trigger a turn immediately.

Ctrl-C stops this foreground worker. It does not remove another supervisor's
enrollment for the same path. Do not enable a supervised worker for the same
worktree while this process is running.

### Supervised: persistent enrollment

If you want the daemon to keep a worker process for the worktree:

```sh
ripple worker enable --agent claude
ripple workers
```

This writes enrollment to the active state directory's `config.json` and asks
the daemon to reconcile immediately. It can spawn a worker now, not merely at
the next login. The supervisor restarts exited workers with backoff and
reconciles on startup and its periodic sweep.

The roster reports `running`, `pending`, `crashed`, or `stopped` state, plus
process/restart information where available. Repositories beyond the concurrency
cap remain pending; more recently seen enrollment records take available slots.
TTL pruning is not a promise that a worker stops at an exact wall-clock instant.

The supervisor can install missing MCP configuration/instructions for non-Claude
providers before spawning. Enrollment can therefore have filesystem effects in
addition to configuration and process state. Inspect provider setup in advance.

Avoid `worker enable --all` unless you deliberately want to enroll every
registered repository with a stored path.

## 3. Send one bounded handoff

In the workbench, find the worker's registered session in **Agents & work**.
Send one direct message from **Conversations**, for example:

> Review the billing response change and reply with the checkout adapter path
> and the next verification command. Do not expand the migration scope.

The loop wakes for an unread direct message at any priority, or a routed update
at **high** severity or above. Routine information events do not wake it.
`--poll-ms` controls the long-poll timeout (default 45,000 ms), not a guarantee
that every request waits that long before delivery.

For a turn, Ripple supplies new items, thread IDs, the agent ID, and best-effort
repository memory. It asks the provider to sync, reply in-thread, and publish
relevant follow-up. Sync acknowledges inbox items and refreshes presence. After
a successful provider result, the worker also attempts to acknowledge the
direct messages it handed over.

Do not equate a provider exit with completed engineering work. Read the actual
reply and verify any claimed file edits or tests yourself. A live badge is
neither a latency guarantee nor a cost bound.

## 4. Inspect logs before retrying

Worker logs live under `$RIPPLE_HOME/workers/`, normally `~/.ripple/workers/`.
The foreground startup prints the exact agent-specific `.log` path. Successful
Claude turns can also store resumable session state there.

A process-lifetime set prevents the same item repeatedly starting paid turns
when a provider fails or neglects acknowledgment. This avoids a tight retry loop
but means a failed item is not necessarily retried automatically in that worker
process. Inspect the inbox, thread, and log before restarting or sending another
message. A restarted process may encounter still-unread items.

Useful failure checks:

- **Provider not found:** verify the daemon/worker's `PATH`, not just the
  interactive shell. A missing CLI warning does not make the worker stop waiting.
- **No Ripple tools in a turn:** check the adapter's MCP configuration and shared
  environment. Codex and opencode do not receive Claude's inline MCP argument.
- **Running but silent:** ensure the item is a direct message or eligible
  routed update, then check whether another client already acknowledged it.
- **Repeated exits:** inspect `ripple workers` restart information, repository
  accessibility, provider credentials, and the per-agent log.
- **Reply claims completion but evidence is missing:** treat it as an incomplete
  handoff. Request the actual paths/checks rather than resolving warnings blindly.

Logs can contain excerpts of provider output. Treat the state directory as
workspace data, not as a sanitized public artifact.

## 5. Stop the intended layer

From an enrolled worktree:

```sh
ripple worker disable
ripple workers
```

Disable removes that enrollment and reconciles the pool. To prevent future
interactive registrations from enrolling worktrees again, also use
`ripple worker auto off`. To stop a manual foreground worker, use Ctrl-C in its
shell. To stop the runtime, use `ripple stop` against the correct state directory;
persistent enrollment can be restored when that runtime starts again.

`--once` means one worker-loop iteration and can still execute a real provider
turn if work is waiting. Use `--print`, not `--once`, for a no-provider inspection.
Save the resulting [handoff memory](session-memory.md) and leave a clear record
of which automation remains enabled.
