# Spec Delta: Extended Kinship Links (`person_relationships`) — V3

- **Module id:** `people-relationships` _(Delta Spec sobre `people` — [SPEC-people.md](./SPEC-people.md))_
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md)), `people-members` ([SPEC-people-members.md](./SPEC-people-members.md))
- **Status:** approved (2026-12-26)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Adicionar vínculos de **parentesco entre quaisquer duas pessoas ativas da mesma igreja** (mesma casa ou lares diferentes, ex.: mãe ↔ filho adulto), mantendo **3 camadas claramente separadas**:

1. **Núcleo familiar (`families` + `family_members`):** lar/casa (máx. 1 por pessoa, preservando contagem exata de famílias).
2. **Responsáveis (`person_guardians`):** **única** fonte de autorização explícita de retirada no Ministério Infantil (`canPickup`).
3. **Parentescos (`person_relationships`):** laços familiares entre gerações/casas diferentes com **exibição inversa automática** e **zero** permissão automática de retirada no Infantil.

---

## Resolved Decisions (from `/grill-me`)

1. **Conjunto enxuto de parentescos com inverso automático:**
   - Armazenamento canônico (`PersonRelationshipType`): `PARENT` (origem é pai/mãe do destino), `SIBLING`, `GRANDPARENT` (origem é avô/avó do destino), `PARENT_IN_LAW` (origem é sogro/sogra do destino) e `OTHER_RELATIVE`.
   - Perspectiva na API (`PersonRelationshipPerspective`): `PARENT ↔ CHILD`, `GRANDPARENT ↔ GRANDCHILD`, `PARENT_IN_LAW ↔ CHILD_IN_LAW`, `SIBLING ↔ SIBLING`, `OTHER_RELATIVE ↔ OTHER_RELATIVE`.
   - Labels PT-BR adaptam-se ao `gender` da pessoa relacionada (`Mãe`/`Pai`, `Filha`/`Filho`, `Irmã`/`Irmão`, `Avó`/`Avô`, `Neta`/`Neto`, `Sogra`/`Sogro`, `Nora`/`Genro`, `Outro parente`).
2. **Separação estrita de segurança:** parentescos funcionam entre quaisquer duas pessoas (mesma casa ou casas diferentes) e **não** criam permissão de retirada no Infantil (`person_guardians` permanece separado).
3. **Autogestão e liderança:**
   - `ADMIN` e `LEADER` criam/removem parentescos em `/people` (`PersonFamilySheet`) e visualizam na Ficha 360º (`MemberDetail360Sheet`).
   - Qualquer usuário autenticado com `Person` ativo adiciona/remove seus próprios parentescos em `/profile` (vínculo imediato, sem aprovação; qualquer uma das duas pessoas ou a liderança pode remover).
4. **Privacidade na busca de candidatos (`MEMBER`):** `GET /api/v1/people/me/relationship-candidates?search=...` exige no mínimo 3 caracteres, filtra `churchId` + `isActive: true`, exclui o próprio usuário e quem já está vinculado, limita a 15 itens e retorna **apenas** `{ id, fullName, displayName }` (zero telefone, e-mail, endereço, nascimento ou observações).
5. **CSV e filtros de `/people`:** inalterados (15 colunas).

---

## Schema & Migration

Nova tabela `public.person_relationships`:

- Colunas: `id`, `church_id`, `source_person_id`, `target_person_id`, `type` (`person_relationship_type`), `created_at`, `updated_at`.
- `CHECK ("source_person_id" <> "target_person_id")`.
- Índice único bidirecional canônico: `(church_id, LEAST(source_person_id, target_person_id), GREATEST(source_person_id, target_person_id))`.
- `ALTER TABLE "public"."person_relationships" ENABLE ROW LEVEL SECURITY;`.

---

## Endpoints REST (`/api/v1/people`)

| Método   | Rota                                        | Acesso            | Descrição                                                                       |
| -------- | ------------------------------------------- | ----------------- | ------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/people/me/relationships`           | Autenticado       | Lista os parentescos do próprio usuário (com inverso calculado automaticamente) |
| `GET`    | `/api/v1/people/me/relationship-candidates` | Autenticado       | Busca mínima (`search` ≥ 3 chars) retornando só `{ id, fullName, displayName }` |
| `POST`   | `/api/v1/people/me/relationships`           | Autenticado       | Cria vínculo de parentesco imediato para o próprio usuário                      |
| `DELETE` | `/api/v1/people/me/relationships/:relId`    | Autenticado       | Remove vínculo em que o próprio usuário é uma das pontas                        |
| `POST`   | `/api/v1/people/:id/relationships`          | `ADMIN`, `LEADER` | Cria vínculo de parentesco para qualquer pessoa da igreja                       |
| `DELETE` | `/api/v1/people/:id/relationships/:relId`   | `ADMIN`, `LEADER` | Remove vínculo de parentesco da pessoa                                          |

Além disso:

- `GET /api/v1/people/:id/family` inclui `relationships: PersonRelationshipDto[]`.
- `GET /api/v1/members-overview/:personId` inclui `relationships: PersonRelationshipDto[]`.

---

## Success Criteria

- [x] Migration `20261226070000_add_person_relationships` com enum, tabela, índice único bidirecional, check anti-autovínculo e RLS.
- [x] Inverso automático e labels PT-BR flexionados por gênero testados em `@comuniva/shared`.
- [x] Endpoints self-service e admin/leader com isolamento multi-igreja, busca mínima sem vazamento de dados pessoais, 409 em par duplicado (em qualquer direção) e 422 em autovínculo.
- [x] UI integrada em `/profile` (**Meus parentescos**), `/people` (`PersonFamilySheet`) e Ficha 360º (`MemberDetail360Sheet`).
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `test:cov`, `test:e2e` e `pnpm perf:budget` passando com saída `0`.
