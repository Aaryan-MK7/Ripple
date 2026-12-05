# Your first impact preview

Investigate a billing API change without connecting a coding agent. This journey
loads a small declared system, traces its downstream reach, and leaves you with a
specific review list: a direct consumer, an indirect consumer, and an
integration-test owner. No model account, provider CLI, repository registration,
hook installation, or worker is needed.

Ripple is a public-source, unpublished **0.1.0-dev.0 development preview**. These
instructions run the source checkout; they are not an npm installation path or a
production deployment procedure.

## Before you start

You need Git, Bun 1.2 or newer, two terminal shells, and an available loopback
port. The examples use port `8844` instead of Ripple's default `7735`, plus a fresh
state directory instead of `~/.ripple/`.

Use a new checkout, or skip cloning and enter your existing Ripple source root:

```sh
git clone https://github.com/Aaryan-MK7/Ripple.git
cd Ripple
bun install --frozen-lockfile
bun run build:workbench
```

The build prepares the browser application served by the local runtime. It does
not install a login service or connect a provider.

## 1. Start isolated state in shell A

Run this from the source root in a bash or zsh shell:

```sh
export RIPPLE_SOURCE="$PWD"
export RIPPLE_HOME="$(mktemp -d "${TMPDIR:-/tmp}/ripple-first-impact.XXXXXX")"
export RIPPLE_PORT=8844
export RIPPLE_MEMORY=keyword
printf 'Source checkout: %s\nState directory: %s\nPort: %s\n' \
  "$RIPPLE_SOURCE" "$RIPPLE_HOME" "$RIPPLE_PORT"
bun run "$RIPPLE_SOURCE/src/index.ts" daemon
```

Keep this shell open. The daemon runs in the foreground and creates its database,
lock, and runtime state under the printed directory. A new directory has no
registered repositories or enrolled workers. This is why the first run starts
here rather than with `setup`, `init`, or an agent session.

If the port is occupied, choose another number before starting. Changing only
`RIPPLE_PORT` while continuing to use a state directory with a live daemon does
not move that daemon: clients discover its address from the lock.

## 2. Point shell B at the same runtime

Environment variables do not transfer automatically between shells. Copy the
**actual source and state paths printed by shell A** into the following commands;
do not run `mktemp` again:

```sh
export RIPPLE_SOURCE="/absolute/path/to/Ripple"
export RIPPLE_HOME="/the/state/directory/printed/in/shell-A"
export RIPPLE_PORT=8844
export RIPPLE_MEMORY=keyword

ripple() { bun run "$RIPPLE_SOURCE/src/index.ts" "$@"; }
ripple status
```

`status` should report the daemon and a URL on `127.0.0.1:8844`. If it says the
daemon is not running, compare both shells' `RIPPLE_HOME` values first.

The shell function makes the source CLI convenient even after changing
directories. It is not a system installation and exists only in this shell.
Alternatively, `bun link` from the Ripple root exposes `ripple` through Bun's
global link mechanism, provided Bun's bin directory is on `PATH`. That changes
local executable links; it is optional and unrelated to an npm release. For a
repeatable evaluation, the absolute source invocation avoids accidentally using
another installed Ripple version.

## 3. Load the commerce map

In shell B:

```sh
ripple service scan "$RIPPLE_SOURCE/examples/commerce-map/services.yaml"
ripple services
ripple workbench --print
```

The scan should report **5 services and 1 contract**. Open the printed URL,
normally `http://127.0.0.1:8844/workbench`.

Scanning writes service and contract declarations to local SQLite. It does not
clone the example repositories, open their contract files, register agents, or
send a notification. The `github.com/example/...` remotes in this map are labels
for matching evidence, not repositories that you need to fetch.

In **Workspace pulse**, expect five registered services, zero live agents, and
no open work in a fresh workspace. Empty agent and attention sections are useful
here: the system has a map but no claimed human or agent activity.

## 4. Read billing's reach

Open **Impact lab** and select **billing**. The map declares that checkout
consumes billing, storefront consumes checkout, and acceptance owns integration
tests for billing and checkout.

Expect these categories:

- **1 direct consumer: checkout.** Its declaration points to billing.
- **1 transitive consumer: storefront.** Its route reaches billing through
  checkout; the evidence names that intermediate service.
- **1 test owner: acceptance.** It is included because of test responsibility,
  not because the declaration says it calls billing at runtime.
- **0 affected live agents.** No sessions have been registered. The three
  affected services still matter even when nobody is currently attached.

**Catalog is the control.** It appears in the service picker but not in billing's
downstream list because no relevant relationship is declared. Select catalog to
see a valid preview with no downstream reach. That means “not declared in this
map,” not “proven independent.”

Select **checkout** next. Storefront is now a direct consumer and acceptance
remains a test owner. You are changing the origin of the question, not modifying
the graph.

The **Provided contracts** section lists `contracts/billing.yaml` for billing.
This path is a declaration. Opening Impact lab does not read that file or compute
a breaking-change diff; the separate [contract-change journey](contract-change.md)
demonstrates that evidence path.

## 5. Check the same result over HTTP

This optional request is read-only:

```sh
curl --fail-with-body --get \
  "http://127.0.0.1:$RIPPLE_PORT/api/v1/impact" \
  --data-urlencode "service=billing"
```

Look for `summary.direct: 1`, `summary.indirect: 1`, `summary.testOwners: 1`, and
`summary.affectedAgents: 0`. Returned consumer entries contain `service`, `kind`,
`reason`, `repo`, and `agents`; they are not a list inferred from arbitrary source
imports. See the [evidence model](../architecture/evidence-model.md) for what
those reasons can and cannot establish.

## What changed, and what did not

You created isolated runtime state and persisted a service graph. Previewing it
sent no messages, emitted no impact events, changed no tasks or presence, and
started no workers. Keep that boundary when moving from inspection to action.

A useful investigation note is: “Review checkout's billing adapter, storefront's
consumption through checkout, and acceptance's integration assertions.” It is
not: “Ripple approved this change.”

## If the result is different

- **No services:** confirm the scan succeeded and used an absolute path. The
  daemon reads the path; a relative path may resolve from its working directory,
  not the shell where you typed the command.
- **Unexpected old services:** scans are additive, not full replacement or
  deletion. Use fresh state for a clean evaluation rather than assuming that
  removing YAML entries removes persisted records.
- **Preview unavailable:** a missing graph or unknown service is an error. Check
  `ripple services`, refresh the workbench, and select the exact service name.
- **Unstyled or missing workbench:** build it with `bun run build:workbench` from
  the source root and reload the printed `/workbench` URL.
- **Zero agents:** this is the expected result here. Do not register a session
  just to make a counter nonzero.

## Stop or continue deliberately

Stop the isolated runtime with Ctrl-C in shell A, or run `ripple stop` in shell B
while the shared environment is still set. The state directory remains available
for inspection; stopping does not erase it.

Continue with the [workbench tour](workbench-tour.md), then
[connect an agent](connect-agents.md) only after reviewing its registration and
worker-enrollment effects. Use the [local lab](local-lab.md) for a populated,
provider-free UI rehearsal.
