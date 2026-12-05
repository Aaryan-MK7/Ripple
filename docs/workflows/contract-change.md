# Investigate a billing contract change

Suppose billing proposes replacing `invoice_id` and `total` in its invoice
response with `id` and `amount_cents`. The important question is not merely
whether the YAML changed. Who depends on the response, what evidence establishes
the break, who is available to respond, and which checks remain before a rollout?

This journey demonstrates those questions separately:

1. A read-only preview gives the declared review boundary.
2. A registered worktree's sensed edit produces contract-diff evidence.
3. You choose an explicit handoff and follow-up verification.

The fixture uses local Git repositories and real Ripple endpoints, but no
provider or worker. It is not a complete commerce application.

## Before you start

Complete [the first impact preview](first-impact.md), including the two shells'
shared `RIPPLE_SOURCE`, `RIPPLE_HOME`, `RIPPLE_PORT`, and source `ripple` function.
Keep its daemon running in shell A. Use only that disposable state, not a
workspace already attached to real repositories.

You need Git and Bun, and your own configured Git author identity for one
baseline commit in a temporary fixture. The commands do not push anything or
change the Ripple checkout. Do not override identity policies with invented
fixture contributors.

In shell B, **before any registration**:

```sh
ripple worker auto off
ripple workers
export API="http://127.0.0.1:$RIPPLE_PORT/api/v1"
export LAB="$(mktemp -d "${TMPDIR:-/tmp}/ripple-contract-lab.XXXXXX")"
```

Expect auto-enrollment off and no enrolled workers. Auto off is not a stop
command for already enrolled repositories; if the roster is not empty, resolve
that separately or return to fresh state before continuing.

## 1. Prepare matching repositories and a real baseline

The commerce map uses illustrative remotes. Assign those exact remotes to local
fixture repositories so the map-to-session match is deliberate. Adding these
remotes does not make network requests:

```sh
for service in billing checkout storefront acceptance catalog; do
  git init --quiet --initial-branch=main "$LAB/$service"
  git -C "$LAB/$service" remote add origin \
    "https://github.com/example/$service.git"
done
mkdir -p "$LAB/billing/contracts"
cat > "$LAB/billing/contracts/billing.yaml" <<'YAML'
openapi: 3.0.0
info:
  title: Billing fixture
  version: 1.0.0
paths:
  /invoices:
    post:
      responses:
        '200':
          description: Invoice created
          content:
            application/json:
              schema:
                type: object
                properties:
                  invoice_id: { type: string }
                  total: { type: integer }
YAML
git -C "$LAB/billing" add contracts/billing.yaml
git -C "$LAB/billing" commit -m "Add billing fixture contract baseline"
git -C "$LAB/billing" switch -c contract/rename-response
```

The committed `main` baseline and separate feature branch matter. Sensing
compares the working file with its merge-base version, not with the last time
you clicked Preview. A contract that exists only as an uncommitted new file has
no old body to compare. Working directly on the base branch also does not
establish this feature-branch merge-base path.

The other repositories need no application files for this routing rehearsal.
They stand for recipient sessions, not working checkout/storefront software.

## 2. Register controlled sessions, leaving one ownership gap

Scan the checked-in map using an absolute path:

```sh
ripple service scan "$RIPPLE_SOURCE/examples/commerce-map/services.yaml"
```

Register billing, checkout, storefront, and catalog. Intentionally do **not**
register acceptance. The following script calls the local API and saves real
responses so subsequent examples can use the returned IDs:

```sh
bun -e '
for (const service of ["billing", "checkout", "storefront", "catalog"]) {
  const worktree = `${process.env.LAB}/${service}`;
  const response = await fetch(`${process.env.API}/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: `${service}-review`,
      repo_path: worktree,
      worktree_path: worktree,
      branch: service === "billing" ? "contract/rename-response" : "main",
      base_branch: "main",
      capabilities: [service, "contract-review"]
    })
  });
  if (!response.ok) throw new Error(await response.text());
  const result = await response.json();
  await Bun.write(
    `${process.env.LAB}/${service}-registration.json`,
    JSON.stringify(result, null, 2)
  );
  console.log(service, result.agent_id, result.agent.repoId);
}
'
ripple agents
ripple workers
```

These are HTTP-created demonstration sessions, not provider processes. Without a
connection PID they use heartbeat-based presence and can become stale if the
lab is left idle. The roster should have four sessions and the worker roster
should still be empty.

Registration persists repository/worktree identity and lets the daemon sense
live registered worktrees. No `task` was supplied, so these calls do not ask
registration to create initial tasks.

## 3. Preview before editing

Open Impact lab on the daemon's workbench URL and select billing. Expect:

- Checkout: direct consumer, with its matching review session.
- Storefront: transitive consumer through checkout, with its matching session.
- Acceptance: integration-test owner, with **no live agent mapped**.
- Catalog: absent from billing's affected list despite having a live session.

The summary should be direct `1`, indirect `1`, test owners `1`, affected agents
`2`. Billing's own session is not a downstream consumer.

This is already a useful review plan. The acceptance gap needs a maintainer or
later session even though no warning has been delivered to it. Conversely,
catalog's available session is not a reason to include it in a targeted handoff.

At this stage the contract is unchanged. Preview has not produced a breaking
diff, emitted a change event, or opened a warning. The displayed contract path
is a declaration, not proof of a fresh comparison.

## 4. Make the proposed breaking edit

Overwrite only the temporary billing fixture contract:

```sh
cat > "$LAB/billing/contracts/billing.yaml" <<'YAML'
openapi: 3.0.0
info:
  title: Billing fixture
  version: 2.0.0
paths:
  /invoices:
    post:
      responses:
        '200':
          description: Invoice created
          content:
            application/json:
              schema:
                type: object
                properties:
                  id: { type: string }
                  amount_cents: { type: integer }
YAML
git -C "$LAB/billing" --no-pager diff -- contracts/billing.yaml
```

Leave the change uncommitted. The daemon's sensing loop normally checks live
registered worktrees every five seconds. Allow a poll to run, then inspect:

```sh
ripple events
ripple conflicts
```

In an interactive terminal, `conflicts` can open a picker. Read the warning
without choosing resolve/dismiss yet, or inspect **Attention** in the browser.
Polling cadence is not a fixed delivery-latency guarantee.

## 5. Follow the actual evidence path

For this edit, the implemented path is:

- Git sensing finds the changed file in the registered billing worktree.
- Contract matching associates `contracts/billing.yaml` with billing's declared
  OpenAPI contract through repository remote and path.
- The detector reads the feature worktree's current file and the old body at the
  merge-base with `main`.
- The in-process OpenAPI comparison identifies removed response fields.
- Breaking changes produce a high-severity `api_contract_changed` event and
  warnings for affected active consumer sessions.

The two old fields are detected as removals. The detector does not establish
that the new fields are semantic replacements, that cents use the right units,
or that a version-number edit makes the response compatible.

In **Signal log**, look for a billing contract summary with **2 breaking
changes**. In **Attention**, expect one `service_contract_conflict` for checkout
and one for storefront. Expand **Inspect evidence** and look for:

- `provider`: billing.
- `consumer_kind`: `direct` or `indirect`.
- `changed_fields`: normalized entries with `kind: "response_field_removed"`,
  details naming `invoice_id` and `total`, paths under `POST /invoices`, and
  `breaking: true`.

Acceptance remains reached graph evidence but has no active session to receive a
consumer warning. Catalog receives no contract-change delivery from this map.
No warning is not equivalent to no responsibility.

The event's affected-contract identifier distinguishes service, format, and
file path; it is more precise than a basename label. OpenAPI, GraphQL, Protobuf,
and AsyncAPI have separate in-process comparators. Event-name declarations have
no file body to diff, and JSON Schema declarations are not supported by the
service-map parser. This is not arbitrary source-code inference or a complete
API compatibility proof.

## 6. Inspect an inbox without confusing acknowledgment with proof

Read the actual checkout agent ID from the saved response:

```sh
export CHECKOUT_AGENT="$(bun -e '
const result = await Bun.file(
  `${process.env.LAB}/checkout-registration.json`
).json();
process.stdout.write(result.agent_id);
')"
curl --fail-with-body \
  "$API/agents/$CHECKOUT_AGENT/sync" \
  -H "content-type: application/json" \
  -d '{"ack":false}'
```

This REST form leaves returned inbox items unread, but it **still refreshes
presence**. Look for `updates` entries containing `type`, `priority`, `reason`,
`affectedContracts`, and `requiredAction`. The sync response uses `agentId` and
`eventId` in returned records; the registration wrapper used `agent_id`.

An MCP **sync** call has no `ack: false` input: it acknowledges unread items and
advances the marker. The usual REST call also acknowledges by default. Preserve
the first response or inspect event/thread history if a subsequent inbox is
empty. An acknowledgment is a local state transition, not evidence that an
owner accepted the migration.

## 7. Make one specific handoff and preserve the gap

In **Agents & work**, choose checkout's **Message agent** action, then send a
message such as:

> The billing fixture removes `invoice_id` and `total` from `POST /invoices`.
> Review the real checkout adapter and propose a compatibility path. Acceptance
> is a declared test owner without a live session; do not treat its absence as a
> completed review.

The send persists a conversation message. This fixture has no provider to
answer it, and auto-enrollment is off, so do not expect an autonomous reply.
For real work, use the returned thread with chat reply/wait, and name who will
contact the acceptance maintainer outside the current roster.

If tracking a real investigation, create/claim a task and record its blocker.
For example, the **task** MCP tool accepts this argument shape after substituting
the actual session ID:

```json
{
  "agent_id": "actual_checkout_agent_id",
  "action": "claim",
  "title": "Coordinate checkout's billing response migration",
  "description": "Confirm compatibility and obtain acceptance-owner review.",
  "required_capabilities": ["checkout", "contract-review"]
}
```

Use the returned `task.id` for a subsequent `action: "update"` with
`status: "blocked"` and explicit `blockers`. A task handoff routes a request; it
does not silently transfer ownership or establish that anyone accepted it.

## 8. Close with checks, not just statuses

The temporary fixture proves declaration traversal, contract detection, and
targeted delivery. It contains no consumer implementation or integration suite,
so there are no application migration tests here to claim as passing.

In actual repositories, require the relevant evidence before closing the loop:

1. Review whether the provider should preserve old fields, version the contract,
   or coordinate a breaking rollout.
2. Identify the real consumer adapter reads and update their tests.
3. Obtain integration-test-owner coverage, including the session gap.
4. Run the repositories' documented tests and record their actual results.
5. Reply in-thread with paths/checks, update task blockers/status explicitly,
   and save a scoped [episode](session-memory.md).
6. Mark the warning resolved only after understanding what was addressed.

Dismissal suppresses a fingerprinted condition; it is not a successful test.
Setting a draft decision active likewise does not make it owner-verified.
The impact graph can remain unchanged after a successful migration because
dependencies still exist.

## If no contract evidence appears

- **Wrong runtime:** compare both shells' state directory and workbench URL.
- **Wrong repository match:** compare the registered repo's remote with
  `services.yaml`; agent names/capabilities are not the match key.
- **No baseline:** verify that `main` and the feature branch exist locally, have
  a merge-base, and the contract exists at that base.
- **Wrong file path:** the `provides` path is relative to the provider repository,
  not the service-map file's directory.
- **No active consumer session:** graph reach remains visible, but warning
  creation/delivery needs live matched recipients. HTTP fixture sessions can
  age out; re-register or heartbeat the intended sessions.
- **Unsupported or unparsable change:** comparators cover specific contract
  structures, not every compatibility rule. Inspect the daemon error and
  contract syntax rather than treating silence as safety.
- **Already inspected content:** detection deduplicates by agent/file content
  hash during a daemon lifetime. If you corrected a missing baseline after the
  initial observation, make a new relevant edit or restart the isolated daemon
  to re-evaluate unchanged content.

Scans are additive. The latest successful scan sets the in-memory graph, while
persisted omitted service/contract rows can remain and reappear when the graph
is reconstructed. Use a fresh state directory for a clean repeat rather than
trying to reset the lab by deleting entries from YAML.

Stop the isolated daemon with `ripple stop` or Ctrl-C in shell A. Keep or remove
only the printed temporary fixture/state directories after inspection; nothing
in this walkthrough requires a push, provider launch, hook installation, or
modification to the Ripple runtime.
