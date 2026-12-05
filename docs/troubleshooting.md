# Troubleshooting and FAQ

Diagnose the layer that supplied the result: runtime connection, declared graph,
repository matching, live presence, delivery state, or optional provider/memory
integration. An empty list means something different at each layer.

Start with read-only checks. Do not delete `~/.ripple/`, register dummy agents,
or launch a provider merely to find out why an impact preview is empty.

## Establish which runtime you are inspecting

From the Ripple source checkout:

```sh
bun run src/index.ts --version
bun run src/index.ts status
bun run src/index.ts workbench --print
```

These commands show the source version, local runtime status, and workbench URL
without the normal API client's auto-start path. `workbench --print` can print
an address even if no runtime is running; it is not a health check.

For an already running runtime, set the actual address and query health:

```sh
RIPPLE_URL=http://127.0.0.1:7735
curl --fail-with-body "$RIPPLE_URL/health"
```

Expect JSON with `ok: true`, `service: "ripple"`, a version, and a timestamp.
Connection refused is a connection problem, not an empty graph. An unexpected
version may mean the source command and running daemon come from different
checkouts.

Check that the daemon and client use the same `RIPPLE_HOME`. State defaults to
`~/.ripple/`; the first-impact walkthrough uses isolated state and may use port
`8844`. Shell exports do not automatically appear in another terminal. The
client discovers a running runtime through the lock in its selected state
directory; setting only a port in the wrong shell does not select the intended
database.

Many other CLI commands, including `services`, `agents`, and `workers`, can
auto-start the daemon. Starting reused state can reconcile existing worker
enrollment. Inspect configuration first if execution is not intended.

## Graph and impact results

### No service graph is registered

**Symptom:** Impact lab has no services, or an impact request returns HTTP 404
with scan guidance.

**Check:** Does `GET /api/v1/services` return the services you expected? A new
database is empty. Registering a repository or agent does not infer a service
graph from its source.

**Action:** In the same isolated environment used to start the runtime, scan the
complete example from the Ripple checkout:

```sh
bun run src/index.ts service scan "$PWD/examples/commerce-map/services.yaml"
bun run src/index.ts services
```

Scanning writes declarations to SQLite. Expect five services and one file-backed
contract from this example, then inspect billing in Impact lab. No agent
registration is needed. If the runtime was not already running, these commands
can start it; use [your first impact](workflows/first-impact.md) for the complete
isolated sequence.

The scanner reads a path on the daemon's filesystem, not uploaded YAML content
or a remote URL. An absolute path avoids ambiguity about the daemon's working
directory.

### Scan failed, or loaded fewer contracts than expected

**Symptom:** The scan returns HTTP 400 or reports counts that do not match the
intended map.

Read the returned error first. A nonexistent/unreadable file and malformed YAML
are different problems. Use a top-level `services` mapping and the accepted
fields in the [service-map reference](reference/service-map.md).

The parser accepts provided OpenAPI, GraphQL, Protobuf, AsyncAPI, and event-name
declarations. Event names do not create diffable file-contract rows. JSON Schema
declarations are unsupported. Unrecognized keys do not become supported merely
because the YAML is syntactically valid, and the parser is not a comprehensive
schema validator.

A successful scan counts declarations processed from that file. It does not
prove the repository remotes are reachable, fetch the repositories, or validate
every declared contract file on disk.

### Unknown service

**Symptom:** `GET /api/v1/impact` returns HTTP 404 naming an unknown service.

List registered services and use the exact YAML key, not a display name,
repository basename, or contract name. Lookup preserves significant spaces and
punctuation. Let curl encode the query:

```sh
curl --fail-with-body --get \
  --data-urlencode 'service=billing' \
  "$RIPPLE_URL/api/v1/impact"
```

Missing or whitespace-only input is HTTP 400. An unknown key is HTTP 404.
A known disconnected service is a successful HTTP 200 with zero counts.

### A known service has no downstream results

**Check the direction.** A consumer declares `consumes: [{ service: provider }]`.
Previewing the provider finds the consumer; previewing the consumer does not
automatically show that upstream provider.

Check the provider's optional `consumed_by` and test owners'
`owns_integration_tests_for` declarations too. An `api` or `event` descriptor
alone is not an inferred service edge. The current preview follows service
relationships rather than filtering individual endpoints or event payloads.

In the commerce example, catalog intentionally has no downstream reach.
That result means “none declared in the graph used for this query,” not “source
analysis proved isolation.”

### Removed services or contracts return after a scan

**Cause:** scans are additive, not an authoritative replacement operation.
Omitted service and contract rows are not generally deleted. Immediately after
a scan, the in-memory graph uses that file; rebuilding the cache from retained
SQLite rows, including after a restart, can expose earlier service nodes again.
The service/contract listing also reads persisted rows.

**Action:** Keep one complete intended map rather than relying on a sequence of
partial files to reconcile state. For a clean evaluation, create a new isolated
state directory and scan that map there.

Do not delete a working database as a casual repair: it also holds decisions,
messages, task history, and memory. There is no documented authoritative
graph-prune command in this preview. See
[graph lifecycle details](architecture/change-impact.md#what-a-scan-changes).

### Reach looks duplicated or a test owner has another label

Each reached service appears once. Direct classification takes precedence over
transitive classification; an existing consumer is not added again as a test
owner. A service reachable through several paths retains the first discovered
reason, not a list of every path.

Several services in one repository can show the same agent chips. The top-level
`affectedAgents` total counts unique agent IDs, not the sum of chips across all
services. Test owners are added after consumer traversal; their own consumers
are not expanded as a new branch.

## Sessions, presence, and observed work

### Services appear, but no agents are matched

That is expected in graph-only use. The example remotes under
`github.com/example/` are illustrative; they do not match arbitrary local
checkouts.

For an intentionally connected session, check:

1. The reached service has a repository remote.
2. The repository was registered in this runtime, not another `RIPPLE_HOME`.
3. Its registered remote corresponds to the declared remote. Common SSH/HTTPS
   forms normalize, but renamed repositories, forks, extra URL components, or
   different hosts may not.
4. The session is currently live, not just present in the historical roster.

Use these GETs against the already running runtime:

```sh
curl --fail-with-body "$RIPPLE_URL/api/v1/repos"
curl --fail-with-body "$RIPPLE_URL/api/v1/agents?includeOffline=true"
```

Registering a real agent is a separate action with potential worker
auto-enrollment. Do not register a fake session to inflate the count. Read
[connect an agent](workflows/connect-agents.md) and
[local trust](architecture/local-trust.md) before adding that path.

### An agent is offline, or stays live without frequent tool calls

For a local stdio bridge, Ripple primarily checks the reported connection PID.
A live bridge can keep a session present between bursts of tool activity, up to
the twenty-four-hour last-seen cap.

Clients without a connection PID use a fifteen-minute heartbeat fallback.
Periodic `sync` activity refreshes that presence, but also acknowledges returned
inbox items. Opening the workbench or refreshing impact does not heartbeat an
agent.

If a client is disconnected, reconnect the actual integration instead of
forging a PID or repeatedly editing status. A background sweep runs every
minute, while discovery also computes liveness between sweeps.

### File-change signals or overlap warnings are missing

The daemon senses live agents with both a repository and worktree. Verify that
the worktree still exists, Git can read it, and the intended base branch exists
locally. The changed-file set includes uncommitted files and, where available,
commits since the merge base.

Allow for the default five-second polling interval. Ordinary file-change sensing
uses the first observation as a baseline; it does not emit a signal for every
save to an already changed file. Overlap warnings require multiple active
sessions in the same registered repository and relevant sensed changes.

Also check whether a previous dismissal suppressed the warning fingerprint.
Same-package overlap is conservative evidence to inspect, not proof of a
semantic conflict. A quiet queue is not proof that unrelated edits are safe.

### A contract changed, but there is no breaking-change warning

Check the narrower detection prerequisites:

- The file is declared under the correct provider and supported format.
- The sensed path matches the declaration.
- The provider's registered repository remote matches the declaration; sharing
  a remote across several service nodes can make provider-file association
  ambiguous in the current implementation.
- A merge base exists and contains the old contract file.
- The changed file is readable, and the relevant change is detected by that
  format's comparison.
- For consumer warnings, there are live matched sessions in reached repositories.

A new file with no old baseline is not reported as a breaking change.
Event-name contracts have no file body to diff; JSON Schema declarations are
unsupported. Source review and consumer checks remain necessary even when
contract detection succeeds.

## Browser, connection, and action failures

### Port in use or daemon already running

Check `status` and health before starting another runtime. The lock prevents a
second daemon in the same state directory. A different state directory still
needs a free port.

For a separate evaluation, choose fresh state and another port before starting
the first-impact workflow. Do not kill an unrelated process or delete a live
lock to force the bind. If a login service supervises the existing daemon, a
stop may be followed by a restart; review how that service was installed before
changing it.

### HTTP 403: loopback or cross-origin rejection

Open the workbench from the runtime's own URL, normally
`http://127.0.0.1:7735/workbench` or the chosen isolated port. Avoid an external
hostname, embedded remote page, or browser script hosted on a different port.
`localhost` and `127.0.0.1` are also distinct browser origins.

The runtime validates loopback hosts and rejects mismatched Origin/cross-site
requests. A working local curl request and a failing browser request can
therefore reflect the origin boundary rather than an API outage.

Do not remove the Origin header in browser code as a security workaround or
expose the daemon publicly. There is no remote authentication layer to fall
back on. See [local trust](architecture/local-trust.md).

### Reconnecting live channel or stale snapshot

SSE is a refresh signal, not the complete state store. The visible tab also
refreshes every thirty seconds and when it becomes visible again. Use Refresh,
then check health and the current URL/state directory if errors persist.

A failed snapshot refresh can leave the last successful snapshot on screen
with an error banner. Inspect its timestamp before acting. “Live channel
connected” does not prove a particular agent is live or a previous action
succeeded.

### A message failed and the draft is still present

The workbench retains the current draft on action failure and clears submitted
text only after success without overwriting newer edits. This is an in-page
recovery behavior, not a promise of draft persistence across a reload or browser
restart. Copy important unsent text before leaving the page.

Read the error. A sensitive-content rejection, an unknown reply thread, and a
network timeout need different responses. Remove sensitive material rather than
turning off scanning to send it.

After an ambiguous timeout, inspect conversation history before retrying; a
request may have reached the runtime even if the browser did not receive its
response. The interface does not provide an exactly-once sending guarantee.

### A sent update is absent from the next sync

`sync` returns unread routed updates/messages and open warnings, then
acknowledges the returned inbox items by default. MCP sync also heartbeats the
session. Hooks, chat waits, or a worker may already have consumed the item.

Inspect Signal log or conversation history rather than assuming the row was
never stored. Acknowledged messages remain in history. Conversely, a stored
delivery is not proof of comprehension or that a requested task was completed.

Broadcast counts describe messages sent to active sessions at that time, not
guaranteed replies. A running worker can execute a headless provider turn in
response, so broadcasting is not a harmless diagnostic probe.

### A decision is active but not owner-verified

That is a valid distinction. A normal agent record defaults to unverified;
setting a draft active changes only status. Use the local `owner init` and
`authorize` path when the owner deliberately wants token-backed provenance.

Returned records expose `decision.ownerVerified`. `owner_verified` is the SQL
spelling and appears in some instruction text; neither spelling is a trusted
request boolean. The HTTP handler verifies an owner token, and the MCP
decision tool does not accept an input that grants verification.

If authorization is recorded but not verified, check that CLI and daemon use
the same `RIPPLE_HOME` and token source. Do not print the token or copy it into
chat. See [owner provenance](architecture/local-trust.md#owner-provenance-is-not-a-permission-system).

## Workers and optional memory

### A worker appeared without a manual worker launch

Interactive agent registration can auto-enroll a worktree inside the live
daemon. Defaults are `autoEnroll: true`, `maxConcurrent: 8`, and `pruneDays: 14`.
The pool also reconciles existing enrollment on daemon startup.

Turning automatic enrollment off prevents future automatic additions but does
not remove already enrolled repositories. Removing only one enrollment can be
undone by a later interactive registration while auto-enrollment remains on.

Use the administration steps in
[local trust](architecture/local-trust.md#automatic-workers-review-before-registration).
They can start the daemon, so inspect existing configuration before using them
when no execution is intended.

### Provider missing, MCP unavailable, or worker turns fail

Start with non-executing inspection from the Ripple source checkout:

```sh
bun run src/index.ts doctor --agent codex
bun run src/index.ts worker --agent codex --print
bun run src/index.ts install codex --print
```

Change `codex` to the intended provider. `doctor` without `--run` checks binary
and configuration presence. The print paths show generated integration files or
headless arguments without starting a provider or worker. The daemon/service
may have a different PATH or login environment than the interactive terminal.

Review provider installation, authentication, and generated MCP configuration.
Codex and opencode rely on config-file MCP setup; Claude can use inline MCP
configuration. Worker logs are stored under the selected state's `workers/`
directory and can contain provider output; redact before sharing.

Do not add `--run` or omit `--print` merely to collect diagnostics unless real
provider execution is intended. Codex headless arguments bypass approvals and
its sandbox. Provider permissions and costs are separate from Ripple's local
HTTP boundary.

### Semantic memory falls back to keyword, or setup changes do not apply

Keyword recall is the default and does not need Node, an embedder, or an API
key. Semantic/hybrid recall additionally needs the optional Node extension and
its dependencies, an available configured embedder, and a healthy sidecar.

Check configuration precedence: environment values override persisted
`config.json` choices, which override defaults. A daemon started by a service
does not necessarily inherit the terminal environment where setup was run.
Do not print API keys while diagnosing the difference.

No Node on PATH, missing extension files/dependencies, no embedder, unreachable
Ollama, or external-provider authentication can prevent semantic startup.
Ripple keeps authoritative records in SQLite and falls back to keyword on
sidecar failure. Successful keyword recall does not prove semantic indexing
succeeded.

`memory setup` is interactive on a terminal; in a non-interactive invocation
it reports configuration rather than writing a selection. Applying a changed
mode requires a new daemon startup. The interactive setup path saves config and
can stop the existing daemon so a service or subsequent use restarts it.
See [session memory](workflows/session-memory.md) for prerequisites and
[configuration](reference/configuration.md) for precedence.

### Memory exists but a query finds nothing

First use a scoped list to distinguish missing records from a search mismatch:

```sh
bun run src/index.ts memory list --limit 10
bun run src/index.ts memory recall "billing compatibility" --limit 10
```

These commands use the selected runtime and can auto-start it. Add `--repo` or
`--task` only with actual stored IDs, not repository paths or task titles.
Keyword recall searches tokens, while scope filters must match the record.
Expired or superseded memories do not appear as current recall results.

Changing to semantic mode does not automatically prove old keyword-only records
were backfilled into the vector index. Use the authoritative list and check the
extension path separately. Treat recalled content as context to verify, not an
authorization source.

## FAQ

### Can I use Ripple without an agent or model key?

Yes. Scan a declared map and inspect impact in isolated state. Zero affected
agents is expected until real sessions are intentionally connected. Keyword
memory also requires no model key.

### Does selecting a service run its tests or notify every consumer?

No. The preview is read-only. Test-owner selection means responsibility was
declared, not that a test command ran. Messaging, task changes, and provider
execution are separate paths.

### Does Ripple discover all dependencies from source?

No. It follows declared service relationships and observes bounded Git/contract
evidence for registered sessions. There is no automatic arbitrary symbol,
database, deployment, or runtime-traffic graph.

### Is it only useful for breaking API changes?

No. A map-only preview can inform planning before any edit, and tasks,
conversations, decisions, and memory can support broader handoffs. The strength
of the answer depends on the declarations and evidence available.

### Does a zero attention count mean the change is safe?

No. It means no relevant open items are shown in the current bounded snapshot.
Review graph coverage, live registrations, evidence prerequisites, and actual
consumer checks.

### Does a handoff request assign someone automatically?

No. It emits a request using task/capability routing. Confirm ownership in the
task record and an appropriate response rather than treating the request as
acceptance.

### Can other local processes read or mutate the runtime?

The API is local, but not authenticated per process or agent. Loopback/origin
guards do not isolate hostile same-user software. Do not expose it as a remote
service or use scopes as access-control boundaries.

### Is all data guaranteed to stay on this machine?

Not after enabling integrations that send it elsewhere. Graph-first inspection
and keyword recall do not need model calls. Headless providers and external
embedders can send text to their services; review those choices separately.

### Is this an npm release, a private snapshot, or unrestricted MIT?

None of those descriptions is accurate. The repository is public; the package
is an unpublished `0.1.0-dev.0` development preview, not production-ready.
The current license is
[FSL-1.1-MIT](https://github.com/Aaryan-MK7/Ripple/blob/main/LICENSE), with its own
terms and future MIT grant.

### What should I include in a bug report?

Include the source commit/version, operating system and Bun version, the
interface used, relevant redacted configuration, expected versus actual
behavior, and a minimal map or reproduction in fresh state. Name the exact
HTTP status or error and distinguish mock/local checks from live-provider
execution.

Do not attach the whole state directory, tokens, private repository contents,
or unreviewed provider logs. Explain which records are illustrative. Report
reproducible behavior without erasing the evidence needed to diagnose it.
