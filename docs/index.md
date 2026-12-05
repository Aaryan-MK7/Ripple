---
layout: home
hero:
  name: Ripple
  text: See what a change sets in motion.
  tagline: A billing contract changes. Who depends on it? Who is working there? What needs a handoff? Bring declared service relationships and current coding sessions into one local workbench.
  image:
    src: /ripple.svg
    alt: Ripple
  actions:
    - theme: brand
      text: Get your first result
      link: /workflows/first-impact
    - theme: alt
      text: Why Ripple?
      link: /why-ripple
    - theme: alt
      text: Browse the source
      link: https://github.com/Aaryan-MK7/Ripple
features:
  - title: See the reach, not just a count
    details: Trace direct consumers, transitive consumers, and integration-test owners from a declared provider. Read why each service appears, and distinguish missing evidence from a clean bill of health.
    link: /architecture/change-impact
    linkText: How impact works
  - title: Put the current work beside it
    details: See registered agents, branches, task ownership, reported conflicts, and review requests. Find a live session to contact—or see that no matching session is present.
    link: /workflows/workbench-tour
    linkText: Tour the six views
  - title: Make the next action explicit
    details: Send a targeted handoff, continue a conversation, record a scoped decision, or save context. Inspecting impact never silently becomes a message or a worker job.
    link: /workflows/contract-change
    linkText: Follow a change
---

## Your edit is local. Its consequences may not be.

A provider response, an event schema, and a consumer adapter can live in different
repositories and be handled by different coding sessions. Reviewing each change
in isolation leaves a practical question unanswered: **what else should I inspect
before this moves forward?**

Ripple gives that question a place to live. Declare the relationships you know,
choose a provider, inspect the reached services and the reasons, then decide
whether to contact someone, update work, or investigate further.

It complements your Git workflow, tests, and agent clients. It does not replace
them, infer every dependency, or decide that a merge is safe.

## Follow one concrete change

![Billing reaches checkout directly, storefront through checkout, and acceptance through integration-test ownership, while catalog is disconnected.](./public/images/impact-map.svg)

Suppose billing removes a response field. In the included commerce map:

1. **Checkout** appears because it declares that it consumes billing.
2. **Storefront** appears because it consumes checkout, which consumes billing.
3. **Acceptance** appears because it declares integration-test responsibility.
4. **Catalog** is not reached because no relevant connection is declared.

Those are evidence categories, not four levels of risk. A live agent may be
working in one of these repositories, or none may be registered. The workbench
keeps those facts separate.

![Impact lab showing billing’s declared consumers, their reasons, and matching live-agent presence.](./public/images/workbench-impact.png)

*Current UI with isolated synthetic verification data, not a real team’s activity.*

The [first-impact guide](./workflows/first-impact.md) reproduces the graph result
without a model or any registered agents. The
[contract-change walkthrough](./workflows/contract-change.md) explains how to take
that evidence into a deliberate handoff and subsequent verification.

## Choose your starting point

### “I want to understand whether Ripple fits my work”

Read [Why Ripple](./why-ripple.md) for the problem, audience, practical scenarios,
and tradeoffs. Then take the [workbench tour](./workflows/workbench-tour.md) to
see what the six views expose and what their actions actually do.

### “I want to run it and see a real result”

Follow [your first impact](./workflows/first-impact.md). You will install from
source, select isolated state, load the commerce example, and inspect an expected
result. No provider login, cloud account, or external model is needed for that
path. Use the [local lab](./workflows/local-lab.md) for a more deliberate rehearsal.

### “I already use coding agents”

Start with [connecting agents](./workflows/connect-agents.md), understand
[Claude session hooks](./workflows/claude-hooks.md) if applicable, and read
[worker sessions](./workflows/worker-sessions.md) before enabling unattended work.
Worker auto-enrollment is on by default; a connected repository is a different
trust decision from a read-only impact preview.

### “I need an integration contract”

Use the [CLI](./reference/cli.md), [MCP tools](./reference/mcp-tools.md), and
[HTTP API](./reference/http-api.md) references. The
[service-map schema](./reference/service-map.md) explains what the graph accepts;
[configuration](./reference/configuration.md) explains state, defaults, and
optional integrations.

## From a finding to a handoff

A useful investigation does not stop at “three services are affected.”
It should explain the changed contract, the declaration that led to a consumer,
the session or ownership gap found there, and the specific follow-up requested.

Ripple’s conversations, tasks, scoped decisions, and
[session memory](./workflows/session-memory.md) support that continuity.
Messages do not become authorization because they sound authoritative, and an
agent-authored decision does not become owner-verified by changing its status.

![Attention view with synthetic conflict evidence, blocked work, review requests, and a draft decision.](./public/images/workbench-attention.png)

Need the same workspace in a terminal? [Terminal watch](./workflows/terminal-watch.md)
uses the local runtime too; it is not a separate set of project records.

## Local by default, explicit about trust

The runtime binds to `127.0.0.1`, stores workspace data in SQLite, and serves the
browser, CLI, REST, and MCP interfaces from one local system. Keyword memory
uses local full-text search. Optional semantic recall and provider execution
have additional dependencies and may cross that local-only data boundary.

The [runtime map](./architecture/runtime-map.md) explains the components.
[Local trust](./architecture/local-trust.md) covers same-user processes, outbound
text checks, worker permissions, and why loopback protection is not remote
authentication.

## An implemented preview, not a finished promise

Ripple’s source is public; the package is an unpublished development preview.
Declared impact, the six-view workbench, local interfaces, and session workflows
are implemented. Graph reconciliation, general source inference, production
readiness, and authenticated remote workspaces should not be inferred from that.

Read [the evidence model](./architecture/evidence-model.md) for what each record
can establish, and [status and direction](./product-direction.md) for current
constraints and future investigations. If something does not behave as expected,
start with [troubleshooting and FAQ](./troubleshooting.md).
