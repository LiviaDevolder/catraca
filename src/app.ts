import cookie from "@fastify/cookie";
import formbody from "@fastify/formbody";
import Fastify from "fastify";
import { loadUser } from "./auth.ts";
import { modules } from "./modules/index.ts";

function replaceNullBytes(data: unknown) {
  if (!data || typeof data !== "object") return;
  const record = data as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "string") record[key] = value.replaceAll("\0", "\uFFFD");
  }
}

export function buildApp() {
  const app = Fastify({
    logger: false,
    // Id longo é só um id inexistente: sem 414 antes da autenticação da API.
    routerOptions: { maxParamLength: 16_384 },
  });
  app.register(cookie);
  app.register(formbody);
  // O PostgreSQL não aceita byte nulo em texto: vira U+FFFD, e um id assim é só um id inexistente.
  app.addHook("preValidation", async (req) => {
    for (const data of [req.params, req.body, req.cookies]) replaceNullBytes(data);
  });
  app.addHook("preHandler", loadUser);
  // Erro interno não expõe mensagem do banco.
  app.setErrorHandler((error: { statusCode?: number; message: string }, _req, reply) => {
    const status = error.statusCode ?? 500;
    if (status < 500) return reply.code(status).send({ error: "invalid_request" });
    console.error(error.message);
    return reply.code(500).send({ error: "internal_error" });
  });
  app.get("/health", async () => ({ ok: true }));
  app.after(() => {
    for (const module of modules) module.routes?.(app);
  });
  return app;
}
