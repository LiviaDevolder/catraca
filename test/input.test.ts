import assert from "node:assert/strict";
import { test } from "node:test";
import { get, login, post, useApp } from "./helpers.ts";

const ctx = useApp();

test("byte nulo em id ou formulário não vira erro 500", async () => {
  process.env.PARTNER_API_KEY = "k";
  const headers = { "x-api-key": "k", "content-type": "application/json" };
  const ticket = await ctx.app.inject({ method: "GET", url: "/api/partner/tickets/%00", headers });
  assert.deepEqual([ticket.statusCode, ticket.json()], [404, { error: "ticket_not_found" }]);
  const buy = await ctx.app.inject({
    method: "POST",
    url: "/api/partner/events/%00/purchases",
    headers,
    payload: { buyerEmail: "a@b.co", cardNumber: "4000000000000001" },
  });
  assert.deepEqual([buy.statusCode, buy.json()], [404, { error: "event_not_available" }]);
  const a = await login(ctx.app, "org.a@catraca.test");
  assert.equal((await get(ctx.app, "/organizer/events/%00", a)).statusCode, 404);
  assert.equal((await post(ctx.app, "/login", { email: "a\0@b.co", password: "x" })).statusCode, 401);
});
