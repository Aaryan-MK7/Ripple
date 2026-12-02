# Ripple scenario lab

These scripts exercise real Ripple primitives inside controlled Git fixtures.
They are development instruments, not the workbench, a released benchmark, or a
claim about how much faster an arbitrary team will ship.

## Deterministic cases

```sh
bun test labs/scenarios/bench.test.ts
bun run labs/scenarios/run.ts
bun run labs/scenarios/sweep.ts
```

The cases cover overlapping work, provider/consumer changes, fan-out, independent
work, and experimental scope planning. Scripted edits and reactions make the
simulation reproducible; they do not establish real-model behavior. The planner
is an experimental primitive, not a feature surfaced in Impact lab.

Run with isolated state and your configured human Git fixture identity. Generated
results remain local and are ignored by Git. Read the actual run output instead
of treating an old table as a current product result.

## Opt-in live experiments

`live.ts`, `live-multi.ts`, and `hard-retrieval.ts` can start provider CLIs when
`RIPPLE_LAB_AGENT` is explicitly set. They may need credentials and incur usage.
Without that setting they print their setup instructions. No live experiment is
started by the default browser verification suite.

Settings use the `RIPPLE_LAB_` prefix: agent, model, seed count, scenario, and log
location. Inspect each script's runbook and permissions before enabling it.
Use `hard-retrieval.ts --selftest` for its provider-free internal check.
