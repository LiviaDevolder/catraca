# F01 — Spec
- Estrutura: `src/app.ts` (monta o Fastify), `src/server.ts` (migra, semeia, sobe e inicia tarefas de fundo), `src/modules/index.ts` (registro de módulos), `src/modules/<feature>.ts`, `src/db.ts`, `src/html.ts` (template com escape por padrão), `src/schema.sql` (idempotente).
- Um módulo expõe `routes(app)`, opcionalmente `manageSection(event, ctx)` (trecho da página de gestão) e `background()`.
- Esquema único já criado em F01: `users`, `sessions`, `events` (com `published_at`, `cancelled_at`), `tickets` (com `status`, `price_cents`, `channel`, `buyer_id`, `buyer_email`, `gateway_due_at`, `gateway_outcome`, `checked_in_at`). O número do cartão não é armazenado.
- Senha com `scrypt` e salt; sessão em tabela, cookie `HttpOnly; SameSite=Lax`.
- Guardas: `requireRole(req, reply, role)`: sem sessão → 303 para `/login`; papel errado → 403.
- Seed idempotente (`ON CONFLICT DO NOTHING`), executada pelo servidor na subida.
- Compose `catraca`: `db` (postgres:15-alpine, sem porta no host) e `app` (porta 3400), com healthchecks. `scripts/up.sh`, `down.sh`, `gates.sh`.
- Gates em compose separado (`catraca-gates`), com banco descartável: Biome, `tsc --noEmit`, `node --test`.
