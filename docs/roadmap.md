# Ripple's direction

Ripple is an unreleased development workbench, not a continuation of another
product's release numbering, npm package, distribution channels, or deployment claims.

## Current focus

- Read-only service impact previews with dependency evidence and live ownership.
- A distinct responsive dashboard for impact exploration and human coordination.
- Indexed reverse-graph traversal and batched agent capability reads.
- Isolated Ripple configuration, SQLite state, MCP registration, and CLI.
- Regression tests for routing, liveness, cyclic dependencies, and browser-origin boundaries.

The runtime also includes passive Git sensing, contract diffs, conflicts, tasks,
decisions, direct chat, keyword memory, and optional provider adapters. Those are
supporting capabilities, not evidence that deeper semantic analysis is implemented.

## Next candidates — not implemented

1. **Graph lifecycle:** make additive versus authoritative scans explicit, then add
   safe deletion/reconciliation and source provenance for each graph entry.
2. **File-to-service evidence:** map changed paths to explicit owners and contracts
   before attempting AST-based inference. Display confidence and source evidence.
3. **Actionable verification plans:** suggest existing consumer/test-owner checks
   from repository configuration; never invent test commands or auto-run them.
4. **Saved change investigations:** persist a selected provider, relevant evidence,
   and operator notes without converting a preview into a broadcast.
5. **Measured scale budgets:** benchmark large service graphs and dashboards with
   repeatable datasets, memory limits, and cold/warm timings.

## Explicitly outside the current claim

No database-lineage inference, arbitrary symbol graph, readiness score, authenticated
remote collaboration, automatic deployment approval, or published npm distribution.
A new feature should ship with a precise data boundary, tests for false positives,
and a small reviewable commit rather than a broader marketing claim.
