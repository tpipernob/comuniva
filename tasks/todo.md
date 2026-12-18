# Task List: Worship Repertoire, Song Catalog & Minister Key Memory (`worship-repertoire`) — V1

Source plan: [tasks/plan.md](./plan.md) · Source spec: [spec/SPEC-worship-repertoire.md](../spec/SPEC-worship-repertoire.md)

---

## Phase 1: Shared Contracts & Database Foundation

### Task 1: Add `@comuniva/shared` contracts, musical key catalog, pure helpers, and tests
**Description:** Create `packages/shared/src/worship-repertoire.ts` and re-export it from `packages/shared/src/index.ts` containing `RECENT_REPETITION_WINDOW_DAYS = 30`, `MUSICAL_KEYS` (34 keys) + `MusicalKeySchema`, `WorshipKeySuggestionSource`, `WorshipSongRepetitionDirection`, pure helpers (`slugifyWorshipTagName`, `suggestKeyForSongAndMinister`, `formatRepertoireForWhatsApp`), Zod input/query/param schemas (`CreateWorshipSongTagSchema`, `UpdateWorshipSongTagSchema`, `CreateWorshipSongSchema` with `openingLine`, `UpdateWorshipSongSchema`, `ListWorshipSongsQuerySchema` with explicit `'true'`/`'false'` parsing, `ListRepertoireServicesQuerySchema`, `AddRepertoireItemSchema`, `UpdateRepertoireItemSchema`, `ReorderRepertoireItemsSchema` rejecting duplicate `itemIds`), DTO schemas, and Vitest unit tests in `worship-repertoire.spec.ts`.

**Acceptance criteria:**
- [x] Exports all enums, schemas, DTO types, and pure helpers defined in `spec/SPEC-worship-repertoire.md`.
- [x] `chordChartUrl` and `referenceUrl` accept only valid `http://` or `https://` URLs; `openingLine` trims and normalizes empty strings to `null` (max 240 chars); `ReorderRepertoireItemsSchema` rejects empty lists and duplicate IDs.
- [x] `suggestKeyForSongAndMinister` follows `MINISTER_MEMORY → SONG_DEFAULT → FREQUENT_KEY → NONE`; `formatRepertoireForWhatsApp` formats pt-BR output with header, ministers, service notes, song keys/links/notes, and never includes full `lyrics`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/shared test`
- [x] Build & checks succeed: `pnpm --filter @comuniva/shared build && pnpm lint && pnpm typecheck`

**Dependencies:** None

**Files likely touched:**
- `packages/shared/src/worship-repertoire.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/worship-repertoire.spec.ts`

**Estimated scope:** Medium (3 files)

---

### Task 2: Add Prisma `worship-repertoire` models, `CHECK` constraints, and RLS migration
**Description:** Add the 5 models (`WorshipSongTag`, `WorshipSong`, `WorshipSongTagAssignment`, `WorshipSongMinisterKey`, `WorshipServiceRepertoireItem`) plus inverse relations on `Church`, `User`, `WorshipTeamMember`, and `WorshipScheduleService` in `apps/api/prisma/schema.prisma`, create the SQL migration including `CHECK` constraints (valid keys, `http(s)` URLs, `position >= 1`), FK/query indexes, and `ENABLE ROW LEVEL SECURITY` on all 5 new tables without modifying prior migrations, generate Prisma Client, and deploy to Supabase.

**Acceptance criteria:**
- [x] All 5 tables carry explicit `church_id`, FK/query indexes, unique constraints, and `ON DELETE RESTRICT`/`CASCADE`/`SET NULL` matching `spec/SPEC-worship-repertoire.md`.
- [x] Migration SQL adds `CHECK` constraints and enables RLS on all 5 `public` tables with zero permissive policies for `anon` or `authenticated`.
- [x] `prisma:generate` and `prisma:migrate:deploy` succeed cleanly against Supabase without modifying prior migrations.

**Verification:**
- [x] Prisma client & migration succeed: `pnpm --filter @comuniva/api prisma:generate && pnpm --filter @comuniva/api prisma:migrate:deploy`
- [x] Build & checks succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261217195000_add_worship_repertoire_module/migration.sql`

**Estimated scope:** Small (2 files)

---

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; `pnpm lint && pnpm typecheck` pass
- [x] `add_worship_repertoire_module` migration applied with RLS on all 5 tables in Supabase

---

## Phase 2: Pure Domain Logic & Backend API (`apps/api`)

### Task 3: Implement pure 30-day repetition helpers, tag presets, and unit tests
**Description:** Create `apps/api/src/modules/worship-repertoire/worship-repertoire.presets.ts` (6 default thematic tags) and `worship-repertoire.helpers.ts` (`diffCalendarDays` using `Date.UTC`, `evaluateRecentSongRepetitions` within `RECENT_REPETITION_WINDOW_DAYS = 30` excluding target service and classifying `PAST`/`SAME_DAY`/`UPCOMING` sorted by proximity), with Jest unit tests in `worship-repertoire.helpers.spec.ts`.

**Acceptance criteria:**
- [x] Window check strictly includes `|daysDiff| <= 30`, excludes `31` days and excludes `targetServiceId`.
- [x] Correctly classifies `PAST`, `SAME_DAY`, and `UPCOMING` and sorts deterministically by `Math.abs(daysDiff) ASC, serviceDate ASC, startTime ASC, serviceId ASC`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-repertoire.helpers"`
- [x] Typecheck succeeds: `pnpm --filter @comuniva/api typecheck`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/api/src/modules/worship-repertoire/worship-repertoire.presets.ts`
- `apps/api/src/modules/worship-repertoire/worship-repertoire.helpers.ts`
- `apps/api/src/modules/worship-repertoire/worship-repertoire.helpers.spec.ts`

**Estimated scope:** Small (3 files)

---

### Task 4: Implement `WorshipRepertoireService` and Jest unit tests
**Description:** Create `apps/api/src/modules/worship-repertoire/worship-repertoire.service.ts` implementing hybrid RBAC via `WorshipTeamService.resolveActorAccess` and `WorshipSchedulingService` (`findServiceForRepertoire`, `listServicesForRepertoire`, `isMemberAssignedAsMinister`), tags CRUD + idempotent `seedDefaultTags`, songs CRUD (with `openingLine` search, `isActive` guard for ministers, transactional tag assignments), service repertoire list/detail (`COLLECTING` hidden for non-managers, 30-day non-blocking repetition computation), and repertoire item add/update/reorder/remove with automatic `upsert` of `WorshipSongMinisterKey` inside `prisma.$transaction`, plus comprehensive Jest unit tests in `worship-repertoire.service.spec.ts` achieving ≥ 80% module coverage.

**Acceptance criteria:**
- [x] Every query and write scopes explicitly by `churchId`; `MINISTER` can create/edit active songs and create tags, but receives `403` on `isActive` changes, editing inactive songs, `seed-defaults`, or tag update/delete.
- [x] `MINISTER` edits repertoire only for `PUBLISHED` services where assigned as `MINISTER`; non-managers never see `COLLECTING` services or draft occurrences in repetition alerts.
- [x] Adding/updating an item with `musicalKey` and `ministerTeamMemberId` (auto-resolved if 1 minister assigned) updates `worship_song_minister_keys`; deleting renumbers `position` `1..N`; coverage ≥ 80%.

**Verification:**
- [x] Tests & coverage pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-repertoire" && pnpm --filter @comuniva/api test:cov`
- [x] Typecheck & lint succeed: `pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint`

**Dependencies:** Task 2, Task 3

**Files likely touched:**
- `apps/api/src/modules/worship-repertoire/worship-repertoire.service.ts`
- `apps/api/src/modules/worship-repertoire/worship-repertoire.service.spec.ts`

**Estimated scope:** Small (2 files)

---

### Task 5: Implement `WorshipRepertoireController`, `WorshipRepertoireModule`, and `AppModule` wiring
**Description:** Create `apps/api/src/modules/worship-repertoire/worship-repertoire.controller.ts` exposing all 15 REST routes under `/api/v1/worship-repertoire` (omitting `@Roles(...)`, declaring static routes `/tags/seed-defaults` and `/items/reorder` before `:id`/`:itemId`, validating via `ZodValidationPipe`, and adding Swagger decorators), create `worship-repertoire.module.ts` importing `WorshipTeamModule` and `WorshipSchedulingModule`, register it in `apps/api/src/app.module.ts`, and add `worship-repertoire.controller.spec.ts`.

**Acceptance criteria:**
- [x] All 15 routes from `spec/SPEC-worship-repertoire.md` are registered with proper HTTP verbs, `@HttpCode(HttpStatus.OK)` on `tags/seed-defaults`, and Zod validation on body/query/params.
- [x] `worship-repertoire.controller.spec.ts` verifies delegation for every route.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="worship-repertoire"`
- [x] Build & checks succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 4

**Files likely touched:**
- `apps/api/src/modules/worship-repertoire/worship-repertoire.controller.ts`
- `apps/api/src/modules/worship-repertoire/worship-repertoire.controller.spec.ts`
- `apps/api/src/modules/worship-repertoire/worship-repertoire.module.ts`
- `apps/api/src/app.module.ts`

**Estimated scope:** Medium (4 files)

---

### Task 6: Write Supertest E2E test suite (`apps/api/test/worship-repertoire.e2e-spec.ts`)
**Description:** Create `apps/api/test/worship-repertoire.e2e-spec.ts` booting `AppModule` with a deterministic `InMemoryPrismaService` + stub `AuthTokenVerifier` to verify full RBAC (leader vs assigned minister vs unassigned minister vs member vs non-team), `openingLine` search, `COLLECTING` vs `PUBLISHED` visibility, automatic key memory per minister, non-blocking 30-day repetition alert, reorder/delete renumbering, and `churchA` vs `churchB` isolation (`404`).

**Acceptance criteria:**
- [x] All RBAC boundaries, key memory upserts per minister, 30-day repetition alerts, `COLLECTING` privacy, and multi-church `404` isolation pass end-to-end.

**Verification:**
- [x] E2E tests pass: `pnpm --filter @comuniva/api test:e2e`
- [x] Full API tests & coverage pass: `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:cov`

**Dependencies:** Task 5

**Files likely touched:**
- `apps/api/test/worship-repertoire.e2e-spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint: Backend API (After Tasks 3–6)
- [x] `pnpm --filter @comuniva/api test`, `test:cov` (≥ 80% on `worship-repertoire`), and `test:e2e` pass
- [x] `pnpm build && pnpm lint && pnpm typecheck` pass

---

## Phase 3: Mobile-First Web UI (`apps/web`) & Full Verification

### Task 7: Add `worship-repertoire` API client, hooks, `pt-BR` helpers, and `AppShell`/`HomePage` entry points
**Description:** Create `worship-repertoire-helpers.ts` (`pt-BR` labels for key suggestion sources, 30-day repetition alert badges, month/service formatting), `worship-repertoire-api.ts` (typed calls with Zod parsing for all 15 endpoints), and `worship-repertoire-hooks.ts` (TanStack Query queries & mutations with clean invalidation); add **Repertório** (`/worship/repertoire`) link to `AppShell` and **Repertório de Louvor** card to `HomePage` (without adding mount-time network calls on `/`).

**Acceptance criteria:**
- [x] API client and hooks cover all 15 endpoints with `@comuniva/shared` schemas and invalidate tags, songs, services list, and service detail cleanly.
- [x] `AppShell` and `HomePage` expose `/worship/repertoire` in `pt-BR` and existing tests (`auth-flow.spec.tsx`, etc.) pass unchanged.

**Verification:**
- [x] Tests & checks pass: `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 1

**Files likely touched:**
- `apps/web/src/features/worship-repertoire/worship-repertoire-helpers.ts`
- `apps/web/src/features/worship-repertoire/worship-repertoire-api.ts`
- `apps/web/src/features/worship-repertoire/worship-repertoire-hooks.ts`
- `apps/web/src/components/layout/app-shell.tsx`
- `apps/web/src/features/home/home-page.tsx`

**Estimated scope:** Medium (5 files)

---

### Task 8: Implement repertoire modal sheets (`SongEditor`, `SongLyrics`, `TagsManager`, `RepertoireItem`)
**Description:** Build mobile-first accessible modal sheets in `pt-BR` (`Escape`/backdrop close, 390px+): `song-editor-sheet.tsx` (título, artista, **primeira frase**, tom padrão, multi-select tons frequentes, links cifra/referência, tags + criação rápida inline, letra, observações), `song-lyrics-sheet.tsx` (leitura limpa da letra + links externos seguros + tons memorizados), `tags-manager-sheet.tsx` (presets, criar, renomear, excluir tags), and `repertoire-item-sheet.tsx` (busca por título/artista/**primeira frase** + filtro por tag + badge de repetição 30 dias + seleção de ministro + pré-preenchimento automático via `suggestKeyForSongAndMinister` + observação).

**Acceptance criteria:**
- [x] All 4 sheets validate with `@comuniva/shared` schemas, surface `409`/`422`/`403` errors in `pt-BR`, and render external links safely (`target="_blank" rel="noopener noreferrer"`).
- [x] `repertoire-item-sheet.tsx` highlights 30-day repetition warnings without blocking selection and pre-fills suggested key with clear source badge.

**Verification:**
- [x] Build & checks succeed: `pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 7

**Files likely touched:**
- `apps/web/src/features/worship-repertoire/song-editor-sheet.tsx`
- `apps/web/src/features/worship-repertoire/song-lyrics-sheet.tsx`
- `apps/web/src/features/worship-repertoire/tags-manager-sheet.tsx`
- `apps/web/src/features/worship-repertoire/repertoire-item-sheet.tsx`

**Estimated scope:** Medium (4 files)

---

### Task 9: Implement `WorshipRepertoirePage` (`/worship/repertoire`) and register route in `App.tsx`
**Description:** Build `worship-repertoire-page.tsx` with non-team empty state, 2 tabs (**Repertório dos Cultos** & **Catálogo de Músicas**), month selector, service list, ordered setlist with up/down reorder buttons, edit/remove, **Ver letra**, external links, non-blocking 30-day repetition alerts, 1-click **Copiar p/ WhatsApp** (`formatRepertoireForWhatsApp`), and catalog search/filters (title, artist, **primeira frase**, tag, key, active/archived for managers), plus `<Route path="/worship/repertoire">` under `ProtectedRoute` in `App.tsx`.

**Acceptance criteria:**
- [x] Non-member sees friendly message without firing repertoire queries; member sees read-only `PUBLISHED` repertoires & active catalog; assigned minister edits own services & creates/edits songs (no archive/tag admin); leader has full controls.
- [x] Route `/worship/repertoire` is registered under `ProtectedRoute` in `App.tsx`.

**Verification:**
- [x] Build & checks succeed: `pnpm --filter @comuniva/web build && pnpm lint && pnpm typecheck`

**Dependencies:** Task 8

**Files likely touched:**
- `apps/web/src/features/worship-repertoire/worship-repertoire-page.tsx`
- `apps/web/src/App.tsx`

**Estimated scope:** Small (2 files)

---

### Task 10: Write RTL test suite (`worship-repertoire-page.spec.tsx`) and run full monorepo verification
**Description:** Create Vitest + React Testing Library suite `apps/web/src/features/worship-repertoire/worship-repertoire-page.spec.tsx` covering non-team user, common member (`PUBLISHED` read-only + lyrics view + WhatsApp copy), assigned minister (creates/edits song with `openingLine`, adds song to own service with memorized key suggestion & 30d alert, reorders, copies WhatsApp, cannot archive song), and leader (seeds default tags, archives/reactivates song, edits any service); update existing layout/home spec expectations if needed; format touched files with Prettier; run full monorepo verification and check off verified Success Criteria across `spec/SPEC-worship-repertoire.md`, `tasks/plan.md`, and `tasks/todo.md`.

**Acceptance criteria:**
- [x] `worship-repertoire-page.spec.tsx` passes with zero skipped tests.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:cov`, `pnpm --filter @comuniva/api test:e2e`, and `prettier --check` on touched files all exit `0`.
- [x] All Success Criteria in `spec/SPEC-worship-repertoire.md` are verified and checked off.

**Verification:**
- [x] Full suite passes: `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:cov && pnpm --filter @comuniva/api test:e2e`

**Dependencies:** Task 6, Task 9

**Files likely touched:**
- `apps/web/src/features/worship-repertoire/worship-repertoire-page.spec.tsx`
- `spec/SPEC-worship-repertoire.md`
- `tasks/plan.md`
- `tasks/todo.md`

**Estimated scope:** Small (4 files)

---

### Checkpoint: Complete (After Tasks 7–10)
- [x] `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:cov && pnpm --filter @comuniva/api test:e2e` exit `0`
- [x] Live Supabase migration verified with RLS enabled on all 5 `worship_*` tables
- [x] All Success Criteria in `spec/SPEC-worship-repertoire.md` checked off
