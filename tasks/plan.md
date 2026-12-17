# Implementation Plan: Identity & Platform Foundation (`identity`) — V1

Source spec: [spec/SPEC-identity.md](../spec/SPEC-identity.md) (approved 2026-12-17)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)

## Overview

Estabelecer a fundação completa do monorepo **Comuniva** (`apps/api`, `apps/web`, `packages/shared`) sobre `pnpm` workspaces, entregando o backend **NestJS 11 + Prisma ORM** conectado ao **PostgreSQL do Supabase** (com Row Level Security habilitado em todas as tabelas `public`), autenticação desacoplada via **Google OAuth (Gmail)** e **Magic Link/OTP por e-mail** (Supabase Auth validado via JWKS), autocadastro idempotente como `MEMBER` ou vínculo automático de e-mail pré-cadastrado, endpoints iniciais de igreja (`/api/v1/health`, `/api/v1/auth/me`, `/api/v1/churches/current`), interface web responsiva mobile-first em **React + Vite + Tailwind + shadcn/ui** e empacotamento Docker pronto para migração futura para VPS própria.

## Architecture Decisions

- **Monorepo `pnpm` com contratos compartilhados (`packages/shared`):** Schemas Zod, códigos de erro (`APIError`), tipo padrão `PaginatedResponse<T>` e DTOs de `identity` ficam centralizados em `@comuniva/shared` para consumo simultâneo por `apps/api` e `apps/web` (e futuro `apps/mobile`).
- **Porta desacoplada de verificação JWT (`AuthTokenVerifier`):** A API NestJS nunca acopla regras de negócio ao SDK do Supabase Auth; valida tokens Bearer via `AuthTokenVerifier` implementado inicialmente por `SupabaseJwksVerifierAdapter` (`jose` + `SUPABASE_JWKS_URL`), permitindo troca futura por provedor OIDC/Auth próprio na VPS mudando apenas o adapter.
- **Autorização baseada exclusivamente no PostgreSQL:** Papéis (`ADMIN`, `LEADER`, `MEMBER`) e `churchId` vêm sempre de `church_memberships`, nunca de `user_metadata` do JWT.
- **Prisma com `DATABASE_URL` + `DIRECT_URL` e RLS obrigatório:** Conexão pooled para runtime (`DATABASE_URL`) e direta para migrations (`DIRECT_URL`), com `ALTER TABLE public.<tabela> ENABLE ROW LEVEL SECURITY;` em toda migration SQL e sem políticas permissivas para `anon`/`authenticated`, fechando acesso direto pelo PostgREST.
- **Primeiro login idempotente e seguro contra concorrência:** E-mail pré-cadastrado pelo líder recebe vínculo automático de `authUserId` preservando seu papel; novo e-mail verificado realiza autocadastro como `MEMBER` na igreja padrão (`DEFAULT_CHURCH_SLUG`); violações de unicidade (`P2002`) em requisições simultâneas são tratadas de forma idempotente sem retornar `500`.
- **Portabilidade para VPS desde o dia 1:** `Dockerfile` multi-estágio para `apps/api` e `apps/web`, `docker-compose.yml` com serviço opcional `postgres` sob profile `local-db` e configuração 100% via variáveis de ambiente validadas com Zod no boot.

## Dependency Graph

```text
Task 1 (Monorepo + @comuniva/shared)
 ├──► Task 2 (NestJS Core + Config + Errors + Swagger + /health)
 │     └──► Task 3 (Prisma Schema + RLS Migration + Seed) ──► [Checkpoint 1]
 │           └──► Task 4 (AuthTokenVerifier + JwtAuthGuard + RolesGuard)
 │                 └──► Task 5 (IdentityService + GET /auth/me + Concurrency)
 │                       └──► Task 6 (ChurchesController + Supertest E2E) ──► [Checkpoint 2]
 │
 └──► Task 7 (React/Vite + Tailwind + shadcn/ui + Supabase Client + ApiClient)  [paralelo após Task 1]
       └──► Task 8 (Login Google/Magic Link + Callback + ProtectedRoute + Home)
             └──► Task 9 (Dockerfiles + docker-compose + VPS Runbook) [após Task 6 + Task 8] ──► [Checkpoint 3]
```

## Task List

### Phase 1: Foundation & Database
- [x] Task 1: Scaffold monorepo root and `@comuniva/shared` contracts
- [x] Task 2: Bootstrap NestJS API core (`/api/v1/health`, Zod env, `APIError` filter, Swagger)
- [x] Task 3: Create Prisma `identity` schema, RLS migration, and idempotent seed

### Checkpoint: Foundation (After Tasks 1–3)
- [x] Lint, typecheck, and unit tests pass across `@comuniva/shared` and `@comuniva/api`.
- [x] Prisma migration + seed applied against live Postgres/Supabase and `GET /api/v1/health` verified `200` (`database: "up"`).

### Phase 2: Auth, RBAC & Identity Endpoints
- [x] Task 4: Implement `AuthTokenVerifier` (JWKS), `JwtAuthGuard`, `RolesGuard`, and context decorators
- [x] Task 5: Implement `IdentityService` and `GET /api/v1/auth/me` (link + idempotent auto-provision `MEMBER`)
- [x] Task 6: Implement `ChurchesController` (`GET`/`PATCH /api/v1/churches/current`) and Supertest E2E suite

### Checkpoint: Auth & API Contracts (After Tasks 4–6)
- [x] All unit and Supertest E2E tests pass (100% of auth edge cases covered); Swagger `/api/docs` exposes all `identity` endpoints with consistent `APIError` semantics.

### Phase 3: Mobile-First Web Auth & VPS Packaging
- [x] Task 7: Scaffold `apps/web` (React 19, Vite, Tailwind v4, shadcn/ui, Supabase client, typed API client)
- [x] Task 8: Implement mobile-first Auth UI (`LoginPage` Google + Magic Link/OTP, callback, `ProtectedRoute`, home shell)
- [x] Task 9: Add Dockerfiles, `docker-compose.yml` (`local-db` profile), and VPS migration runbook

### Checkpoint: Complete (After Tasks 7–9)
- [ ] All acceptance criteria in `spec/SPEC-identity.md` verified (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `test:e2e`, `docker compose build`, mobile 390px login flow) *(checagens `pnpm` e E2E concluídas + Google OAuth validado ao vivo; `docker compose build` e Magic Link ao vivo pendentes de Docker local e SMTP customizado)*.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| `pnpm` / Docker ausentes no ambiente atual (`corepack` não encontrado no Node 26) | High | Verificar e instalar `pnpm` globalmente (`npm install -g pnpm`) antes da Task 1; validar disponibilidade do Docker antes da Task 9. |
| Pooler do Supabase quebrar `prisma migrate` | High | Configurar `DATABASE_URL` (pooled) e `DIRECT_URL` (direta porta 5432) no `schema.prisma` desde a Task 3. |
| Race condition no primeiro login simultâneo (`/auth/me`) | Med | Tratar `P2002` (unique violation) em transação/retry idempotente no `IdentityService` e cobrir com teste dedicado. |
| Tabelas `public` expostas acidentalmente via Data API do Supabase | High | Incluir `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` sem políticas permissivas em toda migration SQL. |
| Pausa após 7 dias de inatividade no plano gratuito do Supabase | Low | Documentar comportamento e restore no `README.md`; empacotamento Docker + `pg_dump`/`pg_restore` pronto para migrar à VPS. |

## Prerequisites Needed from User Before Execution

1. **Disponibilidade de `pnpm`:** Confirmar instalação global de `pnpm` no ambiente local para executar os scripts do monorepo.
2. **Credenciais do projeto Supabase + Google OAuth (para Tasks 3 e 8):** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, `DIRECT_URL` e provedor Google habilitado no painel do Supabase Auth (Tasks 1, 2 e toda a suíte unitária/E2E com stub rodam sem depender de credenciais ao vivo).
