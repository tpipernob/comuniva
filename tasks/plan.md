# Implementation Plan: People Family, Birth Date & Affiliation (`people-family`) — V2

Source spec: [spec/SPEC-people-family.md](../spec/SPEC-people-family.md) (approved 2026-12-19)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)

## Overview

Evoluir a fundação neutra `people` de forma estritamente aditiva e retrocompatível para suportar data de nascimento (`birthDate`), classificação de vínculo com a igreja (`affiliation`: `CHURCH` | `VISITOR`), vínculos de responsabilidade familiar (`person_guardians` muitos-para-muitos com suporte a 2º responsável), autogestão de filhos/dependentes pelos pais em `/profile` (com alerta suave anti-duplicidade sem vazamento de dados de outras famílias), gestão de responsáveis/dependentes em `/people` (`ADMIN` e `LEADER`) e fachada estável em `PeopleService` para `kids-checkin` e futuros módulos.

## Architecture Decisions

- **Unidirectional boundary (`identity → people (+ people-family) → kids-checkin`):** Nenhum import de `worship-*` em `people`. Validação local de data de calendário em `packages/shared/src/people.ts`. Módulos dependentes consomem exclusivamente a fachada pública de `PeopleService`.
- **Additive backward-compatible evolution:** Colunas `birth_date` (`DATE NULL`) e `affiliation` (`person_affiliation NOT NULL DEFAULT 'CHURCH'`) preservam todos os registros existentes. Omitir `?affiliation` em `GET /api/v1/people` continua retornando todos os registros; apenas a UI `/people` inicia filtrada em `Da igreja` (`CHURCH`).
- **Privacy-preserving duplicate detection:** `POST /api/v1/people/me/dependents` verifica pessoas ativas da mesma igreja com mesma `birthDate` e nome compatível (`isLikelySamePersonName`). Se já vinculado ao ator → `409 ALREADY_LINKED_DEPENDENT` (mesmo com `confirmNotDuplicate: true`). Se não vinculado e `confirmNotDuplicate !== true` → `409 POSSIBLE_DUPLICATE_DEPENDENT` sem jamais vazar ID, nome completo ou dados da outra família.
- **Database invariants & mandatory RLS:** Nova migration aditiva `20261220154000_add_people_family_delta` sem editar migrations antigas; `CHECK ("birth_date" IS NULL OR "birth_date" >= DATE '1900-01-01')` (data não futura validada na aplicação usando o timezone da igreja, evitando `CURRENT_DATE` não-imutável); `CHECK ("dependent_person_id" <> "guardian_person_id")`; e `ALTER TABLE "public"."person_guardians" ENABLE ROW LEVEL SECURITY;` sem políticas permissivas para `anon` ou `authenticated`.
- **Static routes before `:id` & `notes` isolation:** `/me/dependents` e `/me/dependents/:dependentId` declaradas antes de `:id` em `PeopleController`. `notes` de `Person` e `PersonGuardian` nunca são expostos em `/me*`, `PersonSummary` ou `PersonGuardianSummary`.

## Dependency Graph

```text
Task 1 (@comuniva/shared: enums, BirthDateSchema, pure helpers, DTOs & tests)
 ├──► Task 2 (Prisma schema + additive CHECKs & RLS migration) ──► [Checkpoint 1]
 │     └──► Task 3 (PeopleService: birthDate, affiliation, /me/dependents, guardians, facade)
 │           └──► Task 4 (PeopleController: 7 new routes + Swagger + static-before-:id)
 │                 └──► Task 5 (Fixtures update + unit tests ≥ 80% + people-family.e2e-spec.ts) ──► [Checkpoint 2]
 │
 └──► Task 6 (Web helpers, API client, TanStack Query hooks) [paralelo após Task 1]
       └──► Task 7 (Web sheets: person-form, person-guardians, dependent-form)
             └──► Task 8 (PeoplePage + MyProfilePage updates)
                   └──► Task 9 (Web RTL tests + full monorepo verification) ──► [Checkpoint 3]
```

## Task List

### Phase 1: Shared Contracts & Database Foundation
- [x] Task 1: Add `@comuniva/shared` `people-family` enums, `BirthDateSchema`, pure helpers, DTO/input schemas, and Vitest tests
- [x] Task 2: Add Prisma `PersonAffiliation`, `GuardianRelationship`, `Person` columns/indexes, `PersonGuardian` model, and additive RLS migration

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; Prisma client generated; `add_people_family_delta` RLS migration applied on Supabase.

### Phase 2: Backend API (`apps/api`)
- [x] Task 3: Update `PeopleService` (`birthDate`, `affiliation`, `/me/dependents`, `/:id/guardians`, and 6 new facade methods)
- [x] Task 4: Update `PeopleController` with 7 new routes (static `/me/dependents*` before `:id`) and Swagger decorators
- [x] Task 5: Update existing V1 fixtures, expand unit tests (≥ 80% coverage on `people`), and add `apps/api/test/people-family.e2e-spec.ts`

### Checkpoint: Backend API (After Tasks 3–5)
- [x] Unit tests (≥ 80% coverage on `people`), Supertest E2E (including `people-family` and all V1 suites), `build`, `lint`, and `typecheck` pass across `apps/api`.

### Phase 3: Mobile-First Web UI (`apps/web`) & Full Verification
- [x] Task 6: Update `people-helpers.ts`, `people-api.ts`, and `people-hooks.ts`
- [x] Task 7: Update `person-form-sheet.tsx` and create `person-guardians-sheet.tsx` and `dependent-form-sheet.tsx`
- [x] Task 8: Update `people-page.tsx` and `my-profile-page.tsx`
- [x] Task 9: Update/expand RTL tests (`people-page.spec.tsx`, `my-profile-page.spec.tsx`) and run full monorepo verification

### Checkpoint: Complete (After Tasks 6–9)
- [x] All Success Criteria in `spec/SPEC-people-family.md` verified (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `prettier --check` on touched files, `pnpm test`, `pnpm --filter @comuniva/api test:cov`, `pnpm --filter @comuniva/api test:e2e`).

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Vazamento de dados de outra família no alerta `POSSIBLE_DUPLICATE_DEPENDENT` | High | Retornar apenas `{ reason: 'POSSIBLE_DUPLICATE_DEPENDENT' }` e mensagem genérica orientando procurar a equipe; validar ausência de IDs/nomes em testes unitários e E2E. |
| Rota `/me/dependents` capturada por `@Get(':id')` no NestJS | High | Declarar rotas `/me/dependents` e `/me/dependents/:dependentId` acima de `:id` em `PeopleController`. |
| Drift de fuso horário ao validar `birthDate` futura ou calcular idade | Med | Usar aritmética `YYYY-MM-DD` pura em `calculateAgeInYears` e `Intl.DateTimeFormat('en-CA', { timeZone })` com o timezone da igreja no backend. |
| `CHECK` não-imutável com `CURRENT_DATE` no PostgreSQL | High | Aplicar apenas `birth_date >= DATE '1900-01-01'` no banco e validar data não futura na camada de aplicação. |
| Regressão em fixtures da V1 (`PersonSummary` / `StoredPerson`) | Med | Atualizar todas as fixtures em `worship-team`, `worship-scheduling`, `worship-repertoire`, `people` e rodar todas as suítes. |

## Open Questions

None — todas as premissas de `people-family` foram confirmadas em [spec/SPEC-people-family.md](../spec/SPEC-people-family.md).
