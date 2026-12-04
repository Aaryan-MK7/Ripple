# What counts as evidence

Ripple separates **declared reach**, **observed work**, and **explicit intent**.
They answer different questions; the UI should never make one look like another.

## Declared reach: Impact lab

A scanned service graph records providers, consumers, test ownership, contract
paths, and repository remotes. The preview walks those edges and labels a service
as a direct consumer, transitive consumer, or integration-test owner. Every match
includes a reason. Cycle-safe traversal does not include the origin as its own
consumer, and affected-agent totals count unique sessions.

The absence of a declared edge is not evidence that code is independent. Ripple
does not infer symbol imports, database lineage, deployment order, or merge safety.
See [change-impact traversal](/architecture/change-impact).

## Observed work: Signal log and Attention

The runtime polls registered Git worktrees. It can compare changed files and
packages, detect relevant contract changes, and record signals for affected agents.
Same-file overlap is high severity. Same-package overlap is medium severity and
can be dismissed; a stable fingerprint prevents the same warning repeating every
poll. Resolved overlap can clear a warning.

A warning means inspect the evidence. It is not a statement that every overlapping
edit conflicts semantically. A routed event is also not proof that an agent read it;
`sync` and the integration hooks are the consumption path.

## Explicit intent: tasks, decisions, and messages

- **Tasks** record ownership, blockers, handoffs, and review requests.
- **Decisions** retain scoped choices and their status. Only owner-verified records
  carry verified owner provenance; chat cannot grant that provenance.
- **Conversations** carry questions and replies. They are not a substitute for the
  decision ledger or a saved handoff.
- **Memory** retains scoped facts and episodes for later recall. It is context,
  never an authority source.

## Presence is a projection

A registered session is not necessarily live. Local bridge-process liveness is
the primary signal, with heartbeat fallback for clients without a PID and an
absolute age cap. Read views compute current presence without writing merely
because an operator opened the workbench.
