# Leave a session worth resuming

A task says what needs doing. A conversation contains the exchange. A useful
memory explains the stopping point so the next session does not have to infer
it from either. Ripple stores scoped records in local SQLite and exposes the
same memory tool across supported MCP clients.

Use **facts** for durable constraints or gotchas, **episodes** for work performed
and remaining checks, and **notes** for other context. A memory is evidence left
by its author, not independent verification or an authorization channel.

## Start with the default, not an embedding service

Keyword memory is the default. It uses SQLite FTS5/BM25 and needs no provider,
API key, Node sidecar, or optional native extension. Complete the
[first run](first-impact.md) and keep its shared environment if you are evaluating.
There is no need to install semantic dependencies to save a handoff.

These examples use the `memory` MCP tool from a registered interactive session.
Before connecting that session, follow [the enrollment precautions](connect-agents.md).
Use the real `agent_id`, repository ID returned as `agent.repoId`, and task ID
from your own responses in place of the illustrative IDs below.

## 1. Recall before repeating an investigation

Call **memory** with:

```json
{
  "action": "recall",
  "query": "billing invoice_id compatibility",
  "repo_id": "repo_id_from_registration",
  "limit": 5
}
```

The result contains a `memories` array. Read the record's scope, timestamp, and
body—not just its title. A note saying a compatibility test passed yesterday
does not establish that it passes on the current branch.

Scope fields combine as filters. Adding both `repo_id` and `task_id` narrows the
query; it does not mean “either repository or task.” Use `action: "list"` with
the same scope to distinguish “no record saved” from “query did not match.”
File filters are exact stored values, not automatic source-code search.

Keyword queries tokenize text into quoted terms combined with OR, so adding
words does not necessarily make the search stricter. Use scope to reduce noise.
Pinned records sort first; the default result limit is 20, capped at 100.

## 2. Record what another session would need

After actually performing the work, save an episode. This is an illustrative
record body; replace its checks with what you really ran:

```json
{
  "action": "remember",
  "agent_id": "agent_id_from_registration",
  "repo_id": "repo_id_from_registration",
  "task_id": "task_id_from_claim",
  "kind": "episode",
  "title": "Billing response review: adapter identified, rollout still blocked",
  "body": "Inspected the checkout billing adapter and its invoice_id reads. The provider proposal replaces invoice_id with id. No source edits or compatibility tests were run in this session. Next: agree on a versioned response, update the adapter, then run the checkout contract tests. Keep the rollout blocked until acceptance coverage is reviewed.",
  "tags": ["billing", "compatibility", "handoff"]
}
```

The response contains `memory.id`. Saving writes the authoritative record and
keyword index locally. It does not send a teammate message, move a task, or
verify the claimed checks. Make those explicit actions separately.

A good episode answers four questions:

- Which paths or contracts were inspected or changed?
- What did the checks actually establish, and what was not run?
- What is the next concrete action?
- Which dependency or unanswered question prevents completion?

Do not store raw credentials, private keys, customer payloads, or copied secrets.
Memory storage is not a secret manager. Do not assume every MCP transport applies
the same outgoing-text guard as the REST message routes.

## 3. Inspect the handoff as a human

The CLI supports recall and list:

```sh
ripple memory recall "billing invoice_id compatibility" --repo REPO_ID --limit 5
ripple memory list --repo REPO_ID --task TASK_ID --limit 10
```

Replace `REPO_ID` and `TASK_ID` with actual IDs; they are not repository paths or
task titles. Omit `--task` to inspect all relevant repository records.

The output includes the kind, optional title, body, and IDs. CLI reads use the
current runtime and may start its daemon if absent. They do not register an
agent or start a model turn by themselves, although starting against existing
enrolled state can restore supervised workers.

Request fields are snake_case (`repo_id`, `task_id`); returned memory records
use fields such as `repoId`, `taskId`, `authorAgentId`, and `createdAt`. Preserve
those names if you process HTTP or MCP results.

## 4. Correct outdated knowledge without leaving two truths

When a fact changes, write a replacement with `supersedes` set to the old memory
ID:

```json
{
  "action": "remember",
  "kind": "fact",
  "repo_id": "repo_id_from_registration",
  "title": "Billing compatibility field during the transition",
  "body": "The agreed transitional response retains invoice_id alongside id. Remove the compatibility field only after consumer migration and acceptance review.",
  "supersedes": "mem_id_of_the_outdated_fact"
}
```

The replacement expires the previous memory from ordinary recall; it does not
rewrite a decision ledger entry or change source files. Use `forget` with an
`id` only when you intend to delete that memory record. Deletion from an optional
semantic index is best-effort, while SQLite is authoritative.

Keep different scopes deliberate. A task-specific episode should not become a
workspace-wide permanent rule simply because it was useful once.

## Where automatic recall does and does not happen

Claude SessionStart hooks attempt repository-scoped recall and inject a compact
summary, including an episode excerpt when present. Worker turns also attempt
repository recall. Both are best-effort and limited; they do not reproduce the
entire store.

A client without those hooks must call recall itself. Saving a record does not
guarantee every future session sees it, and a reminder cannot force a model to
follow it. Put “recall relevant repository/task context” in the next handoff when
the context is important.

## Optional semantic and hybrid recall

Only take this path when keyword retrieval is insufficient and you accept the
additional dependency/data boundary.

From the Ripple source root:

```sh
bun install --cwd extensions/semantic-memory
ripple memory setup
```

The extension runs under Node and has native dependencies that may require build
tools. Interactive setup saves the selected mode/embedder in
`$RIPPLE_HOME/config.json` and signals a running daemon to stop so its next start
can apply the change. Restart a foreground daemon deliberately; do not assume
the previous shell process remains running.

Configuration precedence is **environment → persisted config → defaults**.
If you retained `RIPPLE_MEMORY=keyword` from the isolated first run, that
environment override still wins. Change or unset it in every shell/client that
starts the daemon before testing a persisted mode.

- **Semantic** ranks with the optional vector service.
- **Hybrid** combines keyword and semantic rankings.
- **OpenAI embedding** needs credentials in the daemon's environment and sends
  memory text/search queries to that provider.
- **Ollama embedding** needs an available compatible local service/model, with
  its URL and model configured for the daemon.

The supervisor starts a local extension on an available port using
`RIPPLE_MEMORY_PORT=0`; no fixed public sidecar port is required. Records remain
in SQLite. New writes additionally attempt semantic indexing; switching modes
does not imply a verified bulk reindex of older keyword-only records.

## Recover without losing the handoff

- **No results:** list with the same scope, then relax task/file filters before
  changing retrieval engines.
- **Unexpectedly broad recall:** check whether a record was saved without a
  repository/task scope, and whether your query's OR terms are broad.
- **Optional extension unavailable:** inspect Node availability, native
  dependency installation, embedder configuration, and provider reachability.
  Failed semantic calls fall back to keyword; records already saved in SQLite
  remain there.
- **Mode seems unchanged:** compare environment overrides with the persisted
  setting and restart the intended daemon.
- **Saved text never appeared in a client:** explicitly recall it. Hook
  installation, scope matching, and memory availability are separate questions.

To return to the local default, stop the intended runtime and start it with
`RIPPLE_MEMORY=keyword`; use interactive setup as well if you want that choice
persisted after removing the environment override. Continue with
[a concrete contract handoff](contract-change.md), not an unqualified “all done”
memory.
