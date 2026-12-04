# Rehearse a change locally

Use a disposable state directory before attaching Ripple to real repositories.
The browser regression fixture is the smallest full-workbench rehearsal: it uses
a real local API and temporary SQLite records, but starts no provider workers.

## Exercise the workbench

```sh
bun install --frozen-lockfile
bunx playwright install chromium
bun run test:workbench
```

The checker visits six views at six widths, checks keyboard access and axe
accessibility, and exercises impact evidence, conflict/decision actions, chat,
announcements, delayed writes, rejected writes, and offline recovery. Populated
workflows use real endpoints; empty/error cases deliberately intercept requests.
Screenshots and JSON findings are written outside the checkout unless an artifact
location is explicitly configured.

## Exercise specific behavior

```sh
bun test tests/impact-api.test.ts
bun test tests/contract-identity.test.ts
bun test tests/workbench-client.test.ts
bun run src/index.ts eval
bun test labs/scenarios/bench.test.ts
```

Set a temporary `RIPPLE_HOME` for evaluation. Fixture repositories should use your
configured human Git identity on machines with identity enforcement.

## Try sensing separately

The scripts under `examples/` create disposable repositories to demonstrate
passive file overlap, contract routing, and hook warnings. Inspect the scripts
and provider auto-enrollment settings before running them. They are demonstrations,
not evidence that a particular real repository's merge will be safe.

`labs/scenarios/` keeps deterministic simulations separate from explicitly opt-in
live-provider experiments. Generated lab findings are ignored by Git; they are
not shipped as claims about Ripple's real-world performance.
