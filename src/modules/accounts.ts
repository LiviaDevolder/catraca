import { authenticate, createUser, startSession } from "../auth.ts";
import { pool } from "../db.ts";
import { errorBox, html, page } from "../html.ts";
import type { Module } from "../module.ts";

const home = (role: string) => (role === "organizer" ? "/organizer" : "/");

const loginForm = (error?: string) => html`${errorBox(error)}<form method="post" action="/login">
<label>E-mail <input name="email" type="email" required></label>
<label>Senha <input name="password" type="password" required></label>
<button>Entrar</button></form>`;

const signupForm = (error?: string) => html`${errorBox(error)}<form method="post" action="/signup">
<label>Nome <input name="name" required></label>
<label>E-mail <input name="email" type="email" required></label>
<label>Senha <input name="password" type="password" required></label>
<button>Criar conta</button></form>`;

const field = (body: unknown, name: string) => {
  const value = (body as Record<string, unknown> | undefined)?.[name];
  return typeof value === "string" ? value : "";
};

export const accounts: Module = {
  routes(app) {
    app.get("/login", (_req, reply) => page(reply, "Entrar", loginForm()));
    app.get("/signup", (_req, reply) => page(reply, "Criar conta", signupForm()));

    app.post("/login", async (req, reply) => {
      const user = await authenticate(field(req.body, "email").trim(), field(req.body, "password"));
      if (!user) return page(reply, "Entrar", loginForm("E-mail ou senha inválidos."), 401);
      await startSession(reply, user.id);
      return reply.redirect(home(user.role), 303);
    });

    // O cadastro pelo produto cria sempre participante; organizador vem da seed.
    app.post("/signup", async (req, reply) => {
      const name = field(req.body, "name").trim();
      const email = field(req.body, "email").trim();
      const password = field(req.body, "password");
      if (!name || !/^[^\s@]+@[^\s@]+$/.test(email) || !password) {
        return page(reply, "Criar conta", signupForm("Preencha nome, e-mail válido e senha."), 422);
      }
      const user = await createUser(name, email, password, "participant");
      if (!user) return page(reply, "Criar conta", signupForm("Este e-mail já está cadastrado."), 422);
      await startSession(reply, user.id);
      return reply.redirect("/", 303);
    });

    app.post("/logout", async (req, reply) => {
      await pool.query("DELETE FROM sessions WHERE token = $1", [req.cookies.session ?? ""]);
      reply.clearCookie("session", { path: "/" });
      return reply.redirect("/", 303);
    });
  },
};
