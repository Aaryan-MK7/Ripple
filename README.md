<div align="center">
<img src="assets/ripple.svg" alt="Ripple" width="96" height="96" />

# Ripple

**See what a change sets in motion.**

A local change-impact workbench for services, contracts, and coding agents.

[![CI](https://github.com/Aaryan-MK7/Ripple/actions/workflows/ci.yml/badge.svg)](https://github.com/Aaryan-MK7/Ripple/actions/workflows/ci.yml)
[![License: FSL-1.1-MIT](https://img.shields.io/badge/license-FSL--1.1--MIT-blue.svg)](LICENSE)

[Get started](docs/guide/getting-started.md) · [Architecture](docs/ripple_spec.md) · [Roadmap](docs/roadmap.md)
</div>

## Start with the consequence, not the activity feed

Choose a service before changing its contract. Ripple traces its direct consumers,
transitive dependants, and integration-test owners, then shows which live agents
are working in the affected repositories. Every result includes its selection reason.
Inspecting impact is read-only: it does not broadcast warnings, claim work, or wake agents.

- **Impact explorer:** an explicit service-level preview, not an opaque risk score.
- **Attention queue:** open conflicts, blocked work, and review decisions alongside the live system state.
- **Live workbench:** a responsive dashboard with agent presence, tasks, contract inventory, timeline, chat, and operator actions.
- **Coordination underneath:** passive Git sensing, file/package conflict detection, four contract-diff formats, routed updates, decisions, and shared memory.
- **Local by default:** Bun, TypeScript, Svelte, and SQLite WAL. No cloud account or LLM is required for impact analysis.

Ripple is an **unreleased development snapshot**, not an npm release. The package
is marked private and the build workflow does not publish or deprecate packages.

## Run from source

Install Bun ≥ 1.2 and Git, then:

```sh
git clone https://github.com/Aaryan-MK7/Ripple.git
cd Ripple
bun install --frozen-lockfile
bun run build:dashboard
bun run daemon
```

Open **http://127.0.0.1:7735/dashboard**. State is stored in `~/.ripple/`.
`RIPPLE_HOME` and `RIPPLE_PORT` override those defaults. Ripple does not read or
migrate another product's state or reuse its MCP configuration automatically.

For the short `ripple` command, run `bun link` from the checkout. Alternatively,
use `bun run src/index.ts <command>` without installing a global command.

## Map your services

Create a graph that describes your actual system (the names below are illustrative):

```yaml
services:
  billing:
    repo: https://github.com/your-org/billing.git
    provides:
      - openapi: contracts/billing.yaml
  checkout:
    repo: https://github.com/your-org/checkout.git
    consumes:
      - service: billing
  storefront:
    repo: https://github.com/your-org/storefront.git
    consumes:
      - service: checkout
  acceptance:
    owns_integration_tests_for: [billing, checkout]
```

```sh
bun run src/index.ts service scan ./services.yaml
```

Choose **Impact lab** in the dashboard and select `billing`. Agent ownership
appears when registered repositories match the graph's remote URLs. No matching
live agent is shown as unowned, not inferred or invented.

The same read-only preview is available at
`GET /api/v1/impact?service=billing`. It explains service dependencies, not arbitrary
code imports or database lineage. A missing graph or unknown service produces a
clear error rather than a fabricated result.

## Connect coding agents

After `bun link`, inspect integrations with `ripple install <agent> --print` and
`ripple doctor`. Claude Code, Codex, and opencode adapters are included; their
behavior depends on the installed CLI version. See the [agent guide](docs/guide/agents.md).
Installing hooks or enabling autonomous workers is a separate, explicit action;
inspect the generated commands and provider permission settings first.

## Development checks

```sh
bun run typecheck
bun run check:dashboard
bun test
bun run src/index.ts eval
bun run build:dashboard
bun install --cwd docs --frozen-lockfile
bun run docs:build
bun run build
```

Use temporary `RIPPLE_HOME` for tests/evaluation. `NO_COLOR=1` makes terminal-output
assertions deterministic in interactive shells. Test fixtures create temporary Git
repositories; machines that enforce commit identity should pass their configured
human Git author/committer environment into the test run.

Documentation tools are isolated in `docs/package.json` and `docs/bun.lock`.
They use the security-maintained Vite 6 line without downgrading the dashboard's
Vite 8 toolchain. Flat overrides pin reviewed security fixes for Bun 1.2 compatibility.
The deprecated migration loader resolves to its maintained `tsx` replacement.
`bun run build` also applies an ad-hoc signature to the generated macOS binary;
this enables local execution but is not Apple notarization or a distribution signature.

For browser regressions, install Node.js 20+ and Chromium with
`bunx playwright install chromium`, then run `bun run test:dashboard`. The check
starts a fixture server on an available loopback port with temporary SQLite state;
it does not enroll repositories or start workers. It covers responsive layouts,
keyboard access, axe accessibility checks, impact evidence, operator actions, chat,
and failure recovery. Set `RIPPLE_BROWSER_CHANNEL=chrome` to use an installed Chrome
instead. Screenshots and JSON results are saved outside the repository by default.

## Boundaries

- The graph is explicitly declared; AST-based inference, automatic database lineage,
  and distributed team coordination are not implemented.
- HTTP is loopback-only and same-origin. This is not an authenticated remote server.
- Scanning an updated graph currently upserts entries; removing an entry from YAML
  does not delete its previously persisted service or contract record.
- Semantic memory is optional and needs a compatible Node sidecar and embedder.
  Its fallback is local keyword recall. No external-provider credentials are needed
  for the default runtime or impact explorer.

## License

[FSL-1.1-MIT](LICENSE) © 2026 Sumanyu Muku. The inherited license and copyright
notices remain applicable to this derivative. The license restricts competing
commercial use and provides a future MIT grant; see its exact terms before redistribution.
