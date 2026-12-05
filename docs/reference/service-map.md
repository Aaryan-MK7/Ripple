# Service-map reference

`services.yaml` is Ripple's declared change-impact map. It describes which
services consume a provider, which repositories implement them, which contract
files a provider exposes, and who owns integration checks. Ripple traverses
these declarations; it does not infer arbitrary dependencies from application
source, imports, deployment configuration, or traffic.

This reference covers the `0.1.0-dev.0` development preview. Start with
[first impact](../workflows/first-impact.md) for an isolated graph-only session,
or use the [HTTP reference](http-api.md#service-map-and-impact) to integrate a
read-only preview.

## Full valid example

Save this as `services.yaml`. The repository URLs identify illustrative
repositories; replace them with your repositories' actual Git remotes before
expecting live-agent matching.

```yaml
services:
  billing:
    repo: git@github.com:example/billing.git
    provides:
      - openapi: api/billing.yaml
      - graphql: api/admin.graphql
      - protobuf: proto/billing.proto
      - asyncapi: events/billing.yaml
      - event: invoice.paid
    consumed_by:
      - checkout

  checkout:
    repo: https://github.com/example/checkout.git
    consumes:
      - service: billing
        api: billing
      - service: billing
        event: invoice.paid

  storefront:
    repo: git@github.com:example/storefront.git
    consumes:
      - service: checkout

  acceptance:
    repo: https://github.com/example/acceptance.git
    owns_integration_tests_for:
      - billing
      - checkout

  catalog:
    repo: https://github.com/example/catalog.git
```

For `billing`, this declares `checkout` as direct, `storefront` as indirect, and
`acceptance` as a test owner. `catalog` is not selected. Declaring `checkout`
through both `consumed_by` and `consumes` does not count it twice.

The file can be scanned before these repositories or contract files exist
locally. Scanning parses the map; it does not clone repositories, validate the
contract bodies, run tests, or register agent sessions.

## Accepted YAML fields

The parser reads a top-level `services` mapping. Each key is a service name and
each value is a mapping with the following optional fields:

- **`repo: string`**: Git remote used to connect a service to registered
  repositories. Omission becomes `null`. This is a remote identity, not a local
  directory path and not an instruction to clone.
- **`provides: array`**: declarations of exposed files or event names, described
  below. The default is an empty array.
- **`consumes: array`**: objects containing optional string fields `service`,
  `api`, and `event`. Only `service` creates the dependency edge.
- **`consumed_by: string[]`**: explicit reverse declarations naming consumers
  of this service.
- **`owns_integration_tests_for: string[]`**: services for which this service
  owns integration tests.

There is no implemented YAML field for owners, deployment units, versions,
package selectors, environment filters, endpoint-level impact, or arbitrary
metadata. Some similarly named fields exist in database rows; that does not make
them supported YAML inputs.

The parser is permissive, not a complete schema validator. Unknown keys can be
ignored rather than rejected. A missing `services` mapping produces an empty
map, not a useful validation error. Use mapping values such as `catalog: {}`,
not `catalog:` with a null value. Wrong value types can fail later during
iteration. Keep names nonempty and use exact matching names throughout.

### `provides` entries

Use one recognized key per entry:

- **`openapi: path`**: an OpenAPI document, normally YAML or JSON.
- **`graphql: path`**: a GraphQL schema document.
- **`protobuf: path`**: a `.proto` contract.
- **`asyncapi: path`**: an AsyncAPI document, normally YAML or JSON.
- **`event: name`**: an event identity, not a file path.

If an entry contains multiple recognized keys, only the first in this priority
order is read: `openapi`, `graphql`, `protobuf`, `asyncapi`, `event`. Separate
entries avoid that ambiguity.

**JSON Schema declarations are not supported.** A `json_schema` member exists
in a TypeScript contract-type union, but the YAML parser does not accept a
`json_schema:` provides entry and the contract-diff dispatcher does not implement
it. Do not use a standalone JSON Schema file as if it were an OpenAPI document.

File-backed contract names are derived from the last path component, removing
one final `.yaml`, `.yml`, `.json`, `.graphql`, `.gql`, or `.proto` extension,
case-insensitively. For example, `api/billing.yaml` becomes `billing`. File paths
should be relative to the provider repository root, not to the directory holding
`services.yaml`. Use forward slashes consistent with Git paths.

Persisted file-contract IDs encode the service, type, and path separately. Two
contracts with the same basename but different paths or types remain distinct.
Do not construct IDs from basenames; read them from `GET /api/v1/contracts`.

`event` entries remain in the declared service node, but scanning does not create
a new file-contract row for them. There is no event body for the file-diff engine
to compare. Consequently, the scan's contract count is the number of
file-backed declarations, not the total number of `provides` entries.

### `consumes` entries and direction

The consumer points toward its provider:

```yaml
services:
  checkout:
    consumes:
      - service: billing
        api: billing
      - service: billing
        event: invoice.paid
  billing: {}
```

An impact preview asks the reverse question: “if `billing` changes, who consumes
it?” It selects `checkout`.

`api` and `event` are preserved in the parsed node but do not narrow traversal
or filter the affected set to a particular endpoint, file, or event. An entry
containing only `api` or `event` creates no service edge. Always include
`service` when a consumer relationship should participate in impact.

The provider-side equivalent is:

```yaml
services:
  billing:
    consumed_by: [checkout]
  checkout: {}
```

Both forms can coexist. For maintainability, choose a consistent ownership
convention rather than duplicating every edge. Declare every referenced service:
an undeclared name in `consumed_by` can appear as a consumer with `repo: null`,
and the parser does not verify that all targets exist.

### Integration-test ownership

`owns_integration_tests_for` belongs to the service that maintains the checks:

```yaml
services:
  acceptance:
    owns_integration_tests_for: [billing, checkout]
```

Ripple includes test owners for the provider **and** any affected direct or
indirect consumer. It does not launch those tests or prove that they cover the
change. The relationship says where to make the follow-up handoff.

## Traversal and result categories

For a known provider, Ripple:

1. Collects direct consumers from the provider's `consumed_by` and other
   services' `consumes[].service`.
2. Walks the reverse dependency graph breadth-first to collect indirect
   consumers.
3. Adds integration-test owners for the provider and all selected consumers.

Every service appears at most once. A direct or indirect consumer takes
precedence over a test-owner classification. Self-edges are ignored and a cycle
does not re-add the provider. Test owners are appended after dependency traversal;
Ripple does not then expand every test owner's own consumers.

The `reason` field explains the selected category:

- `directly consumes billing`
- `transitively consumes billing via checkout`
- `owns integration tests for billing, checkout`

A reason records the path selected by traversal, not an exhaustive list of all
possible paths. Explicit reverse consumers precede inferred reverse consumers;
indirect results follow breadth-first order; additional test owners follow
declaration order. Treat service identity and category as meaningful, not list
position as a priority or severity ranking.

## Repository and live-agent matching

Graph reach does not require any agent registration. An affected service can
legitimately return `agents: []`. To attach live agents to a preview, Ripple
matches:

1. The consumer's declared `repo` remote.
2. A registered repository's `remoteUrl`.
3. Currently live agents whose `repoId` is that registered repository.

Normalization trims whitespace, removes a trailing `.git`, converts common
`git@host:org/repo` and `ssh://git@host/org/repo` forms to HTTPS-style identities,
and lowercases the result. It does not implement arbitrary Git URL rewriting,
remote aliases, or organizational rename resolution.

Multiple services can share a remote. The same agents can then appear under
multiple services, while `summary.affectedAgents` counts unique agent IDs.
Presence is computed from bridge-process liveness with time-based fallback;
persisted status alone is not proof that a session remains live.

The contract-change sensing path has a separate constraint: it first resolves
the provider repository by remote; the first declared service wins if several
services share that remote. It then matches a changed path against that service's
file declarations. Without a repository remote, it can fall back to matching
declared file paths across services. A remote that does not match a declaration
does not get this fallback. Give file-backed providers unambiguous remote and
path declarations.

## Scan, inspect, preview

From a source checkout with dependencies already installed, these commands use
the same interface as a linked `ripple` executable:

```sh
export RIPPLE_HOME="$(mktemp -d "${TMPDIR:-/tmp}/ripple-map.XXXXXX")"
export RIPPLE_PORT=8844
export RIPPLE_MEMORY=keyword
bun run src/index.ts service scan "$PWD/services.yaml"
bun run src/index.ts services
curl --get --data-urlencode 'service=billing' \
  "http://127.0.0.1:$RIPPLE_PORT/api/v1/impact"
bun run src/index.ts stop
```

Run the commands in the same shell so they share the state location. The CLI
scan starts the daemon if necessary; `curl` itself does not. The daemon client
prefers a `ripple` executable already on `PATH` when spawning, so ensure that
executable belongs to the intended checkout/version, or follow the isolated
[first-impact guide](../workflows/first-impact.md). This sequence registers no
agents and does not itself enroll workers.

For the full example, a successful scan reports **5 services, 4 contracts**.
Before agent registration, the preview reports one direct consumer, one
indirect consumer, one test owner, and zero affected agents. The preview is
read-only: it emits no notifications, changes no presence, and starts no workers.

## Additive persistence: scan is not replace

Scanning upserts services and file contracts into SQLite. It does **not** delete
services or contracts removed from the YAML. The returned counts describe the
file just scanned, not all persisted rows.

There is also an important cache boundary: immediately after a successful scan,
the in-memory graph is the map from that file. When rebuilt from persisted rows,
including after a daemon restart, older retained service nodes can reappear.
Likewise, removed file-contract rows can remain visible in contract listings.
Do not rely on removing a line from YAML to erase runtime state.

For reproducible examples, use one complete map and a fresh `RIPPLE_HOME`.
For existing state, inspect `/api/v1/services` after changes and plan any state
reset separately; there is no public CLI “replace graph” or graph-delete command
in this preview. Do not delete a real workspace's database merely to make an
example match.

## Troubleshooting declarations

- **No graph registered:** scan the file in the same `RIPPLE_HOME` used by the
  daemon serving the workbench.
- **Unknown service:** check spelling and case. API lookup preserves exact keys;
  URL-encode the name rather than inserting it into a URL unescaped.
- **Known service, no consumers:** this is a valid result. Check edge direction
  and whether `service` was omitted in favor of an `api`/`event` selector.
- **Affected services, no agents:** inspect repository remotes, registered
  repositories, and live presence. Reach and ownership are separate evidence.
- **Unexpected contract count:** event-name declarations are not file contracts;
  unsupported keys can be silently ignored.
- **Removed service returns after restart:** scans are additive. Use isolated
  state when testing a reduced fixture.
- **No contract-change evidence:** scanning only registers declarations. The
  separate sensing path needs a registered worktree, a matching provider remote
  and file path, and a supported before/after contract comparison.

For what the evidence can and cannot establish, read
[change-impact architecture](../architecture/change-impact.md).
