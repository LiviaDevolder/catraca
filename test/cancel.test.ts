import assert from "node:assert/strict";
import { test } from "node:test";
import { pool } from "../src/db.ts";
import { findEvent } from "../src/events.ts";
import { settleDue } from "../src/gateway.ts";
import type { EventRow } from "../src/module.ts";
import { availableSeats, occupiedSeats, purchase } from "../src/sales.ts";
import { eventForm, get, login, newParticipant, post, publishedEvent, useApp } from "./helpers.ts";

const ctx = useApp();
const card = (end: string) => `400000000000${end}`;
const buy = (eventId: string, end = "0001") =>
  purchase({ eventId, cardNumber: card(end), channel: "partner", buyerEmail: "x@example.com" });
const statuses = async (eventId: string) =>
  (await pool.query("SELECT status FROM tickets WHERE event_id=$1 ORDER BY created_at", [eventId])).rows.map(
    (t) => t.status as string,
  );
const expireGateway = (eventId: string) =>
  pool.query("UPDATE tickets SET gateway_due_at = now() - interval '1 second' WHERE event_id = $1", [eventId]);

test("cancelar estorna confirmados, cancela pendentes e ignora resposta tardia do gateway", async () => {
  const { id, path, name, session } = await publishedEvent(ctx.app, { capacity: "3" });
  const buyer = await newParticipant(ctx.app);
  await post(ctx.app, `/events/${id}/purchase`, { cardNumber: card("0001") }, buyer);
  await expireGateway(id);
  await settleDue();
  await post(ctx.app, `/events/${id}/purchase`, { cardNumber: card("0003") }, buyer);
  await buy(id, "0002");
  assert.match((await get(ctx.app, path, session)).body, new RegExp(`action="${path}/cancel"`));

  assert.equal((await post(ctx.app, `${path}/cancel`, {}, session)).headers.location, path);
  assert.deepEqual(await statuses(id), ["refunded", "cancelled", "cancelled"]);
  const tickets = (await get(ctx.app, "/tickets", buyer)).body;
  assert.ok(tickets.includes("estornado") && tickets.includes("cancelado"));

  await expireGateway(id);
  await settleDue();
  assert.deepEqual(await statuses(id), ["refunded", "cancelled", "cancelled"]);

  const event = (await findEvent(id)) as EventRow;
  assert.equal(availableSeats(event, await occupiedSeats(id)), 0);
  assert.ok(!(await get(ctx.app, "/")).body.includes(name));
  assert.equal((await get(ctx.app, `/events/${id}`)).statusCode, 404);
  assert.equal((await post(ctx.app, `/events/${id}/purchase`, { cardNumber: card("0001") }, buyer)).statusCode, 404);
  assert.equal((await statuses(id)).length, 3);
});

test("cancelamento é irreversível: não edita, não publica nem cancela de novo", async () => {
  const { id, path, name, session } = await publishedEvent(ctx.app);
  await post(ctx.app, `${path}/cancel`, {}, session);
  const before = await findEvent(id);
  const manage = (await get(ctx.app, path, session)).body;
  assert.match(manage, /cancelado/);
  // O campo de check-in pode continuar (R10); edição, publicação e cancelamento não.
  for (const action of [path, `${path}/publish`, `${path}/cancel`]) assert.ok(!manage.includes(`action="${action}"`));
  assert.equal((await post(ctx.app, path, eventForm({ name }), session)).statusCode, 422);
  assert.equal((await post(ctx.app, `${path}/publish`, {}, session)).statusCode, 422);
  assert.equal((await post(ctx.app, `${path}/cancel`, {}, session)).statusCode, 422);
  assert.deepEqual(await findEvent(id), before);
});

test("rascunho não é cancelável", async () => {
  const { id, path, session } = await publishedEvent(ctx.app, {}, false);
  assert.ok(!(await get(ctx.app, path, session)).body.includes(`${path}/cancel`));
  assert.equal((await post(ctx.app, `${path}/cancel`, {}, session)).statusCode, 422);
  assert.equal((await findEvent(id))?.cancelled_at, null);
});

test("outro organizador, participante e deslogado não cancelam nem veem o evento (R13)", async () => {
  const { id, path, name } = await publishedEvent(ctx.app);
  await buy(id);
  const other = await post(ctx.app, `${path}/cancel`, {}, await login(ctx.app, "org.b@catraca.test"));
  assert.equal(other.statusCode, 404);
  for (const session of [await newParticipant(ctx.app), undefined]) {
    const response = await post(ctx.app, `${path}/cancel`, {}, session);
    assert.notEqual(response.headers.location, path);
    assert.ok(!response.body.includes(name));
  }
  assert.ok(!other.body.includes(name));
  assert.equal((await findEvent(id))?.cancelled_at, null);
  assert.deepEqual(await statuses(id), ["pending"]);
});

test("compras e gateway simultâneos ao cancelamento não deixam ingresso pendente nem confirmado", async () => {
  for (let round = 0; round < 5; round++) {
    const { id, path, session } = await publishedEvent(ctx.app, { capacity: "50" });
    await Promise.all(Array.from({ length: 5 }, () => buy(id)));
    await expireGateway(id);
    const early = Array.from({ length: 15 }, () => buy(id));
    const cancelling = post(ctx.app, `${path}/cancel`, {}, session);
    const settling = settleDue();
    const late = Array.from({ length: 15 }, () => buy(id));
    const [response] = await Promise.all([cancelling, settling, ...early, ...late]);
    assert.equal(response.statusCode, 303);
    const after = await statuses(id);
    assert.ok(after.length >= 5);
    assert.deepEqual(
      after.filter((s) => s === "pending" || s === "confirmed"),
      [],
      `rodada ${round}`,
    );
  }
});
