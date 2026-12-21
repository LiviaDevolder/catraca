import assert from "node:assert/strict";
import { test } from "node:test";
import { pool } from "../src/db.ts";
import { settleDue } from "../src/gateway.ts";
import { purchase } from "../src/sales.ts";
import { eventForm, get, login, newParticipant, post, publishedEvent, useApp } from "./helpers.ts";

const ctx = useApp();

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  await settleDue();
};

/** Vende pelo canal de parceiro; o final do cartão decide o resultado. */
async function sell(eventId: string, end = "0001") {
  const result = await purchase({
    eventId,
    cardNumber: `400000000000${end}`,
    channel: "partner",
    buyerEmail: "x@example.com",
  });
  assert.ok(result.ok);
  return result.ticket;
}

async function checkIn(path: string, code: string, session?: string) {
  const response = await post(ctx.app, `${path}/checkin`, { code }, session);
  return { ...response, message: /role="status"><strong>([^<]*)</.exec(response.body)?.[1] };
}

async function panel(path: string, session: string) {
  const { body } = await get(ctx.app, path, session);
  const entries = [...body.split("<h2>Painel</h2>")[1].matchAll(/<dt>([^<]*)<\/dt><dd>([^<]*)<\/dd>/g)];
  return Object.fromEntries(entries.map((m) => [m[1], m[2]]));
}

const cancel = (eventId: string) => pool.query("UPDATE events SET cancelled_at = now() WHERE id = $1", [eventId]);

test("check-in responde a primeira situação verdadeira, na ordem de R10", async () => {
  const { id, path, session } = await publishedEvent(ctx.app, { capacity: "5" });
  const other = await publishedEvent(ctx.app);
  const confirmed = await sell(id);
  const declined = await sell(id, "0002");
  const foreign = await sell(other.id);
  await settle();
  const pending = await sell(id);
  const message = async (code: string) => (await checkIn(path, code, session)).message;

  assert.equal(await message("ZZZZZZZZ"), "Ingresso inválido para este evento");
  assert.equal(await message(foreign.code), "Ingresso inválido para este evento");
  assert.equal(await message(pending.code), "Ingresso não confirmado");
  assert.equal(await message(declined.code), "Ingresso não confirmado");
  assert.equal(await message(` ${confirmed.code.toLowerCase()} `), "Entrada liberada");
  assert.equal(await message(confirmed.code), "Ingresso já utilizado");

  await cancel(id);
  assert.equal(await message(confirmed.code), "Evento cancelado");
  assert.equal(await message(pending.code), "Evento cancelado");
  assert.equal(await message("ZZZZZZZZ"), "Ingresso inválido para este evento");
});

test("10 check-ins simultâneos do mesmo código liberam uma só entrada", async () => {
  const { id, path, session } = await publishedEvent(ctx.app);
  const ticket = await sell(id);
  await settle();
  const results = await Promise.all(Array.from({ length: 10 }, () => checkIn(path, ticket.code, session)));
  assert.equal(results.filter((r) => r.message === "Entrada liberada").length, 1);
  assert.equal(results.filter((r) => r.message === "Ingresso já utilizado").length, 9);
});

test("painel soma as vendas do canal de parceiro com o preço de cada compra (R12)", async () => {
  const { id, path, session } = await publishedEvent(ctx.app, { capacity: "3" });
  const first = await sell(id);
  await sell(id, "0002");
  await settle();
  await post(ctx.app, path, eventForm({ capacity: "3", price: "150,00" }), session);
  await sell(id);
  await sell(id);
  assert.equal((await panel(path, session)).Pendentes, "2");
  await settle();
  const expected = {
    Confirmados: "3",
    Pendentes: "0",
    "Check-ins": "0",
    "Vagas disponíveis": "0",
    Receita: "R$ 400,00",
    Estornados: "0",
  };
  assert.deepEqual(await panel(path, session), expected);
  await checkIn(path, first.code, session);
  assert.deepEqual(await panel(path, session), { ...expected, "Check-ins": "1" });

  await pool.query("UPDATE tickets SET status = 'refunded' WHERE id = $1", [first.id]);
  await cancel(id);
  const after = await panel(path, session);
  assert.equal(after.Estornados, "1");
  assert.equal(after.Receita, "R$ 300,00");
  assert.equal(after["Vagas disponíveis"], "0");
});

test("código de Meus ingressos libera a entrada (R10)", async () => {
  const { id, path, name, session } = await publishedEvent(ctx.app);
  const participant = await newParticipant(ctx.app);
  await post(ctx.app, `/events/${id}/purchase`, { cardNumber: "4000000000000001" }, participant);
  await settle();
  const list = (await get(ctx.app, "/tickets", participant)).body;
  assert.ok(list.includes(name));
  const { rows } = await pool.query("SELECT code FROM tickets WHERE event_id = $1", [id]);
  assert.ok(list.includes(rows[0].code));
  assert.equal((await checkIn(path, rows[0].code, session)).message, "Entrada liberada");
});

test("só o dono vê o painel e faz check-in (R04, R13)", async () => {
  const { id, path } = await publishedEvent(ctx.app);
  const ticket = await sell(id);
  await settle();
  const others = [
    [await login(ctx.app, "org.b@catraca.test"), 404],
    [await newParticipant(ctx.app), 403],
    [undefined, 303],
  ] as const;
  for (const [session, status] of others) {
    for (const response of [await get(ctx.app, path, session), await checkIn(path, ticket.code, session)]) {
      assert.equal(response.statusCode, status);
      assert.doesNotMatch(response.body, /Painel|Entrada liberada/);
    }
  }
  const { rows } = await pool.query("SELECT checked_in_at FROM tickets WHERE id = $1", [ticket.id]);
  assert.equal(rows[0].checked_in_at, null);
});

test("receita acima de R$ 21,4 milhões não estoura o painel", async () => {
  const { id, path, session } = await publishedEvent(ctx.app, { capacity: "3", price: "9999999,00" });
  for (let i = 0; i < 3; i++) {
    await purchase({ eventId: id, cardNumber: "4000000000000001", channel: "partner", buyerEmail: "x@example.com" });
  }
  await pool.query("UPDATE tickets SET status = 'confirmed' WHERE event_id = $1", [id]);
  const response = await get(ctx.app, path, session);
  assert.equal(response.statusCode, 200);
  assert.ok(response.body.includes("R$ 29.999.997,00"));
});
