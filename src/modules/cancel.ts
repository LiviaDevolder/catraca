import { requireRole } from "../auth.ts";
import { tx } from "../db.ts";
import { findOwnedEvent, isSellable } from "../events.ts";
import { errorBox, html, page } from "../html.ts";
import type { EventRow, Module } from "../module.ts";

/**
 * Cancela um evento à venda e os seus ingressos (R11); devolve false se não era cancelável.
 * O lock no evento serializa com as compras, e o UPDATE único reavalia o status
 * de cada ingresso caso o gateway responda ao mesmo tempo.
 */
export async function cancelEvent(eventId: string): Promise<boolean> {
  return tx(async (db) => {
    const { rows } = await db.query<EventRow>("SELECT * FROM events WHERE id = $1 FOR UPDATE", [eventId]);
    if (!rows[0] || !isSellable(rows[0])) return false;
    await db.query("UPDATE events SET cancelled_at = now() WHERE id = $1", [eventId]);
    await db.query(
      `UPDATE tickets SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
        WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
      [eventId],
    );
    return true;
  });
}

export const cancel: Module = {
  async manageSection(event) {
    if (!isSellable(event)) return html``;
    return html`<h2>Cancelar evento</h2>
<p>Estorna os ingressos confirmados, cancela os pendentes e não pode ser desfeito.</p>
<form method="post" action="/organizer/events/${event.id}/cancel"><button>Cancelar evento</button></form>`;
  },
  routes(app) {
    app.post<{ Params: { id: string } }>("/organizer/events/:id/cancel", async (req, reply) => {
      const user = requireRole(req, reply, "organizer");
      if (!user) return reply;
      const event = await findOwnedEvent(req.params.id, user.id);
      if (!event) return page(reply, "Não encontrado", html`<p>Evento não encontrado.</p>`, 404);
      const back = `/organizer/events/${event.id}`;
      if (await cancelEvent(event.id)) return reply.redirect(back, 303);
      return page(
        reply,
        "Cancelamento não realizado",
        html`${errorBox("Só um evento publicado e ainda não cancelado pode ser cancelado.")}<a href="${back}">Voltar ao evento</a>`,
        422,
      );
    });
  },
};
