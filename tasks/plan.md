# Implementation Plan: Worship Team, Functions & Multi-Role Skills (`worship-team`) — V1

Source spec: [spec/SPEC-worship-team.md](../spec/SPEC-worship-team.md) (approved 2026-12-17)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)

## Overview

Implementar o módulo **`worship-team`** sobre `identity` e `people`, entregando o catálogo configurável por igreja de funções e instrumentos (com 8 sugestões iniciais idempotentes categorizadas em `MINISTER`, `VOCAL`, `INSTRUMENT` e `SUPPORT`), vínculo de pessoas à equipe de louvor com papéis do ministério (`LEADER`, `MINISTER`, `MEMBER`), habilidades multi-função (`PRIMARY` / `SECONDARY`), regras individuais de combinações simultâneas no mesmo culto (armazenadas em ordem canônica `function_a_id < function_b_id`), RLS obrigatório nas 4 novas tabelas PostgreSQL/Supabase, fachada exportada para o solver (`worship-scheduling`) e permissões (`worship-repertoire`), e interface web mobile-first em `pt-BR` (`/worship/team`).

## Architecture Decisions

- **Unidirectional boundary (`identity → people → worship-team`):** `WorshipTeamModule` importa `PeopleModule` e consome apenas a fachada exportada de `PeopleService` (`findSummaryByIdInChurch`, `resolvePersonForUser` e novo método aditivo `listActiveSummariesInChurch(churchId, search?)` retornando `PersonSummary[]` sem `notes`). Nunca cria dependência reversa nem altera dados pessoais em `people`.
- **Hybrid worship authorization (sem `@Roles` no `WorshipTeamController`):** Como o `RolesGuard` aplica `ChurchRole` global quando `@Roles(...)` está presente, `WorshipTeamController` omite `@Roles(...)` (mantendo o `JwtAuthGuard` global) e delega a autorização para `WorshipTeamService.resolveActorAccess(actor)`. `canManageWorshipTeam` é `true` para `ChurchRole.ADMIN`/`LEADER` global **ou** `WorshipTeamRole.LEADER` ativo com `Person.isActive === true` (sem conceder acesso ao diretório `/people`); `canViewWorshipTeam` inclui membros ativos `MEMBER`/`MINISTER` com `Person.isActive === true`. Contas fora do louvor recebem `{ membership: null, canManage: false }` em `GET /me` e `403 FORBIDDEN` nas demais rotas.
- **Role vs. Scheduling Function separation:** `WorshipTeamRole` (`LEADER` / `MINISTER` / `MEMBER`) governa permissões no louvor (incluindo autorização futura do `MINISTER` para montar repertório dos seus cultos em `worship-repertoire`), enquanto a função de categoria `MINISTER` nas habilidades determina quem pode ser escalado como ministro nos cultos.
- **DTO privacy split (`WorshipTeamMemberDto` vs. `WorshipTeamMemberPublicDto`):** `WorshipTeamMemberPublicDto` omite `notes` (`WorshipTeamMemberDtoSchema.omit({ notes: true })`). Não-gerentes nunca recebem `notes` (campo omitido em `/me` e `/members`) e veem apenas membros ativos (`isActive: true`) com `Person.isActive === true` e funções ativas (`isActive: true`). No frontend (`apps/web`), o parser de `GET /members` trata com segurança tanto o retorno de gerente (`WorshipTeamMemberDto`) quanto o de não-gerente (`WorshipTeamMemberPublicDto`, sem `notes`).
- **Canonical pairs, inactive-function preservation & transactional invariants:** Combinações simultâneas são normalizadas via `canonicalizeFunctionPair(a, b)` para `functionAId < functionBId`, protegidas no PostgreSQL por `CHECK ("function_a_id" < "function_b_id")` + `@@unique([teamMemberId, functionAId, functionBId])`. `createMember` e `updateMember` executam dentro de `prisma.$transaction`: novas habilidades adicionadas devem referenciar funções ativas da mesma igreja (`404` se fora da igreja, `422` se inativa quando recém-adicionada; habilidades já existentes cuja função foi desativada posteriormente permanecem editáveis sem falso `422`), `allowedCombinations` são validadas contra o conjunto final de habilidades (ou contra as habilidades existentes quando apenas `allowedCombinations` for enviado no `PATCH`), e remover uma habilidade no `PATCH` remove combinações órfãs na mesma transação.
- **Active-only scheduling roster:** `listActiveRosterForScheduling(churchId)` retorna apenas membros ativos da equipe com `Person.isActive === true`, incluindo somente habilidades e combinações cujas funções estejam ativas (`isActive: true`).
- **Mandatory RLS on all 4 new tables:** A migration SQL habilita explicitamente `ALTER TABLE "public"."<table_name>" ENABLE ROW LEVEL SECURITY;` em `worship_functions`, `worship_team_members`, `worship_member_skills` e `worship_member_allowed_combinations` sem políticas permissivas para `anon`/`authenticated`.
- **Zero extra API calls on `HomePage` mount:** Os atalhos para `/worship/team` no `AppShell` e na `HomePage` não disparam requisições extras na montagem de `/`, preservando 100% da suíte `auth-flow.spec.tsx` (que rejeita qualquer rota diferente de `/auth/me`); `/worship/team` consulta `/worship-team/me` primeiro e adapta a tela ao papel real do usuário. A nota de rodapé da `HomePage` é atualizada para mencionar apenas os módulos seguintes restantes (`escalas mensais e repertório`).

## Dependency Graph

```text
Task 1 (@comuniva/shared: worship-team enums, helpers, schemas & tests)
 ├──► Task 2 (Prisma 4 tables + CHECK constraint + RLS migration on Supabase) ──► [Checkpoint 1]
 │     └──► Task 3 (PeopleService active summaries + WorshipTeamService + presets + unit tests)
 │           └──► Task 4 (WorshipTeamController + WorshipTeamModule + AppModule + unit tests)
 │                 └──► Task 5 (Supertest E2E suite: hybrid RBAC, presets, canonical combos, multi-church) ──► [Checkpoint 2]
 │
 └──► Task 6 (Web worship-team API/hooks/helpers + AppShell & HomePage navigation) [paralelo após Task 1]
       └──► Task 7 (Web WorshipFunctionSheet + WorshipMemberSheet with multi-role skills & combo suggestions)
             └──► Task 8 (Web WorshipTeamPage /worship/team + App.tsx route)
                   └──► Task 9 (Web RTL tests + full monorepo verification) ──► [Checkpoint 3]
```

## Task List

### Phase 1: Shared Contracts & Database Foundation
- [x] Task 1: Add `@comuniva/shared` contracts, slug/pair helpers, and Zod schemas for `worship-team`
- [x] Task 2: Add Prisma `worship-team` models, `CHECK` constraint, and RLS SQL migration (deploy to Supabase)

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; Prisma client generated; RLS migration applied on Supabase; `pnpm lint && pnpm typecheck` pass.

### Phase 2: Backend API (`apps/api`)
- [x] Task 3: Add `listActiveSummariesInChurch` to `PeopleService` and implement `WorshipTeamService`, presets, and unit tests
- [x] Task 4: Implement `WorshipTeamController`, `WorshipTeamModule`, and `AppModule` wiring (with unit tests & Swagger)
- [x] Task 5: Write Supertest E2E test suite (`apps/api/test/worship-team.e2e-spec.ts`)

### Checkpoint: Backend API (After Tasks 3–5)
- [x] Unit tests (≥ 80% coverage on `worship-team`), Supertest E2E, `build`, `lint`, and `typecheck` pass across `apps/api`.

### Phase 3: Mobile-First Web UI (`apps/web`)
- [x] Task 6: Add `worship-team` API client, TanStack Query hooks, `pt-BR` helpers, and `AppShell`/`HomePage` entry points
- [x] Task 7: Implement `WorshipFunctionSheet` and `WorshipMemberSheet` (multi-role skills + suggested simultaneous combinations)
- [x] Task 8: Implement `/worship/team` (`WorshipTeamPage`: manager tabs, member view, non-member view) and route in `App.tsx`
- [x] Task 9: Add RTL test suite (`worship-team-page.spec.tsx`) and run full monorepo verification

### Checkpoint: Complete (After Tasks 6–9)
- [x] All Success Criteria in `spec/SPEC-worship-team.md` verified (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `prettier --check` on touched files, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`).

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Duplicação de combinações `(A, B)` e `(B, A)` ou auto-combinação `(A, A)` | High | Normalizar via `canonicalizeFunctionPair` em `@comuniva/shared` + `CHECK ("function_a_id" < "function_b_id")` no Postgres + dedup e validação no serviço. |
| Combinações órfãs ao remover habilidade de um membro no `PATCH` | High | Substituir `skills` e limpar/atualizar `allowedCombinations` dentro de `prisma.$transaction`, testado em unitários e E2E. |
| Uso acidental de `@Roles(ADMIN, LEADER)` bloqueando `WorshipTeamRole.LEADER` (com `ChurchRole.MEMBER` global) | High | Omitir `@Roles(...)` no `WorshipTeamController`, delegando autorização híbrida ao `WorshipTeamService.resolveActorAccess` e cobrindo em E2E. |
| `WorshipTeamRole.LEADER` (com `ChurchRole.MEMBER` global) vazar PII de `/people` | High | Expor apenas `/worship-team/eligible-people` com `{ id, fullName, displayName, gender }` (sem e-mail, telefone ou `notes`), e validar em E2E que `/api/v1/people` continua retornando `403`. |
| Membro comum ou conta fora do louvor ler `notes` ou membros/funções inativos | High | Separar `WorshipTeamMemberPublicDto` (omitindo `notes`), forçar `isActive = true` e `Person.isActive = true` para não-gerentes e validar em E2E. |
| Edição de membro que já possui função desativada posteriormente | Med | Validar `function.isActive` apenas para habilidades recém-adicionadas, preservando habilidades já vinculadas no `PATCH` sem falso `422`. |
| Acentos pt-BR ou nomes só com pontuação gerando slugs inconsistentes ou vazios | Med | Normalizar com `normalize('NFD').replace(/[\u0300-\u036f]/g, '')` em `slugifyWorshipFunctionName`, rejeitar slug vazio no `CreateWorshipFunctionSchema` e cobrir na Task 1. |
| `InMemoryPrismaService` no E2E não suportar callbacks de `$transaction` | Med | Implementar `$transaction(fn)` no stub `InMemoryPrismaService` da suíte E2E executando o callback contra o estado em memória. |

## Open Questions

None — todas as decisões de produto e arquitetura foram resolvidas e aprovadas em `spec/SPEC-worship-team.md`.
