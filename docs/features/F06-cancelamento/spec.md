# F06 — Spec
- Módulo `src/modules/cancel.ts`, registrado em `src/modules/index.ts`; botão de cancelar via `manageSection`.
- `POST /organizer/events/:id/cancel`, só para o dono e só se publicado e não cancelado.
- Uma transação: `SELECT ... FOR UPDATE` no evento (serializa com compras), grava `cancelled_at` e, num único `UPDATE`, confirmado → `refunded` e pendente → `cancelled`. Síncrono: termina antes da resposta, logo dentro dos 10 s.
- O gateway só altera `status='pending'`, portanto resposta tardia não muda nada.
