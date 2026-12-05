# Why Ripple

A change can be small in one repository and wide in the system around it.
Removing a response field from billing may require a checkout client update,
a storefront check, and an acceptance-suite change. The relevant work can be
split across repositories, branches, and coding sessions. A clean diff in the
provider does not explain who should look next.

Ripple is a **local change-impact workbench** for that gap. It connects declared
service relationships, evidence from registered worktrees, live session context,
and explicit handoffs. The aim is practical: make the review surface visible
and help an operator turn “this might affect something” into a specific question
for a specific consumer or test owner.

It does not require a model to answer its first useful question.

## Start with the question outside the current diff

The commerce example has five services:

- **Billing** provides an API contract.
- **Checkout** consumes billing.
- **Storefront** consumes checkout.
- **Acceptance** owns integration tests for billing and checkout.
- **Catalog** has no declared relationship to this change.

![Billing's declared change impact reaches checkout, storefront, and acceptance, while catalog remains outside the mapped reach.](./public/images/impact-map.svg)

Suppose billing is preparing to remove a field. Before opening additional
repositories, an operator can inspect billing in Impact lab and ask:

1. Which services consume it directly?
2. Which services sit farther downstream?
3. Who owns integration checks for the provider and its consumers?
4. Which reached repositories have a live coding session?
5. Which follow-up has no live session to contact?

Ripple answers the first three from declarations and the fourth from registered
presence. The fifth becomes visible as a gap: a reached service with an empty
agent list is still part of the investigation. It is not silently treated as
unaffected.

The next question—“Does checkout depend on the removed field?”—still requires
source inspection, a maintainer's answer, or an appropriate check. Ripple supplies
a reason to investigate; it does not turn reachability into a fabricated test
result.

## Who benefits

### Service maintainers planning a contract change

Use a declared map to identify the consumers and test owners that should be
part of an API or event evolution. A useful outcome is a concrete migration
conversation: “Checkout needs the compatibility field until its client update
lands; acceptance owns the cross-service check.”

This is valuable before a branch exists. Impact preview is a read-only query
over the map, not a reward available only after an agent emitted a warning.

### Developers using parallel coding sessions

When work is split between worktrees, it is easy for each session to have an
incomplete picture. Registration adds a shared roster, tasks, and sensed Git
activity. Overlap warnings can identify sessions editing the same file or
package; conversations give them a way to align on the next action.

The useful unit is not another activity counter. It is a question such as:
“Which session is changing the consumer while I change its provider, and what
context should I send before either side finishes?”

### Operators reviewing a multi-repository change

The workbench brings reach, open work, warnings, decisions, and conversations
into one local view. An operator can inspect why a service was selected,
distinguish blocked work from ordinary activity, and send a targeted message
instead of broadcasting every observation to everyone.

This is a single-user runtime spanning that user's projects. It is not an
authenticated remote team workspace or a replacement for a code host's review
and permission model.

## The loop: declare, inspect, decide, hand off, retain

### Declare the relationships worth remembering

A `services.yaml` file names services, repository remotes, provided contracts,
consumer edges, and integration-test ownership. Keeping the map explicit makes
its assumptions reviewable. The relationship is visible because someone declared
it, not because a model guessed an association from a directory name.

That choice has a cost: the map needs maintenance. Ripple cannot show an omitted
dependency, and current scans are additive rather than an authoritative removal
mechanism. For an evaluation, one complete map in fresh state gives a clearer
result than accumulating partial experiments.

### Inspect reach and reasons before making noise

Impact lab follows direct consumers, transitive consumers, and test ownership.
Each result explains its selection. Repository matching adds live sessions
without changing the underlying reach.

Exploring a provider, refreshing its preview, or following a reached service
does not send messages, create tasks or warnings, or start a provider. Inspection
is useful on its own: the operator may decide that the next step is simply to
read a consumer's source.

### Compare declared reach with observed evidence

Registered sessions add a different kind of context. Git sensing can record
changed-file sets and identify overlaps. Supported contract comparisons can
detect breaking changes in declared OpenAPI, GraphQL, Protobuf, and AsyncAPI
files when a Git baseline is available.

The layers complement each other. A map can show reach before any edit exists;
a contract diff can explain a particular observed change; presence can show who
is working in a reached repository now. None of these layers claims arbitrary
source or database inference.

### Make the next action explicit

A good handoff contains the change, its relevance, the requested action, and
the evidence needed to resume. For the billing example:

> Billing plans to remove the legacy amount field. Checkout is a direct declared
> consumer. Please inspect its deserializer and report whether the new money
> object is sufficient. Keep the compatibility path until that check is recorded.

Send that question in a conversation. Track the follow-up as a task. Record the
rollout constraint as a decision if it needs to survive the thread. A handoff
request is not an automatic ownership transfer, and a sent message is not proof
that the check happened.

### Retain enough context for the next session

Memory keeps scoped facts, notes, and episodes so a later session—even one using
a different supported CLI—can recover useful context. Prefer a specific episode:
“Consumer update prepared; compatibility test still pending; no removal approval
recorded” over an unexplained “billing done.”

Keyword memory works locally by default. Optional semantic or hybrid recall
uses an additional Node extension and embedder. Recalled text is context, not
approval or evidence that an old check remains valid.

## Where Ripple fits in the development toolchain

**Git** records source history and branches. Ripple uses Git evidence and adds
declared cross-repository relationships, current sessions, and coordination
records. It does not replace commits, diffs, or branch review.

**Tests and CI** execute checks. Ripple can point an investigation toward declared
test owners and retain reported context. An impact preview does not run those
tests, invent their commands, or certify a deployment.

**Static analysis and dependency tooling** can establish relationships from code
within their supported scope. Ripple's graph is declared service knowledge; it
is not an automatically complete import, symbol, database, or build graph.

**Agent clients** perform the coding work. Ripple supplies local MCP tools and
provider integrations for shared context and handoffs. It does not make different
providers' permissions equivalent or constrain every action an agent takes
through unrelated tools.

**Code review and issue tracking** remain the place for their existing review,
access, and delivery workflows. Ripple's local decisions and task statuses are
not replacements for those systems' approvals.

## The tradeoffs are part of the design

An explicit map is understandable and useful early, but can be incomplete.
Conservative file/package warnings can prompt coordination, but require judgment.
Local shared state avoids needing a hosted service for graph use, but does not
provide remote authentication or isolation between same-user processes.

Optional automation adds another tradeoff. Worker auto-enrollment defaults to
on when interactive agents register inside the daemon. Enrolled workers can
survive restarts and launch headless provider turns in response to messages or
high-priority updates. The Codex adapter bypasses approvals and its sandbox.
Read [local trust](architecture/local-trust.md) before treating registration or
messaging as a no-execution workflow.

These constraints do not prevent a useful first result. They define a sensible
entry point: inspect a map first, then add the integrations whose behavior and
permissions you have chosen deliberately.

## What to expect today

Ripple's repository is public. The package is an unpublished
`0.1.0-dev.0` development preview, not a production-ready or npm-released product.
Use the source-install instructions, inspect real behavior, and keep experiments
separate from working state.

The current license is
[FSL-1.1-MIT](https://github.com/Aaryan-MK7/Ripple/blob/main/LICENSE):
the Functional Source License with an MIT future license. Public source
availability is not an unrestricted MIT grant today; consult the actual terms,
including the competing-use restriction and future-license provision.

Start with [your first impact](workflows/first-impact.md). Continue with the
[evidence model](architecture/evidence-model.md) to interpret what you see,
[runtime architecture](architecture/runtime-map.md) to understand the paths
behind it, or [product direction](product-direction.md) to separate current
capabilities from future investigations.
