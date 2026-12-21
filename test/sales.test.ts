import assert from "node:assert/strict";
import { test } from "node:test";
import { pool } from "../src/db.ts";
import { gatewayDecision, settleDue } from "../src/gateway.ts";
import { purchase } from "../src/sales.ts";
import { eventForm, get, login, newParticipant, post, publishedEvent, useApp } from "./helpers.ts";

const ctx = useApp();
const card = (end: string) => `400000000000${end}`;
const buy = (eventId: string, end = "0001") =>
  purchase({ eventId, cardNumber: card(end), channel: "partner", buyerEmail: "x@example.com" });
const statuses = async (eventId: string) =>
  (await pool.query("SELECT status, price_cents FROM tickets WHERE event_id=$1 ORDER BY created_at", [eventId])).rows;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("tabela do gateway: resultado e faixa de prazo pelo final do cartão", () => {
  const scale = process.env.GATEWAY_DELAY_SCALE;
  process.env.GATEWAY_DELAY_SCALE = "1";
  const cases = [
    ["0001", "confirmed", 2000, 5000],
    ["0002", "declined", 2000, 5000],
    ["0003", "confirmed", 30000, 40000],
    ["0004", "declined", 30000, 40000],
    ["9999", "declined", 2000, 5000],
  ] as const;
  for (const [end, outcome, min, max] of cases) {
    for (let i = 0; i < 200; i++) {
      const decision = gatewayDecision(card(end));
      assert.equal(decision.outcome, outcome);
      assert.ok(decision.delayMs >= min && decision.delayMs < max);
    }
  }
  process.env.GATEWAY_DELAY_SCALE = scale;
});

test("30 compras simultâneas em lotação 5 vendem exatamente 5, em várias rodadas (R07)", async () => {
  for (let round = 0; round < 10; round++) {
    const { id } = await publishedEvent(ctx.app, { capacity: "5" });
    const results = await Promise.all(Array.from({ length: 30 }, () => buy(id)));
    assert.equal(results.filter((r) => r.ok).length, 5, `rodada ${round}`);
    assert.equal(results.filter((r) => !r.ok && r.error === "sold_out").length, 25);
    assert.equal((await statuses(id)).length, 5);
  }
});

test("pendente ocupa vaga; recusa libera; aprovação confirma", async () => {
  const { id } = await publishedEvent(ctx.app, { capacity: "1" });
  assert.ok((await buy(id, "0002")).ok);
  assert.deepEqual(await buy(id), { ok: false, error: "sold_out" });
  assert.match((await get(ctx.app, `/events/${id}`)).body, /Ingressos esgotados/);
  await wait(200);
  await settleDue();
  assert.ok((await buy(id)).ok);
  await wait(200);
  await settleDue();
  assert.deepEqual(
    (await statuses(id)).map((t) => t.status),
    ["declined", "confirmed"],
  );
});

test("vitrine: compra pendente aparece em Meus ingressos só de quem comprou", async () => {
  const { id, name } = await publishedEvent(ctx.app);
  const mine = await newParticipant(ctx.app);
  const response = await post(ctx.app, `/events/${id}/purchase`, { cardNumber: card("0001") }, mine);
  assert.equal(response.headers.location, "/tickets");
  const list = (await get(ctx.app, "/tickets", mine)).body;
  assert.ok(list.includes(name) && list.includes("pendente"));
  assert.ok(!(await get(ctx.app, "/tickets", await newParticipant(ctx.app))).body.includes(name));
  assert.equal((await post(ctx.app, `/events/${id}/purchase`, { cardNumber: "123" }, mine)).statusCode, 422);
  assert.equal((await statuses(id)).length, 1);
});

test("lotação não fica abaixo das ocupadas; preço novo só vale depois (R03)", async () => {
  const { id, path } = await publishedEvent(ctx.app, { capacity: "2" });
  await buy(id);
  await buy(id);
  const a = await login(ctx.app, "org.a@catraca.test");
  assert.equal((await post(ctx.app, path, eventForm({ capacity: "1" }), a)).statusCode, 422);
  assert.equal((await post(ctx.app, path, eventForm({ capacity: "3", price: "150,00" }), a)).statusCode, 303);
  await buy(id);
  assert.deepEqual(
    (await statuses(id)).map((t) => t.price_cents),
    [10000, 10000, 15000],
  );
});

test("rascunho e cancelado não vendem; gateway não altera ingresso de evento cancelado", async () => {
  const draft = await publishedEvent(ctx.app, {}, false);
  assert.deepEqual(await buy(draft.id), { ok: false, error: "event_not_available" });
  assert.equal((await get(ctx.app, `/events/${draft.id}`)).statusCode, 404);
  const { id } = await publishedEvent(ctx.app);
  await buy(id);
  await pool.query("UPDATE events SET cancelled_at = now() WHERE id = $1", [id]);
  assert.deepEqual(await buy(id), { ok: false, error: "event_not_available" });
  await wait(200);
  await settleDue();
  assert.equal((await statuses(id))[0].status, "pending");
});
