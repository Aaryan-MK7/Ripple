# Build Ripple with evidence

A useful change makes an impact easier to inspect, a signal more precise, or a
handoff easier to resume. Start with [product direction](docs/product-direction.md)
and keep the behavior, its tests, and its documentation in the same review.

## Find the right boundary

- `workbench/`: operator views and the browser client.
- `src/impact/`: declared graphs, contract diffs, and read-only previews.
- `src/core/`: stateful agent, task, message, decision, and memory behavior.
- `src/http/`, `src/mcp/`, `src/cli/`: interfaces to that behavior.
- `extensions/`: optional integrations; default use must not require them.
- `labs/scenarios/`: explicit simulations and opt-in live-provider experiments.

Do not turn an inspection into a write. A preview must remain independent of
notifications, worker scheduling, and status mutation. Test unknown inputs,
cyclic dependencies, stale sessions, and false-positive cases as well as success.

## Local checks

```sh
bun install --frozen-lockfile
bun run typecheck
bun run check:workbench
bun test
bun run src/index.ts eval
bun run test:workbench
bun install --cwd docs --frozen-lockfile
bun run docs:build
bun run test:docs
bun run build
```

Install Chromium with `bunx playwright install chromium` before browser checks,
or set `RIPPLE_BROWSER_CHANNEL=chrome`. Use temporary state and no live workers.
When a machine enforces commit identity, pass the configured human Git identity
through to fixture repositories instead of disabling the guard.

## Documentation and claims

Write instructions for the implemented Ripple workflow. A lab simulation is not
a production benchmark, a routed signal is not proof of delivery being read, and
an impact preview is not proof that a merge is safe. Report the exact checks run
and distinguish external-provider coverage from the local default path.

## Contribution terms

Contributions use [FSL-1.1-MIT](LICENSE). By contributing, certify the
[Developer Certificate of Origin](https://developercertificate.org/): you wrote the
change or have the right to submit it under these terms. Human contributors can
sign their own commits with `git commit -s`. Preserve required copyright notices
and legitimate authorship; never append automated tool attribution.
