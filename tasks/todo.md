# Task List: Kids Ministry Check-in, Rooms & Parent Alerts (`kids-checkin`) — V2

Source plan: [tasks/plan.md](./plan.md) · Source spec: [spec/SPEC-kids-checkin.md](../spec/SPEC-kids-checkin.md)

---

## Phase 1: Shared Contracts & Database Foundation

### Task 1: Add `@comuniva/shared` `kids-checkin` contracts, pure helpers, and tests
- [x] Create `packages/shared/src/kids-checkin.ts` with 6 enums, constants, pure helpers (`formatPickupCode`, `slugifyKidsRoomName`, `suggestKidsRoomForAge`, `extractChildFirstName`, `formatKidsAlertDisplayMessage`, `formatCheckinReceiptForWhatsApp`, `buildWhatsAppShareUrl`), Zod schemas, and DTOs.
- [x] Re-export `./kids-checkin` from `packages/shared/src/index.ts`.
- [x] Create `packages/shared/src/kids-checkin.spec.ts` and verify `pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared build`.

### Task 2: Add Prisma `kids-checkin` schema and additive RLS migration
- [x] Add 6 enums and 7 models + inverse relations (`Church`, `User`, `Person`) in `apps/api/prisma/schema.prisma`.
- [x] Create additive migration `apps/api/prisma/migrations/20261220160000_add_kids_checkin_module/migration.sql` with `CHECK` constraints, partial unique index `kids_checkins_active_session_child_uidx`, and `ENABLE ROW LEVEL SECURITY` on all 7 tables.
- [x] Run `pnpm --filter @comuniva/api prisma:generate && pnpm --filter @comuniva/api prisma:migrate:deploy`.

### Checkpoint: Foundation (After Tasks 1–2)
- [x] Shared tests/build green and migration applied on Supabase

---

## Phase 2: Backend API (`apps/api`)

### Task 3: Implement `kids-checkin` NestJS module (27 REST routes + bridge facade)
- [x] Create `kids-checkin.presets.ts` (4 default rooms).
- [x] Create `kids-checkin.service.ts` consuming `PeopleService` facade exclusively, implementing hybrid RBAC, parent care, settings, team, rooms, children search, sessions, atomic check-in/quick-visitor check-in, room switch, checkout/cancel, alerts with 30s cooldown & `MEDIA` redaction, and bridge facade (`resolveActorAccess`, `listPendingAlertsForBridge`, `markAlertDisplayedByBridge`).
- [x] Create `kids-checkin.controller.ts` (27 routes, static before dynamic, `@Roles(ChurchRole.ADMIN)` only on `PATCH settings`) and `kids-checkin.module.ts`.
- [x] Register `KidsCheckinModule` in `apps/api/src/app.module.ts`.

### Task 4: Add backend unit tests (≥ 80% coverage) and E2E test suite
- [x] Create `kids-checkin.controller.spec.ts` and `kids-checkin.service.spec.ts` (≥ 80% coverage).
- [x] Create `apps/api/test/kids-checkin.e2e-spec.ts` covering complete Sunday flow + multi-church isolation.
- [x] Verify `pnpm --filter @comuniva/api test:cov` and `pnpm --filter @comuniva/api test:e2e`.

### Checkpoint: Backend API (After Tasks 3–4)
- [x] Backend unit tests (≥ 80%) and all 7 E2E suites pass

---

## Phase 3: Mobile-First Web UI (`apps/web`) & Verification

### Task 5: Add `kids` helpers, API client, hooks, routing, navigation, and `/profile` care integration
- [x] Create `kids-helpers.ts`, `kids-api.ts`, and `kids-hooks.ts` (5s polling when visible for alerts).
- [x] Register `/kids` and `/kids/alerts` in `apps/web/src/App.tsx`.
- [x] Add static **Infantil** link in `app-shell.tsx` and static card in `home-page.tsx`.
- [x] Integrate `ChildCareSheet` into `my-profile-page.tsx` (query enabled only when `canManageDependents && dependents.length > 0`).

### Task 6: Implement modal sheets
- [x] Create `child-care-sheet.tsx`, `kids-room-sheet.tsx`, `quick-checkin-sheet.tsx`, `checkout-sheet.tsx`, and `trigger-alert-sheet.tsx`.

### Task 7: Implement `KidsPage` (`/kids`) and `KidsAlertsPage` (`/kids/alerts`)
- [x] Create `kids-page.tsx` (tabs Culto & Salas, Histórico, Configuração; `MEDIA` redirect; non-team restricted state).
- [x] Create `kids-alerts-page.tsx` (Central de Avisos with polling, optional Web Audio API chime, copy, mark displayed/resolved/cancelled).

### Task 8: Add RTL tests, run full verification, and commit on `feat/v2-kids-holyrics`
- [x] Create `kids-page.spec.tsx` and `kids-alerts-page.spec.tsx`; update `app-shell.spec.tsx` and `my-profile-page.spec.tsx`.
- [x] Run Prettier on touched files, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `test:cov`, and `test:e2e`.
- [x] Commit `kids-checkin` on `feat/v2-kids-holyrics`.

### Checkpoint: Complete (After Tasks 5–8)
- [x] All Success Criteria in `spec/SPEC-kids-checkin.md` verified and committed on `feat/v2-kids-holyrics`
