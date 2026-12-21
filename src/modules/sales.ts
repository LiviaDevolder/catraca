import { requireRole } from "../auth.ts";
import { pool } from "../db.ts";
import { startGateway } from "../gateway.ts";
import { html, page } from "../html.ts";
import type { Module } from "../module.ts";
import { purchase } from "../sales.ts";

export const STATUS_LABEL = {
  pending: "pendente",
  confirmed: "confirmado",
  declined: "recusado",
  cancelled: "cancelado",
  refunded: "estornado",
} as const;

const MESSAGES = {
  invalid_card: "Informe um número de cartão com 16 dígitos.",
  event_not_available: "Este evento não está à venda.",
  sold_out: "Ingressos esgotados",
};

export const sales: Module = {
  background: startGateway,
  routes(app) {
    app.post<{ Params: { id: string } }>("/events/:id/purchase", async (req, reply) => {
      const user = requireRole(req, reply, "participant");
      if (!user) return reply;
      const card = (req.body as { cardNumber?: unknown } | undefined)?.cardNumber;
      const result = await purchase({
        eventId: req.params.id,
        cardNumber: typeof card === "string" ? card.trim() : "",
        channel: "web",
        buyerId: user.id,
        buyerEmail: user.email,
      });
      if (result.ok) return reply.redirect("/tickets", 303);
      const status = { invalid_card: 422, event_not_available: 404, sold_out: 409 }[result.error];
      return page(
        reply,
        "Compra não realizada",
        html`<p class="error" role="alert">${MESSAGES[result.error]}</p><a href="/events/${req.params.id}">Voltar ao evento</a>`,
        status,
      );
    });

    app.get("/tickets", async (req, reply) => {
      const user = requireRole(req, reply, "participant");
      if (!user) return reply;
      const { rows } = await pool.query(
        `SELECT t.code, t.status, e.name FROM tickets t JOIN events e ON e.id = t.event_id
          WHERE t.buyer_id = $1 ORDER BY t.created_at DESC`,
        [user.id],
      );
      return page(
        reply,
        "Meus ingressos",
        rows.length
          ? html`<table><tr><th>Evento</th><th>Status</th><th>Código</th></tr>${rows.map(
              (t) =>
                html`<tr><td>${t.name}</td><td>${STATUS_LABEL[t.status as keyof typeof STATUS_LABEL]}</td><td><code>${t.code}</code></td></tr>`,
            )}</table>`
          : html`<p>Você ainda não comprou ingressos.</p>`,
      );
    });
  },
};
