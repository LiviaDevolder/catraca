import type { FastifyReply } from "fastify";

export class Html {
  constructor(readonly value: string) {}
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function render(value: unknown): string {
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(render).join("");
  if (value === null || value === undefined || value === false) return "";
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

/** Template HTML: todo valor interpolado é escapado, exceto outro Html. */
export function html(strings: TemplateStringsArray, ...values: unknown[]): Html {
  return new Html(strings.reduce((out, part, i) => out + part + (i < values.length ? render(values[i]) : ""), ""));
}

export function page(reply: FastifyReply, title: string, body: Html, status = 200) {
  const user = reply.request.user;
  const nav = user
    ? html`${user.role === "organizer" ? html`<a href="/organizer">Meus eventos</a>` : html`<a href="/tickets">Meus ingressos</a>`}
      <form method="post" action="/logout"><button>Sair (${user.name})</button></form>`
    : html`<a href="/login">Entrar</a> <a href="/signup">Criar conta</a>`;
  return reply
    .code(status)
    .type("text/html; charset=utf-8")
    .header("cache-control", "no-store")
    .send(
      html`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title} · Catraca</title>
<style>body{font-family:system-ui;max-width:44rem;margin:2rem auto;padding:0 1rem}nav{display:flex;gap:1rem;align-items:center}label{display:block;margin:.5rem 0}dt{font-weight:600}.error{color:#b00}</style>
</head><body><nav><a href="/">Vitrine</a> ${nav}</nav><h1>${title}</h1>${body}</body></html>`.value,
    );
}

export const errorBox = (message?: string) => message && html`<p class="error" role="alert">${message}</p>`;
