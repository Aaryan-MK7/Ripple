# Run an explicit worker session

A worker waits for actionable Ripple inbox items and starts a headless provider
turn to handle them. It is not needed for mapping services or inspecting impact.
Treat enrollment and tool permissions as a deliberate automation decision.

## Inspect the command first

```sh
ripple worker --agent claude --print
ripple worker --agent codex --print
ripple worker --agent opencode --print
```

Install the chosen adapter before relying on its MCP configuration. Use one
interactive session or one worker per worktree, not two competing owners.

## Start, enroll, and inspect

```sh
ripple worker --agent claude
ripple workers
ripple worker enable --agent claude
ripple worker disable
ripple worker auto off
```

A direct `worker` runs in the foreground. Enrollment lets the local supervisor
maintain a worker for the configured repository; auto-enrollment settings affect
future registration. Review the actual roster with `ripple workers`.

## When a turn runs

The worker long-polls its inbox for an unread direct message or a routed update
at high severity or above. Routine info events do not wake it. An actionable item
becomes provider context; the provider can sync and reply on the relevant thread.
Successful handling acknowledges messages. Runtime logs and resumable provider
state, where supported, live under `~/.ripple/workers/`.

Provider capabilities differ. Claude supports resumed turns and inline MCP
configuration. The other adapters use their installed configuration and fresh
turns. The Codex adapter's approval/sandbox bypass is not equivalent to Claude's
tool allowlist: it needs a separately controlled environment.

## Useful flags

- `--name`, `--model`: choose the session label and provider model.
- `--poll-ms`: set the long-poll interval; `--once` runs one loop iteration.
- `--permission-mode`, `--allowed-tools`, `--mcp-config`: Claude-specific controls.
- `--print`: inspect the invocation without starting the provider.

No latency, response, or cost is guaranteed by a live-presence indicator. Read
[local trust](/architecture/local-trust) and inspect provider logs when a reply is missing.
