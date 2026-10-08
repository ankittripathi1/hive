import { Database } from "bun:sqlite";
import type { Bee } from "../shared/bee";

// Saves bees in SQLite so a restart loses nothing. Each bee is one row that
// holds the whole record as JSON. That's simple, and enough while the record
// still changes shape. It's rewritten on every change, which is fine for now
// but gets slower for very long transcripts.
export class BeeStore {
  private db: Database;

  constructor(path: string) {
    this.db = new Database(path, { create: true });
    this.db.run("PRAGMA journal_mode = WAL");
    this.db.run(
      "CREATE TABLE IF NOT EXISTS bees (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)",
    );
  }

  // Every saved bee, oldest change first.
  loadAll(): Bee[] {
    const rows = this.db.query<{ data: string }, []>("SELECT data FROM bees ORDER BY updated_at").all();
    return rows.map((row) => JSON.parse(row.data));
  }

  // Removes a bee for good.
  delete(beeId: string) {
    this.db.query("DELETE FROM bees WHERE id = ?1").run(beeId);
  }

  // Inserts the bee, or replaces the saved copy.
  save(bee: Bee) {
    this.db
      .query(
        "INSERT INTO bees (id, data, updated_at) VALUES (?1, ?2, ?3) " +
          "ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
      )
      .run(bee.id, JSON.stringify(bee), Date.now());
  }
}
