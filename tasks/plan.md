# Implementation Plan: Kids Ministry Check-in, Rooms & Parent Alerts (`kids-checkin`) — V2

Source spec: [spec/SPEC-kids-checkin.md](../spec/SPEC-kids-checkin.md) (approved 2026-12-19)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)  
Branch: `feat/v2-kids-holyrics`

## Overview

Entregar a operação completa do **Ministério Infantil** sobre `identity`, `people` e `people-family`: salas configuráveis por faixa etária (com 4 presets idempotentes e sugestão automática por idade), equipe e papéis híbridos (`LEADER`, `VOLUNTEER`, `MEDIA`), alergias e cuidados médicos integrados ao cadastro híbrido (pais em `/profile` sem `internalNotes`), sessões de culto com check-in de cadastrados e check-in expresso de visitantes em 1 transação (código sequencial atômico `#01`, `#02`... + link gratuito `wa.me` / cópia), troca de sala, check-out seguro com responsáveis autorizados, histórico de presença, configuração de privacidade do telão exclusiva de `ADMIN`, fila de avisos com cooldown de 30s, Central de Avisos web (`/kids/alerts`) com privacidade para `MEDIA` e fachada estável para `holyrics-bridge`.

## Architecture Decisions

- **Unidirectional boundary (`identity → people (+ people-family) → kids-checkin → holyrics-bridge`):** `KidsCheckinModule` importa `PeopleModule` e consome `people`/`person_guardians` exclusivamente pela fachada de `PeopleService`. Zero dependência de `worship-*`.
- **Hybrid RBAC & `MEDIA` privacy:** Controlador omite `@Roles(...)` no nível da classe; apenas `PATCH /api/v1/kids/settings` aplica `@Roles(ChurchRole.ADMIN)`. Operador `MEDIA` acessa somente `/kids/alerts` e endpoints de exibição/resolução de avisos, recebendo `reason: null` e `internalNote: null`, e `403` em detalhes de sessão.
- **Atomic pickup code & partial unique active check-in:** Incremento de `kids_checkin_sessions.next_pickup_number` e inserção em `kids_checkins` ocorrem dentro de `prisma.$transaction`, protegidos pelo índice único parcial `WHERE "status" = 'CHECKED_IN'`.
- **Privacy-safe alert formatting & 30s cooldown:** `formatKidsAlertDisplayMessage` gera texto público usando `CODE_ONLY` (padrão) ou `CODE_AND_FIRST_NAME` (apenas primeiro nome), sem jamais incluir motivo interno, alergias ou sobrenome. Cliques duplos em menos de 30s retornam `409 ALERT_COOLDOWN_ACTIVE`.
- **Additive migration & mandatory RLS:** 7 novas tabelas `kids_*` com `CHECK` constraints, índices de FK/consulta, índice único parcial de check-in ativo e `ENABLE ROW LEVEL SECURITY` em todas, sem políticas permissivas para `anon` ou `authenticated`.
- **Zero extra queries on `/` and unlinked `/profile`:** Card em `HomePage` e link em `AppShell` são estáticos; `useMyChildrenCareQuery` em `MyProfilePage` só dispara quando o usuário tem perfil ativo e ao menos 1 dependente.

## Dependency Graph

```text
Task 1 (@comuniva/shared: enums, pure helpers, Zod schemas, DTOs & tests)
 ├──► Task 2 (Prisma 7 models + CHECKs + partial unique index + RLS migration) ──► [Checkpoint 1]
 │     └──► Task 3 (KidsCheckinService, presets, controller, module, AppModule wiring)
 │           └──► Task 4 (Unit tests ≥ 80% + kids-checkin.e2e-spec.ts) ──► [Checkpoint 2]
 │
 └──► Task 5 (Web helpers, API client, hooks + App/AppShell/HomePage/MyProfilePage)
       └──► Task 6 (Web sheets: child-care, kids-room, quick-checkin, checkout, trigger-alert)
             └──► Task 7 (KidsPage + KidsAlertsPage)
                   └──► Task 8 (RTL tests + full verification + commit) ──► [Checkpoint 3]
```

## Task List

### Phase 1: Shared Contracts & Database Foundation
- [x] Task 1: Create `@comuniva/shared` `kids-checkin.ts`, re-export in `index.ts`, and add `kids-checkin.spec.ts`
- [x] Task 2: Add 6 enums + 7 models to `schema.prisma` and deploy additive RLS migration `20261220160000_add_kids_checkin_module`

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; Prisma client generated; migration applied on Supabase

### Phase 2: Backend API (`apps/api`)
- [x] Task 3: Implement `kids-checkin.presets.ts`, `kids-checkin.service.ts`, `kids-checkin.controller.ts` (27 routes), `kids-checkin.module.ts`, and register in `AppModule`
- [x] Task 4: Add `kids-checkin.controller.spec.ts`, `kids-checkin.service.spec.ts` (≥ 80% coverage), and `apps/api/test/kids-checkin.e2e-spec.ts`

### Checkpoint: Backend API (After Tasks 3–4)
- [x] Unit tests (≥ 80% on `kids-checkin` and `people`) and all 7 E2E suites pass

### Phase 3: Mobile-First Web UI (`apps/web`) & Verification
- [x] Task 5: Add `kids-helpers.ts`, `kids-api.ts`, `kids-hooks.ts`, wire `App.tsx`, `AppShell`, `HomePage`, and integrate care sheet into `MyProfilePage`
- [x] Task 6: Implement modal sheets (`child-care-sheet`, `kids-room-sheet`, `quick-checkin-sheet`, `checkout-sheet`, `trigger-alert-sheet`)
- [x] Task 7: Implement `KidsPage` (`/kids`) and `KidsAlertsPage` (`/kids/alerts`)
- [x] Task 8: Add RTL tests (`kids-page.spec.tsx`, `kids-alerts-page.spec.tsx`), update `app-shell.spec.tsx` & `my-profile-page.spec.tsx`, run full verification, and commit on `feat/v2-kids-holyrics`

### Checkpoint: Complete (After Tasks 5–8)
- [x] All Success Criteria in `spec/SPEC-kids-checkin.md` verified with exit code `0` and committed cleanly on `feat/v2-kids-holyrics`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Vazamento de motivo interno, sobrenome ou alergias para o operador `MEDIA` | High | `formatKidsAlertDisplayMessage` extrai apenas primeiro nome; `listAlerts` redaciona `reason: null` e `internalNote: null` para `MEDIA`; `getSessionDetail` retorna `403` para `MEDIA`. |
| Colisão de código ou check-in duplo simultâneo em dois celulares | High | Incremento atômico de `next_pickup_number` em `$transaction` + índice único parcial `kids_checkins_active_session_child_uidx`. |
| Não-`ADMIN` alterando política de privacidade do telão | High | `@Roles(ChurchRole.ADMIN)` + checagem explícita em `updateSettings`. |
| Pais acessando `internalNotes` ou filhos de outras famílias | High | `upsertMyChildCare` valida vínculo via `PeopleService.listDependentsForGuardianInChurch` e nunca expõe/altera `internalNotes` ou `defaultRoomId`. |
| Regressão de queries extras na montagem de `/` ou `/profile` | Med | `HomePage`/`AppShell` estáticos; `useMyChildrenCareQuery` habilitado apenas quando `canManageDependents && dependents.length > 0`. |

## Open Questions

None — todas as premissas de `kids-checkin` foram confirmadas em [spec/SPEC-kids-checkin.md](../spec/SPEC-kids-checkin.md).
