# Keep a terminal view open

`ripple watch` follows agents, open conflicts, recent signals, and conversations
without opening a browser. Use it beside a worktree while the full workbench is
available for service impact and detailed evidence.

```sh
ripple watch
ripple watch --once
```

The live view listens to SSE notifications and refreshes its snapshots. A dropped
connection is retried. `--once` prints one snapshot and returns, making it useful
in scripts and non-interactive shells. `NO_COLOR=1` disables terminal styling.

## Controls

- `j`/`k` or arrow keys select a conflict.
- `r` resolves the selected conflict; `d` dismisses it.
- `?` shows key help; `q` or Ctrl-C closes the view.

Resolution and dismissal change local state; viewing the roster does not.
The ANSI renderer is bundled in the executable and needs no native terminal library.

## Choosing instead of memorizing

On a terminal, commands such as `ripple worker`, `ripple install`, and
`ripple conflicts` can show a picker. Explicit flags skip the choice. Dry-run
`--print` paths do not prompt. Inspect [CLI commands](/reference/cli) for scriptable
forms, and use `ripple workbench --print` when you only need the browser URL.
