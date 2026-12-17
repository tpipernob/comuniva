# Task List: Worship Scheduling, Constraints & Deterministic Solver (`worship-scheduling`) — V1

Source plan: [tasks/plan.md](./plan.md) · Source spec: [spec/SPEC-worship-scheduling.md](../spec/SPEC-worship-scheduling.md)

---

## Phase 1: Shared Contracts & Database Foundation

### Task 1: Add `@comuniva/shared` contracts, validation schemas, WhatsApp formatters, and tests
**Description:** Create `packages/shared/src/worship-scheduling.ts` and re-export it from `packages/shared/src/index.ts` with all `worship-scheduling` enums (`WorshipScheduleStatus`, `WorshipSlotGender`, `WorshipConstraintType`, `WorshipConstraintSeverity`, `WorshipPairMode`, `ScheduleSlotSource`, `SolverOptionKey`), Zod input/query/DTO/diagnostics/solver schemas (including conditional `superRefine` rules per constraint type, no self-pairing, duplicate slot rejection, and `serviceDate`/`startTime` validation), pure WhatsApp formatters (`formatServiceForWhatsApp` and `formatScheduleForWhatsApp` including schedule/service `notes`), and Vitest unit tests in `worship-scheduling.spec.ts`.

**Acceptance criteria:**
- [x] Exports all enums, DTO schemas, diagnostics/solver schemas, and input/query schemas defined in `spec/SPEC-worship-scheduling.md`.
- [x] `CreateWorshipConstraintSchema` and `UpdateWorshipConstraintSchema` validate payload fields strictly per `WorshipConstraintType`, require `pairMode` for `PAIR_WITH_MEMBER`, and reject `targetTeamMemberId === teamMemberId`; `ReplaceDefaultSlotsSchema` and service slot inputs reject duplicate `(functionId, vocalGender)` pairs.
- [x] `formatServiceForWhatsApp` and `formatScheduleForWhatsApp` format dates/times in `pt-BR`, preserve function ordering, and include monthly and service `notes` when present.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/shared test`
- [x] Build & checks succeed: `pnpm --filter @comuniva/shared build && pnpm lint && pnpm typecheck`

**Dependencies:** None

**Files likely touched:**
- `packages/shared/src/worship-scheduling.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/worship-scheduling.spec.ts`

**Estimated scope:** Medium (3 files)

---

### Task 2: Add Prisma `worship-scheduling` models, `CHECK` constraints, partial unique indexes, and RLS migration
**Description:** Add the 5 enums (`WorshipScheduleStatus`, `WorshipSlotGender`, `WorshipConstraintType`, `WorshipConstraintSeverity`, `WorshipPairMode`) and 6 models (`WorshipDefaultSlot`, `WorshipSchedule`, `WorshipScheduleService`, `WorshipServiceSlot`, `WorshipScheduleConstraint`, `WorshipServiceAssignment`) plus inverse relations on `Church`, `User`, `WorshipFunction`, and `WorshipTeamMember` in `apps/api/prisma/schema.prisma`, create the SQL migration including all `CHECK` constraints, the 3 partial unique indexes on `worship_schedule_constraints`, and `ENABLE ROW LEVEL SECURITY` on all 6 new tables without modifying prior migrations, regenerate Prisma Client, and deploy to Supabase.

**Acceptance criteria:**
- [x] All 6 tables have explicit `church_id` columns, FK/query indexes, unique constraints, and `ON DELETE RESTRICT`/`CASCADE`/`SET NULL` rules matching `spec/SPEC-worship-scheduling.md`.
- [x] Migration SQL adds `year`, `month`, `start_time`, `required_count`, and constraint type-payload `CHECK` constraints, creates `worship_constraints_unavail_unique`, `worship_constraints_max_unique`, and `worship_constraints_pair_unique`, and enables RLS on all 6 `public` tables with zero permissive policies for `anon` or `authenticated`.
- [x] `prisma:generate` and `prisma:migrate:deploy` succeed cleanly against Supabase without modifying prior migrations.

**Verification:**
- [x] Prisma client & migration succeed: `pnpm --filter @comuniva/api prisma:generate && pnpm --filter @comuniva/api prisma:migrate:deploy`
- [x] Build & checks succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/<timestamp>_add_worship_scheduling_module/migration.sql`

**Estimated scope:** Small (2 files)

---

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; `pnpm lint && pnpm typecheck` pass
- [x] `add_worship_scheduling_module` migration applied with RLS on all 6 tables in Supabase

---

## Phase 2: Pure Domain Logic (Recurrence & Deterministic Solver)

### Task 3: Implement pure monthly weekly-recurrence expander and unit tests
**Description:** Create `apps/api/src/modules/worship-scheduling/worship-scheduling.recurrence.ts` exporting pure functions to expand weekly recurrence rules (`weekday` `0..6`, `startTime`, `title`, `notes?`) into chronologically ordered `'YYYY-MM-DD'` service definitions within a given `(year, month)` and filter out exact `(serviceDate, startTime, title)` duplicates, along with Jest unit tests in `worship-scheduling.recurrence.spec.ts`.

**Acceptance criteria:**
- [x] Expands weekly rules accurately across 28/29/30/31-day months (including leap years) and multiple services on the same day.
- [x] Deduplicates identical `(serviceDate, startTime, title)` entries deterministically and sorts by `(serviceDate ASC, startTime ASC, title ASC)`.
- [x] Unit tests cover edge months (Feb leap/non-leap, 5-Sunday months) with zero database dependency.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-scheduling.recurrence"`
- [x] Typecheck succeeds: `pnpm --filter @comuniva/api typecheck`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/api/src/modules/worship-scheduling/worship-scheduling.recurrence.ts`
- `apps/api/src/modules/worship-scheduling/worship-scheduling.recurrence.spec.ts`

**Estimated scope:** Small (2 files)

---

### Task 4: Implement pure deterministic solver (`worship-scheduling.solver.ts`) and unit tests
**Description:** Implement `apps/api/src/modules/worship-scheduling/worship-scheduling.solver.ts` containing `computeEffectiveVocalQuotas`, `evaluateScheduleDiagnostics`, and `solveWorshipSchedule` in pure deterministic TypeScript (no DB, no `Date.now()`, no `Math.random()`) producing up to 3 canonically deduplicated options (`A` Balanced with zero consecutive-service penalty, `B` PRIMARY-first, `C` Rotation/Alternative) with Minister→Vocal gender deduction, distinct-service counting for `MAX_SERVICES_PER_MONTH`, `SYMMETRIC`/`DEPENDENCY` pair constraints, simultaneous combinations, and explainable diagnostics/suggestions, plus a thorough Jest suite in `worship-scheduling.solver.spec.ts`.

**Acceptance criteria:**
- [x] `computeEffectiveVocalQuotas` deducts 1 `VOCAL(MALE/FEMALE/ANY)` slot per assigned `MINISTER` matching `Person.gender` and prevents double-assigning a `MINISTER` to `VOCAL` on the same service.
- [x] Solver strictly enforces `HARD` constraints (`UNAVAILABLE_SERVICE`, `MAX_SERVICES_PER_MONTH` counting distinct services, `PAIR_WITH_MEMBER` `SYMMETRIC` & `DEPENDENCY`, skills, and canonical `allowedCombinations`), Option `A` explicitly does NOT penalize consecutive services, Option `B` prioritizes `PRIMARY`, Option `C` diversifies from `A`/`B`, and duplicate solutions are deduplicated.
- [x] `evaluateScheduleDiagnostics` reports `unfilledSlots` with objective reasons, `hardViolations`, `softViolations`, `warnings` (including `VOCALIST_MISSING_GENDER`, `UNALLOWED_COMBINATION`, `MISSING_SKILL`, `REDUNDANT_MINISTER_VOCAL`, `VOCAL_QUOTA_EXCEEDED`), `suggestions`, and `memberWorkloads`; unit tests cover 20+ scenarios and bit-for-bit determinism.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-scheduling.solver"`
- [x] Typecheck & lint succeed: `pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/api/src/modules/worship-scheduling/worship-scheduling.solver.ts`
- `apps/api/src/modules/worship-scheduling/worship-scheduling.solver.spec.ts`

**Estimated scope:** Small (2 files)

---

### Checkpoint: Pure Domain Logic (After Tasks 3–4)
- [x] Recurrence and deterministic solver test suites pass cleanly; `pnpm lint && pnpm typecheck` pass.

---

## Phase 3: Backend API (`apps/api`)

### Task 5: Implement `WorshipSchedulingService` (Part 1: default slots, schedules, services & repertoire facade)
**Description:** Create `apps/api/src/modules/worship-scheduling/worship-scheduling.service.ts` implementing authorization via `WorshipTeamService.resolveActorAccess`, church default slots (`getDefaultSlots`, `replaceDefaultSlots`), monthly schedules CRUD (`listSchedules`, `createSchedule` with optional recurrence batch + `DEFAULT`/`PREVIOUS_SCHEDULE`/`NONE` slot seeding, `getScheduleDetail`, `updateSchedule`, `deleteSchedule` returning `409` if `PUBLISHED`), services CRUD + batch recurrence + `applyDefaultSlots`, and the exported facade methods for `worship-repertoire` (`findServiceForRepertoire`, `listServicesForRepertoire`, `isMemberAssignedAsMinister`), with Jest unit tests in `worship-scheduling.service.spec.ts`.

**Acceptance criteria:**
- [x] All queries and mutations filter explicitly by `churchId`, validate `serviceDate` belongs to `(year, month)`, force `vocalGender = ANY` for non-`VOCAL` functions, and execute multi-write operations inside `prisma.$transaction`.
- [x] `getScheduleDetail` hides draft `assignments` and `diagnostics` for non-managers when `status === COLLECTING` and returns only the actor's constraints (`myConstraints`).
- [x] `findServiceForRepertoire`, `listServicesForRepertoire`, and `isMemberAssignedAsMinister` return accurate church-scoped `RepertoireServiceContext` data and minister eligibility.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-scheduling.service"`
- [x] Typecheck succeeds: `pnpm --filter @comuniva/api typecheck`

**Dependencies:** Task 2, Task 3, Task 4

**Files likely touched:**
- `apps/api/src/modules/worship-scheduling/worship-scheduling.service.ts`
- `apps/api/src/modules/worship-scheduling/worship-scheduling.service.spec.ts`

**Estimated scope:** Small (2 files)

---

### Task 6: Complete `WorshipSchedulingService` (Part 2: constraints, solver invocation & free editing)
**Description:** Extend `WorshipSchedulingService` with constraints CRUD (`listConstraints`, `createConstraint`, `updateConstraint`, `deleteConstraint` supporting both self-service for active team members and leader-on-behalf-of-member creation/editing with `403` for third-party non-managers and `409` on duplicate constraints), solver generation (`generateOptions` calling `solveWorshipSchedule` without mutating DB), and free assignment editing (`replaceAssignments`, `addServiceAssignment`, `removeServiceAssignment` returning updated `diagnostics` with non-blocking alerts), expanding `worship-scheduling.service.spec.ts` to reach ≥ 80% coverage across the module.

**Acceptance criteria:**
- [x] Members can list/create/update/delete only their own constraints (`403` for other members); managers can manage constraints for any active team member in the church (`404` for inactive/foreign member or service).
- [x] `generateOptions` returns 1–3 deduplicated solver options without persisting changes; `replaceAssignments` and single-assignment add/remove allow free manual edits without blocking conflicts and always return recalculated `evaluateScheduleDiagnostics`.
- [x] Coverage on `worship-scheduling` service/solver/recurrence meets or exceeds 80%.

**Verification:**
- [x] Tests & coverage pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-scheduling" && pnpm --filter @comuniva/api test:cov`
- [x] Typecheck & lint succeed: `pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint`

**Dependencies:** Task 5

**Files likely touched:**
- `apps/api/src/modules/worship-scheduling/worship-scheduling.service.ts`
- `apps/api/src/modules/worship-scheduling/worship-scheduling.service.spec.ts`

**Estimated scope:** Small (2 files)

---

### Task 7: Implement `WorshipSchedulingController`, `WorshipSchedulingModule`, and `AppModule` wiring
**Description:** Create `apps/api/src/modules/worship-scheduling/worship-scheduling.controller.ts` exposing all 20 REST endpoints under `/api/v1/worship-scheduling` (omitting `@Roles(...)` so `WorshipTeamRole.LEADER` with global `ChurchRole.MEMBER` is authorized via `WorshipTeamService.resolveActorAccess`, using `ZodValidationPipe` on `@Body`, `@Query`, and UUID `@Param`s, plus Swagger decorators and proper HTTP status codes), create `worship-scheduling.module.ts` importing `WorshipTeamModule` and exporting `WorshipSchedulingService`, register it in `apps/api/src/app.module.ts`, and add `worship-scheduling.controller.spec.ts`.

**Acceptance criteria:**
- [x] All 20 REST routes specified in `spec/SPEC-worship-scheduling.md` are registered with correct HTTP methods, `@HttpCode(HttpStatus.OK)` on action POSTs (`apply-default-slots`, `generate`), `ZodValidationPipe`, and Swagger metadata.
- [x] `WorshipSchedulingModule` imports `WorshipTeamModule`, exports `WorshipSchedulingService`, and is registered in `AppModule`.
- [x] `worship-scheduling.controller.spec.ts` verifies delegation and parameter passing for every endpoint.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-scheduling"`
- [x] Build & checks succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 6

**Files likely touched:**
- `apps/api/src/modules/worship-scheduling/worship-scheduling.controller.ts`
- `apps/api/src/modules/worship-scheduling/worship-scheduling.controller.spec.ts`
- `apps/api/src/modules/worship-scheduling/worship-scheduling.module.ts`
- `apps/api/src/app.module.ts`

**Estimated scope:** Medium (4 files)

---

### Task 8: Write Supertest E2E test suite (`apps/api/test/worship-scheduling.e2e-spec.ts`)
**Description:** Create `apps/api/test/worship-scheduling.e2e-spec.ts` booting `AppModule` with a deterministic `InMemoryPrismaService` (supporting `@db.Date` mapping, `$transaction` callbacks, and constraint uniqueness/P2002) + stub `AuthTokenVerifier` to verify OpenAPI routes, hybrid RBAC, `COLLECTING` vs `PUBLISHED` draft privacy, leader constraints on behalf of members, solver A/B/C generation, free manual assignment edits with non-blocking alerts, and multi-church (`churchA` vs `churchB`) isolation.

**Acceptance criteria:**
- [x] Verifies `WorshipTeamRole.LEADER` (with global `ChurchRole.MEMBER`) manages schedules/slots/constraints/solver/assignments while non-team accounts get `403` and common active members can only manage their own constraints (`403` on others' constraints or admin routes).
- [x] Verifies `COLLECTING` hides draft assignments/diagnostics from non-managers, `PUBLISHED` reveals them, `DELETE` on `PUBLISHED` returns `409`, and manual edits violating `HARD`/`SOFT`/vocal quotas succeed with alerts in `diagnostics`.
- [x] Verifies strict `churchA` vs `churchB` isolation returning `404` without data leakage.

**Verification:**
- [x] E2E tests pass: `pnpm --filter @comuniva/api test:e2e`
- [x] Full API tests & coverage pass: `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:cov`

**Dependencies:** Task 7

**Files likely touched:**
- `apps/api/test/worship-scheduling.e2e-spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint: Backend API (After Tasks 5–8)
- [x] `pnpm --filter @comuniva/api test`, `test:cov` (≥ 80% on `worship-scheduling`), and `test:e2e` pass
- [x] `pnpm build && pnpm lint && pnpm typecheck` pass

---

## Phase 4: Mobile-First Web UI (`apps/web`)

### Task 9: Add `worship-scheduling` API client, hooks, `pt-BR` helpers, and `AppShell`/`HomePage` entry points
**Description:** Create `worship-scheduling-helpers.ts` (`pt-BR` labels for status, constraint types, severities, pair modes, weekdays, month names, diagnostics summaries, and date/time formatting), `worship-scheduling-api.ts` (typed calls with Zod parsing for all scheduling endpoints), and `worship-scheduling-hooks.ts` (TanStack Query queries & mutations with clean cache invalidation); add **Escalas** (`/worship/schedules`) navigation link to `AppShell` and **Escalas de Louvor** card to `HomePage` (updating footer text to reference only remaining `repertório musical` without adding mount-time network calls on `/`).

**Acceptance criteria:**
- [x] `worship-scheduling-api.ts` and `worship-scheduling-hooks.ts` cover all endpoints using `@comuniva/shared` schemas and invalidate schedule/constraints/default-slots queries cleanly on mutations.
- [x] `AppShell` displays **Escalas** (`/worship/schedules`) and `HomePage` displays the **Escalas de Louvor** card in `pt-BR`.
- [x] Existing `apps/web` tests (including `auth-flow.spec.tsx`) continue passing unchanged.

**Verification:**
- [x] Tests & checks pass: `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/web/src/features/worship-scheduling/worship-scheduling-helpers.ts`
- `apps/web/src/features/worship-scheduling/worship-scheduling-api.ts`
- `apps/web/src/features/worship-scheduling/worship-scheduling-hooks.ts`
- `apps/web/src/components/layout/app-shell.tsx`
- `apps/web/src/features/home/home-page.tsx`

**Estimated scope:** Medium (5 files)

---

### Task 10: Implement scheduling modal sheets (`ScheduleCreate`, `ServiceEditor`, `DefaultSlots`, `Constraint`)
**Description:** Build mobile-first accessible modal sheets in `pt-BR` for creating/editing a monthly schedule (`schedule-create-sheet.tsx`: year, month, optional visual deadline, notes, optional weekly recurrence presets, slot source `DEFAULT`/`PREVIOUS_SCHEDULE`/`NONE`), managing single or batch-recurrence services and per-service slots (`service-editor-sheet.tsx`, clarifying Minister→Vocal M/F quota deduction), configuring church default slots (`default-slots-sheet.tsx`), and creating/editing constraints (`constraint-sheet.tsx`: member selector when manager, type, `Obrigatória`/`Preferência` severity, `Sempre juntos`/`Só vou se X for` pair mode, and optional reason).

**Acceptance criteria:**
- [x] All 4 sheets validate with `@comuniva/shared` schemas, surface `409`/`422` API messages in `pt-BR`, and support `Escape` close, backdrop close, and 390px mobile scrolling.
- [x] `service-editor-sheet.tsx` and `default-slots-sheet.tsx` expose `MALE`/`FEMALE`/`ANY` inputs only for `VOCAL` category functions (forcing `ANY` otherwise) and explain that `MINISTER` deducts 1 vocal slot of their gender.
- [x] `constraint-sheet.tsx` enforces type-specific fields and disables self-pairing cleanly.

**Verification:**
- [x] Build & checks succeed: `pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 9

**Files likely touched:**
- `apps/web/src/features/worship-scheduling/schedule-create-sheet.tsx`
- `apps/web/src/features/worship-scheduling/service-editor-sheet.tsx`
- `apps/web/src/features/worship-scheduling/default-slots-sheet.tsx`
- `apps/web/src/features/worship-scheduling/constraint-sheet.tsx`

**Estimated scope:** Medium (4 files)

---

### Task 11: Implement solver panel, free assignments editor, `WorshipSchedulingPage`, and `App.tsx` route
**Description:** Build `solver-options-panel.tsx` (comparing Options A/B/C with score metrics, conflicts, suggestions, and **Usar esta opção** action), `schedule-assignments-editor.tsx` (free per-service assignment editor with member/function add & remove, real-time non-blocking diagnostic alerts, and 1-click **Copiar culto p/ WhatsApp**), `worship-scheduling-page.tsx` (`/worship/schedules`: non-member state, visual deadline banner, member self-constraint + `COLLECTING`/`PUBLISHED` view + month/service WhatsApp copy, and manager 3-tab workflow with publish/unpublish toggle), and register `/worship/schedules` under `ProtectedRoute` in `App.tsx`.

**Acceptance criteria:**
- [x] Non-member sees friendly message with shortcuts and fires zero admin/schedule queries; active member manages own constraints, sees `COLLECTING` placeholder until published, and views/copies `PUBLISHED` schedule.
- [x] Manager switches cleanly across **Cultos e Vagas**, **Restrições da Equipe**, and **Montar Escala**, runs A/B/C solver, applies an option, edits assignments freely while seeing non-blocking conflict banners, publishes/unpublishes, and copies month or single service (with `notes`) for WhatsApp.
- [x] Route `/worship/schedules` is registered in `App.tsx` under `ProtectedRoute`.

**Verification:**
- [x] Build & checks succeed: `pnpm --filter @comuniva/web build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 10

**Files likely touched:**
- `apps/web/src/features/worship-scheduling/solver-options-panel.tsx`
- `apps/web/src/features/worship-scheduling/schedule-assignments-editor.tsx`
- `apps/web/src/features/worship-scheduling/worship-scheduling-page.tsx`
- `apps/web/src/App.tsx`

**Estimated scope:** Medium (4 files)

---

### Task 12: Write RTL tests (`worship-scheduling-page.spec.tsx`) and run full monorepo verification
**Description:** Write comprehensive Vitest + React Testing Library tests in `apps/web/src/features/worship-scheduling/worship-scheduling-page.spec.tsx` covering non-member, active member (`COLLECTING` vs `PUBLISHED`, visual deadline, creating/removing constraints with severity & pair mode, WhatsApp copy), and manager full flow (creating month with batch recurrence, adjusting default/service slots, creating constraint on behalf of member, generating A/B/C options, applying Option A, free manual edit showing non-blocking diagnostic alert, publishing, and copying formatted WhatsApp output with notes); format all touched files with Prettier, run full monorepo verification, and check off verified criteria across `spec/SPEC-worship-scheduling.md`, `tasks/plan.md`, and `tasks/todo.md`.

**Acceptance criteria:**
- [x] `worship-scheduling-page.spec.tsx` verifies non-member, member, and manager workflows with zero skipped tests.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`, and `prettier --check` on touched files exit `0`.
- [x] All Success Criteria in `spec/SPEC-worship-scheduling.md` are verified and checked off.

**Verification:**
- [x] Full suite passes: `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e`

**Dependencies:** Task 8, Task 11

**Files likely touched:**
- `apps/web/src/features/worship-scheduling/worship-scheduling-page.spec.tsx`
- `spec/SPEC-worship-scheduling.md`
- `tasks/plan.md`
- `tasks/todo.md`

**Estimated scope:** Small (4 files)

---

### Checkpoint: Complete (After Tasks 9–12)
- [x] `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e` exit `0`
- [x] Live Supabase migration verified with RLS enabled on all 6 `worship_*` tables
- [x] All Success Criteria in `spec/SPEC-worship-scheduling.md` checked off; ready for review, commit, and moving to `worship-repertoire`
