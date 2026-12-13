<div align="center">
<img src="assets/ripple.svg" alt="Ripple" width="96" height="96" />

# Ripple

**See what a change sets in motion.**

A local change-impact workbench for services, contracts, and coding agents.

[![CI](https://github.com/Aaryan-MK7/Ripple/actions/workflows/ci.yml/badge.svg)](https://github.com/Aaryan-MK7/Ripple/actions/workflows/ci.yml)
[![License: FSL-1.1-MIT](https://img.shields.io/badge/license-FSL--1.1--MIT-blue.svg)](LICENSE)

[Documentation](https://aaryan-mk7.github.io/Ripple/) · [Why Ripple](docs/why-ripple.md) · [Get a first result](docs/workflows/first-impact.md) · [Workbench tour](docs/workflows/workbench-tour.md)
</div>

## The change is small. The question is bigger.

You remove a field from a billing response. The edit fits on one screen.
Understanding its reach does not.

Which service consumes that response? What depends on that consumer? Who owns
the integration checks? Is another coding session already changing the adapter?
Where should the explanation go so the next session does not start over?

Git can show the edit. Tests can check behavior. Your agent can work on its task.
**Ripple brings the declared relationships and the current work into one local
place, so you can inspect the reach of a change and make a specific next move.**

It is useful when you maintain services across repositories, use parallel coding
sessions, or need a clear handoff between a provider change and its consumers.
You can start with a service map and no agents at all.

## One origin. Every reached service explained.

![A declared billing provider reaches checkout directly, storefront through checkout, and acceptance through test ownership; catalog has no declared connection.](docs/public/images/impact-map.svg)

The included commerce example gives the question a concrete answer:

| Service | Why it appears or stays out | What to investigate |
| --- | --- | --- |
| `checkout` | Directly consumes `billing` | The adapter that reads the response |
| `storefront` | Transitively consumes `billing` through `checkout` | The user-facing flow downstream |
| `acceptance` | Declares integration-test ownership for the reached services | The checks that exercise the change |
| `catalog` | Not reached | No connection is declared in this example |

The last row matters. A useful impact view should distinguish a declared
relationship from a guess. A service absent from the result is not certified
unaffected in the real world; the answer is only as complete as your map.

When agents register in matching repositories, Ripple adds their live presence
and branches to the reached services. **No matching agent is an ownership gap,
not a reason to invent an owner.** Three reached services and two live agents are
different facts, not competing estimates of the same number.

![Ripple Impact lab showing billing, direct and indirect consumer evidence, test ownership, and matching live agents.](docs/public/images/workbench-impact.png)

*Actual workbench, populated with isolated synthetic verification data. The
screenshots demonstrate the UI; they are not activity from a real team.*

**Looking is read-only. Acting is deliberate.** An impact preview does not
publish a signal, notify an agent, create a task, approve a merge, or start a
worker. Those are separate operations with separate consequences.

## What you can do with Ripple

### Inspect a cross-service change before making a handoff

Load a `services.yaml`, choose a provider in Impact lab, and follow its direct,
transitive, and integration-test-owner reach. Inspect the explanation and
registered contract identity rather than forwarding an unexplained blast-radius
count. Use that evidence to decide which repositories need review.

### Keep parallel coding sessions visible

See registered agents, branches, capabilities, and task ownership together.
Inspect reported overlap and contract-conflict evidence in Attention. Ripple
helps surface places that deserve a conversation; it does not prove that every
collision is caught or that an empty queue means a safe merge.

### Turn a finding into an explicit conversation

Send a targeted message, reply in the same thread, or make an operator
announcement. Explain the specific contract, the requested action, and the
evidence behind it. Slow and rejected browser writes retain unsent drafts so a
failed request does not silently discard your explanation.

### Leave context the next session can use

Record scoped decisions, claim or hand off tasks, and save useful memory.
Keyword recall uses local SQLite FTS5 by default. Optional semantic/hybrid recall
is a separate integration with its own dependencies and data-flow choices.
An agent-authored decision is not automatically verified owner authorization.

Read the [contract-change walkthrough](docs/workflows/contract-change.md) for the
full sequence, including where declared impact ends and separately detected
contract evidence begins.

## A workbench, not another wall of activity

| View | The question it helps answer |
| --- | --- |
| **Workspace pulse** | What is registered, what is active, and where should I look next? |
| **Impact lab** | If this provider changes, which declared consumers and test owners are reached—and why? |
| **Attention** | Which reported conflicts, blocked tasks, review requests, or draft decisions need a deliberate response? |
| **Agents & work** | Who is present, on which branch, with which capabilities and task ownership? |
| **Signal log** | What workspace signals were recorded, and at what severity? |
| **Conversations** | What was asked, who should receive it, and what context belongs in the thread? |

![Ripple Attention view showing synthetic conflict evidence, blocked work, review requests, and a draft decision.](docs/public/images/workbench-attention.png)

The [workbench tour](docs/workflows/workbench-tour.md) explains the actions,
counts, empty states, and recovery behavior in each view. Fresh workspaces show
setup guidance, not fabricated demo activity.

## Get your first result from source

Ripple is a **public, unpublished development preview**, currently
`0.1.0-dev.0`. Use the source checkout; there is no supported npm-release install
path. You need Git and Bun ≥ 1.2. The graph-only workbench and default keyword
memory require no model, provider login, or cloud account.

Run this sequence in one shell:

```sh
git clone https://github.com/Aaryan-MK7/Ripple.git
cd Ripple
bun install --frozen-lockfile
bun run build:workbench

export RIPPLE_HOME="$(mktemp -d)"
export RIPPLE_PORT=8844
export RIPPLE_MEMORY=keyword

bun run src/index.ts service scan "$PWD/examples/commerce-map/services.yaml"
bun run src/index.ts services
bun run src/index.ts workbench --print
```

The scan command starts the local daemon when needed and writes the declarations
to the isolated database. On a successful scan it reports **5 services and
1 contract**. The final command prints
**http://127.0.0.1:8844/workbench**; open that URL and select **Impact lab → billing**.
If port 8844 is occupied, choose another free port before starting the sequence.

You should see one direct consumer, one indirect consumer, one test owner, and
zero affected agents. That zero is expected: this walkthrough has not registered
any agents. The illustrative remotes do not clone repositories or contact their
hosting provider, and scanning registers contract metadata without fetching
the declared contract file.

You can inspect the same result without the browser:

```sh
curl --fail --silent --show-error \
  "http://127.0.0.1:${RIPPLE_PORT}/api/v1/impact?service=billing"
```

The response includes this summary:

```json
{
  "direct": 1,
  "indirect": 1,
  "testOwners": 1,
  "affectedAgents": 0
}
```

When finished, stop only this isolated daemon from the same shell:

```sh
bun run src/index.ts stop
```

The temporary directory is left intact for inspection. Keep the same environment
variables in any second shell that should address this workspace. Without
`RIPPLE_HOME`, Ripple uses `~/.ripple/`; the normal default port is 7735.

For daily use, `bun link` makes the short `ripple` command available. Every command
above also works as `ripple <command>` after linking. If an older `ripple` is
already on your `PATH`, note that automatic daemon startup prefers it; use an
explicit `bun run src/index.ts daemon` in a second shell with the same environment
to ensure the source version is the one running.

Continue with [your first impact](docs/workflows/first-impact.md) for the detailed
walkthrough, or [troubleshooting](docs/troubleshooting.md) if the result differs.

## Give it your own map

A map records the relationships you intend Ripple to follow. Edges run from a
consumer to its provider:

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
    repo: https://github.com/your-org/acceptance.git
    owns_integration_tests_for: [billing, checkout]
```

Scan an absolute path with
`ripple service scan "$PWD/services.yaml"`. Replace example remotes with the
actual remotes of the repositories your sessions use. Ripple normalizes supported
SSH/HTTPS remote forms when matching ownership; a name alone does not identify a
live agent.

File-backed declarations support OpenAPI, GraphQL, Protobuf, and AsyncAPI.
Event-name declarations describe event relationships but have no file body to
diff. A declared graph is not automatic import, symbol, or database-lineage
discovery. Scans are additive rather than authoritative removal/reconciliation;
read the [service-map reference](docs/reference/service-map.md) before updating a
long-lived workspace.

## Connect agents when you are ready

Ripple exposes eight MCP tools—`register`, `sync`, `publish`, `task`, `decision`,
`discover`, `chat`, and `memory`—alongside its CLI and local HTTP API. The browser
and terminal use the same runtime and persisted workspace, rather than separate
copies of the project state.

**Choose the automation boundary before registering a repository.** Worker
auto-enrollment defaults to on. A registration can enroll its repository, and
the daemon can supervise a provider worker for an enrolled repository when the
required tooling is available. Opening an impact preview is not the operation
that enrolls it.

For an evaluation workspace, disable future auto-enrollment before connecting
agents:

```sh
ripple worker auto off
ripple workers
```

Turning auto-enrollment off does not remove existing enrollments. Use
`ripple worker disable` from each repository you want to unenroll. These commands
use the currently selected `RIPPLE_HOME`; they do not manage every workspace on
your machine.

Start with [connecting agents](docs/workflows/connect-agents.md), then review
[worker sessions](docs/workflows/worker-sessions.md) and
[local trust](docs/architecture/local-trust.md) before unattended execution.
Provider permissions differ; in particular, the headless Codex adapter bypasses
approvals and its sandbox. Loopback networking is not a substitute for that
execution trust decision.

## Understand the system behind the screen

![The browser, CLI, and MCP clients access one loopback Ripple runtime backed by SQLite; declarations and Git sensing feed evidence, while explicit actions lead to messages, tasks, and optional workers.](docs/public/images/runtime-map.svg)

- **Declarations provide relationships.** `services.yaml` describes service,
  contract, and integration-test ownership.
- **Sensing provides observations.** Registered repository/worktree activity and
  supported contract comparisons can produce signals and conflict evidence.
  Previewing a graph is not a request to execute a comparison.
- **Presence provides current context.** Agent registrations and liveness help
  explain who is working in a reached repository.
- **Explicit actions move work forward.** Messages, task changes, decisions, and
  worker execution are distinct from inspecting evidence.
- **SQLite retains local state.** The daemon serves `/workbench`, `/api/v1`,
  `/mcp`, and the live event stream on loopback.

Explore [the evidence model](docs/architecture/evidence-model.md),
[impact traversal](docs/architecture/change-impact.md), and
[the runtime map](docs/architecture/runtime-map.md) for the implementation detail.

## What Ripple does not promise

Ripple makes a bounded answer easier to inspect; it does not replace engineering
judgment or verification:

- A missing declaration can hide a real dependency. An empty result is not proof
  that a change is safe.
- Impact counts are not severity scores, merge approvals, or deployment gates.
- A live session is not proof of permanent team ownership or authorized approval.
- The HTTP runtime is single-user and loopback-only, not an authenticated remote
  collaboration service.
- Optional providers and semantic-memory embedders can execute tools or send
  data outside the local default path.
- Existing tests cover meaningful local behavior, not every provider, operating
  system, graph size, or production deployment.

See [current status and direction](docs/product-direction.md) for implemented
capabilities, constraints, and future investigations, and
[the FAQ](docs/troubleshooting.md) for common evaluation questions.

## Explore the handbook

- **Evaluate:** [Why Ripple](docs/why-ripple.md) ·
  [Workbench tour](docs/workflows/workbench-tour.md) ·
  [Contract-change walkthrough](docs/workflows/contract-change.md)
- **Use:** [First impact](docs/workflows/first-impact.md) ·
  [Connect agents](docs/workflows/connect-agents.md) ·
  [Session memory](docs/workflows/session-memory.md) ·
  [Terminal watch](docs/workflows/terminal-watch.md)
- **Configure and integrate:** [Service maps](docs/reference/service-map.md) ·
  [Configuration](docs/reference/configuration.md) ·
  [CLI](docs/reference/cli.md) · [MCP](docs/reference/mcp-tools.md) ·
  [HTTP API](docs/reference/http-api.md)
- **Investigate:** [Local lab](docs/workflows/local-lab.md) ·
  [Troubleshooting](docs/troubleshooting.md) ·
  [Local trust](docs/architecture/local-trust.md)

Read the [published handbook](https://aaryan-mk7.github.io/Ripple/) or follow the
repository links above. To browse the VitePress handbook locally, run
`bun install --cwd docs --frozen-lockfile` followed by
`bun run docs:dev`, then use the `/Ripple/` URL printed by the development server.

## Build on Ripple

```text
workbench/                   Svelte views, client, and embedded build
src/impact/                  Declared graphs, contract diffs, impact traversal
src/core/                    Sessions, tasks, signals, conversations, decisions
src/http/  src/mcp/  src/cli/  Interfaces to the local runtime
src/storage/                 SQLite schema and embedded migrations
extensions/semantic-memory/  Optional Node-based semantic recall
labs/scenarios/              Executable experiments, not performance claims
docs/                        Product explanations, workflows, and references
```

Start with [CONTRIBUTING.md](CONTRIBUTING.md). The useful contribution is one that
makes evidence clearer, an action more reliable, or a handoff easier to resume.
Keep behavior, tests, and documentation in the same review.

```sh
bun run typecheck
bun run check:workbench
bun test
bun run src/index.ts eval
bun run test:workbench
bun install --cwd docs --frozen-lockfile
bun run test:docs
bun run build
bun run test:binary
```

Install the browser with `bunx playwright install chromium`, or set
`RIPPLE_BROWSER_CHANNEL=chrome` to use installed Chrome. Use temporary
`RIPPLE_HOME`, keyword memory, and a configured human Git identity for test
fixtures. The browser verification fixture uses synthetic local data, not live
provider sessions. Documentation dependencies have a separate lockfile.

On macOS, the standalone binary build applies an ad-hoc local signature; that is
not Apple notarization. A passing local test run is evidence about that run, not
a claim that the development preview is complete.

## License

[FSL-1.1-MIT](LICENSE) © 2026. The license restricts competing
commercial use and provides a future MIT grant; read its terms before redistribution.
