# F03 — Spec
- `src/sales.ts`: `purchase({eventId, cardNumber, channel, buyerId, buyerEmail})` → `{ok, ticket}` ou `{error: "invalid_card"|"event_not_available"|"sold_out"}`; `occupiedSeats(client, eventId)`; `availableSeats(event, occupied)`.
- Concorrência (R07): transação com `SELECT ... FOR UPDATE` na linha do evento; conta pendentes+confirmados e insere na mesma transação. Compras do mesmo evento ficam serializadas pelo lock da linha; a regra vale no banco, mesmo com várias instâncias da aplicação. A edição de lotação usa o mesmo lock.
- Gateway assíncrono (`src/gateway.ts`): na compra, o resultado e o prazo (`gateway_due_at`) são derivados do final do cartão e gravados; um laço a cada 500 ms resolve os vencidos com `UPDATE ... WHERE status='pending' AND gateway_due_at <= now()` e evento não cancelado. O estado fica no banco: reiniciar a aplicação não perde respostas. Prazos sorteados dentro da faixa, com folga de 500 ms no topo para o laço.
- `GATEWAY_DELAY_SCALE` (padrão 1) multiplica os prazos; só os testes usam outro valor.
- Código: 8 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, `UNIQUE` no banco.
- Rotas: `POST /events/:id/purchase` (participante; campo `cardNumber`), `GET /tickets`. Visitante vê o detalhe e é levado ao login para comprar. Sem vaga, o detalhe mostra "Ingressos esgotados" no lugar do formulário.
