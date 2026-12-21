# F06 — Contrato
Pré-requisitos: produto no ar; organizadores A e B; participante. `WEB=http://localhost:3400`.

| Item | Verificação | Esperado |
|---|---|---|
| C01 | cancelar um rascunho | recusado |
| C02 | evento publicado com 1 confirmado e 1 pendente `...0003`; cancelar; consultar em ≤10 s | "estornado" e "cancelado" |
| C03 | passados 45 s da compra `...0003` | continua "cancelado" |
| C04 | após cancelar: vitrine, detalhe e compra | fora da vitrine; sem venda; nenhum ingresso novo |
| C05 | após cancelar: editar, publicar e cancelar de novo | recusados; a gestão não oferece edição |
| C06 | org B, participante e deslogado fazem POST cancel no evento de A | recusado sem dados; evento intacto |
| C07 | 30 compras simultâneas disparadas junto com o cancelamento | nenhum ingresso fica `pending` ou `confirmed` |
| C08 | vagas disponíveis calculadas para o evento cancelado (`availableSeats`, teste automatizado) | 0 |

Mapeamento: AC1→C01,C05 · AC2→C02,C03,C07 · AC3→C04,C08 · X-F06-F01→C06 · X-F06-F02→C04,C05,C06 · X-F06-F03→C02,C03
