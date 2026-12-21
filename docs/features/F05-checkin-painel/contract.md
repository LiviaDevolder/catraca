# F05 — Contrato
Pré-requisitos: produto no ar; organizadores A e B; participante. Ingressos criados pela vitrine (a venda pela função `purchase` com `channel='partner'` é exercitada nos testes automatizados). `WEB=http://localhost:3400`.

| Item | Verificação | Esperado |
|---|---|---|
| C01 | código confirmado no check-in, duas vezes | "Entrada liberada"; depois "Ingresso já utilizado" |
| C02 | código pendente e código recusado | "Ingresso não confirmado" |
| C03 | `ZZZZZZZZ` e código de outro evento | "Ingresso inválido para este evento" |
| C04 | com `cancelled_at` marcado: código válido e código inexistente | "Evento cancelado" para o válido; "Ingresso inválido para este evento" para o inexistente |
| C05 | lotação 3, preço 100,00 (1 confirmado, 1 recusado), mudar para 150,00 e confirmar mais 2 | Confirmados 3, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 400,00, Estornados 0 |
| C06 | depois de um check-in | Check-ins 1; Confirmados inalterado |
| C07 | ingressos `refunded` (via banco) e evento cancelado | Estornados conta; receita exclui; vagas disponíveis 0 |
| C08 | org B, participante e deslogado: GET da gestão e POST check-in do evento de A | sem painel nem dados; check-in não realizado |
| C09 | 10 check-ins simultâneos do mesmo código | exatamente 1 "Entrada liberada" |
| C10 | código lido em `/tickets` do participante usado no check-in | "Entrada liberada" |
| C11 | `./scripts/gates.sh`, com teste que vende pelo canal `partner` e confere o painel | passa |
| C12 | 3 ingressos confirmados a R$ 9.999.999,00 no mesmo evento; abrir a gestão e fazer um check-in | 200; Receita R$ 29.999.997,00; "Entrada liberada" |

Mapeamento: AC1→C01,C02,C03,C04,C09 · AC2→C05,C06,C07,C12 · X-F05-F01→C08 · X-F05-F02→C08 · X-F05-F03→C05,C10,C11
