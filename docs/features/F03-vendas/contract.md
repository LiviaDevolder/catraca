# F03 — Contrato
Pré-requisitos: produto no ar, sessões de organizador A e de participantes. `WEB=http://localhost:3400`. Status pode ser lido em `GET /tickets` ou direto no banco.

| Item | Verificação | Esperado |
|---|---|---|
| C01 | criar e publicar evento (lotação 2, R$ 100,00); comprar com `4000000000000001`, cronometrando a resposta | resposta imediata (<1 s); ingresso "pendente" com código |
| C02 | recarregar `/tickets` até 5 s | "confirmado" |
| C03 | comprar com `...0004`; tentar outra compra antes de 30 s | 2ª vaga ocupada; detalhe mostra "Ingressos esgotados" e a tentativa é recusada com a mesma mensagem |
| C04 | passados 45 s do `...0004` | "recusado"; vaga liberada (formulário volta) |
| C05 | compras com `...0002`, `...0003`, `...9999`, medindo o tempo até resolver | recusado 2–5 s; confirmado 30–40 s; recusado 2–5 s |
| C06 | cartão `123`, com letras e com 17 dígitos | rejeitado; nenhum ingresso criado |
| C07 | 30 POSTs simultâneos de compra em evento novo de lotação 5; repetir 3 vezes | sempre exatamente 5 ingressos no banco |
| C08 | com 2 vagas ocupadas, editar lotação para 1 e depois para 3; mudar preço para 150,00 e comprar | 1 é rejeitado; 3 aceito; ingresso antigo 10000, novo 15000 centavos |
| C09 | marcar `cancelled_at` no banco com ingresso pendente vencendo; conferir disponibilidade e status | sem venda; gateway não muda o status |
| C10 | códigos de todos os ingressos; `/tickets` de outro participante | únicos; outro não vê os ingressos |
| C11 | evento em rascunho: GET `/events/<id>` e POST de compra | 404; nenhum ingresso |
| C12 | reiniciar o container `app` com ingresso pendente `...0003` | ainda é resolvido |

Mapeamento: AC1→C01 · AC2→C03,C04,C09 · AC3→C03,C07 · AC4→C02,C04,C05,C06,C12 · AC5→C01,C10 · AC6→C08 · X-F03-F02→C01,C08,C11 · X-F03-F01→C02,C10
