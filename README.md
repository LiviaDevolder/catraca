# Catraca

Venda de ingressos para eventos pequenos (shows, workshops, meetups), construída em modo agente a partir de um brief.

## Como rodar

Pré-requisitos: Linux ou macOS, Docker com Compose v2 e Git. Nenhuma chave de pagamento. A porta `3400` precisa estar livre.

| Ação | Comando |
|---|---|
| Subir (com seed) | `./scripts/up.sh` |
| Derrubar | `./scripts/down.sh` |
| Gates (lint, tipos e testes) | `./scripts/gates.sh` |

O `down.sh` preserva o volume do banco; para zerar os dados, `docker compose down -v`.

## Endereços

| Nome | Valor |
|---|---|
| Produto (`$WEB`) | `http://localhost:3400` |
| API de parceiros (`$API`) | `http://localhost:3400` |

## Credenciais (somente ambiente local)

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `org.a@catraca.test` | `catraca123` |
| Organizador B | `org.b@catraca.test` | `catraca123` |
| Participante da seed | `participante@catraca.test` | `catraca123` |

Chave de parceiro (`X-Api-Key`): `catraca-partner-key`.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD | [docs/PRD.md](docs/PRD.md) |
| F01 — Contas, acesso e ambiente | [docs/features/F01-contas](docs/features/F01-contas) |
| F02 — Eventos e vitrine | [docs/features/F02-eventos](docs/features/F02-eventos) |
| F03 — Vendas | [docs/features/F03-vendas](docs/features/F03-vendas) |
| F04 — API de parceiros | [docs/features/F04-api-parceiros](docs/features/F04-api-parceiros) |
| F05 — Check-in e painel | [docs/features/F05-checkin-painel](docs/features/F05-checkin-painel) |
| F06 — Cancelamento | [docs/features/F06-cancelamento](docs/features/F06-cancelamento) |
| Estado do projeto | [docs/state.json](docs/state.json) |
| Guia dos agentes | [AGENTS.md](AGENTS.md) |
| Instruções do avaliador | [docs/evaluator.md](docs/evaluator.md) |

Cada pasta de feature tem `spec.md`, `plan.md`, `contract.md` e `reports/`.

### PRs da wave paralela

| Feature | PR |
|---|---|
| F04 — API de parceiros | https://github.com/LiviaDevolder/catraca/pull/1 |
| F05 — Check-in e painel | https://github.com/LiviaDevolder/catraca/pull/2 |
| F06 — Cancelamento | https://github.com/LiviaDevolder/catraca/pull/3 |

## Decisões

### Stack
Node 22 + TypeScript (executado com `tsx`), Fastify, HTML renderizado no servidor e PostgreSQL 15, tudo em Docker. Uma linguagem, um processo e nenhum passo de build de front-end: o produto sobe com um comando e cada regra pode ser exercitada por HTTP, o que facilita a avaliação. Visual não é critério.

### Lotação sob compras simultâneas (R07)
Toda venda passa por `purchase()` (`src/sales.ts`): uma transação faz `SELECT ... FOR UPDATE` na linha do evento, conta pendentes + confirmados e só então insere o ingresso. Compras do mesmo evento ficam em fila no lock da linha, inclusive entre várias instâncias da aplicação, porque quem serializa é o banco. A edição de lotação e o cancelamento usam o mesmo lock. A prova é o teste que dispara 30 compras simultâneas em lotação 5 por 10 rodadas (`test/sales.test.ts`) e a rajada HTTP do contrato da API.

### Resposta assíncrona do gateway
A compra grava o ingresso `pending` com o resultado e o prazo (`gateway_due_at`) derivados do final do cartão, e responde na hora. O número do cartão não é armazenado. Um laço a cada 500 ms aplica as respostas vencidas com `UPDATE ... WHERE status = 'pending'` e evento não cancelado. Como o estado está no banco, reiniciar a aplicação não perde respostas, e uma resposta que chega depois do cancelamento não muda nada. `GATEWAY_DELAY_SCALE` encurta os prazos nos testes; o padrão (`1`) segue a tabela do brief.

### Avaliação isolada do implementador
Cada feature é avaliada contra o seu `contract.md` por um subagente do Claude Code com contexto vazio, que não escreveu o código. Cada rodada de avaliação usa um subagente novo, que pode cobrir mais de uma feature no mesmo ambiente. Ele trabalha num clone limpo no commit avaliado, executa cada item e escreve um relatório novo por feature, seguindo [docs/evaluator.md](docs/evaluator.md). Relatório commitado não é alterado; reavaliação gera outro arquivo.
