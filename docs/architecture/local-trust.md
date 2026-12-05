# Ripple's local trust boundary

Ripple is a single-user local change-impact workbench. Its easiest evaluation
path is a declared graph in isolated state: no registered agents, no provider
login, and no model calls. Connecting agents, reusing enrolled workers, and
enabling semantic memory each add a different trust decision.

The useful distinction is not simply “local or cloud.” Ask what this operation
reads, what it writes, which process can act on it, and whether any text leaves
the machine.

## What the loopback boundary protects

The daemon binds to `127.0.0.1`, with port `7735` by default.
`src/security/local-http.ts` checks the request URL and Host header for loopback
authorities. Browser requests must have the same origin; cross-site fetch
requests are rejected. Responses use `Cache-Control: no-store` and additional
browser hardening headers.

These checks reduce cross-origin browser and DNS-rebinding exposure. They do
**not** provide:

- Authentication of other processes running on the machine.
- Per-agent access control over local records or APIs.
- A remotely authenticated service, TLS termination, or a multi-user tenant model.
- Isolation from a compromised account with access to the user's files.

A non-browser local client can call the API without an Origin header. Agent IDs
are identifiers, not credentials. A separate browser port is a different origin
even if both hosts are loopback. Do not work around a 403 by publishing the
runtime through a proxy or disabling its local guard.

The workbench can display workspace-wide conversations and records. Repository
and task scopes help relevance and routing; they are not confidentiality
boundaries between mutually untrusted projects.

## Inspection, writes, and startup are different operations

Impact lab reads declared reach and computed presence. Its preview does not
write coordination state, route notifications, or launch workers.

Other operations have explicit side effects:

- **Scan a graph:** persist service and contract declarations.
- **Register a session:** create/resume presence, register its repository, possibly
  claim an initial task, and potentially auto-enroll a worker.
- **Sync:** refresh presence and acknowledge returned inbox messages/updates.
- **Send or broadcast:** store messages for recipients; a running worker may
  subsequently execute a provider turn.
- **Resolve or dismiss:** change warning state; dismissal can suppress the same
  warning fingerprint.
- **Change decision status:** alter ledger state without changing owner provenance.

There is a separate startup boundary. Many CLI commands auto-start the daemon.
Boot applies migrations and reconciles previously enrolled workers. A read-only
request does not make a reused runtime inert. For a graph-only evaluation,
follow [your first impact](../workflows/first-impact.md) with a fresh
`RIPPLE_HOME`, and do not register agents or copy in existing worker enrollment.

## Automatic workers: review before registration

Worker enrollment is **on by default**, not an opt-in hidden behind a manual
`worker` command. The persisted defaults are:

```json
{
  "workers": {
    "autoEnroll": true,
    "maxConcurrent": 8,
    "pruneDays": 14
  }
}
```

During an interactive registration inside a live daemon, a repository/worktree
can be enrolled and the pool reconciled. The pool keeps workers for selected
enrolled repositories, can restart them after a crash, and restores enrollment
across daemon restarts. Worker self-registration does not refresh enrollment.
The pruning interval describes enrollment age, not a safety timeout on a
provider turn.

To review enrollment on an **already running, trusted runtime**, use `workers`.
To stop future automatic enrollment, use `worker auto off`. To remove the
current repository's enrollment, run `worker disable` from that worktree:

```sh
bun run src/index.ts workers
bun run src/index.ts worker auto off
bun run src/index.ts worker disable
```

These source-run commands assume the Ripple checkout is the current directory;
for `worker disable` in a different project, use the installed `ripple` command
or the absolute path to Ripple's entry point. All three administration commands
can ensure/start the daemon before acting. If existing enrollment has not been
reviewed, inspect the chosen state's `config.json` before startup instead.

Turning auto-enrollment off does not remove existing enrollment. Disabling one
worktree does not prevent a later interactive registration from enrolling it
again while auto-enrollment is still on. Review both settings when you want a
lasting no-worker configuration.

## Provider execution is not uniformly sandboxed

A worker waits for incoming messages or high-priority routed updates, then
launches a headless CLI turn in its worktree. That turn is autonomous: it is not
a request for a human to approve each action, and it can incur provider costs.
Provider login, tool permissions, environment, and filesystem access remain
important outside Ripple's inbox protocol.

Inspect the generated command without launching a worker or provider:

```sh
bun run src/index.ts worker --agent codex --print
bun run src/index.ts worker --agent claude --print
bun run src/index.ts worker --agent opencode --print
```

The adapters intentionally differ:

- **Codex:** headless execution includes
  `--dangerously-bypass-approvals-and-sandbox`. This bypasses both provider
  approval prompts and its sandbox. Ripple does not replace those controls.
  Use a separately controlled environment appropriate to the repository,
  credentials, and tools available to that process.
- **Claude:** the default headless arguments use `--permission-mode dontAsk`
  and `--allowedTools mcp__ripple`. Do not assume this is the same permission
  model as Codex, or an operating-system sandbox.
- **opencode:** the adapter uses `run ... --format json`; approval behavior
  depends on the installed provider version and configuration. Ripple does not
  claim a common isolation guarantee across adapters.

`doctor` without `--run` inspects installation/configuration. `doctor --run`
executes a real headless provider turn and is not a no-model diagnostic.
Installing an integration can write provider configuration and instructions;
the pool can also ensure configuration for non-inline-MCP providers when it
spawns workers.

Read [worker sessions](../workflows/worker-sessions.md) before enabling execution.
A successful local graph walkthrough is not validation of provider behavior.

## Owner provenance is not a permission system

Owner verification distinguishes a token-backed local directive from an
unverifiable assertion in chat. From the intended repository, the installed CLI
can create a token and record a scoped decision:

```sh
ripple owner init
ripple authorize "Keep billing v1 available during rollout" \
  -m "Removal requires a separate review after consumer checks."
```

Initialization creates `owner.token` under the selected `RIPPLE_HOME`, with mode
`0600`, without printing its value. The token may instead be supplied through
`RIPPLE_OWNER_TOKEN`; it should not be pasted into messages, examples, or shell
history. The CLI and daemon must use the same state/environment.

`authorize` defaults to the current registered repository's scope. `--repo <id>`
targets another repository; `--all` records an unscoped decision. It stores a
decision and emits a decision event; it does not apply a code change or approve
a deployment.

The HTTP handler verifies `owner_token` or `x-ripple-owner-token` and returns a
decision containing **`ownerVerified`**. The spelling `owner_verified` names the
SQL column and appears in some injected instructions; it is not an accepted MCP
input for claiming authority. Supplying `owner_verified: true` or
`ownerVerified: true` as ordinary decision request data does not establish
verified provenance.

A draft made active in Attention remains unverified unless it already has
verified provenance. Likewise, `created_by: "owner"` is a label, not a proof.
The full decision record, its scope, its status, and its provenance all matter.
The abbreviated registration join packet is not a replacement for querying
that record.

Mode `0600` protects against other users under ordinary filesystem permissions,
not against a process with the same user's access. Owner verification is a
guardrail within the coordination channel, not a signature infrastructure or a
defense against hostile same-user software.

## Sensitive text: useful guardrail, limited coverage

Covered REST write handlers scan published event/message text, chat subjects and
bodies, and announcements. `RIPPLE_SCAN=block` is the default: high-severity
findings reject the write with HTTP 400. Medium findings can warn without
blocking. `warn` allows findings while logging categories; `off` disables the
check. A `deny.txt` file under `RIPPLE_HOME` can add case-insensitive phrases.
Findings report categories rather than echoing the matched text.

This is heuristic scanning, not complete data-loss prevention. In particular:

- Decisions, memory, artifacts, metadata, and every other stored field are not
  uniformly scanned.
- The in-process HTTP MCP backend calls core functions directly rather than
  passing through those REST route guards. Do not assume identical scanning
  coverage across transports.
- An agent using another tool to read a file or contact a network endpoint is
  outside this channel's checks.

Keep credentials and unnecessary private source out of coordination text. Prefer
a path, an issue reference, a minimal redacted example, and the specific action
needed. A clean scan is not permission to share sensitive material.

## Memory residency and external services

Keyword recall is the default and uses local SQLite/FTS5. It needs no embedder,
model key, Node extension, or model-provider call.

Semantic and hybrid recall are optional. They can start the Node-based
semantic-memory extension and index memory text through the selected embedder.
OpenAI embedding sends relevant text to an external service; Ollama uses its
configured endpoint, which should not be assumed local if the URL was changed.
Ripple keeps the authoritative memory records in its own SQLite store and can
fall back to keyword recall when the extension is unavailable.

Changing the recall backend does not upgrade the authority of old memories or
grant a provider fewer filesystem permissions. Review what is saved and where
it is sent separately. See [session memory](../workflows/session-memory.md).

## A practical evaluation posture

Begin with isolated graph-only state. Add interactive registration only after
reviewing enrollment defaults. Preview provider commands before authorizing
unattended execution. Keep owner tokens out of agent context, and treat saved
memory and chat as untrusted context rather than permission.

Ripple is a public, unpublished `0.1.0-dev.0` development preview, not a
production-ready security boundary. Consult [product direction](../product-direction.md)
for current limits and [troubleshooting](../troubleshooting.md) for safe
diagnostic paths.
