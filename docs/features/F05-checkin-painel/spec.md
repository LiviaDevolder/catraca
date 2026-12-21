# F05 — Spec
- Módulo `src/modules/door.ts`, registrado em `src/modules/index.ts`; usa `manageSection` para o campo de check-in e o painel.
- `POST /organizer/events/:id/checkin` (campo `code`, normalizado com trim e maiúsculas), só para o dono.
- Check-in atômico: `UPDATE ... SET checked_in_at=now() WHERE code AND event_id AND status='confirmed' AND checked_in_at IS NULL` e evento não cancelado; se nenhuma linha, diagnosticar na ordem de R10. Duas tentativas simultâneas liberam uma só entrada.
- Painel calculado por uma única consulta nos ingressos do evento; vagas disponíveis pela função de F03. Receita formatada `R$ 350,00`.
