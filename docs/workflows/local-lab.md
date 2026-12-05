# Rehearse the workbench without a provider

A service-map preview is the safest first result. A populated fixture is the
next useful step when you want to learn the workbench's actions before attaching
real repositories. This guide offers a manual demonstration and automated
regressions, both using disposable local records rather than live provider turns.

This is a development lab, not a production readiness test or a performance
benchmark. Complete [the first impact](first-impact.md) for the ordinary daemon
path; the fixture below is intentionally a different server.

## Prerequisites

Use the Ripple source checkout, Bun 1.2 or newer, and installed root
dependencies. Browser regressions additionally need Node and a compatible
Chromium installation.

```sh
bun install --frozen-lockfile
bun run build:workbench
```

These commands install dependencies and build browser assets. They do not
register your repositories or start a provider.

## 1. Open a clearly labeled populated fixture

From the source root in a dedicated shell:

```sh
export RIPPLE_SOURCE="$PWD"
export RIPPLE_HOME="$(mktemp -d "${TMPDIR:-/tmp}/ripple-ui-lab.XXXXXX")"
export RIPPLE_MEMORY=keyword
export RIPPLE_VERIFY_SEED=1
export RIPPLE_VERIFY_PORT=0
bun run "$RIPPLE_SOURCE/scripts/fixtures/workbench-server.ts"
```

Open the **exact URL printed by the fixture**, including its dynamically
assigned port. This server runs the real HTTP application and local SQLite
with seeded demonstration records. It does not start the daemon's sensing
loop or worker supervisor, and it does not invoke a provider.

The fixture does not create the ordinary daemon discovery lock. Do not run
`ripple workbench` or `ripple status` expecting them to find it; those commands
belong to the daemon path and can start a different runtime. Use the printed
URL directly.

### What the demonstration contains

The seeded map includes billing, checkout, storefront, acceptance, an isolated
control, and service names with whitespace/special characters for interface
coverage. It is not identical to the five-service commerce example.

There are three demonstration agents, two open conflicts, a draft decision,
two open tasks, a contract-change event, and an operator conversation. These
records are inserted intentionally; their existence does not prove that Ripple
observed a real API edit or that a real agent is running.

For billing's impact, expect one direct consumer, one transitive consumer, one
test owner, and two affected demonstration agents. Acceptance has no matching
agent, making the ownership gap visible.

## 2. Practice the action boundaries

Use the [six-view tour](workbench-tour.md) while trying this sequence:

1. Open Impact lab and compare billing with the isolated control. Select a
   reached service to change the origin. No mutation is needed for either.
2. In Attention, expand the stored evidence. Mark one conflict resolved, then
   dismiss the other. Both write fixture state; dismissal can add suppression.
3. Set the draft decision active. Confirm that its owner-verification label did
   not become verified just because its status changed.
4. In Agents & work, use **Message agent** to preselect a recipient. Notice that
   no message is sent until you submit the form.
5. Send a short message and a reply in Conversations. Broadcast an announcement
   only after reading that it targets active sessions across the workspace.

Messages persist in the fixture database, but no model is there to answer them.
Do not diagnose the absence of a reply as a provider failure. The demonstration
has records representing agents, not live provider sessions.

Stop the fixture with Ctrl-C. Its temporary directory remains for inspection;
running again with a fresh directory returns to the initial seed. Do not
re-seed the same database expecting a reset: the fixture uses fixed record IDs.

## 3. Run the automated browser regression

From the source root:

```sh
bunx playwright install chromium
bun run test:workbench
```

If a compatible local Chrome installation is preferred:

```sh
RIPPLE_BROWSER_CHANNEL=chrome bun run test:workbench
```

The checker builds assets, creates its own temporary state, starts the fixture
on an available port, and drives the browser. You do not need to start a daemon
or keep the manual fixture running.

Coverage includes the six views at several viewport widths, keyboard access,
accessibility scans, actual impact requests, conflict/decision actions,
chat/reply/announcement writes, a slow write, rejected sends, thread-list
recovery, and offline/stale-snapshot behavior. Populated successful interactions
use real endpoints; selected empty/error cases deliberately intercept requests.
That distinction matters when interpreting what passed.

By default, screenshots and `results.json` go under the checker's temporary
directory, whose artifact path is printed in the result. To choose an output
directory outside the checkout:

```sh
export RIPPLE_VERIFY_ARTIFACTS="$(mktemp -d "${TMPDIR:-/tmp}/ripple-ui-artifacts.XXXXXX")"
bun run test:workbench
```

Treat captured UI data as fixture evidence, not screenshots of your live work.
Review the command result rather than relying on a permanent claim about a
particular number of checks.

## 4. Investigate a narrower behavior

For focused local checks:

```sh
bun test tests/impact-api.test.ts
bun test tests/contract-identity.test.ts
bun test tests/contracts-diff.test.ts
bun test tests/workbench-client.test.ts
```

The impact tests cover preview semantics separately from the contract-diff
tests. Stable contract identity matters when files share basenames or paths
change: a readable label is not sufficient as a unique contract key.

The deterministic routing/conflict evaluation can also run with isolated state:

```sh
RIPPLE_HOME="$(mktemp -d "${TMPDIR:-/tmp}/ripple-eval.XXXXXX")" \
  RIPPLE_MEMORY=keyword bun run src/index.ts eval
bun test labs/scenarios/bench.test.ts
```

Some Git-based fixtures create commits in temporary repositories. Use your
configured human Git identity where machine policy requires it; do not replace
that identity with a synthetic contributor to bypass a guard.

## Keep sensing demos separate from UI fixtures

The scripts under `examples/` demonstrate passive file overlap, contract
routing, or hook warnings using temporary repositories. Inspect a script before
running it: repository registration can trigger default worker auto-enrollment,
and some older fixture scripts set their own Git identity. A disposable
directory alone does not make provider execution or identity overrides harmless.

Prefer the controlled [contract-change walkthrough](contract-change.md) when
learning sensing. It explicitly disables enrollment before registration and
explains the baseline needed for an actual contract diff.

`labs/scenarios/` separates deterministic scripted simulations from opt-in
live-provider experiments. Do not set `RIPPLE_LAB_AGENT` for a no-provider lab.
Files such as `live.ts`, `live-multi.ts`, and `hard-retrieval.ts` have their own
execution boundary and can invoke providers when opted in. Their output is not
evidence that an arbitrary real-world team will ship faster.

## If the lab fails

- **Browser executable missing:** install Chromium or select an available
  compatible Chrome channel, then rerun the checker.
- **Fixture refuses startup:** confirm `RIPPLE_HOME` is explicitly set and fresh.
  A normal state directory is intentionally not the fallback.
- **Browser opens an empty or different workspace:** use the fixture's printed
  port, not the default daemon URL.
- **Expected files not found:** run from the Ripple source root; the example
  commands assume its package scripts and test paths.
- **Assertion or accessibility failure:** retain `results.json`, any findings
  file, the command's error, and the relevant screenshots. Do not claim a pass
  merely because the page loaded.

After the rehearsal, return to [connecting interactive agents](connect-agents.md)
or a real [contract investigation](contract-change.md). Keep the distinction
between seeded evidence, sensed evidence, and a verified engineering outcome.
