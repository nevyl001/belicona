import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var beliconaPool: Pool | undefined;
}

export function pool(): Pool {
  if (!global.beliconaPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("Falta DATABASE_URL");
    const local = /localhost|127\.0\.0\.1/.test(connectionString);
    global.beliconaPool = new Pool({
      connectionString,
      max: 8,
      ssl: local || process.env.DATABASE_SSL === "disable" ? undefined : { rejectUnauthorized: false },
    });
  }
  return global.beliconaPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
  return pool().query<T>(text, params);
}

export async function withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore */
    }
    throw error;
  } finally {
    client.release();
  }
}
