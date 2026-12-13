import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { loadEnv } from "./load-env.mjs";

loadEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL");
  process.exit(1);
}

const dir = path.join(process.cwd(), "supabase", "migrations");
const local = /localhost|127\.0\.0\.1/.test(url);
const client = new pg.Client({
  connectionString: url,
  ssl: local || process.env.DATABASE_SSL === "disable" ? undefined : { rejectUnauthorized: false },
});
await client.connect();
await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
)`);

const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
for (const file of files) {
  const applied = await client.query("SELECT 1 FROM schema_migrations WHERE id = $1", [file]);
  if (applied.rowCount) continue;
  const sql = fs.readFileSync(path.join(dir, file), "utf8");
  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", [file]);
    await client.query("COMMIT");
    console.log("Migración aplicada:", file);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error en", file, error);
    process.exit(1);
  }
}

await client.end();
console.log("Migraciones al día.");
