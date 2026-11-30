# Memory

Ripple gives agents a **universal, durable memory** that is shared across agents **and across CLIs** (Claude Code, Codex, opencode). It's the layer that lets one agent's hard-won context outlive its session — so a teammate, or the same task on a different CLI, can pick up where it left off.

## Why it's separate from what you already have

| Primitive | What it is |
|---|---|
| **events** | what happened — an episodic firehose, ephemeral attention |
| **chat** | point-to-point conversation, ephemeral |
| **decisions** | authoritative, verifiable rulings (owner-checkable) |
| **memory** | distilled, durable, retrievable *experience*, surfaced at the right moment |

Owner directives stay in the **decision ledger** (they're verifiable); memory is associative recall of experience, never a source of authority.

## The `memory` tool

- **`remember`** — store a memory. `kind='fact'` (durable knowledge/gotcha), `kind='episode'` (what happened / progress / where you left off), or `note`. Scope with `repo_id`/`task_id`; `pinned` boosts it; `supersedes` replaces an older one.
- **`recall`** — retrieve by `query` within a scope.
- **`list`** — scoped list, newest + pinned first.
- **`forget`** — delete by `id`.

Humans can inspect the store too: `ripple memory recall "<query>"` / `ripple memory list [--repo <id>] [--task <id>]`.

## When to remember (capture guidance)

Capture is **explicit and cheap** — you decide what's worth keeping. The agent instructions ask each agent to:

- **`recall` at the start of a task** for prior context (also injected automatically — see below).
- **`remember` (`kind='fact'`)** durable gotchas and decisions as you discover them.
- **`remember` (`kind='episode'`)** your progress and where you left off **before finishing or handing off**.

## Automatic recall injection

You don't have to call `recall` to benefit. Ripple injects a repo's relevant memories:

- at **SessionStart** — a fresh agent (any CLI) is handed prior context + a `▶ Resume:` line for the last task episode;
- into **worker** turns — an autonomous worker sees the repo's memories before it acts.

This is what makes cross-CLI continuity work with zero effort.

## Continuity example (outage / handoff)

**Before:** Claude is deep in `feat/payments`; an outage hits. You start a Codex worker in the same worktree — it knows nothing, re-reads the diff, re-derives the plan.

**After:** Claude had been calling `remember(kind=episode, task="payments", body="done: webhook handler; next: idempotency keys; gotcha: Stripe retries double-fire on 500")`. Codex's SessionStart recall surfaces that trail (keyed by repo + task, **CLI-agnostic**) → it resumes at "idempotency keys" with the gotcha in hand.

More coordination cases (duplicated work, repeated gotchas, onboarding, convention propagation) are in the [roadmap](/roadmap).

## Retrieval modes

One knob (`RIPPLE_MEMORY`) picks the recall engine:

| Mode | Engine | Setup |
|---|---|---|
| **`keyword`** (default) | FTS5/BM25 in the daemon | none — zero-config, no egress |
| **`semantic`** | mem0 (embeddings / vector search) | an embedder |
| **`hybrid`** | keyword **+** semantic, reciprocal-rank-fused | an embedder |

`keyword` is great for the technical vocabulary coding agents use (file paths, symbols, task ids); `semantic` adds fuzzy, cross-vocabulary recall (matches on meaning even with no shared words); `hybrid` fuses both and is the best default for recall quality. **Records are always owned in Ripple's own SQLite**, so switching modes never migrates or loses data — and if the semantic engine is unavailable, recall transparently falls back to keyword.

### Set it up — `ripple memory setup`

```bash
ripple memory setup     # interactive: pick mode → embedder; saved to ~/.ripple/config.json
```

Precedence is **env var › `~/.ripple/config.json` › default `keyword`**, so `RIPPLE_MEMORY` / `RIPPLE_EMBEDDER` still override for CI/scripts. `ripple status` shows the active backend.

**Lightest setup (OpenAI):** `RIPPLE_EMBEDDER=openai` + `OPENAI_API_KEY` — one variable, no external database. **No-cloud (Ollama):** `RIPPLE_EMBEDDER=ollama` after `ollama pull nomic-embed-text` — nothing leaves your machine.

### How semantic runs — the mem0 sidecar

The default install intentionally excludes semantic-memory dependencies. To opt in,
install the isolated sidecar dependencies from the repository root:

```sh
bun install --cwd sidecar
```

This optional installation may need native build tooling. It is separate from the
zero-configuration keyword-memory path; failure leaves keyword fallback available.

mem0's engine depends on a native module that doesn't load under Bun (which the daemon runs on), so semantic memory runs in a small **Node sidecar** the daemon spawns and talks to over `127.0.0.1`. Install a compatible Node runtime and the optional native dependencies separately if you opt into this mode. Ripple itself is currently run from source, not an npm release. The sidecar stores its vector index under `~/.ripple/`; the daemon's SQLite remains the source of truth, and keyword recall remains the fallback if the sidecar is unavailable.

## Privacy

Everything is local by default (SQLite under `~/.ripple/`). A cloud embedder sends memory text to its provider when enabled. Memory records do not currently use the outbound chat/event scanner: do not store credentials, and review the [security boundary](/guide/security) before enabling an external backend.
