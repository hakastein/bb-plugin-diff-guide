import { fileURLToPath } from "node:url";
import Connection from "better-sqlite3";
import { openDatabase } from "../../src/infrastructure/persistence/database";

const migrations = fileURLToPath(new URL("../../migrations", import.meta.url));

/** An empty database in memory with the current schema. */
export function createDatabase(connection = new Connection(":memory:")) {
  return { connection, db: openDatabase(connection, migrations) };
}
