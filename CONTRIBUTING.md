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
bun run test:binary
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

### Work on the handbook

Install the separately locked documentation dependencies with
`bun install --cwd docs --frozen-lockfile`, then run `bun run docs:dev`.
The site uses the `/Ripple/` base path; use the URL printed by VitePress.
`bun run test:docs` builds the site and checks routes, local links and anchors,
images, search, navigation, responsive layouts, and accessibility.

Workflows should carry the reader from a question to an observable result.
References should specify accepted inputs, returned shapes, errors, and side
effects. Check source and tests rather than copying a previous page’s claims.
Keep roadmap ideas explicitly separate from available behavior. Use relative
Markdown links between pages so they also work when browsing GitHub.

Refresh product screenshots with `bun run docs:images` (or
`RIPPLE_BROWSER_CHANNEL=chrome bun run docs:images` for installed Chrome).
That command builds the workbench and captures three views using isolated,
synthetic SQLite data. It does not start provider sessions or the worker
supervisor. Review the resulting images in `docs/public/images/`, retain the
synthetic-data captions, and check alt text when changing their surrounding
explanations. The SVG diagrams are original, editable source assets in that same
directory; their arrows and legends must agree with the documented model.

## Contribution terms

Contributions use [FSL-1.1-MIT](LICENSE). By contributing, certify the
[Developer Certificate of Origin](https://developercertificate.org/): you wrote the
change or have the right to submit it under these terms. Human contributors can
sign their own commits with `git commit -s`. Preserve required copyright notices
and legitimate authorship; never append automated tool attribution.
