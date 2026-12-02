<div align="center">
<img src="assets/ripple.svg" alt="Ripple" width="96" height="96" />

# Ripple

**See what a change sets in motion.**

A local workbench for understanding change before asking anyone to act on it.

[![CI](https://github.com/Aaryan-MK7/Ripple/actions/workflows/ci.yml/badge.svg)](https://github.com/Aaryan-MK7/Ripple/actions/workflows/ci.yml)
[![License: FSL-1.1-MIT](https://img.shields.io/badge/license-FSL--1.1--MIT-blue.svg)](LICENSE)

[First impact](docs/workflows/first-impact.md) · [Evidence model](docs/architecture/evidence-model.md) · [Product direction](docs/product-direction.md)
</div>

## One change. A visible reach.

A billing response changes. Checkout consumes it. Storefront depends on checkout.
An acceptance suite owns the integration checks. Ripple connects those declared
relationships, explains each match, and shows the live agents in the affected
repositories—before a preview becomes a message, warning, or handoff.

**Looking is read-only. Acting is deliberate.** Opening Impact lab does not create
tasks, emit events, notify teammates, or launch workers.

## Inside the workbench

- **Workspace pulse** — a grounded snapshot of services, live agents, open work,
  and items needing attention. Empty workspaces show setup guidance, not demo data.
- **Impact lab** — direct consumers, transitive consumers, integration-test owners,
  registered contracts, and the reason each service was reached.
- **Attention** — conflict evidence, blocked work, review requests, and draft decisions.
- **Agents & work** — current presence, worktree branches, capabilities, and task ownership.
- **Signal log** — recent workspace events, with their actual severity and summary.
- **Conversations** — threaded messages and operator announcements, with failed-write
  recovery that keeps unsent drafts intact.

The browser, terminal, REST API, and MCP tools use the same local runtime.

## Run Ripple

This is a private, unreleased development snapshot. Install Bun ≥ 1.2 and Git:

```sh
git clone https://github.com/Aaryan-MK7/Ripple.git
cd Ripple
bun install --frozen-lockfile
bun run build:workbench
bun run daemon
```

Open **http://127.0.0.1:7735/workbench**. The default database is
`~/.ripple/ripple.db`; `RIPPLE_HOME` and `RIPPLE_PORT` select isolated state and port.
No cloud account or model is required for the workbench or keyword memory.

Run `bun link` for the short `ripple` command, or use `bun run src/index.ts <command>`.
`ripple workbench` opens the UI; `ripple workbench --print` only prints its URL.

## Give Ripple a map

Create a `services.yaml` that describes your actual dependencies:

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
ripple service scan ./services.yaml
ripple workbench
```

Choose **Impact lab → billing**. Registered repository remotes connect live agents
to the affected services. No matching agent means an ownership gap—not a guessed owner.
The same evidence is available from `GET /api/v1/impact?service=billing`.

Start with [your first impact](docs/workflows/first-impact.md), then
[connect an agent](docs/workflows/connect-agents.md) or
[follow a local lab](docs/workflows/local-lab.md).

## A repository arranged around the product

```text
workbench/                   Svelte views, client, and embedded build
src/impact/                  Service graph, contract evidence, impact traversal
src/core/                    Sessions, tasks, signals, conversations, decisions
src/http/  src/mcp/  src/cli/  Local interfaces to the runtime
src/storage/                 SQLite schema and embedded migrations
extensions/semantic-memory/  Optional Node-based semantic recall
labs/scenarios/              Executable experiments; not product performance claims
docs/workflows/              Ways to use and verify Ripple
docs/architecture/           Evidence, runtime, and local trust boundaries
docs/reference/              CLI and MCP contracts
```

## Verify a change

```sh
bun run typecheck
bun run check:workbench
bun test
bun run src/index.ts eval
bun run build:workbench
bunx playwright install chromium
bun run test:workbench
bun install --cwd docs --frozen-lockfile
bun run docs:build
bun run test:docs
bun run build
```

Use temporary `RIPPLE_HOME` for tests and evaluation, `NO_COLOR=1` for stable
terminal assertions, and your configured human Git identity for fixture commits.
Browser checks use temporary SQLite state and an available loopback port. Set
`RIPPLE_BROWSER_CHANNEL=chrome` to use installed Chrome. No worker or external model
is started by that suite.

Documentation tools have their own lockfile. Security overrides are explicit; the
migration loader uses maintained `tsx`. On macOS the binary build applies an ad-hoc
signature for local execution, not Apple notarization.

## Clear boundaries

Ripple follows declared service relationships, not arbitrary source imports or
database lineage. Counts are not risk scores or merge approvals. Graph scans are
currently additive. The HTTP runtime is single-user and loopback-only, not an
authenticated remote service. Optional semantic recall needs its own dependencies
and embedder; keyword recall remains the default and fallback.

See [local trust](docs/architecture/local-trust.md) before installing hooks,
enrolling workers, or enabling an external embedder. Package publication,
remote collaboration, and automatic deployment approval are not part of this snapshot.

## License

[FSL-1.1-MIT](LICENSE) © 2026 Sumanyu Muku. The license restricts competing
commercial use and provides a future MIT grant; read its terms before redistribution.
