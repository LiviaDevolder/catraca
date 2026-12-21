// API de parceiros (F04): contrato fixo, autenticado por X-Api-Key.
import { createHash, timingSafeEqual } from "node:crypto";
import { toIso } from "../dates.ts";
import { pool } from "../db.ts";
import { listSellable } from "../events.ts";
import type { Module } from "../module.ts";
import { availableSeats, isCardNumber, occupiedSeats, purchase, type Ticket } from "../sales.ts";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Sem PARTNER_API_KEY configurada, nenhuma chave é aceita. */
function isValidKey(given: string | string[] | undefined) {
  const expected = process.env.PARTNER_API_KEY;
  return !!expected && typeof given === "string" && timingSafeEqual(digest(given), digest(expected));
}

/** Corpo da compra; null para qualquer coisa fora do formato (422). */
function parsePurchase(contentType: string | undefined, body: unknown) {
  if (contentType?.split(";")[0].trim().toLowerCase() !== "application/json" || typeof body !== "string") return null;
  let data: { buyerEmail?: unknown; cardNumber?: unknown } | null;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  const buyerEmail = data?.buyerEmail;
  const cardNumber = data?.cardNumber;
  if (typeof buyerEmail !== "string" || !/^[^\s@\0]+@[^\s@\0]+\.[^\s@\0]+$/.test(buyerEmail)) return null;
  if (typeof cardNumber !== "string" || !isCardNumber(cardNumber)) return null;
  return { buyerEmail, cardNumber };
}

const INVALID = { error: "invalid_request" };

export const partner: Module = {
  routes(app) {
    app.register(
      async (api) => {
        // Antes de ler o corpo: sem chave válida, nada mais é avaliado.
        api.addHook("onRequest", async (req, reply) => {
          if (!isValidKey(req.headers["x-api-key"])) return reply.code(401).send({ error: "unauthorized" });
        });

        api.get("/events", async () =>
          Promise.all(
            (await listSellable()).map(async (event) => ({
              id: event.id,
              name: event.name,
              startsAt: toIso(event.starts_at),
              priceCents: event.price_cents,
              availableSeats: availableSeats(event, await occupiedSeats(event.id)),
            })),
          ),
        );

        // O corpo chega cru: toda falha de formato vira o mesmo 422, antes de olhar o evento.
        api.removeAllContentTypeParsers();
        api.addContentTypeParser("*", { parseAs: "string" }, (_req, body, done) => done(null, body));
        // Recusas do próprio Fastify ao ler o corpo (cabeçalho inválido, corpo grande demais).
        api.setErrorHandler((error: { statusCode?: number }, _req, reply) => {
          if (error.statusCode && error.statusCode < 500) return reply.code(422).send(INVALID);
          throw error;
        });

        api.post<{ Params: { eventId: string } }>("/events/:eventId/purchases", async (req, reply) => {
          const input = parsePurchase(req.headers["content-type"], req.body);
          if (!input) return reply.code(422).send(INVALID);
          const result = await purchase({ ...input, eventId: req.params.eventId, channel: "partner" });
          if (result.ok) {
            const { id, code, status } = result.ticket;
            return reply.code(202).send({ ticketId: id, code, status });
          }
          if (result.error === "invalid_card") return reply.code(422).send(INVALID);
          return reply.code(result.error === "sold_out" ? 409 : 404).send({ error: result.error });
        });

        api.get<{ Params: { ticketId: string } }>("/tickets/:ticketId", async (req, reply) => {
          const { rows } = await pool.query<Ticket>("SELECT * FROM tickets WHERE id = $1", [req.params.ticketId]);
          const ticket = rows[0];
          if (!ticket) return reply.code(404).send({ error: "ticket_not_found" });
          return {
            ticketId: ticket.id,
            code: ticket.code,
            eventId: ticket.event_id,
            status: ticket.status,
            checkedIn: ticket.checked_in_at !== null,
          };
        });
      },
      { prefix: "/api/partner" },
    );
  },
};
