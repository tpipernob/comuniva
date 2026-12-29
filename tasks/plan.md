# Implementation Plan: Abertura e Encerramento Automático de Cultos no Infantil (`kids-auto-sessions`)

Source spec: [spec/SPEC-kids-auto-sessions.md](../spec/SPEC-kids-auto-sessions.md) (aprovada em 2026-12-29)  
Base spec: [spec/SPEC-kids-checkin.md](../spec/SPEC-kids-checkin.md)  
Task checklist: [tasks/todo.md](./todo.md)

## Overview

Implementar a **BL-012** no módulo `kids-checkin`: uma grade semanal recorrente configurável por igreja (múltiplos cultos por dia, antecedência de abertura da recepção e horário de encerramento previsto no `Church.timezone`), abertura automática com botão **Abrir agora** (sem duplicidade na hora programada), encerramento inteligente em 2 estágios (imediato quando vazio; aguardando retirada até o último check-out ou teto de segurança `+2h`), prorrogação rápida **+30 min**, histórico limpo para sessões automáticas vazias e reconciliação sob demanda sem custo extra no **Google Cloud Run + Supabase + Vercel** (0 novas dependências NPM).

## Architecture Decisions

1. **Reconciliação sob demanda e concorrência segura (Google Cloud Run):** `reconcileChurchSessions(churchId, now?)` roda de forma idempotente no início de `listSessions`, `getSessionDetail`, `listMyChildrenCheckins`, `listAlerts` e `listPendingAlertsForBridge`. A trava contra duplicidade é garantida no PostgreSQL pelo índice único parcial `(church_id, schedule_id, session_date) WHERE schedule_id IS NOT NULL`, com captura de `P2002` em caso de corrida entre múltiplas instâncias. Zero worker/cron pago e compatível com _scale-to-zero_.
2. **Fuso horário nativo sem novas libs (`@comuniva/shared`):** helpers puros (`parseTimeToMinutes`, `subtractMinutesFromTime`, `zonedLocalToUtc`, `getZonedDateParts`, `computeNextScheduledKidsSession`) usam apenas `Intl.DateTimeFormat` nativo sobre `Church.timezone` (padrão `America/Sao_Paulo`), mantendo 0 novas dependências NPM.
3. **Encerramento em 2 estágios com integridade de auditoria e projeção:** `scheduledCloseAt` e `safetyCloseAt` (`+120 min`) são persistidos em UTC (`Timestamptz(6)`). Quando `activeCheckinsCount === 0` em `scheduledCloseAt`, encerra com `AUTO_ON_TIME`. Com crianças presentes, mantém `OPEN` (`isAwaitingCheckoutClose = true`), encerra na mesma transação no último check-out/cancelamento (`AUTO_AFTER_LAST_CHECKOUT`) ou ao atingir `safetyCloseAt` (`AUTO_SAFETY_CAP`), cancelando alertas `PENDING`/`DISPLAYED` sem fabricar check-out falso. `listPendingAlertsForBridge` passa a filtrar `session: { status: OPEN }`.
4. **Histórico limpo sem perder a trava de não-reabertura:** sessões vinculadas a `scheduleId` encerradas com `0` check-ins válidos (`CHECKED_IN` + `CHECKED_OUT` = 0) recebem `isHiddenFromHistory = true` — ficam ocultas da listagem padrão de `GET /api/v1/kids/sessions`, mas continuam no banco garantindo que a ocorrência `(scheduleId, sessionDate)` não reabra no mesmo dia.
5. **Contratos aditivos e orçamento de performance (`PERF.md`):** todas as mudanças em `KidsSessionSummaryDto`, `KidsSessionsListResponseDto` e `CreateKidsSessionSchema` são retrocompatíveis. Toda UI nova fica na rota `React.lazy` `/kids`, preservando o bundle inicial `≤ 200.00 kB gzip`.

## Task List

### Phase 1: Fundação Compartilhada & Banco de Dados

- [x] **Task 1:** Contratos Zod, enum `KidsSessionCloseReason` e helpers puros de timezone/janela/próximo culto (`@comuniva/shared`)
- [x] **Task 2:** Model Prisma `KidsServiceSchedule`, colunas aditivas em `KidsCheckinSession` e migration SQL com RLS, `CHECK`s e índices parciais (`apps/api/prisma`)

### Checkpoint 1: Fundação

- [x] `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared typecheck && pnpm --filter @comuniva/shared lint` passam
- [x] `pnpm --filter @comuniva/api prisma:generate` conclui sem erros e migration SQL revisada (RLS, `CHECK`s e índices parciais)

### Phase 2: Backend API (`apps/api`)

- [x] **Task 3:** CRUD da grade semanal (`/schedules`), antecipação (`open-now`), prorrogação (`extend`) e `autoCloseTime` opcional em `POST /sessions` + testes unitários
- [x] **Task 4:** Motor de reconciliação sob demanda (`reconcileChurchSessions`), encerramento em 2 estágios (pós-checkout/cancelamento e teto `+2h`), cancelamento de alertas, `isHiddenFromHistory` e filtro `OPEN` na ponte Holyrics + testes unitários
- [x] **Task 5:** Testes E2E Supertest do ciclo completo automático, 2 estágios, prorrogação, histórico limpo e isolamento multi-igreja (`kids-checkin.e2e-spec.ts`)

### Checkpoint 2: Backend

- [x] `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:cov && pnpm --filter @comuniva/api test:e2e && pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint` passam

### Phase 3: Frontend UX (`apps/web`)

- [x] **Task 6:** Cliente API, hooks TanStack Query, helpers de labels e `KidsScheduleSheet` com prévia ao vivo
- [x] **Task 7:** Integração em `KidsPage` (grade em `Configuração`, card próximo culto + **Abrir agora** + **Prorrogar +30 min** + banner `isAwaitingCheckoutClose` em `Culto & Salas`, selos no `Histórico`) + testes RTL

### Checkpoint 3: Frontend & Performance

- [x] `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint` passam
- [x] `pnpm --filter @comuniva/web build && pnpm perf:budget` confirmam bundle inicial `≤ 200.00 kB gzip`

### Phase 4: Verificação Final Integrada & Fechamento

- [x] **Task 8:** Verificação completa do monorepo, fold em `spec/SPEC-kids-checkin.md`, `SPEC-kids-auto-sessions.md` → `implemented` e `BL-012` → `Concluído` em `docs/backlog.md`

### Checkpoint 4: Pronto para entrega

- [x] Todos os critérios de sucesso de `SPEC-kids-auto-sessions.md` atendidos
- [ ] Pronto para revisão humana e commit/PR

## Risks and Mitigations

| Risk                                                       | Impact | Mitigation                                                                                                                                         |
| ---------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Corrida entre duas instâncias do Cloud Run ao abrir sessão | High   | Índice único parcial `(church_id, schedule_id, session_date) WHERE schedule_id IS NOT NULL` + captura `P2002` retornando fluxo sem erro            |
| Divergência de fuso horário sem biblioteca externa         | Med    | Helpers puros com `Intl.DateTimeFormat` testados com múltiplos timezones (`America/Sao_Paulo`, `UTC`) e bordas de meia-noite                       |
| Encerramento prematuro durante fila de retirada            | High   | Estágio 2 mantém sessão `OPEN` quando `activeCheckinsCount > 0`, fecha no último check-out/cancelamento e oferece **Prorrogar +30 min**            |
| Alertas órfãos enviados ao Holyrics após fechamento        | High   | Cancelamento transacional de alertas `PENDING`/`DISPLAYED` em todo fechamento + filtro `session: { status: OPEN }` em `listPendingAlertsForBridge` |
| Poluição do histórico em feriados ou cultos cancelados     | Low    | `isHiddenFromHistory = true` para sessões vinculadas à grade com `0` check-ins válidos, preservando a linha para impedir reabertura no dia         |
| Regressão no orçamento de bundle (`200.00 kB gzip`)        | Med    | 0 novas dependências NPM, código na rota lazy `/kids` e validação via `pnpm perf:budget`                                                           |

## Open Questions

- Nenhuma — todas as decisões foram fechadas na spec aprovada ([SPEC-kids-auto-sessions.md](../spec/SPEC-kids-auto-sessions.md)).
