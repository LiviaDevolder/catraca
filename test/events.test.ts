import assert from "node:assert/strict";
import { test } from "node:test";
import { pool } from "../src/db.ts";
import { eventForm, get, login, newParticipant, post, useApp } from "./helpers.ts";

const ctx = useApp();
const create = async (session: string, over: Record<string, string> = {}) =>
  post(ctx.app, "/organizer/events", eventForm(over), session);

test("rascunho não aparece; publicado aparece; cancelado some e trava a edição", async () => {
  const a = await login(ctx.app, "org.a@catraca.test");
  const form = eventForm({ name: `Show ${Math.random()}` });
  const path = (await post(ctx.app, "/organizer/events", form, a)).headers.location as string;
  const name = form.name;
  assert.ok(!(await get(ctx.app, "/")).body.includes(name));
  await post(ctx.app, `${path}/publish`, {}, a);
  assert.ok((await get(ctx.app, "/")).body.includes(name));
  await pool.query("UPDATE events SET cancelled_at = now() WHERE id = $1", [path.split("/").pop()]);
  assert.ok(!(await get(ctx.app, "/")).body.includes(name));
  assert.equal((await post(ctx.app, path, form, a)).statusCode, 422);
  assert.equal((await post(ctx.app, `${path}/publish`, {}, a)).statusCode, 422);
});

test("validação de data, lotação e preço (R01)", async () => {
  const a = await login(ctx.app, "org.a@catraca.test");
  const invalid: Record<string, string>[] = [
    { startsAt: "2020-01-01T20:00" },
    { name: "" },
    { capacity: "0" },
    { capacity: "1.5" },
    { price: "0" },
    { price: "-1" },
  ];
  for (const over of invalid) assert.equal((await create(a, over)).statusCode, 422, JSON.stringify(over));
  const path = (await create(a)).headers.location as string;
  assert.equal((await post(ctx.app, path, eventForm({ startsAt: "2020-01-01T20:00" }), a)).statusCode, 422);
  assert.equal((await post(ctx.app, path, eventForm({ name: "Editado" }), a)).statusCode, 303);
  assert.match((await get(ctx.app, path, a)).body, /Editado/);
});

test("só o dono vê e opera o evento (R13)", async () => {
  const a = await login(ctx.app, "org.a@catraca.test");
  const b = await login(ctx.app, "org.b@catraca.test");
  const path = (await create(a, { name: "Segredo de A" })).headers.location as string;
  assert.ok(!(await get(ctx.app, "/organizer", b)).body.includes("Segredo de A"));
  for (const response of [
    await get(ctx.app, path, b),
    await post(ctx.app, path, eventForm({ name: "invadido" }), b),
    await post(ctx.app, `${path}/publish`, {}, b),
  ]) {
    assert.equal(response.statusCode, 404);
    assert.ok(!response.body.includes("Segredo de A"));
  }
  assert.equal((await get(ctx.app, path, await newParticipant(ctx.app))).statusCode, 403);
  assert.equal((await get(ctx.app, path)).statusCode, 303);
  assert.match((await get(ctx.app, path, a)).body, /Segredo de A/);
});
