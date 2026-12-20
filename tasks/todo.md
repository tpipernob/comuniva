# Task List: People Family, Birth Date & Affiliation (`people-family`) — V2

Source plan: [tasks/plan.md](./plan.md) · Source spec: [spec/SPEC-people-family.md](../spec/SPEC-people-family.md)

---

## Phase 1: Shared Contracts & Database Foundation

### Task 1: Add `@comuniva/shared` `people-family` contracts, pure helpers, and tests
**Description:** Extend `packages/shared/src/people.ts` with `PersonAffiliation`, `GuardianRelationship`, local calendar date check + `BirthDateSchema`, pure helpers (`calculateAgeInYears`, `isBirthDateNotInFuture`, `normalizePersonNameForMatch`, `isLikelySamePersonName`), backward-compatible `birthDate` & `affiliation` fields on existing DTO/input/query schemas, new family/guardian DTO and input schemas (`GuardianLinkPersonSummaryDto`, `PersonGuardianDto`, `PersonGuardiansResponseDto`, `PersonGuardianSummary`, `MyDependentGuardianDto`, `MyDependentDto`, `MyDependentsResponseDto`, `CreateMyDependentSchema`, `UpdateMyDependentSchema`, `CreatePersonGuardianSchema`, `UpdatePersonGuardianSchema`, `UpdatePersonBasicInput`), and Vitest tests in `packages/shared/src/people.spec.ts`.

**Acceptance criteria:**
- [x] All enums, schemas, DTOs, and pure helpers from `spec/SPEC-people-family.md` exported from `@comuniva/shared`.
- [x] No import from `worship-scheduling.ts` inside `people.ts` (unidirectional boundary preserved).
- [x] `notes` stripped from `MyPersonProfileDtoSchema`, `PersonSummarySchema`, `MyDependentDtoSchema`, `MyDependentGuardianDtoSchema`, and `PersonGuardianSummarySchema`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/shared test`
- [x] Build succeeds: `pnpm --filter @comuniva/shared build`

**Files likely touched:**
- `packages/shared/src/people.ts`
- `packages/shared/src/people.spec.ts`

---

### Task 2: Add Prisma `people-family` schema updates and additive RLS migration
**Description:** Add `PersonAffiliation` and `GuardianRelationship` enums, `birthDate` and `affiliation` (`@default(CHURCH)`) columns + indexes on `Person`, `PersonGuardian` model with unique/FK indexes, and inverse relation on `Church` in `apps/api/prisma/schema.prisma`. Create additive migration `apps/api/prisma/migrations/20261220154000_add_people_family_delta/migration.sql` with `CHECK` constraints (no `CURRENT_DATE`) and `ENABLE ROW LEVEL SECURITY` on `public.person_guardians` without permissive policies.

**Acceptance criteria:**
- [x] Zero edits to existing migrations.
- [x] `CHECK ("birth_date" IS NULL OR "birth_date" >= DATE '1900-01-01')` and `CHECK ("dependent_person_id" <> "guardian_person_id")` present.
- [x] `ALTER TABLE "public"."person_guardians" ENABLE ROW LEVEL SECURITY;` present without permissive policies.

**Verification:**
- [x] `pnpm --filter @comuniva/api prisma:generate`
- [x] `pnpm --filter @comuniva/api prisma:migrate:deploy`

**Files likely touched:**
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261220154000_add_people_family_delta/migration.sql`

---

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass
- [x] Prisma client generated and `add_people_family_delta` migration deployed on Supabase

---

## Phase 2: Backend API (`apps/api`)

### Task 3: Update `PeopleService` with `birthDate`, `affiliation`, `/me/dependents`, `/:id/guardians`, and facade methods
**Description:** Update `list`, `create`, `update`, `createMyProfile`, `updateMyProfile`, and mappers in `apps/api/src/modules/people/people.service.ts`. Add church-timezone future-date guard, `/me/dependents` (`listMyDependents`, `createMyDependent` with privacy-safe duplicate detection, `updateMyDependent`), leadership guardian management (`listPersonGuardians`, `linkGuardian`, `updateGuardianLink`, `unlinkGuardian`), optional `affiliation` parameter on `listActiveSummariesInChurch`, and 6 new facade methods (`createPersonForModule`, `updatePersonBasicForModule`, `listGuardiansForDependentsInChurch`, `listDependentsForGuardianInChurch`, `linkGuardianInChurch`, `unlinkGuardianInChurch`).

**Acceptance criteria:**
- [x] Omitting `?affiliation` on `list` returns all affiliations.
- [x] `POSSIBLE_DUPLICATE_DEPENDENT` leaks zero PII/IDs; `ALREADY_LINKED_DEPENDENT` rejects even when `confirmNotDuplicate === true`.
- [x] Self-link returns `422`, duplicate link returns `409`, cross-church returns `404`.
- [x] `notes` never exposed in `/me*`, `PersonSummary`, or `PersonGuardianSummary`.

**Files likely touched:**
- `apps/api/src/modules/people/people.service.ts`

---

### Task 4: Update `PeopleController` with 7 new routes
**Description:** Declare `GET me/dependents`, `POST me/dependents`, and `PATCH me/dependents/:dependentId` before `:id`, plus leadership routes `GET :id/guardians`, `POST :id/guardians`, `PATCH :id/guardians/:linkId`, and `DELETE :id/guardians/:linkId` with `@Roles(ChurchRole.ADMIN, ChurchRole.LEADER)`, `ZodValidationPipe`, and Swagger decorators.

**Acceptance criteria:**
- [x] Static `/me/dependents*` routes declared before `:id`.
- [x] `/me/dependents*` open to all authenticated roles; `/:id/guardians*` restricted to `ADMIN` and `LEADER`.

**Files likely touched:**
- `apps/api/src/modules/people/people.controller.ts`

---

### Task 5: Update V1 fixtures, expand unit tests (≥ 80% coverage), and add `people-family.e2e-spec.ts`
**Description:** Update existing `PersonSummary` / `StoredPerson` fixtures in V1 specs/E2Es with `birthDate: null` and `affiliation: CHURCH`. Expand `people.controller.spec.ts` and `people.service.spec.ts`. Create `apps/api/test/people-family.e2e-spec.ts` covering father-registers → mother duplicate alert (no leak) → leader links mother → mother views/edits with `coGuardians`, homonym confirmation, future date rejection, `VISITOR` filter & promotion, leadership guardian CRUD/RBAC, and multi-church isolation.

**Verification:**
- [x] `pnpm --filter @comuniva/api test`
- [x] `pnpm --filter @comuniva/api test:cov` (≥ 80% in `people`)
- [x] `pnpm --filter @comuniva/api test:e2e`

**Files likely touched:**
- `apps/api/src/modules/worship-team/worship-team.service.spec.ts`
- `apps/api/test/people.e2e-spec.ts`
- `apps/api/test/worship-team.e2e-spec.ts`
- `apps/api/test/worship-scheduling.e2e-spec.ts`
- `apps/api/test/worship-repertoire.e2e-spec.ts`
- `apps/api/src/modules/people/people.controller.spec.ts`
- `apps/api/src/modules/people/people.service.spec.ts`
- `apps/api/test/people-family.e2e-spec.ts`

---

### Checkpoint: Backend API (After Tasks 3–5)
- [x] Backend unit tests (≥ 80% on `people`) and all E2E suites pass

---

## Phase 3: Mobile-First Web UI (`apps/web`) & Full Verification

### Task 6: Update `people-helpers.ts`, `people-api.ts`, and `people-hooks.ts`
**Description:** Add pt-BR labels and date/age/error-reason helpers in `people-helpers.ts`, add `affiliation` query support and dependent/guardian API functions in `people-api.ts`, and add TanStack Query keys/hooks in `people-hooks.ts`.

**Files likely touched:**
- `apps/web/src/features/people/people-helpers.ts`
- `apps/web/src/features/people/people-api.ts`
- `apps/web/src/features/people/people-hooks.ts`

---

### Task 7: Update `person-form-sheet.tsx` and create `person-guardians-sheet.tsx` and `dependent-form-sheet.tsx`
**Description:** Add `birthDate` and `affiliation` inputs to `person-form-sheet.tsx`. Create `person-guardians-sheet.tsx` for leadership guardian/dependent linking, inline editing, and unlinking. Create `dependent-form-sheet.tsx` for parents with `409 POSSIBLE_DUPLICATE_DEPENDENT` warning alert and explicit `confirmNotDuplicate: true` retry.

**Files likely touched:**
- `apps/web/src/features/people/person-form-sheet.tsx`
- `apps/web/src/features/people/person-guardians-sheet.tsx`
- `apps/web/src/features/people/dependent-form-sheet.tsx`

---

### Task 8: Update `people-page.tsx` and `my-profile-page.tsx`
**Description:** Add **Vínculo** filter defaulting to `Da igreja` (`CHURCH`), `Visitante` badge, age display, and **Família** button on `/people`. Add optional **Data de nascimento** field and **Meus Filhos e Dependentes** section (with `coGuardians` display, add/edit actions, query enabled only for active linked profile) on `/profile`.

**Files likely touched:**
- `apps/web/src/features/people/people-page.tsx`
- `apps/web/src/features/people/my-profile-page.tsx`

---

### Task 9: Update/expand frontend RTL tests and run full monorepo verification
**Description:** Update existing fixtures and assertions in `people-page.spec.tsx` and `my-profile-page.spec.tsx`, add tests covering all new `people-family` UI flows, and run the complete verification suite.

**Verification:**
- [x] `pnpm build`
- [x] `pnpm lint`
- [x] `pnpm typecheck`
- [x] `prettier --check` on touched files (repo-wide `pnpm format:check` has pre-existing formatting warnings in untouched `.agents/`, `spec/`, and V1 files)
- [x] `pnpm test`
- [x] `pnpm --filter @comuniva/api test:cov`
- [x] `pnpm --filter @comuniva/api test:e2e`

**Files likely touched:**
- `apps/web/src/features/people/people-page.spec.tsx`
- `apps/web/src/features/people/my-profile-page.spec.tsx`

---

### Checkpoint: Complete (After Tasks 6–9)
- [x] All Success Criteria in `spec/SPEC-people-family.md` verified with exit code `0` and zero skipped tests
