# Where Ripple goes next

Ripple's focus is the path from a change to a well-informed next action:
**declare relationships, inspect reach, examine evidence, make a deliberate
handoff, and retain context**.

A feature earns a place when it makes that loop more understandable or reliable.
The goal is not to accumulate activity feeds, turn every observation into a
notification, or make a preview look like an approval.

This page separates implemented behavior from constraints and possible future
work. It is not a release schedule or a promise that any investigation below
will ship.

## Current status

Ripple is a public repository with an unpublished `0.1.0-dev.0` development
preview. Source installation and local evaluation are the supported story in
this handbook. It is not production-ready, not an npm release, and not an
authenticated remote collaboration service.

The project uses
[FSL-1.1-MIT](https://github.com/Aaryan-MK7/Ripple/blob/main/LICENSE), not an
unrestricted MIT license today. The license's own terms govern use and its
future MIT grant.

## Implemented: a useful local investigation loop

### Declared-service impact before any agent connects

The service map describes providers, consumers, repository remotes, and
integration-test ownership. A read-only preview follows direct and transitive
consumer relationships, adds test owners, retains reasons, and matches live
sessions by normalized repository remote.

This works without a model. A useful evaluation is the billing → checkout →
storefront example with acceptance as test owner and catalog as a disconnected
control. The result explains the supplied map, not every dependency in the
source.

### Observed work alongside declared reach

The daemon senses registered Git worktrees and can record file-change signals,
same-file/package overlap warnings, and supported contract-change evidence.
OpenAPI, GraphQL, Protobuf, and AsyncAPI comparisons run in-process.

These are bounded signals, not a semantic merge engine. A warning has evidence
to inspect; a quiet queue is not proof of compatibility.

### Explicit coordination and retained context

Tasks record work and blockers. Review and handoff requests emit coordination
signals. Conversations support targeted messages and replies; decisions retain
chosen constraints and separate owner provenance. Keyword memory stores scoped
facts and episodes for future sessions.

The workbench exposes these through six views. CLI, REST, and the eight MCP
tools provide other local entry points to the same runtime. Optional provider
adapters and semantic-memory integration extend that workflow, with additional
execution and data-flow considerations.

## Current constraints worth designing around

**Graph lifecycle is additive.** Scanning a changed file upserts rows rather
than deleting every omitted service or contract. The last-scan cache and a graph
rebuilt from retained SQLite rows can differ. Maintain a complete intended map
and use isolated state for repeatable demonstrations.

**The graph is declared, not inferred from arbitrary source.** API/event
descriptors do not produce selector-aware impact. There is no automatic
source/symbol/database graph, deployment lineage, or complete runtime-call map.
JSON Schema declarations are not supported.

**Presence is session context, not verified ownership.** A live match says a
session is associated with a repository. It does not prove a maintainer accepted
responsibility or that the session's claimed capabilities were validated.

**Status and acknowledgment are narrower than completion.** A handoff request
does not transfer a task automatically. `sync` refreshes presence and
acknowledges returned inbox items; acknowledgment does not prove the work was
understood. Activating a decision does not grant owner verification. Current
decision scope matching is text-based rather than a typed policy model.

**Local trust is not multi-user access control.** Loopback host/origin guards
reduce browser exposure but do not authenticate same-user processes. Scanning
of sensitive text is heuristic and route-specific rather than uniform across
all transports and stores.

**Provider automation is a separate trust decision.** Worker auto-enrollment
defaults to `true`, with `maxConcurrent: 8` and `pruneDays: 14`. Existing enrollment
is reconciled on startup. In particular, Codex headless turns bypass approvals
and the provider sandbox. Optional external embedders can receive memory text.
Read [local trust](architecture/local-trust.md) before enabling or reusing these
paths.

## Future investigations

### Reviewable graph lifecycle

An authoritative map update should make removals explicit, explain where each
relationship came from, and show the operator what will be retired before
changing persisted state. That is preferable to silently treating an incomplete
scan as the new truth.

Useful evidence for this work would include tests for file removal, renamed
services and contracts, multiple map sources, cache reloads, and retention of
historical event references. The present additive scan is not that solution.

### Better connection from changed paths to declared services

A repository can host several services. Making path-to-service ownership
reviewable would improve which declared contracts and consumers are relevant to
a particular edit. It should precede broad claims about source inference.

The design question is how to explain an association, handle ambiguous ownership,
and let a maintainer correct it—not how to hide uncertainty behind a confidence
badge.

### Verification evidence with provenance

An investigation would be stronger if it could refer clearly to existing
consumer and test-owner checks: what ran, against which revision, with which
result, and who supplied the evidence.

That does not imply running commands when a preview opens. Any execution needs
an explicit action and its own trust boundary. A service's test-owner declaration
alone is not a command specification or a successful check.

### Resumable investigations

Saving an origin, relevant reasons, notes, and follow-up context could help an
operator revisit a multi-repository change without reconstructing the discussion.
The hard part is preserving the difference between a saved observation and
current live state.

A saved view must not silently become a notification, worker job, or stale
claim that a prior agent is still available.

### Measured behavior at larger scale

Repeatable cold/warm graph queries, realistic repository sensing, memory use,
and UI behavior should be measured together. A traversal regression on a
synthetic chain is useful evidence for that algorithm, not a whole-system
performance guarantee.

Publish a reproducible fixture, hardware/runtime context, and limitations before
making efficiency claims. There are no promised speedups or generalized
productivity percentages in this direction.

### Clearer execution and transport guarantees

Worker enrollment, provider permission differences, and route-specific guards
should stay visible as integrations evolve. Future work can investigate more
explicit enrollment decisions and more consistent interface guarantees without
pretending those changes exist today.

Any such work needs tests of negative guarantees as well as success paths:
inspection must remain inspection; an unverified input must not acquire
provenance; a failed action must not be presented as completed.

## What the project does not claim

Ripple does not claim automatic merge or deployment approval, an all-knowing
dependency graph, verified ownership from presence alone, secure remote
multi-tenancy, or equal isolation across provider CLIs.

Passing repository tests or improving this handbook does not make the project
complete. Validation should name the checks actually run and distinguish local
fixtures, mocked provider behavior, optional-memory integration, and live
provider execution. Previously observed test counts are not permanent release
guarantees.

For practical use, start with [why Ripple](why-ripple.md) and
[your first impact](workflows/first-impact.md). For contributions, use the
[architecture map](architecture/runtime-map.md) to find the right boundary and
the [evidence model](architecture/evidence-model.md) to preserve its meaning.
