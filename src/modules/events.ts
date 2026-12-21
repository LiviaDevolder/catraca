import type { FastifyReply, FastifyRequest } from "fastify";
import { requireRole } from "../auth.ts";
import { formatDate, parseLocal, toInput } from "../dates.ts";
import { newId, pool, tx } from "../db.ts";
import { findEvent, findOwnedEvent, isSellable, listSellable } from "../events.ts";
import { errorBox, type Html, html, page } from "../html.ts";
import type { EventRow, Module } from "../module.ts";
import { formatPrice, parsePrice } from "../money.ts";
import { availableSeats, occupiedSeats } from "../sales.ts";

type Values = { name: string; startsAt: string; venue: string; capacity: string; price: string };
type Input = { name: string; startsAt: Date; venue: string; capacity: number; priceCents: number };

function readValues(body: unknown): Values {
  const get = (key: keyof Values) => {
    const value = (body as Record<string, unknown> | undefined)?.[key];
    return typeof value === "string" ? value.trim() : "";
  };
  return {
    name: get("name"),
    startsAt: get("startsAt"),
    venue: get("venue"),
    capacity: get("capacity"),
    price: get("price"),
  };
}

/** Valida o formulário (R01); devolve a mensagem de erro ou os dados. */
function validate(values: Values): string | Input {
  if (!values.name || !values.venue) return "Informe o nome e o local.";
  const startsAt = parseLocal(values.startsAt);
  if (!startsAt) return "Informe a data e hora de início.";
  if (startsAt.getTime() <= Date.now()) return "A data de início precisa estar no futuro.";
  const capacity = Number(values.capacity);
  if (!/^\d{1,6}$/.test(values.capacity) || capacity < 1) return "A lotação precisa ser um inteiro a partir de 1.";
  const priceCents = parsePrice(values.price);
  if (priceCents === null) return "O preço precisa ser maior que zero (ex.: 100,00).";
  return { name: values.name, startsAt, venue: values.venue, capacity, priceCents };
}

const eventForm = (action: string, values: Values, button: string) => html`<form method="post" action="${action}">
<label>Nome <input name="name" value="${values.name}" required></label>
<label>Início <input name="startsAt" type="datetime-local" value="${values.startsAt}" required></label>
<label>Local <input name="venue" value="${values.venue}" required></label>
<label>Lotação <input name="capacity" type="number" min="1" step="1" value="${values.capacity}" required></label>
<label>Preço (R$) <input name="price" inputmode="decimal" value="${values.price}" required></label>
<button>${button}</button></form>`;

const state = (event: EventRow) => (event.cancelled_at ? "cancelado" : event.published_at ? "publicado" : "rascunho");

const details = (event: EventRow) => html`<dl>
<dt>Início</dt><dd>${formatDate(event.starts_at)}</dd>
<dt>Local</dt><dd>${event.venue}</dd>
<dt>Preço</dt><dd>${formatPrice(event.price_cents)}</dd></dl>`;

const notFound = (reply: FastifyReply) => page(reply, "Não encontrado", html`<p>Evento não encontrado.</p>`, 404);

async function organizerHome(req: FastifyRequest, reply: FastifyReply, values: Values, error?: string) {
  const { rows } = await pool.query<EventRow>("SELECT * FROM events WHERE organizer_id = $1 ORDER BY created_at", [
    req.user?.id,
  ]);
  return page(
    reply,
    "Meus eventos",
    html`<ul>${rows.map((e) => html`<li><a href="/organizer/events/${e.id}">${e.name}</a> (${state(e)})</li>`)}</ul>
<h2>Novo evento</h2>${errorBox(error)}${eventForm("/organizer/events", values, "Criar rascunho")}`,
    error ? 422 : 200,
  );
}

export function eventsModule(sections: () => Module["manageSection"][]): Module {
  async function managePage(reply: FastifyReply, event: EventRow, error?: string, typed?: Values) {
    const values = typed ?? {
      name: event.name,
      startsAt: toInput(event.starts_at),
      venue: event.venue,
      capacity: String(event.capacity),
      price: formatPrice(event.price_cents).replace("R$ ", "").replaceAll(".", ""),
    };
    const extra: Html[] = [];
    for (const section of sections()) if (section) extra.push(await section(event));
    const base = `/organizer/events/${event.id}`;
    return page(
      reply,
      event.name,
      html`<p>Situação: <strong>${state(event)}</strong></p>${details(event)}<p>Lotação: ${event.capacity}</p>
${errorBox(error)}
${!event.cancelled_at && html`<h2>Editar</h2>${eventForm(base, values, "Salvar")}`}
${!event.cancelled_at && !event.published_at && html`<form method="post" action="${base}/publish"><button>Publicar</button></form>`}
${extra}`,
      error ? 422 : 200,
    );
  }

  const owned = async (req: FastifyRequest, reply: FastifyReply) => {
    const user = requireRole(req, reply, "organizer");
    if (!user) return null;
    const event = await findOwnedEvent((req.params as { id: string }).id, user.id);
    if (!event) notFound(reply);
    return event;
  };

  return {
    routes(app) {
      app.get("/", async (_req, reply) => {
        const events = await listSellable();
        return page(
          reply,
          "Eventos",
          events.length
            ? html`<ul>${events.map(
                (e) =>
                  html`<li><a href="/events/${e.id}">${e.name}</a> — ${formatDate(e.starts_at)}, ${e.venue} — ${formatPrice(e.price_cents)}</li>`,
              )}</ul>`
            : html`<p>Nenhum evento à venda.</p>`,
        );
      });

      app.get<{ Params: { id: string } }>("/events/:id", async (req, reply) => {
        const event = await findEvent(req.params.id);
        if (!event || !isSellable(event)) return notFound(reply);
        const soldOut = availableSeats(event, await occupiedSeats(event.id)) < 1;
        const buy = soldOut
          ? html`<p><strong>Ingressos esgotados</strong></p>`
          : req.user?.role === "participant"
            ? html`<form method="post" action="/events/${event.id}/purchase">
<label>Número do cartão <input name="cardNumber" inputmode="numeric" maxlength="16" required></label>
<button>Comprar ingresso</button></form>`
            : !req.user && html`<p><a href="/login">Entre</a> para comprar.</p>`;
        return page(reply, event.name, html`${details(event)}${buy}`);
      });

      app.get("/organizer", async (req, reply) => {
        if (!requireRole(req, reply, "organizer")) return reply;
        return organizerHome(req, reply, readValues({}));
      });

      app.post("/organizer/events", async (req, reply) => {
        const user = requireRole(req, reply, "organizer");
        if (!user) return reply;
        const values = readValues(req.body);
        const input = validate(values);
        if (typeof input === "string") return organizerHome(req, reply, values, input);
        const id = newId("evt");
        await pool.query(
          "INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents) VALUES ($1,$2,$3,$4,$5,$6,$7)",
          [id, user.id, input.name, input.startsAt, input.venue, input.capacity, input.priceCents],
        );
        return reply.redirect(`/organizer/events/${id}`, 303);
      });

      app.get("/organizer/events/:id", async (req, reply) => {
        const event = await owned(req, reply);
        return event ? managePage(reply, event) : reply;
      });

      app.post("/organizer/events/:id", async (req, reply) => {
        const event = await owned(req, reply);
        if (!event) return reply;
        const values = readValues(req.body);
        const input = validate(values);
        if (typeof input === "string") return managePage(reply, event, input, values);
        const error = await tx(async (db) => {
          const { rows } = await db.query<EventRow>("SELECT * FROM events WHERE id = $1 FOR UPDATE", [event.id]);
          if (rows[0].cancelled_at) return "Evento cancelado não pode ser editado.";
          const occupied = await occupiedSeats(event.id, db);
          if (input.capacity < occupied) return `A lotação não pode ficar menor que as ${occupied} vagas ocupadas.`;
          await db.query("UPDATE events SET name=$2, starts_at=$3, venue=$4, capacity=$5, price_cents=$6 WHERE id=$1", [
            event.id,
            input.name,
            input.startsAt,
            input.venue,
            input.capacity,
            input.priceCents,
          ]);
          return null;
        });
        if (error) return managePage(reply, (await findEvent(event.id)) as EventRow, error, values);
        return reply.redirect(`/organizer/events/${event.id}`, 303);
      });

      app.post("/organizer/events/:id/publish", async (req, reply) => {
        const event = await owned(req, reply);
        if (!event) return reply;
        const { rowCount } = await pool.query(
          "UPDATE events SET published_at = coalesce(published_at, now()) WHERE id = $1 AND cancelled_at IS NULL",
          [event.id],
        );
        if (!rowCount) return managePage(reply, event, "Evento cancelado não pode ser publicado.");
        return reply.redirect(`/organizer/events/${event.id}`, 303);
      });
    },
  };
}
