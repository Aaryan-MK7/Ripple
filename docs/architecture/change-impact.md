# Follow a change through the map

An impact preview starts with one exact question: **if this provider changes,
which declared consumers and integration-test owners should I inspect, and which
live sessions are working in their repositories?**

The answer combines a service map with current presence. It does not need a model,
a provider login, an active coding session, or a breaking change to exist first.
That makes it useful before implementation: a maintainer can discover the review
surface while the proposed change is still a plan.

![Billing reaches checkout directly, storefront transitively, and acceptance through test ownership; catalog is outside the declared path.](../public/images/impact-map.svg)

The diagram describes declared reach, not a trace of network traffic. In the
commerce example at `examples/commerce-map/services.yaml`, a billing preview
finds checkout, storefront, and acceptance. Catalog is an unaffected control
**within this map**; Ripple has not proved that its source is independent.

## From YAML to an indexed graph

`src/impact/graph.ts` parses service keys, repository remotes, provided contracts,
consumer declarations, explicit reverse declarations, and test ownership. The
important direction is:

- A consumer's `consumes: [{ service: billing }]` means it depends on billing.
- A provider's `consumed_by: [checkout]` describes that same direction from the
  opposite side.
- `owns_integration_tests_for: [billing]` identifies a test owner, not another
  runtime consumer.

The graph builds reverse dependency, normalized-remote, and test-owner indexes.
Impact follows the reverse dependency index from provider to consumer; it does
not follow the provider's own upstream dependencies.

An `api` or `event` value can describe a consumer declaration, but the current
traversal uses its `service` value. Do not expect field-level or endpoint-level
filtering of impact. A declaration without a usable service relationship does
not become a precise dependency merely because it names an API.

The accepted file-backed declarations are OpenAPI, GraphQL, Protobuf, and
AsyncAPI. Event-name declarations have no file body to compare. JSON Schema
declarations are not supported by the YAML parser or diff dispatcher, even though
an internal contract type includes `json_schema`.

## What a scan changes

Scanning is a write: `src/impact/contracts.ts` reads the YAML on the daemon's
filesystem and transactionally upserts services and file-backed contract records
in SQLite. It does not clone the repositories in the map or prove that the
declared contract files exist in every checkout. File-contract identifiers encode
the service, format, and complete path so matching basenames do not collide.

Treat the scan as **additive persistence, not authoritative reconciliation**.
Services and contracts omitted from a later file are not generally deleted.
Updating a service replaces its stored node metadata, but removing a service or
contract declaration is not a reliable cleanup operation.

There is also an in-process distinction worth knowing: immediately after a scan,
the graph cache contains that scanned file. When the cache is rebuilt from
SQLite, including after a restart, previously persisted service nodes may be
loaded again. Scanning several partial files is therefore not a supported
replacement for maintaining one complete intended map.

For a reproducible evaluation, use a fresh `RIPPLE_HOME` and one complete file.
Do not erase a working database to repair a demonstration; it also contains
sessions, messages, decisions, and memory. See
[troubleshooting graph state](../troubleshooting.md#removed-services-or-contracts-return-after-a-scan).

## The traversal, step by step

`ServiceGraph.resolveConsumers()` returns one classified result per reached
service:

1. **Direct consumers first.** The graph unions the provider's explicit
   `consumed_by` names with services that declare `consumes` edges to it. Duplicate
   edges do not create duplicate results.
2. **Transitive consumers next.** A cursor-based breadth-first queue visits the
   consumers of those consumers. A visited set prevents cycles from running
   forever or adding the origin as its own consumer.
3. **Test owners last.** The graph finds services that own integration tests for
   the provider or any reached consumer. A service already classified as a
   consumer keeps that classification rather than becoming a second result.

For billing → checkout → storefront, the reasons are
`directly consumes billing` and
`transitively consumes billing via checkout`. Acceptance can appear with
`owns integration tests for billing, checkout`.

These reasons explain selection, not every possible path. When several paths
reach a service, the resolver keeps the first discovered reason. Test owners are
added after consumer traversal; their own consumers are not then explored as a
new downstream branch.

A reverse declaration can name a service that has no node of its own. The
resolver can still return that name with a null repository. Define the node if
you want its repository, further edges, or ownership to be useful.

## Add live sessions without changing the graph

`src/impact/impact.ts` matches consumer repository remotes to registered
repositories, then attaches currently live agents from those repositories.
Normalization trims whitespace, removes a trailing `.git`, normalizes common
Git SSH forms to HTTPS form, and lowercases the result. It is comparison logic,
not a remote fetch or repository-access check.

Consequences for interpreting the result:

- A declared consumer appears even if its checkout has never been registered.
  Its `agents` array is simply empty.
- A service with `repo: null` can participate in reach but cannot match a session
  by remote.
- Several services can match the same live session when they share a repository.
  The top-level affected-agent count deduplicates agent IDs across results.
- The provider's sessions are not included merely for working on the origin.
  The count describes sessions matched to reached consumers and test owners.
- Names, capabilities, and branches are context. Matching does not establish
  code ownership, availability to take work, or human approval.

Presence is computed at read time; an old registration alone does not count.
The [evidence model](evidence-model.md#presence-is-current-context-not-permanent-ownership)
explains process liveness, heartbeat fallback, and stale sessions.

## Query and inspect the result

With a runtime already running and the commerce map scanned, these are read-only
HTTP requests. Set `RIPPLE_URL` to that runtime's actual loopback address:

```sh
RIPPLE_URL=http://127.0.0.1:7735
curl --fail-with-body "$RIPPLE_URL/api/v1/services"
curl --fail-with-body --get \
  --data-urlencode 'service=billing' \
  "$RIPPLE_URL/api/v1/impact"
```

The response has `provider`, `consumers`, and `summary`. Each consumer has
`service`, `repo`, `kind`, `reason`, and `agents`. The summary uses the actual
returned names `direct`, `indirect`, `testOwners`, and `affectedAgents`; a result's
`kind` is `direct`, `indirect`, or `test_owner`.

In fresh commerce-example state with no registrations, expect one direct
consumer, one indirect consumer, one test owner, and zero affected agents.
Selecting catalog succeeds with an empty consumer list. An unknown service is
not equivalent to catalog:

- Missing or whitespace-only `service`: HTTP 400.
- No usable registered graph: HTTP 404 with scan guidance.
- Unknown service key: HTTP 404 with registration guidance.
- Known service with no downstream declarations: HTTP 200 and zero counts.

Service lookup preserves the exact key, including significant spaces. Use URL
encoding rather than manually joining names into query strings.

## Inspection does not start a handoff

The impact function does not route events, create messages or deliveries,
persist warnings, heartbeat agents, change tasks, or start workers.
`tests/impact-api.test.ts` checks this with SQLite query-only mode, unchanged
agent rows, event subscriptions, and spawn spies.

This boundary applies to the preview request, not to everything an existing
daemon may be doing concurrently. Startup can reconcile already enrolled
workers; registered sessions can be sensed in the background. Use the
[isolated first-impact workflow](../workflows/first-impact.md) to evaluate the
graph without registering agents or reusing machine state.

After inspection, choose a separate action: ask a consumer maintainer about
compatibility, request a review, or record a rollout decision. The map narrows
where to investigate. Source review and appropriate checks still determine
whether the change is acceptable.
