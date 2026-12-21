import cookie from "@fastify/cookie";
import formbody from "@fastify/formbody";
import Fastify from "fastify";
import { loadUser } from "./auth.ts";
import { modules } from "./modules/index.ts";

export function buildApp() {
  const app = Fastify({ logger: false });
  app.register(cookie);
  app.register(formbody);
  app.addHook("preHandler", loadUser);
  app.get("/health", async () => ({ ok: true }));
  app.after(() => {
    for (const module of modules) module.routes?.(app);
  });
  return app;
}
