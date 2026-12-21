// API de parceiros (F04): contrato fixo, autenticado por X-Api-Key.
import { createHash, timingSafeEqual } from "node:crypto";
import { toIso } from "../dates.ts";
import { listSellable } from "../events.ts";
import type { Module } from "../module.ts";
import { availableSeats, occupiedSeats } from "../sales.ts";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Sem PARTNER_API_KEY configurada, nenhuma chave é aceita. */
function isValidKey(given: string | string[] | undefined) {
  const expected = process.env.PARTNER_API_KEY;
  return !!expected && typeof given === "string" && timingSafeEqual(digest(given), digest(expected));
}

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
      },
      { prefix: "/api/partner" },
    );
  },
};
