import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
});

export const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString("hex")}`;

/** Executa fn em uma transação (READ COMMITTED). */
export async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function migrate() {
  await pool.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
}
