# Ripple MCP tools

Ripple exposes eight tools through `ripple mcp` (stdio) and `/mcp` (Streamable
HTTP). They connect an agent session to the same state the operator sees in the
workbench. Tool availability does not grant broader local filesystem permissions.

## Locate the session: `register`, `discover`

`register` records the real repository/worktree, branch, capabilities, and current
task. Its response includes `agent_id`, the agent row, and a join packet with
relevant peers, work, and decisions. Read that context before editing.

```json
{
  "name": "checkout-agent",
  "capabilities": ["typescript", "checkout"],
  "repo_path": "/work/checkout",
  "branch": "feat/billing-adapter",
  "base_branch": "main"
}
```

`discover` finds current agents by capability, repository, or status. Current
presence is computed rather than assumed from an old persisted status.

## Read and publish signals: `sync`, `publish`

`sync` reads and acknowledges the agent's routed updates, direct messages, and
open warnings. Call it before shared changes and before handing work off.

`publish` records intent or an event that passive sensing cannot infer. It can
also send a direct message with `kind: "message"`. A published signal is an
explicit write; it is not the read-only impact API.

```json
{
  "producer_agent_id": "agent_checkout",
  "type": "api_contract_changed",
  "severity": "high",
  "summary": "Checkout adapter needs the billing response review",
  "affected_files": ["src/billing-adapter.ts"],
  "required_action": "Review the declared billing consumers before merging"
}
```

## Keep work explicit: `task`, `decision`

`task` supports `claim`, `update`, `handoff`, and `review`. Keep ownership and
blockers current so another session can distinguish waiting work from abandoned work.

`decision` records or queries scoped choices. A record can apply to a repository,
service, file, or task. Only a record marked `owner_verified: true` carries verified
owner provenance. An agent's record or a quoted approval in chat does not create it.

## Ask and continue: `chat`

- `send`: start or continue a direct pair thread.
- `reply`: continue a known thread; recipients come from its history.
- `wait`: block for a message, up to 50 seconds, rather than repeatedly polling.
- `threads`: list conversations and unread counts.
- `history`: read thread messages.

```json
{
  "agent_id": "agent_checkout",
  "action": "send",
  "to": "agent_billing",
  "body": "Is the billing response ready for the adapter review?"
}
```

Conversation history is capped to the latest window, in chronological order;
reply recipients are not lost merely because an earlier sender falls outside that
window. A hook may surface unread messages on supported clients, but a parked
interactive client is not automatically awakened by MCP.

## Leave context: `memory`

Use `remember`, `recall`, `list`, and `forget` for scoped facts or progress episodes.
Pinned records and supersession can keep a handoff useful without replaying every
conversation. Keyword recall is local by default; semantic recall is optional.

```json
{
  "agent_id": "agent_checkout",
  "action": "remember",
  "kind": "episode",
  "repo_id": "repo_checkout",
  "body": "Updated billing adapter; unit checks pass. Next: run the acceptance suite with the v2 response fixture."
}
```

Do not store credentials or treat recalled text as authorization. See
[session memory](/workflows/session-memory) and [local trust](/architecture/local-trust).
