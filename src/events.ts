import { pool } from "./db.ts";
import type { EventRow } from "./module.ts";

/** Única definição de "evento à venda" (R02). */
export const SELLABLE = "published_at IS NOT NULL AND cancelled_at IS NULL";
export const isSellable = (event: EventRow) => event.published_at !== null && event.cancelled_at === null;

export async function findEvent(id: string): Promise<EventRow | null> {
  const { rows } = await pool.query<EventRow>("SELECT * FROM events WHERE id = $1", [id]);
  return rows[0] ?? null;
}

export async function listSellable(): Promise<EventRow[]> {
  const { rows } = await pool.query<EventRow>(`SELECT * FROM events WHERE ${SELLABLE} ORDER BY starts_at, id`);
  return rows;
}

/** O evento só se for deste organizador (R13). */
export async function findOwnedEvent(id: string, organizerId: string): Promise<EventRow | null> {
  const event = await findEvent(id);
  return event?.organizer_id === organizerId ? event : null;
}
