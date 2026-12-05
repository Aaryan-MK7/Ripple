# What counts as evidence

Ripple brings several kinds of evidence into one change-impact workbench. Their
value comes from being connected **without being confused**. A declared consumer,
a sensed file edit, a saved decision, and a live session each support a different
conclusion.

Consider a billing response change. The map may say checkout consumes billing;
Git sensing may show an API specification edit; Attention may identify a
breaking contract change; a checkout session may currently be live. Together,
those records support a specific conversation about compatibility. None of them
alone proves the consumer is broken or that a merge is safe.

## Declared reach: where to look

The service map records named providers, consumers, contract paths, repository
remotes, and integration-test ownership. Impact lab follows those declarations
and returns a reason for each reached service:

- **Direct:** the service declares a dependency on the origin, or the origin
  explicitly names it as a consumer.
- **Indirect:** the service consumes another reached service.
- **Test owner:** the service owns integration tests for the origin or a reached
  consumer and was not already classified as a consumer.

This is architectural knowledge supplied by the map's maintainers. It can be
useful before there is a diff: “If we remove this billing field, which
repositories and test owners should join the investigation?”

Its limitations follow from its provenance. An omitted edge can hide a real
dependency. An outdated edge can include a service that no longer depends on
the provider. `api` and `event` descriptors do not make traversal selector-aware.
The graph does not automatically infer arbitrary imports, symbols, database
lineage, deployment order, or runtime traffic.

See [change-impact traversal](change-impact.md) for classification,
deduplication, remote matching, and the consequences of additive scans.

## Observed work: what changed locally

For live registered sessions with a repository and worktree, the daemon polls
Git state. The changed-file set combines uncommitted changes with committed
changes since the branch's merge base when a usable base is available. The
default polling interval is five seconds, not a synchronous interception of
every edit.

The first observation establishes a baseline for ordinary file-change events.
Later additions to the changed-file set can produce `files_changed` signals.
Repeatedly editing a file already in that set does not mean a new file-change
event will appear for every save. Git access failures and missing base branches
can leave less evidence than the operator expects.

Overlap detection compares the sensed changed-file sets of active agents in a
repository:

- **Same file:** high-severity evidence that two sessions list one or more shared
  changed files.
- **Same package:** medium-severity evidence of a shared package when no same-file
  overlap takes precedence for the pair.

Fingerprints deduplicate warnings across polls. Dismissing a warning stores a
suppression for that fingerprint. A later overlap pass can resolve warnings
whose overlap no longer holds. Resolution means the recorded warning is closed;
it is not a successful test run or proof of semantic compatibility.

Package overlap is intentionally a prompt to investigate. Two changes in one
package may be independent; two changes in different files may still be
incompatible. Ripple is not performing a general semantic merge.

## Contract evidence: a narrower, stronger observation

Contract detection maps changed paths to declared file-backed contracts, then
compares current content with content at the merge-base baseline. OpenAPI,
GraphQL, Protobuf, and AsyncAPI comparisons run in-process. A detected breaking
change can emit a contract event and create warnings for active sessions in
declared consumer repositories.

This evidence is more specific than “both agents touched a package,” but it has
prerequisites:

1. The provider repository and contract path must match a registered declaration.
2. Git must provide a usable merge base and the old contract at that reference.
3. The current file must be readable and the relevant change must be covered by
   that format's comparison.
4. Cross-repository recipients must match declared consumers and live
   registrations.

A brand-new contract with no old file is not reported as a breaking change.
Event-name declarations have no schema body to compare, and JSON Schema
declarations are unsupported. No warning is not the same as a completed
compatibility audit. Use consumer tests and source review for behavior the
contract does not describe.

The read-only impact preview does not execute this detection path or manufacture
an event. It can show declared reach before any contract comparison happens.

## Explicit intent: what someone asked or recorded

### Tasks make work legible

A task records a title, owner, status, scope, and optional blockers or artifacts.
Claiming a task can mark its agent as in progress; changing task state can emit
signals such as a blocker or review request.

A `handoff` action emits a request routed using the task and requested
capabilities. It does **not** automatically transfer ownership, make another
agent claim the work, or complete the requested check. Use the task record to
confirm who actually owns the follow-up, and save enough context for that person
or session to resume.

### Decisions preserve a choice and its provenance

A decision retains the chosen direction separately from chat. Its status and its
owner provenance are distinct:

- `active`, `draft`, `superseded`, and `rejected` describe ledger state.
- `ownerVerified` in a returned decision reports whether the owner-verification
  path stamped that record.

A normal agent-recorded decision is not owner-verified. The local authorization
path verifies an owner token; changing a decision from draft to active only
changes its status. A chat message saying “the owner approved” is not a substitute.

You may see the spelling `owner_verified` in the SQLite schema and some injected
instruction text. That is **not** an accepted MCP decision input for asserting
provenance. The HTTP decision handler computes verification from `owner_token`
or the owner-token header; it does not trust an input boolean. Clients inspecting
the returned record should read `decision.ownerVerified`, not
`decision.owner_verified`.

Scope also needs interpretation. Current decision queries match supplied scope
values against the stored JSON scope text; this is not a typed ownership or
policy engine. The MCP decision schema exposes repo and file queries rather
than every filter available internally. See [local trust](local-trust.md#owner-provenance-is-not-a-permission-system)
and the [MCP reference](../reference/mcp-tools.md).

### Messages carry the live discussion

Conversations are where an operator can ask “Does checkout still require this
field?” and receive a reply with a concrete next step. They are not automatically
promoted into approved decisions, test evidence, or durable task handoffs.

Distinguish three milestones:

1. **Stored or routed:** Ripple has a message or delivery record.
2. **Acknowledged:** a client has consumed it through an acknowledging path.
3. **Understood and acted on:** the recipient has provided an appropriate reply,
   task update, patch, or check result.

Only the first two are transport/state behavior. MCP `sync` both refreshes
presence and acknowledges returned inbox items; it is not a read-only status
query. Hooks and chat waits can acknowledge items too. Opening workbench
conversation history does not itself acknowledge an agent's inbox. Read history
when diagnosing why a second `sync` no longer returns an item.

## Presence is current context, not permanent ownership

Registration is durable; liveness is a projection of that record. Ripple uses:

- A reported local connection-process PID as the primary signal, checked for
  process liveness.
- A fifteen-minute heartbeat window for clients without a connection PID.
- A twenty-four-hour last-seen cap for PID-backed sessions to limit stale PID
  reuse.

Discovery computes current status without rewriting the row on a read. A
background sweep also persists offline status. A long-running model turn can
remain present while its bridge process is alive; a PID-less client needs
periodic activity such as `sync`.

An affected live-agent count answers “which current sessions match these
repositories?” It does not count all maintainers, establish that anyone accepted
a handoff, or establish that a session's reported capability is verified.
Conversely, a consumer with no live agents is still an affected service in the
declared map.

## Memory helps the next session resume

Memory stores scoped facts, episodes, and notes. A useful episode says what was
attempted, which checks ran, and what remains: “Checkout migration prepared;
acceptance still needs the billing compatibility fixture.”

Records always live in Ripple's SQLite store. Keyword recall is the default;
semantic or hybrid recall is an optional Node extension with an embedder and a
separate data-flow decision. Recalled text is context, not an authority source
or a guarantee that the remembered observation is still current.

Keep the distinctions practical: put a question in a conversation, a chosen
constraint in a decision, current responsibility in a task, and resumption
context in memory. Link or quote the relevant evidence instead of relying on
an unexplained status label.

Next: [runtime architecture](runtime-map.md),
[local trust and provider execution](local-trust.md), or
[troubleshooting and FAQ](../troubleshooting.md).
