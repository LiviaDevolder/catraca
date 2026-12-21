import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { pool } from "../src/db.ts";
import { SEED_USERS, seed } from "../src/seed.ts";
import { get, login, post, sessionOf, useApp } from "./helpers.ts";

const ctx = useApp();

test("a seed roda de novo sem erro nem duplicata", async () => {
  await seed();
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM users WHERE email = ANY($1)", [
    SEED_USERS.map((u) => u[1]),
  ]);
  assert.equal(rows[0].n, 3);
  for (const [, email] of SEED_USERS) assert.ok(await login(ctx.app, email));
});

test("cadastro cria participante, mesmo pedindo organizer; e-mail repetido é rejeitado", async () => {
  const email = `n-${randomUUID()}@catraca.test`;
  const form = { name: "Nova", email, password: "x1", role: "organizer" };
  const created = await post(ctx.app, "/signup", form);
  assert.equal(created.statusCode, 303);
  const { rows } = await pool.query("SELECT role FROM users WHERE email = $1", [email]);
  assert.equal(rows[0].role, "participant");
  assert.equal((await post(ctx.app, "/signup", form)).statusCode, 422);
});

test("sair encerra a sessão; senha errada não entra", async () => {
  const session = await login(ctx.app, "participante@catraca.test");
  assert.match((await get(ctx.app, "/login", session)).body, /Sair/);
  await post(ctx.app, "/logout", {}, session);
  assert.doesNotMatch((await get(ctx.app, "/login", session)).body, /Sair/);
  const wrong = await post(ctx.app, "/login", { email: "org.a@catraca.test", password: "errada" });
  assert.equal(wrong.statusCode, 401);
  assert.equal(sessionOf(wrong), "");
});
