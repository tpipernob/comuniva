# Task List: Identity & Platform Foundation (`identity`) — V1

Source plan: [tasks/plan.md](./plan.md) · Source spec: [spec/SPEC-identity.md](../spec/SPEC-identity.md)

---

## Phase 1: Foundation & Database

### Task 1: Scaffold monorepo root and `@comuniva/shared` contracts
**Description:** Initialize the root `pnpm` workspace (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, ESLint/Prettier config, `.gitignore`, `.env.example`) and build `@comuniva/shared` containing the standard `APIError`, `PaginatedResponse<T>`, `ChurchRole`, and identity Zod schemas/DTOs with unit tests.

**Acceptance criteria:**
- [x] Root workspace scripts (`dev`, `build`, `lint`, `typecheck`, `test`) and strict TypeScript config (`tsconfig.base.json`) are configured.
- [x] `@comuniva/shared` exports `APIError`, `ErrorCode`, `PaginatedResponse<T>`, `PaginationQuerySchema`, `ChurchRole`, `AuthSessionDto`, `ChurchDto`, and `UpdateChurchSchema`.
- [x] All shared Zod schemas validate valid payloads and reject invalid inputs in Vitest unit tests.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/shared test`
- [x] Build & checks succeed: `pnpm --filter @comuniva/shared build && pnpm lint && pnpm typecheck`
- [x] Manual check: Inspect `.env.example` to confirm no secrets are hardcoded and both `DATABASE_URL` / `DIRECT_URL` and Supabase vars are documented.

**Dependencies:** None

**Files likely touched:**
- `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`, `.gitignore`
- `packages/shared/package.json`, `packages/shared/tsconfig.json`
- `packages/shared/src/index.ts`, `packages/shared/src/errors.ts`, `packages/shared/src/pagination.ts`, `packages/shared/src/identity.ts`
- `packages/shared/src/identity.spec.ts`

**Estimated scope:** Medium (4–5 logical units across root + shared package)

---

### Task 2: Bootstrap NestJS API core (`apps/api`)
**Description:** Scaffold `apps/api` with NestJS 11, Zod environment validation at boot (`env.schema.ts`), `PrismaModule`/`PrismaService`, `GlobalExceptionFilter` (returning standard `APIError`), `ZodValidationPipe`, Swagger (`/api/docs` gated by `ENABLE_SWAGGER`), `helmet`, `/api/v1` global prefix, and `GET /api/v1/health`.

**Acceptance criteria:**
- [x] Boot fails fast with a clear Zod error when required environment variables are missing or invalid.
- [x] `GlobalExceptionFilter` formats all `4xx`/`5xx` errors (including `ZodValidationPipe` `422` errors) into `{ error: { code, message, details? } }` without leaking stack traces.
- [x] `GET /api/v1/health` checks Postgres connectivity and returns `200` when healthy or `503` when database is unreachable; `/api/docs` serves Swagger when `ENABLE_SWAGGER=true`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test` (covering `GlobalExceptionFilter`, `ZodValidationPipe`, and `HealthController`)
- [x] Build succeeds: `pnpm --filter @comuniva/api build && pnpm typecheck`
- [x] Manual check: Hit `GET /api/v1/health` and open `/api/docs` locally.

**Dependencies:** Task 1

**Files likely touched:**
- `apps/api/package.json`, `apps/api/tsconfig.json`
- `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/config/env.schema.ts`
- `apps/api/src/common/database/prisma.module.ts`, `apps/api/src/common/database/prisma.service.ts`
- `apps/api/src/common/errors/app.exception.ts`, `apps/api/src/common/errors/global-exception.filter.ts`, `apps/api/src/common/pipes/zod-validation.pipe.ts`
- `apps/api/src/modules/identity/health.controller.ts` + unit specs

**Estimated scope:** Medium (5 core areas in `apps/api`)

---

### Task 3: Create Prisma `identity` schema, RLS migration, and idempotent seed
**Description:** Define `ChurchRole`, `Church`, `User`, and `ChurchMembership` in `apps/api/prisma/schema.prisma` (with `DATABASE_URL` + `DIRECT_URL`), generate the initial SQL migration with explicit `ENABLE ROW LEVEL SECURITY` on every `public` table, and create an idempotent `prisma/seed.ts` for the initial church and first `ADMIN`.

**Acceptance criteria:**
- [x] `schema.prisma` matches `spec/SPEC-identity.md` (`churches`, `users`, `church_memberships`, normalized `uuid`, `timestamptz`, indexes, and unique constraints).
- [x] Initial migration SQL enables RLS (`ALTER TABLE public.<table_name> ENABLE ROW LEVEL SECURITY;`) on all three tables with zero permissive `anon`/`authenticated` policies.
- [x] `pnpm --filter @comuniva/api prisma:seed` creates the default church (`DEFAULT_CHURCH_SLUG`) and initial `ADMIN` user idempotently across repeated runs.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test` (seed helper / normalization unit test)
- [x] Build & offline generation succeed: `pnpm --filter @comuniva/api prisma:generate && pnpm build && pnpm lint && pnpm typecheck`
- [x] Live DB deploy: `pnpm --filter @comuniva/api prisma:migrate:deploy && pnpm --filter @comuniva/api prisma:seed`
- [x] Manual check: Verify RLS is enabled on `churches`, `users`, and `church_memberships` in Supabase/Postgres.

**Dependencies:** Task 2

**Files likely touched:**
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261217131500_init_identity/migration.sql`
- `apps/api/src/modules/identity/identity-seed.ts`, `apps/api/src/modules/identity/identity-seed.spec.ts`
- `apps/api/prisma/seed.ts`

**Estimated scope:** Small–Medium (3–5 files)

---

### Checkpoint: Foundation (After Tasks 1–3)
- [x] All local tests pass (`pnpm test`)
- [x] Application builds cleanly (`pnpm build && pnpm lint && pnpm typecheck`)
- [x] Prisma migration and idempotent seed applied; `GET /api/v1/health` returns `200` with database `up`
- [x] Review with human before proceeding to Phase 2

---

## Phase 2: Auth, RBAC & Identity Endpoints

### Task 4: Implement decoupled JWT verification and RBAC guards/decorators
**Description:** Create the `AUTH_TOKEN_VERIFIER` port (`AuthTokenVerifier`), `SupabaseJwksVerifierAdapter` using `jose` against `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` (or `SUPABASE_JWKS_URL`), global `JwtAuthGuard`, `RolesGuard`, and decorators `@Public()`, `@Roles()`, `@CurrentUser()`, and `@ChurchId()`, with 100% coverage of auth edge cases.

**Acceptance criteria:**
- [x] `JwtAuthGuard` runs globally via `APP_GUARD`, skips `@Public()` routes, extracts Bearer JWTs, and verifies them strictly through `AuthTokenVerifier`.
- [x] Missing, malformed, expired, or invalid-signature tokens fail with `401 UNAUTHORIZED`; unverified emails fail with `403 EMAIL_NOT_VERIFIED`.
- [x] `RolesGuard` enforces `@Roles(...)` exclusively from the DB-resolved `ChurchMembership.role` (never `user_metadata`), returning `403 FORBIDDEN` when insufficient.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="guard|verifier"` (100% of edge cases: missing, malformed, expired, bad sig, unverified email, insufficient role)
- [x] Build succeeds: `pnpm --filter @comuniva/api build && pnpm typecheck`
- [x] Manual check: Confirm `IdentityModule` exports `AUTH_TOKEN_VERIFIER`, `JwtAuthGuard`, and `RolesGuard` cleanly for future modules.

**Dependencies:** Task 3

**Files likely touched:**
- `apps/api/src/modules/identity/ports/auth-token-verifier.port.ts`
- `apps/api/src/modules/identity/adapters/supabase-jwks-verifier.adapter.ts`
- `apps/api/src/common/decorators/public.decorator.ts`, `roles.decorator.ts`, `current-user.decorator.ts`, `church-id.decorator.ts`
- `apps/api/src/common/guards/jwt-auth.guard.ts`, `roles.guard.ts`
- Corresponding `*.spec.ts` unit test files

**Estimated scope:** Medium (5 files + specs)

---

### Task 5: Implement `IdentityService` and `GET /api/v1/auth/me`
**Description:** Build `IdentityService` and `AuthController` (`GET /api/v1/auth/me`) to resolve authenticated users by `authUserId` or normalized email, link pre-registered emails preserving their role, idempotently auto-provision new verified emails as `MEMBER` (handling concurrent `P2002` races safely), and block inactive users with `403 USER_INACTIVE`.

**Acceptance criteria:**
- [x] Existing user matched by `authUserId` or normalized email is linked (`authUserId` persisted) while preserving any pre-assigned `ChurchMembership.role`.
- [x] Unknown verified email is idempotently auto-provisioned as `User` + `ChurchMembership(MEMBER)` in the default church without ministry access.
- [x] Concurrent first-login calls resolve cleanly without `500`, and `isActive = false` returns `403 USER_INACTIVE`.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test -- --testPathPattern="identity.service|auth.controller"`
- [x] Coverage check: `pnpm --filter @comuniva/api test:cov` confirms ≥ 80% coverage on `identity`
- [x] Manual check: Verify Swagger schema for `GET /api/v1/auth/me` *(validado na suíte E2E junto com `/churches/current`)*.

**Dependencies:** Task 4

**Files likely touched:**
- `apps/api/src/modules/identity/identity.service.ts`
- `apps/api/src/modules/identity/auth.controller.ts`
- `apps/api/src/modules/identity/identity.module.ts`
- `apps/api/src/modules/identity/identity.service.spec.ts`

**Estimated scope:** Medium (4 files)

---

### Task 6: Implement `ChurchesController` and Supertest E2E suite
**Description:** Implement `ChurchesController` (`GET /api/v1/churches/current` for any authenticated member; `PATCH /api/v1/churches/current` restricted to `ADMIN`/`LEADER` with Zod validation) and write the `identity` Supertest E2E test suite (`apps/api/test/identity.e2e-spec.ts`) using a deterministic `AuthTokenVerifier` stub.

**Acceptance criteria:**
- [x] `GET /api/v1/churches/current` returns `{ id, name, slug, timezone }` scoped to `actor.churchId`.
- [x] `PATCH /api/v1/churches/current` updates `name`/`timezone` for `ADMIN`/`LEADER` and returns `403 FORBIDDEN` for `MEMBER` and `422 VALIDATION_ERROR` on invalid input.
- [x] `apps/api/test/identity.e2e-spec.ts` verifies `/health`, `/auth/me` (auto-provision `MEMBER`, pre-registered link, concurrency, `USER_INACTIVE`, `EMAIL_NOT_VERIFIED`), and `/churches/current` end-to-end.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:e2e`
- [x] Build & lint succeed: `pnpm --filter @comuniva/api build && pnpm lint && pnpm typecheck`
- [x] Manual check: Verify `/api/docs` lists `health`, `auth/me`, and `churches/current`.

**Dependencies:** Task 5

**Files likely touched:**
- `apps/api/src/modules/identity/churches.controller.ts`
- `apps/api/src/modules/identity/identity.module.ts`
- `apps/api/test/identity.e2e-spec.ts`

**Estimated scope:** Small–Medium (3 files)

---

### Checkpoint: Auth & API Contracts (After Tasks 4–6)
- [x] All unit and Supertest E2E tests pass with ≥ 80% coverage on `identity`
- [x] All `APIError` and RBAC edge cases verified deterministically
- [x] `/api/v1` endpoints documented in Swagger `/api/docs`
- [x] Review with human before proceeding to Phase 3

---

## Phase 3: Mobile-First Web Auth & VPS Packaging

### Task 7: Scaffold `apps/web` foundation and typed API client
**Description:** Initialize `apps/web` with React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui base components, React Router, TanStack Query, Zod env validation (`VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`), Supabase browser client (`@supabase/supabase-js`), and typed `api-client.ts` attaching the Bearer access token and parsing `APIError`.

**Acceptance criteria:**
- [x] `apps/web` builds cleanly and rejects missing public env vars via Zod validation on startup.
- [x] Only public Supabase publishable/anon key is referenced in `apps/web` (no `service_role` key anywhere).
- [x] `api-client.ts` sends `Authorization: Bearer <token>` and maps backend `APIError` responses into typed client errors.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/web test` (covering `env` validation and `api-client` error/header handling)
- [x] Build succeeds: `pnpm --filter @comuniva/web build && pnpm lint && pnpm typecheck`
- [ ] Manual check: Confirm `vite dev` boots cleanly on mobile viewport *(será validado com o fluxo completo na Task 8)*.

**Dependencies:** Task 1

**Files likely touched:**
- `apps/web/package.json`, `apps/web/vite.config.ts`, `apps/web/tsconfig.json`, `apps/web/index.html`
- `apps/web/src/lib/env.ts`, `apps/web/src/lib/supabase.ts`, `apps/web/src/lib/api-client.ts`
- `apps/web/src/components/ui/button.tsx`, `input.tsx`, `card.tsx`
- `apps/web/src/lib/api-client.spec.ts`

**Estimated scope:** Medium (foundation setup for `apps/web`)

---

### Task 8: Implement mobile-first Auth UI in `pt-BR`
**Description:** Build `AuthContext`, `LoginPage` (mobile-first 390px layout with **Entrar com Google** primary button + **Magic Link/OTP por e-mail** form in `pt-BR`), `AuthCallbackPage`, `ProtectedRoute`, and an authenticated home shell showing current user name, church, role badge, and sign-out action, with Vitest + React Testing Library tests.

**Acceptance criteria:**
- [x] `LoginPage` renders cleanly at 390px mobile width in `pt-BR` with Google OAuth trigger and Magic Link/OTP email flow.
- [x] After Supabase session establishment, `AuthContext` fetches `GET /api/v1/auth/me` and exposes `{ user, church, role }`.
- [x] `403 USER_INACTIVE` and `403 EMAIL_NOT_VERIFIED` display clear `pt-BR` feedback and allow signing out/switching account.

**Verification:**
- [x] Tests pass: `pnpm --filter @comuniva/web test` (React Testing Library tests for Google login, Magic Link/OTP submission, `403` error handling, and protected route redirect)
- [x] Build succeeds: `pnpm --filter @comuniva/web build && pnpm lint && pnpm typecheck`
- [x] Manual check: Test live Google OAuth + Magic Link login on mobile viewport (390px) against Supabase + local NestJS API *(Google OAuth e Magic Link validados ao vivo após SMTP Brevo; campo OTP ajustado para aceitar 6–10 dígitos do padrão do Supabase)*.

**Dependencies:** Task 6, Task 7

**Files likely touched:**
- `apps/web/src/features/auth/auth-context.tsx`
- `apps/web/src/features/auth/login-page.tsx`
- `apps/web/src/features/auth/auth-callback-page.tsx`
- `apps/web/src/features/auth/protected-route.tsx`
- `apps/web/src/App.tsx`, `apps/web/src/features/auth/login-page.spec.tsx`

**Estimated scope:** Medium (5 files)

---

### Task 9: Add Dockerfiles, `docker-compose.yml`, and VPS migration runbook
**Description:** Add production multi-stage `Dockerfile`s for `apps/api` and `apps/web` (with SPA nginx routing), root `docker-compose.yml` (API + Web + optional `postgres` service under `local-db` profile), and root `README.md` documenting local dev, free-tier Supabase setup (including 7-day inactivity awareness), and `pg_dump`/`pg_restore` migration to a self-hosted VPS.

**Acceptance criteria:**
- [x] `apps/api/Dockerfile` runs Prisma client generation and builds/runs NestJS production output using env vars only.
- [x] `apps/web/Dockerfile` builds static Vite assets and serves them via Nginx with SPA fallback (`try_files $uri /index.html`).
- [ ] `docker-compose.yml` builds cleanly and `README.md` documents local dev and VPS `pg_dump`/`pg_restore` migration steps *(`docker-compose.yml` e `README.md` criados e validados; execução de `docker compose build` pendente por ausência de Docker no ambiente local)*.

**Verification:**
- [x] Tests pass: `pnpm test && pnpm --filter @comuniva/api test:e2e`
- [ ] Build succeeds: `pnpm build && docker compose build` *(`pnpm build` passou com saída `0`; `docker compose build` pendente de Docker instalado)*
- [ ] Manual check: Verify `docker compose config` validates cleanly and container healthcheck passes *(pendente: Docker não instalado neste ambiente local)*.

**Dependencies:** Task 6, Task 8

**Files likely touched:**
- `apps/api/Dockerfile`
- `apps/web/Dockerfile`, `apps/web/nginx.conf`
- `docker-compose.yml`, `.dockerignore`
- `README.md`

**Estimated scope:** Small–Medium (5 files)

---

### Checkpoint: Complete (After Tasks 7–9)
- [x] Full monorepo checks pass: `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e`
- [ ] `docker compose build` succeeds cleanly *(pendente: Docker não instalado neste ambiente local)*
- [x] Mobile 390px login flow (Google OAuth + Magic Link/OTP → `/api/v1/auth/me` → home shell) verified end-to-end *(Google OAuth e Magic Link validados ao vivo; suporte a OTP 6–10 dígitos ajustado e testado)*.
- [ ] All Success Criteria in `spec/SPEC-identity.md` checked off; ready to start `spec/SPEC-people.md`
