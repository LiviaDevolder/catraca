import assert from "node:assert/strict";
import { test } from "node:test";
import { pool } from "../src/db.ts";
import { settleDue } from "../src/gateway.ts";
import { get, newParticipant, post, publishedEvent, useApp } from "./helpers.ts";

const ctx = useApp();
const auth = { "x-api-key": "catraca-partner-key" };
const list = async () => (await ctx.app.inject({ url: "/api/partner/events", headers: auth })).json();

test("sem chave ou com chave errada: 401", async () => {
  for (const headers of [{}, { "x-api-key": "errada" }]) {
    const response = await ctx.app.inject({ url: "/api/partner/events", headers });
    assert.equal(response.statusCode, 401);
    assert.deepEqual(response.json(), { error: "unauthorized" });
  }
});

test("listagem traz só publicados e não cancelados, com os campos do contrato", async () => {
  const draft = await publishedEvent(ctx.app, {}, false);
  const event = await publishedEvent(ctx.app);
  const events: { id: string; startsAt: string }[] = await list();
  assert.ok(!events.some((e) => e.id === draft.id));
  const found = events.find((e) => e.id === event.id);
  assert.match(found?.startsAt ?? "", /^\d{4}-\d{2}-\d{2}T20:00:00-03:00$/);
  assert.deepEqual(found, {
    id: event.id,
    name: event.name,
    startsAt: found?.startsAt,
    priceCents: 10000,
    availableSeats: 2,
  });
});

const card = (end: string) => `400000000000${end}`;
const valid = { buyerEmail: "x@example.com", cardNumber: card("0001") };
const buy = (eventId: string, payload: unknown = valid, contentType = "application/json") =>
  ctx.app.inject({
    method: "POST",
    url: `/api/partner/events/${eventId}/purchases`,
    headers: { ...auth, "content-type": contentType },
    payload: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
const ticket = (id: string) => ctx.app.inject({ url: `/api/partner/tickets/${id}`, headers: auth });
const answers = async (eventId: string, status: number, error: string, payload?: unknown, contentType?: string) => {
  const response = await buy(eventId, payload, contentType);
  assert.equal(response.statusCode, status, JSON.stringify(payload));
  assert.deepEqual(response.json(), { error });
};
const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  await settleDue();
};

test("compra e consulta exigem a chave, mesmo com corpo inválido", async () => {
  const requests = [
    { method: "POST", url: "/api/partner/events/evt_x/purchases", payload: "{" },
    { method: "GET", url: "/api/partner/tickets/tkt_x" },
  ] as const;
  for (const request of requests) {
    for (const key of [{}, { "x-api-key": "errada" }]) {
      const response = await ctx.app.inject({
        ...request,
        headers: { ...key, "content-type": "application/json" },
      });
      assert.equal(response.statusCode, 401);
      assert.deepEqual(response.json(), { error: "unauthorized" });
    }
  }
});

test("corpo inválido responde 422 antes de olhar o evento", async () => {
  const { id } = await publishedEvent(ctx.app);
  const bodies: unknown[] = [
    "",
    "{",
    "null",
    "[]",
    '"texto"',
    {},
    { cardNumber: card("0001") },
    { buyerEmail: "x@example.com" },
    { ...valid, buyerEmail: "x" },
    { ...valid, buyerEmail: 1 },
    { ...valid, cardNumber: "123" },
    { ...valid, cardNumber: 4000000000000001 },
  ];
  for (const eventId of [id, "evt_inexistente"]) {
    for (const body of bodies) await answers(eventId, 422, "invalid_request", body);
    await answers(eventId, 422, "invalid_request", valid, "text/plain");
    await answers(eventId, 422, "invalid_request", "a=1", "application/x-www-form-urlencoded");
    await answers(eventId, 422, "invalid_request", valid, "isto não é um tipo");
    await answers(eventId, 422, "invalid_request", "x".repeat(2_000_000));
  }
  assert.equal((await pool.query("SELECT 1 FROM tickets WHERE event_id = $1", [id])).rowCount, 0);
});

test("compra responde 202 pendente, ocupa vaga e é resolvida pelo gateway", async () => {
  const { id } = await publishedEvent(ctx.app, { capacity: "1" });
  const response = await buy(id);
  assert.equal(response.statusCode, 202);
  const { ticketId, code, status } = response.json();
  assert.deepEqual(response.json(), { ticketId, code, status });
  assert.equal(status, "pending");
  await answers(id, 409, "sold_out");
  assert.match((await get(ctx.app, `/events/${id}`)).body, /Ingressos esgotados/);
  const expected = { ticketId, code, eventId: id, status: "pending", checkedIn: false };
  assert.deepEqual((await ticket(ticketId)).json(), expected);
  await settle();
  assert.deepEqual((await ticket(ticketId)).json(), { ...expected, status: "confirmed" });
});

test("recusa do gateway libera a vaga", async () => {
  const { id } = await publishedEvent(ctx.app, { capacity: "1" });
  const { ticketId } = (await buy(id, { ...valid, cardNumber: card("0002") })).json();
  await settle();
  assert.equal((await ticket(ticketId)).json().status, "declined");
  assert.equal((await buy(id)).statusCode, 202);
});

test("inexistente, rascunho e cancelado: 404, mesmo esgotado; cancelado sai da listagem", async () => {
  await answers("evt_inexistente", 404, "event_not_available");
  const draft = await publishedEvent(ctx.app, {}, false);
  await answers(draft.id, 404, "event_not_available");
  const { id } = await publishedEvent(ctx.app, { capacity: "1" });
  await buy(id);
  await pool.query("UPDATE events SET cancelled_at = now() WHERE id = $1", [id]);
  await answers(id, 404, "event_not_available");
  assert.ok(!(await list()).some((e: { id: string }) => e.id === id));
});

test("consulta: compra da vitrine com check-in aparece; inexistente responde 404", async () => {
  const { id } = await publishedEvent(ctx.app);
  await post(ctx.app, `/events/${id}/purchase`, { cardNumber: card("0001") }, await newParticipant(ctx.app));
  const { rows } = await pool.query("UPDATE tickets SET checked_in_at = now() WHERE event_id = $1 RETURNING *", [id]);
  assert.deepEqual((await ticket(rows[0].id)).json(), {
    ticketId: rows[0].id,
    code: rows[0].code,
    eventId: id,
    status: "pending",
    checkedIn: true,
  });
  const missing = await ticket("tkt_inexistente");
  assert.equal(missing.statusCode, 404);
  assert.deepEqual(missing.json(), { error: "ticket_not_found" });
});

// Fica por último: abre porta de verdade no app compartilhado.
test("rajada HTTP real: 30 compras simultâneas em lotação 5 dão 5×202 e 25×409 (R07)", async () => {
  const events = [];
  for (let round = 0; round < 3; round++) events.push(await publishedEvent(ctx.app, { capacity: "5" }));
  // O app já está pronto (inject), então o listen só abre o socket, em porta livre.
  const base = await ctx.app.listen({ host: "127.0.0.1", port: 0 });
  for (const { id } of events) {
    const statuses = await Promise.all(
      Array.from({ length: 30 }, async () => {
        const response = await fetch(`${base}/api/partner/events/${id}/purchases`, {
          method: "POST",
          headers: { ...auth, "content-type": "application/json" },
          body: JSON.stringify(valid),
        });
        await response.arrayBuffer();
        return response.status;
      }),
    );
    assert.equal(statuses.filter((s) => s === 202).length, 5);
    assert.equal(statuses.filter((s) => s === 409).length, 25);
  }
});
