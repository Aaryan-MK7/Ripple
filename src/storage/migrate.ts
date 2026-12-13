import { getRawSqlite } from "./db.ts";
import journal from "../../drizzle/meta/_journal.json";
import m0000 from "../../drizzle/0000_ancient_photon.sql" with { type: "text" };
import m0001 from "../../drizzle/0001_adorable_raza.sql" with { type: "text" };
import m0002 from "../../drizzle/0002_goofy_monster_badoon.sql" with { type: "text" };
import m0003 from "../../drizzle/0003_careful_echo.sql" with { type: "text" };
import m0004 from "../../drizzle/0004_parched_ricochet.sql" with { type: "text" };
import m0005 from "../../drizzle/0005_sparkling_the_liberteens.sql" with { type: "text" };
import m0006 from "../../drizzle/0006_bent_umar.sql" with { type: "text" };

/**
 * Embedded migrator. The generated drizzle SQL + journal are imported as text
 * and bundled into the `bun build --compile` binary, so the daemon self-migrates
 * with no on-disk `./drizzle` folder (the npm package ships it too, but the
 * standalone binary must be self-contained). Applied migrations are tracked in
 * `__ripple_migrations`.
 *
 * When you add a migration: `bun run db:generate`, then import the new
 * `<tag>.sql` here and add it to MIGRATIONS.
 */
const MIGRATIONS: Record<string, string> = {
  "0000_ancient_photon": m0000,
  "0001_adorable_raza": m0001,
  "0002_goofy_monster_badoon": m0002,
  "0003_careful_echo": m0003,
  "0004_parched_ricochet": m0004,
  "0005_sparkling_the_liberteens": m0005,
  "0006_bent_umar": m0006,
};

interface JournalEntry {
  idx: number;
  tag: string;
}

// Adopt only schema changes that actually exist in a pre-embedded-migrator DB.
// Keep this bounded to the historical migrations: future entries must run.
const LEGACY_SHAPES: Record<string, { objects?: string[]; columns?: [string, string][] }> = {
  "0000_ancient_photon": {
    objects: ["agents", "capabilities", "conflict_warnings", "contracts", "decisions", "deliveries",
      "events", "messages", "repos", "services", "suppressions", "sync_markers", "tasks",
      "idx_agents_identity", "idx_agents_status", "idx_agents_repo", "idx_conflicts_status",
      "idx_deliveries_recipient", "idx_deliveries_unread", "idx_events_created", "idx_events_type",
      "idx_messages_recipient", "idx_suppressions_fp", "idx_tasks_status", "idx_tasks_owner"],
  },
  "0001_adorable_raza": { objects: ["agent_worktree_state", "idx_conflicts_fp"], columns: [["conflict_warnings", "fingerprint"]] },
  "0002_goofy_monster_badoon": { objects: ["idx_messages_thread"] },
  "0003_careful_echo": { columns: [["agents", "connection_pid"]] },
  "0004_parched_ricochet": { columns: [["decisions", "owner_verified"]] },
  "0005_sparkling_the_liberteens": {
    objects: ["memories", "idx_memories_repo", "idx_memories_task", "idx_memories_author",
      "memories_fts", "memories_ai", "memories_ad", "memories_au"],
  },
  "0006_bent_umar": { columns: [["sync_markers", "last_memory_nudge_at"]] },
};

export function runMigrations(): void {
  const db = getRawSqlite();
  db.exec("CREATE TABLE IF NOT EXISTS __ripple_migrations (tag TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");

  const applied = new Set(
    db.query("SELECT tag FROM __ripple_migrations").all().map((r) => (r as { tag: string }).tag),
  );
  const entries = ([...(journal as { entries: JournalEntry[] }).entries]).sort((a, b) => a.idx - b.idx);

  // Older installations may contain only a prefix of the schema. Merely
  // finding `agents` does not mean later columns, memory, or FTS already exist.
  if (applied.size === 0) {
    const hasSchema = db
      .query("SELECT name FROM sqlite_master WHERE type='table' AND name='agents'")
      .get();
    if (hasSchema) {
      db.transaction(() => {
        const stamp = new Date().toISOString();
        const ins = db.query("INSERT INTO __ripple_migrations (tag, applied_at) VALUES (?, ?)");
        for (const e of entries) {
          const shape = LEGACY_SHAPES[e.tag];
          if (!shape) break;
          const hasObjects = (shape.objects ?? []).every((name) =>
            db.query("SELECT 1 FROM sqlite_master WHERE name = ?").get(name));
          const hasColumns = (shape.columns ?? []).every(([table, column]) =>
            db.query("SELECT 1 FROM pragma_table_info(?) WHERE name = ?").get(table, column));
          if (!hasObjects || !hasColumns) break;
          ins.run(e.tag, stamp);
          applied.add(e.tag);
        }
      })();
    }
  }

  for (const e of entries) {
    if (applied.has(e.tag)) continue;
    const sql = MIGRATIONS[e.tag];
    if (!sql) throw new Error(`ripple: embedded migration missing for "${e.tag}"`);
    const tag = e.tag;
    db.transaction(() => {
      db.exec(sql); // bun:sqlite runs all statements; "--> statement-breakpoint" is a SQL comment
      db.query("INSERT INTO __ripple_migrations (tag, applied_at) VALUES (?, ?)").run(tag, new Date().toISOString());
    })();
  }
}

if (import.meta.main) {
  runMigrations();
  console.log("ripple: migrations applied");
}
