# Implementation Plan: Worship Scheduling, Constraints & Deterministic Solver (`worship-scheduling`) — V1

Source spec: [spec/SPEC-worship-scheduling.md](../spec/SPEC-worship-scheduling.md) (approved 2026-12-17)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)

## Overview

Implementar o módulo **`worship-scheduling`** sobre `identity`, `people` e `worship-team`, entregando o ciclo completo de escalas mensais do Ministério de Louvor: criação do mês `(year, month)` com prazo visual não-bloqueante, geração de cultos em lote por recorrência semanal ou avulsos (com suporte a múltiplos cultos no mesmo dia e observação por culto/mês), vagas padrão reutilizáveis com abatimento automático da cota vocal M/F pelo `MINISTER` escalado, coleta de restrições/preferências (`UNAVAILABLE_SERVICE`, `MAX_SERVICES_PER_MONTH`, `PAIR_WITH_MEMBER` nos modos `SYMMETRIC` e `DEPENDENCY`, com severidade `HARD`/`SOFT` escolhível pelo próprio membro ou pelo líder em nome de membros), motor determinístico puro em TypeScript gerando até 3 opções distintas (`A` Equilibrada sem penalizar cultos seguidos, `B` Titulares primeiro, `C` Alternativa/Rodízio) com explicação de conflitos e sugestões, edição manual livre com alertas não-bloqueantes, RLS obrigatório nas 6 novas tabelas PostgreSQL/Supabase, fachada exportada para `worship-repertoire`, cópia em 1 clique formatada para WhatsApp (incluindo observações) e interface web mobile-first em `pt-BR` (`/worship/schedules`).

## Architecture Decisions

- **Unidirectional boundary (`identity → people → worship-team → worship-scheduling`):** `WorshipSchedulingModule` importa `WorshipTeamModule` e consome exclusivamente `WorshipTeamService` (`resolveActorAccess`, `listActiveFunctionsInChurch`, `listActiveRosterForScheduling`), sem criar dependência reversa nem acessar tabelas internas de `people` ou `worship-team` para regras de negócio. Exporta `WorshipSchedulingService` (`findServiceForRepertoire`, `listServicesForRepertoire`, `isMemberAssignedAsMinister`) para o módulo `worship-repertoire`.
- **Hybrid worship authorization (sem `@Roles` no `WorshipSchedulingController`):** Mantém apenas o `JwtAuthGuard` global (omitindo `@Roles(...)` para que um `WorshipTeamRole.LEADER` com `ChurchRole.MEMBER` global não seja barrado pelo `RolesGuard`) e delega toda autorização para `WorshipTeamService.resolveActorAccess(actor)`. Membros ativos (`MEMBER`/`MINISTER`) manipulam apenas suas próprias restrições (`teamMemberId === access.teamMemberId`, `403` para terceiros); contas fora do louvor recebem `403` em todas as rotas.
- **Privacy gate (`COLLECTING` vs. `PUBLISHED`):** Enquanto `status === COLLECTING`, membros não-gerentes veem os cultos, vagas, prazo visual e apenas suas próprias restrições — nunca recebendo rascunhos, opções A/B/C, atribuições (`assignments: []`) ou `diagnostics` montados pelo líder. Ao publicar (`status === PUBLISHED`), atribuições e diagnósticos ficam visíveis à equipe, mantendo edição livre pelo líder (e opção de retornar para `COLLECTING`).
- **Minister → Vocal M/F quota deduction (`computeEffectiveVocalQuotas`):** Vagas de categoria `VOCAL` configuradas com `MALE`/`FEMALE`/`ANY` representam a cota total de vozes daquele gênero no culto, incluindo quem ministrar o louvor. Cada membro escalado em função `MINISTER` abate automaticamente `1` vaga da cota vocal correspondente ao seu `Person.gender` (`MALE` → `MALE` ou fallback `ANY`; `FEMALE` → `FEMALE` ou fallback `ANY`; `null` → `ANY`) e não é escalado duplamente em `VOCAL` no mesmo culto.
- **Distinct-service counting:** Tanto `MAX_SERVICES_PER_MONTH` quanto o equilíbrio mensal de carga na Opção `A` e os `memberWorkloads` nos diagnósticos contam **cultos distintos** em que o membro participa (acumular 2 funções simultâneas permitidas no mesmo culto conta como `1` culto).
- **Stateless pure deterministic solver & unified diagnostics:** `worship-scheduling.solver.ts` não acessa banco, não usa aleatoriedade nem relógio de parede e ordena entradas/desempates deterministicamente. `POST /schedules/:id/generate` retorna 1 a 3 opções deduplicadas por assinatura canônica sem mutar o banco; `A` não penaliza cultos seguidos, `B` prioriza `PRIMARY` e evita dobras, `C` diversifica contra `A`/`B`. A função pura `evaluateScheduleDiagnostics` é compartilhada entre o solver e o estado persistido no banco para gerar alertas visuais não-bloqueantes após qualquer edição manual livre.
- **Local calendar date & clock time:** `serviceDate` é armazenado em PostgreSQL `@db.Date` (serializado como `'YYYY-MM-DD'`) e `startTime` como `VarChar(5)` (`'HH:mm'`) no fuso da igreja (`Church.timezone`), evitando deslocamentos de dia por UTC/horário de verão.
- **Postgres invariants & mandatory RLS:** Todas as 6 novas tabelas carregam `church_id` explícito, índices nas FKs/consultas principais, `ENABLE ROW LEVEL SECURITY` sem políticas permissivas para `anon`/`authenticated`, `CHECK` constraints (`year`, `month`, `start_time`, `required_count` e integridade condicional por `WorshipConstraintType` com `target_team_member_id <> team_member_id`), e 3 índices únicos parciais anti-duplicidade em `worship_schedule_constraints`.
- **Zero extra API calls on `HomePage` mount & WhatsApp formatters in `@comuniva/shared`:** `formatServiceForWhatsApp` e `formatScheduleForWhatsApp` vivem como funções puras testadas em `@comuniva/shared` (incluindo observações do mês e de cada culto). Os links/cartões de `/worship/schedules` no `AppShell` e `HomePage` não disparam chamadas extras na montagem de `/` (preservando `auth-flow.spec.tsx`), e a nota de rodapé da `HomePage` passa a mencionar apenas o módulo restante da V1 (`repertório musical`).

## Dependency Graph

```text
Task 1 (@comuniva/shared: scheduling enums, schemas, WhatsApp formatters & tests)
 ├──► Task 2 (Prisma 6 tables + CHECKs + partial unique indexes + RLS migration on Supabase) ──► [Checkpoint 1]
 │     ├──► Task 3 (Pure weekly recurrence helper + tests)
 │     └──► Task 4 (Pure deterministic solver A/B/C, Minister→Vocal quota, diagnostics & tests) ──► [Checkpoint 2]
 │           └──► Task 5 (WorshipSchedulingService part 1: default slots, schedules, services & repertoire facade + unit tests)
 │                 └──► Task 6 (WorshipSchedulingService part 2: constraints, solver, free edits, privacy gate & coverage ≥ 80%)
 │                       └──► Task 7 (WorshipSchedulingController + Module + AppModule wiring + unit tests)
 │                             └──► Task 8 (Supertest E2E: RBAC, COLLECTING/PUBLISHED, solver, free edit, multi-church) ──► [Checkpoint 3]
 │
 └──► Task 9 (Web scheduling API, TanStack Query hooks, pt-BR helpers + AppShell/HomePage navigation) [paralelo após Task 1]
       └──► Task 10 (Web sheets: schedule-create, service-editor + batch recurrence, default-slots, constraint)
             └──► Task 11 (Web solver-options-panel, schedule-assignments-editor, WorshipSchedulingPage + App.tsx)
                   └──► Task 12 (Web RTL tests worship-scheduling-page.spec.tsx + full monorepo verification) ──► [Checkpoint 4]
```

## Task List

### Phase 1: Shared Contracts & Database Foundation
- [x] Task 1: Add `@comuniva/shared` contracts, validation schemas, WhatsApp formatters, and unit tests for `worship-scheduling`
- [x] Task 2: Add Prisma `worship-scheduling` models, `CHECK` constraints, partial unique indexes, and RLS SQL migration (deploy to Supabase)

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; Prisma client generated; `add_worship_scheduling_module` RLS migration applied on Supabase; `pnpm lint && pnpm typecheck` pass.

### Phase 2: Pure Domain Logic (Recurrence & Deterministic Solver)
- [x] Task 3: Implement pure monthly weekly-recurrence expander (`worship-scheduling.recurrence.ts`) and unit tests
- [x] Task 4: Implement pure deterministic solver (`worship-scheduling.solver.ts`: Options A/B/C, Minister→Vocal quota deduction, `SYMMETRIC`/`DEPENDENCY` pairs, diagnostics) and comprehensive unit tests

### Checkpoint: Pure Domain Logic (After Tasks 3–4)
- [x] Recurrence and full deterministic solver test suites pass cleanly with zero flakiness and verified determinism.

### Phase 3: Backend API (`apps/api`)
- [x] Task 5: Implement `WorshipSchedulingService` (Part 1: default slots, monthly schedules, services/batch/apply-default-slots, `worship-repertoire` facade) and unit tests
- [x] Task 6: Complete `WorshipSchedulingService` (Part 2: constraints, solver invocation, free manual editing, `COLLECTING`/`PUBLISHED` visibility gate) with ≥ 80% coverage
- [x] Task 7: Implement `WorshipSchedulingController`, `WorshipSchedulingModule`, and `AppModule` wiring (with controller unit tests & Swagger)
- [x] Task 8: Write Supertest E2E test suite (`apps/api/test/worship-scheduling.e2e-spec.ts`)

### Checkpoint: Backend API (After Tasks 5–8)
- [x] Unit tests (≥ 80% coverage on `worship-scheduling`), Supertest E2E, `build`, `lint`, and `typecheck` pass across `apps/api`.

### Phase 4: Mobile-First Web UI (`apps/web`)
- [x] Task 9: Add `worship-scheduling` API client, TanStack Query hooks, `pt-BR` helpers, and `AppShell`/`HomePage` entry points
- [x] Task 10: Implement modal sheets (`schedule-create-sheet`, `service-editor-sheet`, `default-slots-sheet`, `constraint-sheet`)
- [x] Task 11: Implement `SolverOptionsPanel`, `ScheduleAssignmentsEditor`, `/worship/schedules` (`WorshipSchedulingPage`), and route in `App.tsx`
- [x] Task 12: Write RTL test suite (`worship-scheduling-page.spec.tsx`) and run full monorepo verification

### Checkpoint: Complete (After Tasks 9–12)
- [x] All Success Criteria in `spec/SPEC-worship-scheduling.md` verified (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `prettier --check` on touched files, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`).

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Dupla contagem ou sub-abatimento na regra Ministro → Cota Vocal M/F | High | Centralizar matemática em `computeEffectiveVocalQuotas`, impedir `MINISTER + VOCAL` simultâneo no solver e emitir warning `REDUNDANT_MINISTER_VOCAL` / `VOCAL_QUOTA_EXCEEDED` na edição manual. |
| Acoplamento circular ou deadlock em `PAIR_WITH_MEMBER HARD` (`SYMMETRIC` / `DEPENDENCY`) | High | Validar ambos os sentidos do par no mesmo culto durante a busca/backtracking (incluindo cadeias transitivas curtas), deixando o par fora do culto quando não houver interseção viável e explicando em `unfilledSlots`/`suggestions`. |
| Contagem incorreta de `MAX_SERVICES_PER_MONTH` quando membro acumula 2 funções no mesmo culto | High | Rastrear conjuntos `Set<serviceId>` por membro (e não contagem bruta de `assignments`) no solver, no diagnóstico e nos testes unitários dedicados. |
| Opções `B` ou `C` clonarem a Opção `A` quando a equipe é restrita | Med | Deduplicar por assinatura canônica ordenada (`serviceId:functionId:teamMemberId`) e tentar alternativas válidas distintas antes de retornar `1`–`3` opções reais. |
| Vazamento de rascunhos A/B/C ou restrições de colegas para membros comuns durante `COLLECTING` | High | Filtrar `assignments: []`, `diagnostics: null` e `constraints` por `teamMemberId === access.teamMemberId` no serviço para não-gerentes, coberto em testes unitários e E2E. |
| `@Roles(ADMIN, LEADER)` bloquear `WorshipTeamRole.LEADER` com `ChurchRole.MEMBER` global | High | Omitir `@Roles(...)` no `WorshipSchedulingController`, delegando autorização híbrida ao `WorshipTeamService.resolveActorAccess` e verificando em E2E. |
| Regressão de `auth-flow.spec.tsx` por chamada extra na montagem de `HomePage` | Med | Não disparar queries extras na montagem de `HomePage` (apenas card/link estático para `/worship/schedules`), rodando `auth-flow.spec.tsx` na Task 9 e Task 12. |
| Fidelidade de `InMemoryPrismaService` no E2E para `@db.Date`, `$transaction` e índices únicos parciais | Med | Suportar `Date` (`YYYY-MM-DD`), callbacks `$transaction` e checagem dos índices únicos parciais + `P2002` no stub de `worship-scheduling.e2e-spec.ts`. |

## Open Questions

None — todas as decisões de produto e arquitetura foram resolvidas e aprovadas em [spec/SPEC-worship-scheduling.md](../spec/SPEC-worship-scheduling.md).
