import type { Database as Connection } from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

export type Database = BetterSQLite3Database<typeof schema>;

/** Brings the database to the current schema and opens it. */
export function openDatabase(connection: Connection, migrationsFolder: string): Database {
  connection.pragma("foreign_keys = ON");
  const db = drizzle(connection, { schema, casing: "snake_case" });
  migrate(db, { migrationsFolder });
  return db;
}
