# F02 — Contrato
Pré-requisitos: produto no ar (`./scripts/up.sh`), cookies de sessão dos dois organizadores e do participante. `WEB=http://localhost:3400`.

| Item | Verificação | Esperado |
|---|---|---|
| C01 | POST `/organizer/events` válido (início no mês que vem, lotação 2, preço 100,00) como org A | 303 para `/organizer/events/<id>`; evento rascunho |
| C02 | GET `/` deslogado antes e depois de POST `/organizer/events/<id>/publish` | ausente antes, presente depois, com preço R$ 100,00 |
| C03 | criar e editar com início ontem | 422; nada gravado/alterado |
| C04 | criar com nome vazio, lotação 0, lotação 1.5, preço 0, preço negativo | 422 em cada um |
| C05 | editar nome/local/preço na gestão | 303; novos valores exibidos |
| C06 | marcar `cancelled_at` no banco; GET `/`; tentar editar e publicar | fora da vitrine; edição e publicação recusadas |
| C07 | org B: GET `/organizer`; GET, POST editar e POST publish na URL do evento de A | não aparece na lista; 404 sem nome nem números; nada alterado |
| C08 | participante e deslogado na mesma URL | 403 e 303 para `/login`, sem dados |
| C09 | evento criado por org A: listas de A e de B | aparece só na de A |

Mapeamento: AC1→C01,C03,C04 · AC2→C02,C06 · AC3→C01,C05,C06 · AC4→C07,C08 · X-F02-F01→C09
