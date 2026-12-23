import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  casing: "snake_case",
  schema: "./src/infrastructure/persistence/schema.ts",
  out: "./migrations",
});
