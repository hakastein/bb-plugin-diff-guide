import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Connection from "better-sqlite3";
import { openDatabase } from "../../src/infrastructure/persistence/database";

const migrations = fileURLToPath(new URL("../../migrations", import.meta.url));

/** An empty database in memory with the current schema. */
export function createDatabase(connection = new Connection(":memory:")) {
  return { connection, db: openDatabase(connection, migrations) };
}

export function createOldDatabase(last: string) {
  const folder = join(mkdtempSync(join(tmpdir(), "migrations-")), "migrations");
  cpSync(migrations, folder, { recursive: true });
  const journalPath = join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: { tag: string }[] };
  const count = journal.entries.findIndex(({ tag }) => tag === last) + 1;
  writeFileSync(journalPath, JSON.stringify({ ...journal, entries: journal.entries.slice(0, count) }));
  const connection = new Connection(":memory:");
  openDatabase(connection, folder);
  return connection;
}
