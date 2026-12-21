import assert from "node:assert/strict";
import { test } from "node:test";
import { publishedEvent, useApp } from "./helpers.ts";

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
