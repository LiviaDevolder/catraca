# F04 — Spec
- Módulo `src/modules/partner.ts`, registrado em `src/modules/index.ts`.
- Corpo da compra (brief): `{ "buyerEmail": "...", "cardNumber": "16 dígitos" }`.
- Autenticação em `onRequest` (antes de ler o corpo): `X-Api-Key` igual a `PARTNER_API_KEY` (padrão do ambiente local: `catraca-partner-key`, definido no compose), comparação em tempo constante.
- Corpo inválido de qualquer tipo (JSON quebrado, content-type errado, ausente, não objeto, campo faltando, tipos errados, e-mail mal formado, cartão ≠ 16 dígitos) → 422 `invalid_request`.
- Compra usa `purchase()` de `src/sales.ts` com `channel: "partner"`; nada de regra de vaga duplicada.
- `startsAt` em ISO 8601 com `-03:00`.
