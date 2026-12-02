# Leave a session worth resuming

Ripple memory stores scoped facts and episodes in local SQLite. Use it to leave
what changed, why it matters, what passed, and what the next session should check.
It complements tasks and decisions; it is not an authorization channel.

## A practical handoff

At the start of a task, recall context for the repository or task. Before leaving,
record an episode with a concrete stopping point and remaining verification.
Useful notes mention actual paths and commands, not claims such as "everything
works" without the checks that support them.

The MCP `memory` tool supports `remember`, `recall`, `list`, and `forget`. Scope
with `repo_id`/`task_id`; `kind: "fact"` is durable knowledge, `kind: "episode"` is
progress, and `supersedes` can replace an outdated memory.

Humans can inspect saved context:

```sh
ripple memory recall "billing response migration"
ripple memory list --repo <repo-id>
```

Claude SessionStart hooks and worker turns can inject repository memories. A
client without those hooks must call recall itself; saved text is not guaranteed
to reach every future session automatically.

## Keep the default local

`RIPPLE_MEMORY=keyword` is the default. Keyword recall uses FTS5/BM25 in Ripple's
own database and needs no provider or native extension. Runtime configuration is
resolved from environment, then `~/.ripple/config.json`, then defaults.

`ripple memory setup` selects a mode and embedder interactively. `semantic` uses
a vector index; `hybrid` combines keyword and vector rankings. If the extension
is unavailable, recall falls back to keyword rather than losing the local records.

## Optional semantic recall

```sh
bun install --cwd extensions/semantic-memory
```

This installs a separate Node extension and may need native build tools. Select
an embedder deliberately: OpenAI requires credentials and receives memory text;
Ollama requires a compatible local service and embedding model. The supervisor
uses `RIPPLE_MEMORY_PORT=0` for an available local extension port. The index is
separate from the authoritative SQLite records.

The optional native/provider path has a different dependency and verification
boundary from Ripple's default install. Do not infer its availability from a
passing browser suite. Never store credentials in memories; see
[local trust](/architecture/local-trust).
