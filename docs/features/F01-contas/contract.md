# F01 — Contrato
Pré-requisitos: Docker e porta 3400 livre; repositório no commit avaliado, em clone limpo. `WEB=http://localhost:3400`.
Credenciais da seed: ver `AGENTS.md`/`README.md` (`org.a@catraca.test`, `org.b@catraca.test`, `participante@catraca.test`, senha `catraca123`).

| Item | Verificação | Esperado |
|---|---|---|
| C01 | `./scripts/up.sh` em clone limpo; `curl -i $WEB/health` e `$WEB/login` | termina com sucesso; 200 nas duas |
| C02 | entrar (POST `/login`, campos `email`,`password`) com as 3 contas da seed | 303 e cookie de sessão nas três |
| C03 | `./scripts/down.sh`; `curl $WEB/`; `docker ps` | conexão recusada; nenhum container `catraca` |
| C04 | subir de novo; repetir C02; contar usuários no banco | sobe sem erro; exatamente 3 usuários da seed, sem duplicata |
| C05 | `./scripts/gates.sh` | código de saída 0; testes executados > 0 |
| C06 | POST `/signup` (`name`,`email`,`password`); GET `/`; POST `/logout`; repetir signup com o mesmo e-mail | cria e entra; sai; repetido rejeitado |
| C07 | GET `/organizer` sem sessão e como participante; procurar rota de cadastro de organizador | 303 para `/login` e 403; signup sempre cria participante, mesmo enviando `role=organizer` |
| C08 | ler `AGENTS.md` e `CLAUDE.md` | comandos de subir, derrubar e gates e mapa dos artefatos; CLAUDE.md aponta para AGENTS.md |
| C09 | conferir compose e `.env` | nenhuma chave de pagamento necessária |

Mapeamento: AC1→C01,C02,C09 · AC2→C03,C04 · AC3→C05 · AC4→C06,C07 · AC5→C07 · AC6→C08
