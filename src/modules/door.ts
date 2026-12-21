import { requireRole } from "../auth.ts";
import { pool } from "../db.ts";
import { findOwnedEvent } from "../events.ts";
import { html, page } from "../html.ts";
import type { EventRow, Module } from "../module.ts";

const INVALID = "Ingresso inválido para este evento";

/** Libera a entrada ou devolve a primeira situação impeditiva, na ordem de R10. */
async function checkIn(eventId: string, code: string): Promise<string> {
  // UPDATE condicional: de duas tentativas simultâneas, só uma altera a linha.
  const { rowCount } = await pool.query(
    `UPDATE tickets t SET checked_in_at = now()
       FROM events e
      WHERE e.id = t.event_id AND e.cancelled_at IS NULL
        AND t.code = $1 AND t.event_id = $2 AND t.status = 'confirmed' AND t.checked_in_at IS NULL`,
    [code, eventId],
  );
  if (rowCount) return "Entrada liberada";
  const { rows } = await pool.query<{ status: string; cancelled_at: Date | null }>(
    `SELECT t.status, e.cancelled_at FROM tickets t JOIN events e ON e.id = t.event_id
      WHERE t.code = $1 AND t.event_id = $2`,
    [code, eventId],
  );
  const ticket = rows[0];
  if (!ticket) return INVALID;
  if (ticket.cancelled_at) return "Evento cancelado";
  if (ticket.status !== "confirmed") return "Ingresso não confirmado";
  return "Ingresso já utilizado";
}

const checkInForm = (event: EventRow) => html`<h2>Check-in</h2>
<form method="post" action="/organizer/events/${event.id}/checkin">
<label>Código do ingresso <input name="code" autocomplete="off" required></label>
<button>Fazer check-in</button></form>`;

const section = async (event: EventRow) => checkInForm(event);

export const door: Module = {
  manageSection: section,
  routes(app) {
    app.post<{ Params: { id: string } }>("/organizer/events/:id/checkin", async (req, reply) => {
      const user = requireRole(req, reply, "organizer");
      if (!user) return reply;
      const event = await findOwnedEvent(req.params.id, user.id);
      if (!event) return page(reply, "Não encontrado", html`<p>Evento não encontrado.</p>`, 404);
      const code = (req.body as { code?: unknown } | undefined)?.code;
      const message = await checkIn(event.id, typeof code === "string" ? code.trim().toUpperCase() : "");
      return page(
        reply,
        event.name,
        html`<p role="status"><strong>${message}</strong></p>${await section(event)}
<p><a href="/organizer/events/${event.id}">Voltar à gestão do evento</a></p>`,
      );
    });
  },
};
