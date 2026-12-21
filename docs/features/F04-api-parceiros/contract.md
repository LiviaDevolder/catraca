# F04 — Contrato
Pré-requisitos: produto no ar; `API=http://localhost:3400`, `KEY=catraca-partner-key`; organizador A para criar eventos.

| Item | Verificação | Esperado |
|---|---|---|
| C01 | as três rotas sem cabeçalho e com chave errada | 401 `{"error":"unauthorized"}` |
| C02 | listagem com um rascunho e um publicado (lotação 2, R$ 100,00) | só o publicado; exatamente `id,name,startsAt,priceCents,availableSeats`; `priceCents` 10000; `availableSeats` 2; `startsAt` ISO com -03:00 |
| C03 | compra válida | 202 com exatamente `ticketId,code,status:"pending"` |
| C04 | corpo vazio, JSON quebrado, sem e-mail, e-mail `x`, cartão `123`, inclusive contra evento inexistente | 422 `invalid_request` |
| C05 | evento inexistente, rascunho e com `cancelled_at` | 404 `event_not_available` (mesmo esgotado) |
| C06 | evento esgotado | 409 `sold_out` |
| C07 | consulta de ingresso da API e de ingresso comprado na vitrine; id inexistente | campos `ticketId,code,eventId,status,checkedIn`; 404 `ticket_not_found` |
| C08 | rajada `seq 30 \| xargs -P 30` em evento novo de lotação 5, 3 vezes | cada vez 5×202 e 25×409 |
| C09 | compra pela API até esgotar; abrir o detalhe na vitrine; esperar o gateway com `...0001` e `...0004` | "Ingressos esgotados"; `confirmed` em ≤5 s; `declined` ≤40 s liberando vaga |
| C10 | registrar `cancelled_at` em evento listado | some da listagem |

Mapeamento: AC1→C01 · AC2→C02,C10 · AC3→C03,C04,C05,C06 · AC4→C07 · AC5→C08 · X-F04-F01→C01,C03 · X-F04-F02→C02,C05,C10 · X-F04-F03→C07,C09
