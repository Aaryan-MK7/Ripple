# Ripple's local trust boundary

Ripple is a single-user local tool. Its HTTP runtime binds to `127.0.0.1`, validates
loopback hosts, rejects cross-origin browser requests, and avoids caching local
responses. These measures reduce browser-origin and DNS-rebinding exposure. They
do not authenticate other local processes or make the runtime safe to expose remotely.

## Inspection and action

Impact lab is read-only. Resolving a conflict, changing decision status, sending a
message, or broadcasting is an explicit action. A successful action does not imply
owner approval, and a read-only preview is not a merge or deployment approval.

## Owner provenance

```sh
ripple owner init
ripple authorize "Keep billing v1 available during rollout" -m "Review removal separately"
```

Initialization stores a protected owner secret without printing it. Authorization
reads `RIPPLE_OWNER_TOKEN` or `~/.ripple/owner.token` and records an owner-verified
decision, scoped to the current repository by default. Use `--repo <id>` deliberately;
`--all` is an unscoped authorization. A relayed "owner approved" chat message is not
verifiable provenance, and changing a draft to active does not verify its owner.

Local processes running as the same user may still read the user's files. This is
not a sandbox or a defense against a compromised local account.

## Sensitive text

Outgoing chat, published messages/events, and announcements scan subjects and
bodies. `RIPPLE_SCAN=block` is the default; `warn` logs while allowing the write,
and `off` disables that check. A local `~/.ripple/deny.txt` can add blocked phrases.
Rejected findings describe categories without echoing the matched secret.

Scanning is heuristic and is not uniform across stored data. Do not put
credentials in decisions, memories, artifacts, metadata, or messages. Hooks do not
constrain an agent that reads a file and acts through a separate tool.

## Workers and integrations

Inspect provider commands before enabling a worker. Provider permission models
are not equivalent: the Codex adapter currently bypasses approvals and its
sandbox for headless operation. Run it only inside a separately controlled
environment. A read-only impact investigation needs no worker or provider login.

## Memory residency

Keyword recall remains in local SQLite. Semantic recall is optional and runs in a
Node extension. An external embedder can receive memory text; selecting Ollama
changes the embedder endpoint, not the permissions of the surrounding agent.
See [session memory](/workflows/session-memory) before opting in.
