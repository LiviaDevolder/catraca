import { randomUUID } from "node:crypto";
import { after, before } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { migrate, pool } from "../src/db.ts";
import { SEED_PASSWORD, seed } from "../src/seed.ts";

/** Sobe a aplicação em memória contra o banco dos gates. */
export function useApp() {
  const ctx = {} as { app: FastifyInstance };
  before(async () => {
    await migrate();
    await seed();
    ctx.app = buildApp();
    await ctx.app.ready();
  });
  after(async () => {
    await ctx.app.close();
    await pool.end();
  });
  return ctx;
}

export type Response = Awaited<ReturnType<FastifyInstance["inject"]>>;

export async function post(app: FastifyInstance, url: string, form: Record<string, string>, session?: string) {
  return app.inject({
    method: "POST",
    url,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams(form).toString(),
    cookies: session ? { session } : {},
  });
}

export const get = (app: FastifyInstance, url: string, session?: string) =>
  app.inject({ method: "GET", url, cookies: session ? { session } : {} });

export const sessionOf = (response: Response) => response.cookies.find((c) => c.name === "session")?.value ?? "";

export const login = async (app: FastifyInstance, email: string) =>
  sessionOf(await post(app, "/login", { email, password: SEED_PASSWORD }));

export async function newParticipant(app: FastifyInstance) {
  const email = `p-${randomUUID()}@catraca.test`;
  return sessionOf(await post(app, "/signup", { name: "Pessoa", email, password: "s3nha" }));
}

export const eventForm = (over: Record<string, string> = {}) => ({
  name: "Evento de teste",
  startsAt: `${new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)}T20:00`,
  venue: "Porão",
  capacity: "2",
  price: "100,00",
  ...over,
});

/** Cria um evento do organizador A (publicado, salvo publish=false). */
export async function publishedEvent(app: FastifyInstance, over: Record<string, string> = {}, publish = true) {
  const session = await login(app, "org.a@catraca.test");
  const name = `Evento ${randomUUID()}`;
  const path = (await post(app, "/organizer/events", eventForm({ name, ...over }), session)).headers.location as string;
  if (publish) await post(app, `${path}/publish`, {}, session);
  return { id: path.split("/").pop() as string, path, name, session };
}
