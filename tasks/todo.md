# Task List: People Directory & Member Profiles (`people`) — V1

Source plan: [tasks/plan.md](./plan.md) · Source spec: [spec/SPEC-people.md](../spec/SPEC-people.md)

---

## Phase 1: Shared Contracts & Database Foundation

### Task 1: Add `@comuniva/shared` contracts and Zod schemas for `people`
**Description:** Create `packages/shared/src/people.ts` and re-export it from `packages/shared/src/index.ts` with `PersonGender`, `UuidParamSchema`, safe nullable string and query-boolean helpers, DTO schemas (`PersonDtoSchema`, `MyPersonProfileDtoSchema` without `notes`, `MyPersonResponseSchema`, `LinkableUserDtoSchema`, `LinkableUsersResponseSchema`, `PersonSummary`), input schemas (`CreatePersonSchema`, `UpdatePersonSchema`, `CreateMyPersonProfileSchema`, `UpdateMyPersonProfileSchema`), query schemas (`ListPeopleQuerySchema`, `LinkableUsersQuerySchema`), and comprehensive Vitest tests.

**Acceptance criteria:**
- [x] All `people` DTOs and Zod schemas specified in `spec/SPEC-people.md` are exported from `@comuniva/shared`.
- [x] Optional string inputs (`displayName`, `email`, `phone`, `notes`) trim whitespace and transform empty strings to `null`; `email` is normalized via `normalizeEmail`.
- [x] `ListPeopleQuerySchema` safely parses `'true'` → `true` and `'false'` → `false` (never `z.coerce.boolean()`) and rejects invalid boolean strings; `UpdatePersonSchema` and `UpdateMyPersonProfileSchema` reject empty payloads.
- [x] `MyPersonProfileDtoSchema` and `PersonSummary` explicitly omit `notes`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/shared test`
- [x] Build & checks succeed: `pnpm --filter @comuniva/shared build && pnpm lint && pnpm typecheck`

**Dependencies:** None

**Files likely touched:**
- `packages/shared/src/people.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/people.spec.ts`

**Estimated scope:** Small (3 files)

---

### Task 2: Add Prisma `Person` model, `PersonGender` enum, and RLS SQL migration
**Description:** Add `PersonGender` enum and `Person` model (plus inverse `people Person[]` relations on `Church` and `User`) to `apps/api/prisma/schema.prisma`, create the SQL migration with composite and FK indexes plus `ALTER TABLE "public"."people" ENABLE ROW LEVEL SECURITY;` (zero permissive policies for `anon`/`authenticated`), regenerate Prisma Client, and deploy the migration to Supabase.

**Acceptance criteria:**
- [x] `schema.prisma` defines `PersonGender` (`@@map("person_gender")`) and `Person` (`@@map("people")`) with `@@unique([churchId, userId])`, `@@unique([churchId, email])`, `@@index([churchId, isActive, fullName])`, `@@index([userId])`, `church` `onDelete: Restrict`, and `user` `onDelete: SetNull`.
- [x] Migration SQL ends with `ALTER TABLE "public"."people" ENABLE ROW LEVEL SECURITY;` without permissive policies for `anon` or `authenticated`.
- [x] `prisma:generate` and `prisma:migrate:deploy` succeed cleanly against Supabase without modifying previously applied migrations.

**Verification:**
- [x] Prisma client & migration succeed: `pnpm --filter @comuniva/api prisma:generate && pnpm --filter @comuniva/api prisma:migrate:deploy`
- [x] Build & checks succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`
- [x] Manual check: Confirm `public.people` exists in Supabase with RLS enabled and expected indexes/constraints.

**Dependencies:** Task 1

**Files likely touched:**
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/<timestamp>_add_people_module/migration.sql`

**Estimated scope:** Small (2 files)

---

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `pnpm --filter @comuniva/shared test` and `pnpm build && pnpm lint && pnpm typecheck` pass
- [x] `public.people` migration applied with RLS enabled on Supabase
- [x] Review checkpoint before proceeding to Phase 2

---

## Phase 2: Backend API (`apps/api`)

### Task 3: Implement `PeopleService` core logic, linking rules, `/me`, and exported facade
**Description:** Implement `PeopleService` covering leadership operations (`list`, `getById`, `create`, `update`, `listLinkableUsers`), self-profile operations (`getMyProfile`, `createMyProfile`, `updateMyProfile`), idempotent email auto-linking and atomic claim under concurrency, strict `churchId` scoping, Prisma `P2002` conflict translation in `pt-BR`, and exported downstream facade methods (`findSummaryByIdInChurch`, `findSummariesByIdsInChurch`, `resolvePersonForUser`), backed by thorough Jest unit tests.

**Acceptance criteria:**
- [x] Leadership `create`/`update` enforce `churchId` isolation, auto-link unlinked active church users by normalized email when `userId` is omitted (preserving existing `userId` when editing email of an already-linked person), allow explicit manual link/unlink (`userId: uuid | null`), reject cross-church or inactive `userId` with `404 NOT_FOUND`, and return `409 CONFLICT` on duplicate church email or already-linked `userId`.
- [x] `getMyProfile` idempotently auto-links an active unlinked `Person` matching normalized `actor.email` and returns `{ person: null }` when unlinked; `createMyProfile` creates or atomically claims an active unlinked `Person` with `actor.email` (returning `409` if already linked or if an inactive person holds that email); `updateMyProfile` updates `fullName`/`displayName`/`phone`/`gender`, returning `404` if unlinked and `403` if inactive; none of these ever return `notes`.
- [x] Exported facade methods (`findSummaryByIdInChurch`, `findSummariesByIdsInChurch`, `resolvePersonForUser`) return `PersonSummary` without `notes` and strictly filter by `churchId`.
- [x] Unit test coverage on `PeopleService` is ≥ 80% covering all linking, concurrency, filter, pagination, and error edge cases.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="people.service"`
- [x] Coverage check: `pnpm --filter @comuniva/api test:cov` confirms ≥ 80% on `people.service.ts`
- [x] Typecheck succeeds: `pnpm --filter @comuniva/api typecheck`

**Dependencies:** Task 1, Task 2

**Files likely touched:**
- `apps/api/src/modules/people/people.service.ts`
- `apps/api/src/modules/people/people.service.spec.ts`

**Estimated scope:** Small (2 files)

---

### Task 4: Implement `PeopleController`, `PeopleModule`, and `AppModule` wiring
**Description:** Implement `PeopleController` with static routes (`/me`, `/linkable-users`) declared before `/:id`, `@Roles(ChurchRole.ADMIN, ChurchRole.LEADER)` on leadership routes, `ZodValidationPipe` on all `@Body`, `@Query`, and `@Param('id')` inputs, and Swagger decorators; create `PeopleModule` exporting `PeopleService`; register `PeopleModule` in `AppModule`; add controller unit tests.

**Acceptance criteria:**
- [x] All 8 REST endpoints in `spec/SPEC-people.md` (`GET/POST/PATCH /people/me`, `GET /people/linkable-users`, `GET/POST /people`, `GET/PATCH /people/:id`) are exposed with proper HTTP status codes (`201` on `POST`), RBAC decorators, and Swagger docs.
- [x] Static routes `/me` and `/linkable-users` precede `/:id`, and `:id` is validated via `UuidParamSchema` returning `422 VALIDATION_ERROR` for invalid UUIDs.
- [x] `PeopleModule` exports `PeopleService` and is registered in `AppModule`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="people"`
- [x] Build & checks succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 3

**Files likely touched:**
- `apps/api/src/modules/people/people.controller.ts`
- `apps/api/src/modules/people/people.controller.spec.ts`
- `apps/api/src/modules/people/people.module.ts`
- `apps/api/src/app.module.ts`

**Estimated scope:** Medium (4 files)

---

### Task 5: Write Supertest E2E test suite (`apps/api/test/people.e2e-spec.ts`)
**Description:** Create `apps/api/test/people.e2e-spec.ts` following the deterministic `InMemoryPrismaService` + stub `AuthTokenVerifier` pattern established in `identity.e2e-spec.ts` to verify the full HTTP pipeline (guards, RBAC, Zod pipes, `GlobalExceptionFilter`, Swagger) end-to-end across all `people` scenarios.

**Acceptance criteria:**
- [x] Verifies RBAC: `MEMBER` gets `403 FORBIDDEN` on `GET/POST/PATCH /api/v1/people` and `GET /api/v1/people/linkable-users`, while succeeding on `GET/POST/PATCH /api/v1/people/me`.
- [x] Verifies pre-registered auto-link flow (`LEADER` creates person with email → `MEMBER` calls `GET /people/me` → auto-linked → `PATCH /people/me` succeeds and never exposes `notes`), plus `MEMBER` self-onboarding flow (`POST /people/me` creates profile with inherited email and blocks duplicate with `409`).
- [x] Verifies manual link/unlink, soft deactivate/reactivate, `409` conflicts, `422` validation (including malformed `:id` and invalid query boolean), and strict two-church isolation (`churchA` vs `churchB` returning `404` and never leaking users or people).

**Verification:**
- [x] E2E tests pass: `pnpm --filter @comuniva/api test:e2e`
- [x] All API tests pass: `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:cov`

**Dependencies:** Task 4

**Files likely touched:**
- `apps/api/test/people.e2e-spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint: Backend API (After Tasks 3–5)
- [x] `pnpm --filter @comuniva/api test`, `test:cov` (≥ 80% on `people`), and `test:e2e` pass without skipped tests
- [x] `pnpm build && pnpm lint && pnpm typecheck` succeed
- [x] Review checkpoint before proceeding to Phase 3

---

## Phase 3: Mobile-First Web UI (`apps/web`)

### Task 6: Add `AppShell`, update `HomePage`, and create `people` API client & TanStack Query hooks
**Description:** Extract a shared responsive `AppShell` navigation layout (brand, church name, Sair, navigation tabs **Início**, **Pessoas** for `ADMIN`/`LEADER`, and **Meu Perfil** for all roles), upgrade `HomePage` with real module entry cards, and build `people-api.ts`, `people-hooks.ts`, and `people-helpers.ts` using `@comuniva/shared` schemas and TanStack Query.

**Acceptance criteria:**
- [x] `AppShell` renders mobile-first navigation (390px+) showing **Pessoas** only to `ADMIN`/`LEADER` and **Início** + **Meu Perfil** to all authenticated roles in `pt-BR`.
- [x] `HomePage` uses `AppShell` and displays actionable cards for **Pessoas** (`ADMIN`/`LEADER`) and **Meu Perfil** (all roles).
- [x] `people-api.ts` and `people-hooks.ts` cover all 8 endpoints with Zod response validation and proper TanStack Query invalidation on create/update mutations.

**Verification:**
- [x] Tests & checks pass: `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/web/src/components/layout/app-shell.tsx`
- `apps/web/src/features/home/home-page.tsx`
- `apps/web/src/features/people/people-api.ts`
- `apps/web/src/features/people/people-hooks.ts`
- `apps/web/src/features/people/people-helpers.ts`

**Estimated scope:** Medium (5 files)

---

### Task 7: Wire `QueryClientProvider` and implement **Meu Perfil** (`/profile`) + RTL tests
**Description:** Register `QueryClientProvider` in `apps/web/src/App.tsx`, add the `/profile` route under `ProtectedRoute`, implement `MyProfilePage` supporting self-onboarding (`POST /api/v1/people/me` when `person: null`, pre-filled with login name/email), profile editing (`PATCH /api/v1/people/me` for `fullName`, `displayName`, `phone`, `gender`), and read-only inactive banner, and write RTL tests in `my-profile-page.spec.tsx`.

**Acceptance criteria:**
- [x] Unlinked user (`person: null`) sees **Completar meu cadastro** form pre-filled with `user.name` and read-only `user.email`, submitting cleanly to `POST /api/v1/people/me`.
- [x] Linked active user edits `fullName`, `displayName`, `phone`, and `gender` via `PATCH /api/v1/people/me` with clear `pt-BR` success/error feedback and never sees `notes`.
- [x] Linked inactive user sees an inactive-profile alert and disabled save controls; existing `auth-flow.spec.tsx` tests continue passing.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/web test`
- [x] Build & checks succeed: `pnpm --filter @comuniva/web build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 6

**Files likely touched:**
- `apps/web/src/App.tsx`
- `apps/web/src/features/people/my-profile-page.tsx`
- `apps/web/src/features/people/my-profile-page.spec.tsx`

**Estimated scope:** Small (3 files)

---

### Task 8: Implement **Pessoas** directory (`/people`) and create/edit form sheet (`ADMIN`/`LEADER`)
**Description:** Add the `/people` route guarded for `ADMIN`/`LEADER` (redirecting `MEMBER` to `/profile` without issuing admin API calls), implement `PeoplePage` with debounced search, filters (Status, Gênero, Conta), responsive mobile-first cards, quick Editar and Desativar/Reativar actions, and pagination, and implement `PersonFormSheet` for creating and editing people with the `/people/linkable-users` account selector and `pt-BR` validation/conflict error display.

**Acceptance criteria:**
- [x] `MEMBER` visiting `/people` is redirected to `/profile` without calling `/api/v1/people` or `/api/v1/people/linkable-users`.
- [x] `ADMIN`/`LEADER` can search by name/display name/email, filter by active status (`Ativas` default), gender, and account link status, paginate, and toggle active/inactive status.
- [x] `PersonFormSheet` creates and edits people (including optional `userId` manual link/unlink via `/people/linkable-users`, helper hint for automatic email linking, and `notes` field) with accessible labels and friendly `409`/`422` error handling in `pt-BR`.

**Verification:**
- [x] Build & checks succeed: `pnpm --filter @comuniva/web build && pnpm lint && pnpm typecheck`
- [x] Manual check: Inspect mobile (390px) and desktop layouts for readability, spacing, and `pt-BR` copy.

**Dependencies:** Task 7

**Files likely touched:**
- `apps/web/src/App.tsx`
- `apps/web/src/features/people/people-page.tsx`
- `apps/web/src/features/people/person-form-sheet.tsx`

**Estimated scope:** Small (3 files)

---

### Task 9: Add RTL tests for `/people` directory and run full verification
**Description:** Write comprehensive Vitest + React Testing Library tests in `apps/web/src/features/people/people-page.spec.tsx` covering directory rendering, search/filters, pagination, create/edit with linkable user selector, soft deactivate/reactivate, `409` error handling, and `MEMBER` route protection; update `spec/SPEC-people.md` success criteria checkboxes after verifying all automated checks across the monorepo.

**Acceptance criteria:**
- [x] `people-page.spec.tsx` tests all directory, filter, form sheet, conflict, and role-guard flows cleanly with zero skipped tests.
- [x] Full monorepo verification passes: `pnpm build`, `pnpm lint`, `pnpm typecheck`, `prettier --check` on touched files, `pnpm test`, and `pnpm --filter @comuniva/api test:e2e`.
- [x] All Success Criteria in `spec/SPEC-people.md` are verified and checked off.

**Verification:**
- [x] Full suite passes: `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e`
- [ ] Manual check: Validate live flow against Supabase (create/link person as `ADMIN`, self-onboarding & edit on `/profile`) on mobile 390px and desktop viewports *(pronto para teste ao vivo com `pnpm dev`)*

**Dependencies:** Task 5, Task 8

**Files likely touched:**
- `apps/web/src/features/people/people-page.spec.tsx`
- `spec/SPEC-people.md`

**Estimated scope:** Small (2 files)

---

### Checkpoint: Complete (After Tasks 6–9)
- [x] `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e` exit `0`
- [x] Live Supabase migration verified with RLS enabled on `public.people`
- [x] All Success Criteria in `spec/SPEC-people.md` checked off; ready for review, commit, and moving to `worship-team`
