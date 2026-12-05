# Keep the workspace visible in a terminal

Use `ripple watch` beside a worktree when you want to notice incoming signals
without leaving the terminal. It shows agents, open conflicts, recent events,
and live chat activity. Use the browser workbench for full impact reasons,
contract lists, decision provenance, and thread history.

## Before opening the monitor

Use the same `RIPPLE_HOME` and port as your existing runtime. If you followed
[the first run](first-impact.md), repeat its shared exports in this shell and
define its source CLI function. A shell in the same directory does not
automatically inherit another shell's environment.

The monitor ensures the daemon is running. It does not itself register an agent,
but starting a daemon against previously enrolled state can restore supervised
workers. For a provider-free trial, use the fresh state from the first run rather
than an everyday state directory with unknown enrollment.

## 1. Read one snapshot first

```sh
ripple watch --once
```

This prints the runtime URL/version where available, agent rows, open conflicts,
recent signals, and a chat section, then returns. Non-TTY output also uses the
single-snapshot path even without `--once`.

Expect an empty roster and no conflicts in the graph-only first-run workspace.
The service graph is not rendered in this monitor, so an empty agent section
does not mean your service scan failed.

The initial event history is seeded from recent stored events. Chat lines are
added from live notifications during a running monitor; a one-shot invocation
is not a persisted conversation-history query and can show no chat even when
threads exist in the browser.

For a plain snapshot saved to a file:

```sh
NO_COLOR=1 ripple watch --once > ripple-watch.txt
```

Choose that output location intentionally: event summaries and chat excerpts
are workspace data. The result is formatted text with truncation, not a stable
machine-readable schema. Use the [HTTP interface](../reference/http-api.md) if
your script needs exact IDs and structured records.

## 2. Keep a live view open

```sh
ripple watch
```

On a TTY, the monitor uses an alternate terminal screen and listens for
notifications from the same `/events` SSE channel used by the browser. It
refreshes agent/conflict snapshots after notifications and reconnects if the
stream drops. Closing the view does not stop the daemon.

Read the sections in order:

- **Agents:** reported names, statuses, branches, and last-seen ages. Offline
  records can remain in the roster; a nonempty roster is not a list of only
  available owners.
- **Open conflicts:** severity, type, and summary. The selected item has a marker.
- **Events:** a compact recent timeline, with newest entries first.
- **Chat:** recent messages observed by this monitor while subscribed.

The renderer limits rows and truncates long lines to fit the terminal. A small
window can hide lower sections; widen/tallify it or use the workbench rather
than assuming omitted rows do not exist.

## 3. Choose a conflict action deliberately

Keyboard controls:

- `j`/`k` or down/up arrows select an open conflict.
- `?` toggles the key help.
- `r` marks the selected conflict resolved.
- `d` dismisses the selected conflict.
- `q` or Ctrl-C exits the view.

**`r` and `d` write immediately; there is no confirmation dialog.** Resolution
changes the stored warning status but performs no source fix or test.
Dismissal also records a suppression for a fingerprinted warning, preventing
the same condition from repeatedly being raised.

If you have not inspected the evidence, do so in
[Attention](workbench-tour.md#attention-what-requires-a-deliberate-disposition)
before pressing an action key. The terminal summary alone may not explain
whether an apparent overlap is relevant.

For explicit non-interactive disposition, use the real conflict ID:

```sh
ripple conflicts resolve CONFLICT_ID
```

That also writes state; it is not an inspection command.

## Recover a stale or confusing view

- **Wrong URL in the header:** exit and compare `RIPPLE_HOME`, then run
  `ripple status`. The daemon lock selects the current runtime address.
- **No new events:** compare with `ripple events` or the browser and check the
  runtime. The monitor reconnects, but it is not a durable replay/audit system.
- **Conflict disappeared:** another client may have resolved/dismissed it.
  Refresh your understanding before applying a disposition to another row.
- **Terminal output looks broken:** quit normally to restore the terminal; use
  `--once` in pipes, logs, or environments without a full TTY.
- **A snapshot is insufficient:** use `/api/v1/dashboard` for structured snapshot
  data, or the browser for evidence and conversations. Do not scrape a truncated
  terminal row to identify an exact contract change.

## Pickers are convenience, not automation

On interactive terminals, commands such as `ripple install`, `ripple worker`,
and `ripple conflicts` can open choice prompts. For repeatable scripts, give
explicit provider/action arguments; use the documented `--print` paths for
adapter/worker inspection.

`ripple workbench --print` prints the browser URL without opening it. It does
not start a daemon, so a printed URL is not by itself a health check. Read the
[CLI reference](../reference/cli.md) for each command's startup and write effects.
