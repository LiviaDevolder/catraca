# Catraca — guia para agentes

Venda de ingressos para eventos pequenos. Node 22 + TypeScript (tsx), Fastify, HTML no servidor, PostgreSQL 15, Docker.

## Comandos
| Ação | Comando |
|---|---|
| Subir (com seed) | `./scripts/up.sh` |
| Derrubar | `./scripts/down.sh` |
| Gates (lint, tipos, testes) | `./scripts/gates.sh` |

Produto e API: `http://localhost:3400`. Seed: `org.a@catraca.test`, `org.b@catraca.test`, `participante@catraca.test` (senha `catraca123`). Chave de parceiro: `catraca-partner-key`.

## Regras do projeto
- Uma feature = um módulo em `src/modules/`, registrado em `src/modules/index.ts`.
- HTML só pelo template `html` (escapa por padrão).
- SQL sempre parametrizado; dinheiro em centavos; fuso `-03:00`.
- Regra de vaga e compra só em `src/sales.ts`; "evento à venda" é publicado e não cancelado.
- Mudança de status de ingresso é `UPDATE` condicionado ao status atual.
- Área de organizador: confira o dono no servidor; evento alheio responde como inexistente.
- Toda mudança vem com teste em `test/`; os gates precisam passar antes do commit.
- Quem implementa não avalia. Relatório commitado nunca é alterado: nova avaliação, novo arquivo.

## Mapa dos artefatos
- PRD: `docs/PRD.md`
- Por feature: `docs/features/<F0x-nome>/` — `spec.md`, `plan.md`, `contract.md`, `reports/`
- Estado do projeto: `docs/state.json`
- Instruções do avaliador: `docs/evaluator.md`
