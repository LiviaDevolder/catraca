# PRD — Catraca (MVP)

## 1. Produto

Venda de ingressos para eventos pequenos. Fonte: brief da fundadora (regras R01–R13).

Perfis: **visitante** (vê a vitrine), **participante** (cria conta, compra, vê os ingressos), **organizador** (vem da seed; cria e opera os próprios eventos), **parceiro** (API com `X-Api-Key`).

Status do ingresso (rótulo na interface / valor na API): pendente/`pending`, confirmado/`confirmed`, recusado/`declined`, cancelado/`cancelled`, estornado/`refunded`. Check-in não é status (`checkedIn`).

## 2. Stack e convenções (valem para todas as features)

- Node 22 + TypeScript, Fastify 5, HTML renderizado no servidor, PostgreSQL 15, Docker Compose (projeto `catraca`).
- Um único servidor: `$WEB` = `http://localhost:3400`, `$API` = `http://localhost:3400`.
- Dinheiro em centavos (inteiro). Datas com fuso fixo `-03:00`.
- IDs são strings com prefixo (`evt_`, `tkt_`, `usr_`).

## 3. Features

### F01 — Contas, acesso e ambiente
**Provê:** ambiente (subir, derrubar, gates), esquema do banco, seed, sessão e papéis (`participant`, `organizer`), guardas de rota por papel, layout HTML, registro de módulos.
**Consome:** nada.

Critérios de aceite:
- F01-AC1: a partir de um clone limpo, o comando de subida deixa o produto em `$WEB` com a seed carregada (2 organizadores, 1 participante), sem outro passo e sem chave de pagamento.
- F01-AC2: derrubar não deixa porta do produto respondendo nem container do projeto rodando; subir de novo funciona e a seed roda sem erro nem duplicata.
- F01-AC3: o comando de gates passa e roda testes automatizados.
- F01-AC4: o participante cria conta (nome, e-mail, senha), entra e sai; e-mail repetido é rejeitado; não há cadastro de organizador.
- F01-AC5: visitante e participante não acessam a área de organizador (R13).
- F01-AC6: `AGENTS.md` traz os comandos, as regras do projeto e o mapa dos artefatos; `CLAUDE.md` aponta para ele.

### F02 — Eventos e vitrine
**Provê:** entidade evento (nome, início, local, lotação, preço, publicado em, cancelado em), vitrine, página de gestão com URL própria (com área de extensão para outras features), regra única de "evento à venda" (publicado e não cancelado), verificação de dono.
**Consome:** F01 (sessão e papel de organizador, banco, layout).

Critérios de aceite:
- F02-AC1: criar e editar evento exige nome, início, local, lotação inteira ≥ 1 e preço > 0; início no passado é rejeitado ao criar e ao editar (R01).
- F02-AC2: evento nasce rascunho e só aparece na vitrine depois de publicado; cancelado não aparece (R02).
- F02-AC3: cada evento tem página de gestão em URL própria, com editar e publicar (R04); evento cancelado não pode ser editado nem republicado (R11).
- F02-AC4: cada organizador vê na lista e opera só os próprios eventos; pelo endereço direto de evento alheio não aparece nenhum dado (R13).

Cross-feature:
- X-F02-F01: o organizador da seed (F01) entra, cria um evento e ele fica vinculado a ele: aparece na sua lista e não na do outro organizador (R13).

### F03 — Vendas: compra, vagas, gateway e meus ingressos
**Provê:** ingresso (código único, status, preço pago, canal, comprador, check-in em), função única de compra (usada pela vitrine e pela API), cálculo de vagas, gateway simulado assíncrono, "Meus ingressos".
**Consome:** F02 (evento à venda, lotação, preço, página de gestão), F01 (participante logado).

Critérios de aceite:
- F03-AC1: a compra é de um ingresso, nasce `pending`, ocupa vaga e é respondida sem esperar o gateway (R06).
- F03-AC2: vagas ocupadas = pendentes + confirmados; disponíveis = lotação − ocupadas; zero em evento cancelado (R05).
- F03-AC3: sem vaga, a vitrine exibe "Ingressos esgotados"; ocupadas nunca passam da lotação, nem sob compras simultâneas (R07).
- F03-AC4: gateway aprova → `confirmed`; recusa → `declined` e libera a vaga (R08). Tabela: final 0001 aprova e 0002 recusa em 2–5 s; 0003 aprova e 0004 recusa em 30–40 s; outro final recusa em 2–5 s. Cartão sem 16 dígitos é rejeitado sem criar ingresso.
- F03-AC5: cada ingresso tem código único; "Meus ingressos" mostra evento, status e código dos ingressos do próprio participante (R09).
- F03-AC6: a lotação não pode ficar menor que as vagas ocupadas; aumentar é aceito; mudança de preço vale só para compras posteriores (R03).

Cross-feature:
- X-F03-F02: um evento criado e publicado pela gestão (F02) é comprável pela vitrine com o preço vigente, gravado no ingresso; rascunho não é comprável (R02, R03).
- X-F03-F01: o participante que criou a conta (F01) compra e vê o ingresso em "Meus ingressos"; outro participante não o vê (R09).

### F04 — API de parceiros
**Provê:** as três rotas do contrato fixo.
**Consome:** F01 (ambiente, esquema, registro de módulos), F02 (regra de evento à venda), F03 (função de compra, vagas, ingresso).

Critérios de aceite:
- F04-AC1: as três rotas exigem `X-Api-Key` válida; senão 401 `{"error":"unauthorized"}`.
- F04-AC2: `GET /api/partner/events` devolve só eventos publicados e não cancelados, com `id,name,startsAt,priceCents,availableSeats` (R02, R05).
- F04-AC3: `POST /api/partner/events/{eventId}/purchases` responde 202 `{ticketId,code,status:"pending"}`; erros nesta ordem: 422 `invalid_request`, 404 `event_not_available`, 409 `sold_out` (R06, R07).
- F04-AC4: `GET /api/partner/tickets/{ticketId}` devolve `ticketId,code,eventId,status,checkedIn` de qualquer canal; inexistente → 404 `ticket_not_found`.
- F04-AC5: em evento de lotação 5, 30 compras simultâneas resultam em exatamente 5×202 e 25×409 (R07).

Cross-feature:
- X-F04-F01: no ambiente subido pela F01, sem passo extra, a API aceita a chave documentada e as suas compras são gravadas no esquema da F01.
- X-F04-F02: evento publicado pela gestão aparece na listagem com o preço e a lotação dele; evento com cancelamento registrado sai da listagem e a compra responde 404 (R02, R11).
- X-F04-F03: compra pela API ocupa vaga para a vitrine (esgota) e é resolvida pelo mesmo gateway; compra pela vitrine aparece na consulta da API (R05, R07, R08).

### F05 — Check-in e painel
**Provê:** check-in por código na página de gestão; painel do evento.
**Consome:** F01 (sessão, papéis, guarda de rota), F02 (página de gestão e dono), F03 (ingressos, status, preço pago, vagas).

Critérios de aceite:
- F05-AC1: a primeira situação verdadeira define a mensagem: "Ingresso inválido para este evento" (código inexistente ou de outro evento), "Evento cancelado", "Ingresso não confirmado", "Ingresso já utilizado", "Entrada liberada" (R10).
- F05-AC2: o painel mostra Confirmados (inclui com check-in), Pendentes, Check-ins, Vagas disponíveis, Receita (soma do preço pago pelos confirmados) e Estornados (R12).

Cross-feature:
- X-F05-F01: a sessão e os papéis da F01 barram participante e visitante no painel e no check-in (R13).
- X-F05-F02: check-in e painel aparecem na página de gestão só para o dono do evento (R04, R13).
- X-F05-F03: compras feitas pela função de venda (vitrine ou canal de parceiro) contam no painel com o preço de cada compra, e o código exibido em "Meus ingressos" libera a entrada (R10, R12).

### F06 — Cancelamento
**Provê:** cancelamento de evento com estorno e cancelamento dos ingressos.
**Consome:** F01 (sessão, papéis, guarda de rota), F02 (evento, página de gestão, dono), F03 (ingressos, gateway).

Critérios de aceite:
- F06-AC1: o dono cancela um evento publicado; rascunho não é cancelável; é irreversível (não edita, não republica) (R11).
- F06-AC2: em até 10 s os confirmados ficam `refunded` e os pendentes `cancelled`; resposta posterior do gateway não muda o status (R11).
- F06-AC3: o evento cancelado sai da vitrine, não vende mais e tem zero vagas disponíveis (R05, R11).

Cross-feature:
- X-F06-F01: a sessão e os papéis da F01 barram participante e visitante no cancelamento (R13).
- X-F06-F02: o cancelamento pela página de gestão tira o evento da vitrine e trava a edição; outro organizador não consegue cancelar (R11, R13).
- X-F06-F03: ingressos confirmados e pendentes criados pela venda mudam para estornado/cancelado em "Meus ingressos" e permanecem assim depois do prazo do gateway (R11).

## 4. Grafo de dependências

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F01 --> F04
  F01 --> F05
  F01 --> F06
  F02 --> F03
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F02 --> F06
  F03 --> F06
```

| Dependência | Critério cross-feature | Contrato que cobre |
|---|---|---|
| F02 ← F01 | X-F02-F01 | F02 |
| F03 ← F02 | X-F03-F02 | F03 |
| F03 ← F01 | X-F03-F01 | F03 |
| F04 ← F01 | X-F04-F01 | F04 |
| F04 ← F02 | X-F04-F02 | F04 |
| F04 ← F03 | X-F04-F03 | F04 |
| F05 ← F01 | X-F05-F01 | F05 |
| F05 ← F02 | X-F05-F02 | F05 |
| F05 ← F03 | X-F05-F03 | F05 |
| F06 ← F01 | X-F06-F01 | F06 |
| F06 ← F02 | X-F06-F02 | F06 |
| F06 ← F03 | X-F06-F03 | F06 |

## 5. Waves

| Wave | Features | Execução |
|---|---|---|
| 1 | F01 | sequencial |
| 2 | F02 | sequencial |
| 3 | F03 | sequencial |
| 4 | F04, F05, F06 | **paralela**: uma branch e uma worktree por feature, integradas por PR |

F04, F05 e F06 não dependem umas das outras: o que compartilham (evento, ingresso, `cancelled_at`, `checked_in_at`, status) já existe no esquema entregue pelas waves 1–3. As interações entre elas são verificadas pelo fluxo completo na `main` depois do último merge.

## 6. Fora de escopo

Deploy; gateway real; e-mail e notificações; app mobile e design visual; cadastro de organizador; mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência pelo participante; atualização em tempo real; fuso horário.
