import { randomInt } from "node:crypto";
import type pg from "pg";
import { newId, pool, tx } from "./db.ts";
import { isSellable } from "./events.ts";
import { gatewayDecision } from "./gateway.ts";
import type { EventRow } from "./module.ts";

export type Ticket = {
  id: string;
  code: string;
  event_id: string;
  status: "pending" | "confirmed" | "declined" | "cancelled" | "refunded";
  price_cents: number;
  checked_in_at: Date | null;
};

export type PurchaseInput = {
  eventId: string;
  cardNumber: string;
  channel: "web" | "partner";
  buyerEmail: string;
  buyerId?: string;
};

export type PurchaseResult =
  { ok: true; ticket: Ticket } | { ok: false; error: "invalid_card" | "event_not_available" | "sold_out" };

export const isCardNumber = (value: string) => /^\d{16}$/.test(value);

/** Pendentes + confirmados (R05). */
export async function occupiedSeats(eventId: string, db: pg.Pool | pg.PoolClient = pool): Promise<number> {
  const { rows } = await db.query(
    "SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')",
    [eventId],
  );
  return rows[0].n;
}

export const availableSeats = (event: EventRow, occupied: number) =>
  event.cancelled_at ? 0 : Math.max(0, event.capacity - occupied);

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/**
 * Única porta de venda. O lock na linha do evento serializa compras, edição de
 * lotação e cancelamento do mesmo evento, garantindo a lotação no banco (R07).
 */
export async function purchase(input: PurchaseInput): Promise<PurchaseResult> {
  if (!isCardNumber(input.cardNumber)) return { ok: false, error: "invalid_card" };
  return tx<PurchaseResult>(async (db) => {
    const { rows } = await db.query<EventRow>("SELECT * FROM events WHERE id = $1 FOR UPDATE", [input.eventId]);
    const event = rows[0];
    if (!event || !isSellable(event)) return { ok: false, error: "event_not_available" };
    if (availableSeats(event, await occupiedSeats(event.id, db)) < 1) return { ok: false, error: "sold_out" };

    const { outcome, delayMs } = gatewayDecision(input.cardNumber);
    for (;;) {
      const inserted = await db.query<Ticket>(
        `INSERT INTO tickets (id, event_id, code, status, price_cents, channel, buyer_id, buyer_email,
                              gateway_outcome, gateway_due_at)
         VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7, $8, now() + $9 * interval '1 millisecond')
         ON CONFLICT (code) DO NOTHING RETURNING *`,
        [
          newId("tkt"),
          event.id,
          newCode(),
          event.price_cents,
          input.channel,
          input.buyerId ?? null,
          input.buyerEmail,
          outcome,
          delayMs,
        ],
      );
      if (inserted.rows[0]) return { ok: true, ticket: inserted.rows[0] };
    }
  });
}
