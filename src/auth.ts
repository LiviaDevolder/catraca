import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { FastifyReply, FastifyRequest } from "fastify";
import { newId, pool } from "./db.ts";
import { html, page } from "./html.ts";

const scryptAsync = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;

export type Role = "participant" | "organizer";
export type User = { id: string; name: string; email: string; role: Role };

declare module "fastify" {
  interface FastifyRequest {
    user?: User;
  }
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await scryptAsync(password, salt, 32)).toString("hex")}`;
}

async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await scryptAsync(password, salt, 32), Buffer.from(hash, "hex"));
}

/** Cria a conta; devolve null se o e-mail já existe. */
export async function createUser(name: string, email: string, password: string, role: Role): Promise<User | null> {
  const { rows } = await pool.query<User>(
    `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO NOTHING RETURNING id, name, email, role`,
    [newId("usr"), name, email.toLowerCase(), await hashPassword(password), role],
  );
  return rows[0] ?? null;
}

export async function authenticate(email: string, password: string): Promise<User | null> {
  const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [email.toLowerCase()]);
  const row = rows[0];
  if (!row || !(await verifyPassword(password, row.password_hash))) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

export async function startSession(reply: FastifyReply, userId: string) {
  const token = randomBytes(32).toString("hex");
  await pool.query("INSERT INTO sessions (token, user_id) VALUES ($1, $2)", [token, userId]);
  reply.setCookie("session", token, { path: "/", httpOnly: true, sameSite: "lax" });
}

export async function loadUser(req: FastifyRequest) {
  const token = req.cookies?.session;
  if (!token) return;
  const { rows } = await pool.query<User>(
    "SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1",
    [token],
  );
  req.user = rows[0];
}

/** Guarda de rota. Devolve o usuário com o papel pedido; senão responde e devolve null. */
export function requireRole(req: FastifyRequest, reply: FastifyReply, role: Role): User | null {
  if (!req.user) {
    reply.redirect("/login", 303);
    return null;
  }
  if (req.user.role !== role) {
    page(reply, "Acesso negado", html`<p>Esta área não está disponível para a sua conta.</p>`, 403);
    return null;
  }
  return req.user;
}
