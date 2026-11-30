---
layout: home
hero:
  name: Ripple
  text: See what a change sets in motion.
  tagline: A local change-impact workbench. Trace service dependencies, find the people and agents affected, and inspect the evidence before you coordinate a change.
  image:
    src: /ripple.svg
    alt: Ripple
  actions:
    - theme: brand
      text: Run locally
      link: /guide/getting-started
    - theme: alt
      text: How impact works
      link: /ripple_spec
    - theme: alt
      text: GitHub
      link: https://github.com/Aaryan-MK7/Ripple
features:
  - title: Follow the impact
    details: Select a service and inspect direct consumers, transitive dependants, and integration-test owners, each with an explicit selection reason.
  - title: Find active ownership
    details: Match registered repository remotes to live agents. See ownership gaps without inventing activity or notifying anyone merely by looking.
  - title: Coordinate deliberately
    details: Keep conflicts, tasks, decisions, chat, and operator actions in the same live workbench, backed by local SQLite storage.
---

## Evidence before orchestration

Ripple's impact explorer is read-only. It uses your declared service graph; it does
not claim to infer arbitrary code dependencies, database lineage, or merge safety.
The coordination runtime remains available through REST, MCP, and the CLI.

This is an **unreleased development snapshot**. Run from source; no npm package,
cloud account, or LLM is needed for the default workbench.

Read the [architecture](/ripple_spec) and [current roadmap](/roadmap) for the
boundary between implemented behavior and future work.
