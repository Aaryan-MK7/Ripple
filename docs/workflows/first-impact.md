# Your first ripple

Start with one service and a concrete question: **who depends on the contract I am
about to change?** Ripple can answer from a declared graph before any agents are
connected. Agents add live ownership, not imaginary dependencies.

## Start a local workspace

Install Bun ≥ 1.2 and Git, then run:

```sh
git clone https://github.com/Aaryan-MK7/Ripple.git
cd Ripple
bun install --frozen-lockfile
bun run build:workbench
bun run daemon
```

Open **http://127.0.0.1:7735/workbench**. Workspace pulse shows the real snapshot;
a fresh database starts empty. This development snapshot is not an npm release.

For the examples below, run `bun link` once, or replace `ripple` with
`bun run src/index.ts`.

## Declare the reach

Use the complete graph in `examples/commerce-map/services.yaml` as a starting
point. Replace its illustrative repository remotes with your own. A `consumes`
edge points from a consumer to its provider; `owns_integration_tests_for` records
test responsibility without pretending the test suite is a runtime consumer.

```sh
ripple service scan ./services.yaml
ripple services
ripple workbench
```

In **Impact lab**, choose the provider. Read the direct and transitive reasons,
then the test owners and affected live-agent count. Follow a reached service to
inspect its own downstream reach. A missing graph or unknown name is an error,
not an empty success.

## Decide whether to act

A preview creates no messages, tasks, warnings, or workers. Use **Attention** to
review reported conflicts. Use **Conversations** for a specific handoff or
announcement. Changing a decision's status does not make it owner-verified.

Next: [connect your agents](/workflows/connect-agents),
[understand the evidence](/architecture/evidence-model), or
[rehearse with isolated state](/workflows/local-lab).

## Keep an investigation separate

```sh
RIPPLE_HOME=/tmp/ripple-investigation RIPPLE_PORT=8844 bun run daemon
```

State defaults to `~/.ripple/`. The HTTP runtime accepts loopback, same-origin
requests; it is not a remote service. Read [local trust](/architecture/local-trust)
before changing tool permissions or enabling unattended work.
