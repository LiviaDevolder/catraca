# F02 — Spec
- Módulo `src/modules/events.ts`.
- Rotas: `GET /` (vitrine), `GET /events/:id` (detalhe público, só à venda), `GET /organizer` (lista + formulário), `POST /organizer/events`, `GET /organizer/events/:id` (gestão), `POST /organizer/events/:id` (editar), `POST /organizer/events/:id/publish`.
- Campos do formulário: `name`, `startsAt` (`AAAA-MM-DDTHH:MM`, interpretado em -03:00), `venue`, `capacity`, `price` (reais, `100` ou `100,00`).
- Regra "à venda" em um só lugar: `published_at IS NOT NULL AND cancelled_at IS NULL`.
- Evento alheio ou inexistente → 404 com página genérica, sem dados.
- Erro de validação → 422 com a mensagem na página, sem gravar.
- Edição em transação com `SELECT ... FOR UPDATE` no evento (F03 acrescenta a checagem de lotação).
- A gestão monta as seções `manageSection` de todos os módulos.
