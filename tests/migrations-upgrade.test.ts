import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import journal from "../drizzle/meta/_journal.json";

const root = resolve(import.meta.dir, "..");

for (let count = 0; count <= journal.entries.length; count++) {
  test(`legacy schema with ${count} migrations upgrades without losing data`, () => {
    const home = mkdtempSync(join(tmpdir(), "ripple-upgrade-"));
    const path = join(home, "ripple.db");
    const legacy = new Database(path);
    for (const entry of journal.entries.slice(0, count)) {
      legacy.exec(readFileSync(join(root, "drizzle", `${entry.tag}.sql`), "utf8"));
    }
    if (count) {
      legacy.query("INSERT INTO agents (id, name, status, registered_at, last_seen_at) VALUES (?, ?, ?, ?, ?)")
        .run("retained", "legacy agent", "available", "2026-01-01", "2026-01-01");
    }
    legacy.close();
    const migrate = () => Bun.spawnSync([process.execPath, "run", join(root, "src/storage/migrate.ts")], {
      cwd: root,
      env: { ...process.env, RIPPLE_HOME: home, RIPPLE_MEMORY: "keyword" },
    });
    const first = migrate();
    expect(first.stderr.toString()).toBe("");
    expect(first.exitCode).toBe(0);
    const db = new Database(path);
    try {
      expect(db.query("SELECT tag FROM __ripple_migrations").all()).toHaveLength(journal.entries.length);
      expect(db.query("SELECT connection_pid FROM agents LIMIT 1").all()).toHaveLength(count ? 1 : 0);
      expect(db.query("SELECT owner_verified FROM decisions").all()).toEqual([]);
      expect(db.query("SELECT last_memory_nudge_at FROM sync_markers").all()).toEqual([]);
      db.exec("INSERT INTO memories (id, body, created_at, updated_at) VALUES ('upgrade-memory', 'upgradekeyword', 'now', 'now')");
      expect(db.query("SELECT rowid FROM memories_fts WHERE memories_fts MATCH 'upgradekeyword'").all()).toHaveLength(1);
      if (count) expect(db.query("SELECT name FROM agents WHERE id='retained'").get()).toEqual({ name: "legacy agent" });
    } finally {
      db.close();
    }
    expect(migrate().exitCode).toBe(0);
    const reopened = new Database(path, { readonly: true });
    try {
      expect(reopened.query("SELECT id FROM memories WHERE id='upgrade-memory'").all()).toHaveLength(1);
    } finally {
      reopened.close();
    }
  }, 15_000);
}
