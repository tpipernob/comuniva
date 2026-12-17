# Task List: Worship Team, Functions & Multi-Role Skills (`worship-team`) — V1

Source plan: [tasks/plan.md](./plan.md) · Source spec: [spec/SPEC-worship-team.md](../spec/SPEC-worship-team.md)

---

## Phase 1: Shared Contracts & Database Foundation

### Task 1: Add `@comuniva/shared` contracts, helpers, and Zod schemas for `worship-team`
**Description:** Create `packages/shared/src/worship-team.ts` and re-export it from `packages/shared/src/index.ts` with `WorshipFunctionCategory`, `WorshipTeamRole`, `WorshipSkillPriority`, pure helpers (`slugifyWorshipFunctionName`, `canonicalizeFunctionPair`), all DTO schemas (including `WorshipFunctionDtoSchema`, `WorshipMemberSkillDtoSchema`, `WorshipAllowedCombinationDtoSchema`, `WorshipTeamPersonRefDtoSchema`, `WorshipTeamMemberDtoSchema`, `WorshipTeamMemberPublicDtoSchema` omitting `notes`, `MyWorshipTeamResponseSchema`, `EligibleWorshipPersonDtoSchema`, `WorshipRosterMemberSchema`, plus list/seed response wrappers), input/query Zod schemas (`CreateWorshipFunctionSchema`, `UpdateWorshipFunctionSchema`, `ListWorshipFunctionsQuerySchema`, `CreateWorshipTeamMemberSchema`, `UpdateWorshipTeamMemberSchema`, `ListWorshipTeamMembersQuerySchema`, `EligibleWorshipPeopleQuerySchema`), and Vitest unit tests in `worship-team.spec.ts`.

**Acceptance criteria:**
- [x] Exports all enums, pure helpers (`slugifyWorshipFunctionName`, `canonicalizeFunctionPair`), DTOs, input schemas, and query schemas defined in `spec/SPEC-worship-team.md`.
- [x] `CreateWorshipFunctionSchema` rejects names whose generated slug is empty; `UpdateWorshipFunctionSchema` and `UpdateWorshipTeamMemberSchema` require at least one field; `CreateWorshipTeamMemberSchema` and `UpdateWorshipTeamMemberSchema` reject duplicate `functionId`s in `skills`, reject self-combinations `(A, A)`, reject combinations referencing functions absent from `skills` (when `skills` is provided), and parse boolean query strings explicitly (never `z.coerce.boolean()`).
- [x] `WorshipTeamMemberPublicDtoSchema` omits `notes` and `EligibleWorshipPersonDtoSchema` exposes only `{ id, fullName, displayName, gender }`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/shared test`
- [x] Build & checks succeed: `pnpm --filter @comuniva/shared build && pnpm lint && pnpm typecheck`

**Dependencies:** None

**Files likely touched:**
- `packages/shared/src/worship-team.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/worship-team.spec.ts`

**Estimated scope:** Small (3 files)

---

### Task 2: Add Prisma `worship-team` models, `CHECK` constraint, and RLS SQL migration
**Description:** Add `WorshipFunctionCategory`, `WorshipTeamRole`, `WorshipSkillPriority` enums and the 4 models (`WorshipFunction`, `WorshipTeamMember`, `WorshipMemberSkill`, `WorshipMemberAllowedCombination`) plus inverse relations on `Church` and `Person` in `apps/api/prisma/schema.prisma`, create the SQL migration including `CHECK ("function_a_id" < "function_b_id")` and `ENABLE ROW LEVEL SECURITY` on all 4 new tables without modifying prior migrations, regenerate Prisma Client, and deploy to Supabase.

**Acceptance criteria:**
- [x] All 4 tables have explicit `church_id` columns, FK/query indexes, unique constraints, and `ON DELETE RESTRICT`/`CASCADE` rules matching `spec/SPEC-worship-team.md`.
- [x] Migration SQL adds `worship_member_allowed_combinations_order_check` (`"function_a_id" < "function_b_id"`) and enables RLS on all 4 `public` tables with zero permissive policies for `anon` or `authenticated`.
- [x] `prisma:generate` and `prisma:migrate:deploy` succeed cleanly against Supabase without modifying prior migrations (`init_identity`, `add_people_module`).

**Verification:**
- [x] Prisma client & migration succeed: `pnpm --filter @comuniva/api prisma:generate && pnpm --filter @comuniva/api prisma:migrate:deploy`
- [x] Build & checks succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/<timestamp>_add_worship_team_module/migration.sql`

**Estimated scope:** Small (2 files)

---

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; `pnpm lint && pnpm typecheck` pass
- [x] `add_worship_team_module` migration applied with RLS on all 4 tables in Supabase

---

## Phase 2: Backend API (`apps/api`)

### Task 3: Extend `PeopleService` facade and implement `WorshipTeamService`, presets, and unit tests
**Description:** Add `listActiveSummariesInChurch(churchId, search?)` to `PeopleService` (returning `PersonSummary[]` without `notes`) with unit test coverage in `people.service.spec.ts`, create `worship-team.presets.ts` with the 8 recommended church functions (`displayOrder` `10..80`), implement `WorshipTeamService` (hybrid authorization `resolveActorAccess`, functions CRUD + idempotent `seedDefaultFunctions` returning `{ createdCount, data }`, eligible people lookup filtering out already-linked team members, transactional members/skills/canonical-combinations CRUD, `getMyTeamStatus`, and exported `listActiveFunctionsInChurch` / `listActiveRosterForScheduling`), and write comprehensive Jest unit tests.

**Acceptance criteria:**
- [x] `resolveActorAccess` grants `canManageWorshipTeam` to global `ADMIN`/`LEADER` and active `WorshipTeamRole.LEADER` (with `Person.isActive === true`), grants `canViewWorshipTeam` to active `MEMBER`/`MINISTER` (with `Person.isActive === true`), and denies non-team users cleanly.
- [x] `seedDefaultFunctions` is idempotent across repeated calls; `createMember`/`updateMember` execute skill and canonical combination persistence inside `prisma.$transaction`, validate church scoping (`404`), duplicate member (`409`), inactive person or newly-added inactive function or out-of-skill combination (`422`, validating against existing skills if only `allowedCombinations` is sent in `PATCH` while preserving already-linked functions that were later deactivated), and clean up orphan combinations when skills are removed.
- [x] Non-managers never receive `notes` and only see active functions/members with `Person.isActive === true`; exported `listActiveRosterForScheduling` returns active members whose `Person.isActive === true` with active skills and active allowed combinations only.
- [x] Unit test coverage on `worship-team.service.ts` is ≥ 80% and `people.service.spec.ts` covers `listActiveSummariesInChurch`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="people.service|worship-team.service"`
- [x] Coverage check: `pnpm --filter @comuniva/api test:cov` confirms ≥ 80% on `worship-team`
- [x] Typecheck succeeds: `pnpm --filter @comuniva/api typecheck`

**Dependencies:** Task 1, Task 2

**Files likely touched:**
- `apps/api/src/modules/people/people.service.ts`
- `apps/api/src/modules/people/people.service.spec.ts`
- `apps/api/src/modules/worship-team/worship-team.presets.ts`
- `apps/api/src/modules/worship-team/worship-team.service.ts`
- `apps/api/src/modules/worship-team/worship-team.service.spec.ts`

**Estimated scope:** Medium (5 files)

---

### Task 4: Implement `WorshipTeamController`, `WorshipTeamModule`, and `AppModule` wiring
**Description:** Implement `WorshipTeamController` exposing all 10 REST endpoints under `/api/v1/worship-team` (declaring static routes `/me`, `/functions/seed-defaults`, `/eligible-people` before `:id`, and omitting global `@Roles(...)` so `WorshipTeamRole.LEADER` with global `ChurchRole.MEMBER` passes `RolesGuard` and is authorized by `WorshipTeamService`), with `ZodValidationPipe` on all `@Body`, `@Query`, and `@Param('id', new ZodValidationPipe(UuidParamSchema))` plus Swagger docs; create `WorshipTeamModule` importing `PeopleModule` and exporting `WorshipTeamService`; register `WorshipTeamModule` in `AppModule`; add controller unit tests.

**Acceptance criteria:**
- [x] All 10 REST endpoints specified in `spec/SPEC-worship-team.md` are exposed with proper HTTP status codes (`201` on `POST /functions` and `POST /members`, `200` via `@HttpCode(HttpStatus.OK)` on `POST /functions/seed-defaults`), Zod pipes, and Swagger metadata, without `@Roles(...)` blocking `WorshipTeamRole.LEADER`.
- [x] `WorshipTeamModule` imports `PeopleModule`, exports `WorshipTeamService`, and is registered in `AppModule`.
- [x] `worship-team.controller.spec.ts` verifies delegation for all 10 endpoints.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-team"`
- [x] Build & checks succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 3

**Files likely touched:**
- `apps/api/src/modules/worship-team/worship-team.controller.ts`
- `apps/api/src/modules/worship-team/worship-team.controller.spec.ts`
- `apps/api/src/modules/worship-team/worship-team.module.ts`
- `apps/api/src/app.module.ts`

**Estimated scope:** Medium (4 files)

---

### Task 5: Write Supertest E2E test suite (`apps/api/test/worship-team.e2e-spec.ts`)
**Description:** Create `apps/api/test/worship-team.e2e-spec.ts` using deterministic `InMemoryPrismaService` (including `$transaction` callback support) + stub `AuthTokenVerifier` over `AppModule` to test the full HTTP pipeline end-to-end across RBAC, presets, multi-role skills, canonical combinations, orphan cleanup, and multi-church isolation.

**Acceptance criteria:**
- [x] Verifies OpenAPI path registration and idempotent `POST /api/v1/worship-team/functions/seed-defaults` (`createdCount: 8` then `0`).
- [x] Verifies `WorshipTeamRole.LEADER` (with global `ChurchRole.MEMBER`) manages worship team functions/members while still receiving `403` on `/api/v1/people`; active `MEMBER`/`MINISTER` views `/me`, `/functions`, `/members` (active-only, without `notes`) and gets `403` on writes/`/eligible-people`; non-team user gets `{ membership: null, canManage: false }` on `/me` and `403` elsewhere.
- [x] Verifies canonical `(B, A) → (A, B)` combination storage, orphan cleanup when removing a skill via `PATCH`, `409`/`422` errors, and strict `churchA` vs `churchB` isolation (`404`).

**Verification:**
- [x] E2E tests pass: `pnpm --filter @comuniva/api test:e2e`
- [x] All API tests & coverage pass: `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:cov`

**Dependencies:** Task 4

**Files likely touched:**
- `apps/api/test/worship-team.e2e-spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint: Backend API (After Tasks 3–5)
- [x] `pnpm --filter @comuniva/api test`, `test:cov` (≥ 80% on `worship-team`), and `test:e2e` pass
- [x] `pnpm build && pnpm lint && pnpm typecheck` pass

---

## Phase 3: Mobile-First Web UI (`apps/web`)

### Task 6: Add `worship-team` API client, hooks, `pt-BR` helpers, and `AppShell`/`HomePage` entry points
**Description:** Create `worship-team-helpers.ts` (`pt-BR` labels for roles, categories, priorities, and common combination suggestion matcher), `worship-team-api.ts` (typed calls with Zod response parsing for all 10 endpoints, safely supporting both `WorshipTeamMemberDto` and `WorshipTeamMemberPublicDto` without `notes`), and `worship-team-hooks.ts` (TanStack Query queries & mutations with cache invalidation); add **Louvor** (`/worship/team`) navigation item to `AppShell` and **Equipe de Louvor** shortcut card to `HomePage` (updating the footer note to list only remaining modules `escalas mensais e repertório`) without adding mount-time network calls on `/`.

**Acceptance criteria:**
- [x] `worship-team-api.ts` and `worship-team-hooks.ts` wrap all 10 endpoints using `@comuniva/shared` schemas and invalidate queries cleanly on mutations.
- [x] `AppShell` displays **Louvor** (`/worship/team`) and `HomePage` displays the **Equipe de Louvor** card in `pt-BR`.
- [x] All existing `apps/web` tests (including `auth-flow.spec.tsx`) continue passing unchanged.

**Verification:**
- [x] Tests & checks pass: `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/web/src/features/worship-team/worship-team-helpers.ts`
- `apps/web/src/features/worship-team/worship-team-api.ts`
- `apps/web/src/features/worship-team/worship-team-hooks.ts`
- `apps/web/src/components/layout/app-shell.tsx`
- `apps/web/src/features/home/home-page.tsx`

**Estimated scope:** Medium (5 files)

---

### Task 7: Implement `WorshipFunctionSheet` and `WorshipMemberSheet` modals
**Description:** Build accessible mobile-first modal sheets for managing worship functions (`WorshipFunctionSheet`: name, category, display order, active status) and worship team members (`WorshipMemberSheet`: eligible person selector on create with empty-state notice, ministry role, multi-function checklist with `Principal` / `Reserva` priority toggle, dynamic simultaneous combinations section with highlighted suggested pairs, notes, and active status on edit).

**Acceptance criteria:**
- [x] `WorshipFunctionSheet` validates with `CreateWorshipFunctionSchema`/`UpdateWorshipFunctionSchema` and surfaces `409`/`422` errors in `pt-BR`.
- [x] `WorshipMemberSheet` dynamically computes valid pairs from 2+ selected skills, highlights common suggested pairs (`Ministro + Instrumento`, `Ministro + Vocal`, `Instrumento + Vocal`), automatically drops combinations when a skill is unchecked, and validates with `@comuniva/shared` schemas.
- [x] Both dialogs support `Escape` close, backdrop close, accessible labels, and 390px mobile scrolling.

**Verification:**
- [x] Build & checks succeed: `pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 6

**Files likely touched:**
- `apps/web/src/features/worship-team/worship-function-sheet.tsx`
- `apps/web/src/features/worship-team/worship-member-sheet.tsx`

**Estimated scope:** Small (2 files)

---

### Task 8: Implement `/worship/team` (`WorshipTeamPage`) and register route in `App.tsx`
**Description:** Implement `WorshipTeamPage` consuming `GET /api/v1/worship-team/me` first to render the appropriate view in `pt-BR`: informative non-member state with link to `/profile` (without firing admin/list queries), active member view (**Minhas funções no louvor** + read-only colleagues list without `notes`), or manager view with **Equipe** tab (search, role/function/status filters, member cards with skill & combination chips, add/edit/toggle active) and **Funções e Instrumentos** tab (**Carregar funções padrão**, add/edit/toggle active); register `/worship/team` under `ProtectedRoute` in `App.tsx`.

**Acceptance criteria:**
- [x] Non-member sees friendly message with link to `/profile` and never fires `/functions`, `/members`, or `/eligible-people` requests.
- [x] Active member sees their own skills/combinations and read-only active colleagues without `notes` or management actions.
- [x] Manager switches cleanly between **Equipe** and **Funções e Instrumentos**, seeds default functions, filters members, and opens create/edit sheets.

**Verification:**
- [x] Build & checks succeed: `pnpm --filter @comuniva/web build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 7

**Files likely touched:**
- `apps/web/src/features/worship-team/worship-team-page.tsx`
- `apps/web/src/App.tsx`

**Estimated scope:** Small (2 files)

---

### Task 9: Write RTL tests (`worship-team-page.spec.tsx`) and run full monorepo verification
**Description:** Write Vitest + React Testing Library tests covering non-member, active member, and manager workflows (seeding default functions, creating a function, adding a member with `PRIMARY`/`SECONDARY` skills and simultaneous combinations, editing/deactivating, and filtering), format all touched files with Prettier, run full monorepo verification (`build`, `lint`, `typecheck`, `test`, `test:e2e`), and check off all verified criteria in `spec/SPEC-worship-team.md`, `tasks/plan.md`, and `tasks/todo.md`.

**Acceptance criteria:**
- [x] `worship-team-page.spec.tsx` tests non-member, member, and manager flows cleanly with zero skipped tests.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`, and `prettier --check` on touched files exit `0`.
- [x] All Success Criteria in `spec/SPEC-worship-team.md` are verified and checked off.

**Verification:**
- [x] Full suite passes: `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e`

**Dependencies:** Task 5, Task 8

**Files likely touched:**
- `apps/web/src/features/worship-team/worship-team-page.spec.tsx`
- `spec/SPEC-worship-team.md`
- `tasks/plan.md`
- `tasks/todo.md`

**Estimated scope:** Small (4 files)

---

### Checkpoint: Complete (After Tasks 6–9)
- [x] `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e` exit `0`
- [x] Live Supabase migration verified with RLS enabled on all 4 `worship_*` tables
- [x] All Success Criteria in `spec/SPEC-worship-team.md` checked off; ready for review, commit, and moving to `worship-scheduling`
