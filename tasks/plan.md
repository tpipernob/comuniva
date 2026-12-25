# Implementation Plan: People Membership Profile & Complete Families (`people-members`) — V3

Source spec: [spec/SPEC-people-members.md](../spec/SPEC-people-members.md) (approved 2026-12-25)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)

## Overview

Evoluir a fundação `people` (`+ people-family`) de forma aditiva e retrocompatível para entregar a ficha completa de membros e núcleos familiares no Comuniva V3:

1. **Contratos compartilhados (`@comuniva/shared`):** enums (`PersonMembershipStatus`, `PersonMaritalStatus`, `FamilyMemberRole`), validadores (`CalendarDateSchema`, `BrazilianStateSchema`, `ZipCodeSchema`), DTOs de endereço/família/contagens, schemas de criação/edição e `ListPeopleQuerySchema` estendido.
2. **Schema Prisma & migration aditiva com RLS e backfill (`apps/api/prisma`):** colunas de membresia/marcos/endereço/emergência em `public.people` (incl. `birth_month SMALLINT`), tabelas `public.families` e `public.family_members`, `CHECK` constraints imutáveis (sem `CURRENT_DATE`), índices e `ENABLE ROW LEVEL SECURITY`.
3. **Módulo backend `people` + fachada para `members-overview` (`apps/api`):** sincronização `affiliation ↔ membershipStatus`, consistência `isBaptized ↔ baptismDate`, `birthMonth` automático, edição híbrida em `/people/me` (bloqueando campos administrativos), CRUD de `families`/`family_members` (única família por pessoa e máx. 2 `SPOUSE`), `GET /api/v1/people/:id/family` em 1 chamada, filtros combináveis e fachada read-only (`listPeopleForOverview`, `getPersonFullDetailForOverview`, `getMembershipCountsForOverview`).
4. **Interface web mobile-first com ViaCEP (`apps/web`):** cliente ViaCEP isolado no browser (validação Zod, timeout ~4s e fallback manual), `/people` com subabas **Pessoas | Famílias**, filtros combináveis, seções em `person-form-sheet.tsx`, `person-family-sheet.tsx` unificada e `/profile` atualizado com seções pessoais + cards read-only de situação na igreja e núcleo familiar.

## Architecture Decisions

- **Invariante `affiliation ↔ membershipStatus` + `birthMonth`:** `VISITOR ↔ VISITOR` e `CHURCH ↔ ATTENDEE | MEMBER`, com backfill conservador (`CHURCH → ATTENDEE`). `birth_month` é sincronizado a partir de `birth_date` e indexado para consultas rápidas de aniversariantes do mês. Todas as `CHECK` constraints no PostgreSQL são imutáveis (sem `CURRENT_DATE`).
- **Núcleo familiar (`families` + `family_members`) complementar a `person_guardians`:** cada pessoa pertence a no máximo 1 família (`@@unique([churchId, personId])`) com no máximo 2 `SPOUSE` por família; `person_guardians` continua muitos-para-muitos para autorização de retirada no Infantil. `GET /api/v1/people/:id/family` retorna `{ family, guardians, dependents }` em 1 chamada (sem waterfall).
- **Retrocompatibilidade defensiva:** chamadores legados que enviam apenas `affiliation` continuam funcionando; os mappers de `PeopleService` preservam todos os contratos V1/V2 para manter as suítes existentes verdes.
- **ViaCEP isolado no cliente (`apps/web/src/features/people/viacep.ts`):** consulta executada exclusivamente no browser com validação Zod da resposta JSON externa, `AbortController` (~4s), preservação de número/complemento e fallback manual garantido (nunca bloqueia salvamento nem faz chamadas HTTP no backend).
- **Fachada read-only em `PeopleService`:** exporta `listPeopleForOverview`, `getPersonFullDetailForOverview` e `getMembershipCountsForOverview` para o próximo módulo `members-overview`, mantendo dependências unidirecionais sem ciclos.

## Dependency Graph

```text
Step 1 (@comuniva/shared: enums, schemas, DTOs & Vitest)
  └──► Step 2 (Prisma schema + additive RLS migration & backfill)
         └──► Step 3 (apps/api people module + facade + unit ≥ 80% + E2E)
                └──► Step 4 (apps/web ViaCEP + /people + /profile + RTL tests)
                       └──► Step 5 (Full verification: build, lint, typecheck, format, perf:budget, test, test:cov, test:e2e)
```

## Task List

- [x] **Step 1: Contratos compartilhados em `packages/shared`**
  - Files: `packages/shared/src/people.ts`, `packages/shared/src/people.spec.ts`
  - Acceptance: novos enums, `CalendarDateSchema`, `BrazilianStateSchema`, `ZipCodeSchema`, DTOs/schemas de endereço, família, `PeopleOverviewCountsDto` e `ListPeopleQuerySchema` estendido com testes unitários verdes.
  - Verify: `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared test`

- [x] **Step 2: Schema Prisma e migration aditiva com RLS e backfill**
  - Files: `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<ts>_add_people_members_delta/migration.sql`
  - Acceptance: colunas novas em `people` (incl. `membership_status`, `birth_month`), tabelas `families` e `family_members`, índices, backfill conservador (`CHURCH → ATTENDEE`), `CHECK`s imutáveis e `ENABLE ROW LEVEL SECURITY` em ambas as novas tabelas; `prisma:generate` e `prisma:migrate:deploy` sem erro.
  - Verify: `pnpm --filter @comuniva/api prisma:generate && pnpm --filter @comuniva/api prisma:migrate:deploy`

- [x] **Step 3: Módulo backend `people` + fachada para `members-overview`**
  - Files: `apps/api/src/modules/people/people.controller.ts`, `apps/api/src/modules/people/people.service.ts`, `apps/api/src/modules/people/people.controller.spec.ts`, `apps/api/src/modules/people/people.service.spec.ts`, `apps/api/test/people-members.e2e-spec.ts` (e mocks de E2E existentes se precisarem dos novos campos)
  - Acceptance: invariantes `affiliation ↔ membershipStatus` e `isBaptized ↔ baptismDate`, `birthMonth` automático, `/people/me` híbrido bloqueando campos administrativos, CRUD `/families*` e `GET /:id/family`, filtros combináveis (busca incl. telefone, `membershipStatus`, `maritalStatus`, `isBaptized`, `birthMonth`, `hasFamily`), fachada read-only exportada, cobertura ≥ 80% e E2E com isolamento multi-igreja.
  - Verify: `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:cov && pnpm --filter @comuniva/api test:e2e`

- [x] **Step 4: Interface web (`apps/web`) com ViaCEP**
  - Files: `apps/web/src/features/people/viacep.ts`, `viacep.spec.ts`, `people-api.ts`, `people-hooks.ts`, `people-helpers.ts`, `people-page.tsx`, `families-tab.tsx`, `person-form-sheet.tsx`, `person-family-sheet.tsx`, `my-profile-page.tsx`, `people-page.spec.tsx`, `my-profile-page.spec.tsx`
  - Acceptance: cliente ViaCEP validado com Zod + timeout ~4s + fallback manual; `/people` com subabas **Pessoas | Famílias**, filtros combináveis, seções em `person-form-sheet.tsx` e `person-family-sheet.tsx`; `/profile` com seções pessoais + cards read-only de situação na igreja e núcleo familiar; testes Vitest/RTL verdes.
  - Verify: `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web build && pnpm perf:budget`

- [x] **Step 5: Verificação final integrada**
  - Files: checklists em `tasks/todo.md` e `tasks/plan.md`
  - Acceptance: `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm perf:budget`, `pnpm test`, `test:cov` (≥ 80% em `people`) e `test:e2e` passam com código `0`.
  - Verify: executar suíte completa e conferir `git status -s`.
