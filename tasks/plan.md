# Implementation Plan: People Directory & Member Profiles (`people`) — V1

Source spec: [spec/SPEC-people.md](../spec/SPEC-people.md) (approved 2026-12-17)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)

## Overview

Implementar o módulo compartilhado **`people`** sobre a fundação já entregue de `identity`, provendo o cadastro mínimo de pessoas/membros da igreja isolado por `church_id` (PostgreSQL/Supabase com RLS habilitado), contratos Zod em `@comuniva/shared`, API REST `/api/v1/people` no NestJS (diretório paginado para `ADMIN`/`LEADER`, vínculo opcional automático e manual com contas de `users`, e autocadastro/autogestão do próprio perfil em `/api/v1/people/me` para todos os papéis) e interface web mobile-first em `pt-BR` (`/people` e `/profile` sob `AppShell` compartilhado com TanStack Query).

## Architecture Decisions

- **Unidirectional boundary (`identity → people`):** `PeopleModule` consome apenas a superfície pública de `identity` (`PrismaService`, `JwtAuthGuard`, `RolesGuard`, `@Roles`, `@CurrentUser`, `@ChurchId`) e nunca altera `church_memberships.role` nem cria contas de autenticação.
- **Neutral shared foundation (`gender`, not `vocalGender`):** O enum `PersonGender` (`MALE` | `FEMALE`, opcional) mantém `people` reutilizável por `worship-team`, futuros ministérios (`kids-holyrics`) e gestão de membresia (`members-full`).
- **Database safety & RLS:** `public.people` nasce com `ALTER TABLE "public"."people" ENABLE ROW LEVEL SECURITY;` (sem políticas permissivas para `anon`/`authenticated`), unicidades `(church_id, user_id)` e `(church_id, email)` aproveitando `NULLS DISTINCT` do PostgreSQL, índice composto `(church_id, is_active, full_name)` + índice explícito em `user_id`, e `ON DELETE SET NULL` em `user_id` + exclusão lógica (`is_active`) para preservar históricos futuros.
- **Deterministic auto-link + self-onboarding (`/api/v1/people/me`):**
  - `GET /api/v1/people/me` realiza auto-vínculo idempotente por e-mail normalizado em `Person` ativa sem vínculo e retorna `{ person: null }` se não houver cadastro (sem gerar 404 ruidoso).
  - `POST /api/v1/people/me` permite que qualquer usuário autenticado complete seu próprio cadastro básico (`fullName`, `displayName`, `phone`, `gender`, herdando `actor.email` normalizado) ou reivindique atomicamente `Person` ativa sem vínculo com o mesmo e-mail — escalando de ~15 voluntários hoje para ~150+ membros no futuro sem aprovação manual 1 por 1.
  - `PATCH /api/v1/people/me` edita apenas campos próprios (`fullName`, `displayName`, `phone`, `gender`), bloqueia com `403` se `Person` estiver inativa e nunca expõe nem aceita `notes`.
- **Safe boundary parsing:** Query booleans (`isActive`, `hasUser`) são convertidos com helper Zod explícito (`'true'` → `true`, `'false'` → `false`, rejeitando valores inválidos — nunca `z.coerce.boolean()`). Strings vazias/espaços em campos opcionais viram `null` antes de persistir.
- **Exported service facade:** `PeopleModule` exporta `PeopleService` com métodos de leitura tipados e isolados por `churchId` (`findSummaryByIdInChurch`, `findSummariesByIdsInChurch`, `resolvePersonForUser`) retornando `PersonSummary` (sem `notes`) para consumo de `worship-team` e módulos futuros.
- **TanStack Query + shared `AppShell` in `apps/web`:** Registra `QueryClientProvider` no `App` e introduz `AppShell` com navegação responsiva condicionada ao papel (`Início`, `Pessoas` para `ADMIN`/`LEADER`, `Meu Perfil` para todos).

## Dependency Graph

```text
Task 1 (@comuniva/shared: people schemas & DTOs)
 ├──► Task 2 (Prisma Person schema + RLS migration) ──► [Checkpoint 1]
 │     └──► Task 3 (PeopleService: CRUD, auto/manual link, /me, facade + unit tests)
 │           └──► Task 4 (PeopleController + PeopleModule + AppModule + unit tests)
 │                 └──► Task 5 (Supertest E2E suite: RBAC, auto-link, /me, multi-church) ──► [Checkpoint 2]
 │
 └──► Task 6 (Web AppShell + HomePage cards + people-api + TanStack Query hooks) [paralelo após Task 1]
       ├──► Task 7 (Web /profile: self-onboarding & profile edit + RTL tests)
       └──► Task 8 (Web /people: directory, filters, pagination & form sheet)
             └──► Task 9 (Web /people RTL tests + full monorepo & live verification) ──► [Checkpoint 3]
```

## Task List

### Phase 1: Shared Contracts & Database Foundation
- [x] Task 1: Add `@comuniva/shared` contracts and Zod schemas for `people`
- [x] Task 2: Add Prisma `Person` model, `PersonGender` enum, and RLS SQL migration

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; Prisma client generated; RLS migration applied on Supabase; `pnpm lint && pnpm typecheck` pass.

### Phase 2: Backend API (`apps/api`)
- [x] Task 3: Implement `PeopleService` (CRUD, auto/manual linking, `/me` self-profile, exported facade, unit tests)
- [x] Task 4: Implement `PeopleController`, `PeopleModule`, and `AppModule` wiring (with unit tests & Swagger)
- [x] Task 5: Write Supertest E2E test suite (`apps/api/test/people.e2e-spec.ts`)

### Checkpoint: Backend API (After Tasks 3–5)
- [x] Unit tests (≥ 80% coverage on `people`), Supertest E2E, `build`, `lint`, and `typecheck` pass across `apps/api`.

### Phase 3: Mobile-First Web UI (`apps/web`)
- [x] Task 6: Add `AppShell`, update `HomePage` module cards, and implement `people` API client & TanStack Query hooks
- [x] Task 7: Wire `QueryClientProvider` and implement **Meu Perfil** (`/profile`) with self-onboarding + RTL tests
- [x] Task 8: Implement **Pessoas** directory (`/people`) and create/edit form sheet (`ADMIN`/`LEADER`)
- [x] Task 9: Add RTL test suite for `/people` and run full verification checklist

### Checkpoint: Complete (After Tasks 6–9)
- [x] All Success Criteria in `spec/SPEC-people.md` verified (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `prettier --check` nos arquivos alterados, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`; validação ao vivo no navegador disponível ao subir `pnpm dev`).

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| `z.coerce.boolean()` tratar `?isActive=false` como `true` | High | Implementar parser explícito de query boolean em `@comuniva/shared` aceitando apenas `'true'`/`'false'`/`boolean` e cobrir com testes unitários na Task 1. |
| Strings vazias `""` gravadas em `email` causando colisão em `@@unique([churchId, email])` | High | Normalizar strings vazias/whitespace para `null` nos schemas Zod de entrada e validar em testes unitários e E2E. |
| Rota dinâmica `GET /people/:id` capturar `/people/me` ou `/people/linkable-users` | High | Declarar rotas estáticas `/me` e `/linkable-users` antes de `:id` no `PeopleController` e validar `:id` com `UuidParamSchema`. |
| Corrida (race condition) em chamadas simultâneas a `GET`/`POST /people/me` | Med | Usar `updateMany` condicionado (`where: { id, churchId, userId: null, isActive: true }`) e recuperação idempotente de `P2002` com testes dedicados na Task 3. |
| Vazamento de `notes` administrativos ou usuários de outra igreja | High | Separar DTOs (`MyPersonProfileDto` / `PersonSummary` sem `notes`), filtrar todas as queries por `churchId` e validar isolamento multi-igreja na suíte E2E (Task 5). |
| Testes existentes de `apps/web` (`auth-flow.spec.tsx`) quebrarem sem `QueryClientProvider` | Med | Envolver `App` (e helper de teste de rotas se necessário) com `QueryClientProvider` na Task 7 e rodar toda a suíte web após a mudança. |
