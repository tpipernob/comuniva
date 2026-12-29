# Todo: Abertura e Encerramento Automático de Cultos no Infantil (`kids-auto-sessions`)

Plano técnico: [tasks/plan.md](./plan.md) · Spec aprovada: [spec/SPEC-kids-auto-sessions.md](../spec/SPEC-kids-auto-sessions.md)

---

## Phase 1: Fundação Compartilhada & Banco de Dados

### Task 1: Contratos Zod, enum `KidsSessionCloseReason` e helpers puros (`@comuniva/shared`)

**Description:** Estender `packages/shared/src/kids-checkin.ts` com o enum `KidsSessionCloseReason`, constantes (`KIDS_AUTO_SESSION_SAFETY_CAP_MINUTES = 120`, `DEFAULT_KIDS_SESSION_EXTEND_MINUTES = 30`, `DEFAULT_KIDS_OPEN_MINUTES_BEFORE = 30`), schemas Zod (`CreateKidsServiceScheduleSchema`, `UpdateKidsServiceScheduleSchema`, `ExtendKidsSessionSchema`, `autoCloseTime` opcional em `CreateKidsSessionSchema`, `includeHidden` em `ListKidsSessionsQuerySchema`), campos aditivos em `KidsSessionSummaryDtoSchema`/`KidsSessionsListResponseSchema` e helpers puros de timezone/janela/próximo culto usando `Intl.DateTimeFormat` nativo. Cobrir com testes unitários Vitest.

**Acceptance criteria:**

- [x] Validação Zod rejeita `autoCloseTime <= startTime` e `startTime - openMinutesBefore < 00:00` no mesmo dia local.
- [x] `KidsSessionSummaryDtoSchema` e `KidsSessionsListResponseSchema` permanecem retrocompatíveis com defaults seguros.
- [x] `parseTimeToMinutes`, `subtractMinutesFromTime`, `zonedLocalToUtc`, `getZonedDateParts` e `computeNextScheduledKidsSession` passam em testes Vitest cobrindo regras inativas, múltiplos cultos no dia e ocorrências já existentes/fechadas.

**Verification:**

- [x] Tests pass: `pnpm --filter @comuniva/shared test`
- [x] Build succeeds: `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared typecheck`
- [x] Lint clean: `pnpm --filter @comuniva/shared lint`

**Dependencies:** None

**Files likely touched:**

- `packages/shared/src/kids-checkin.ts`
- `packages/shared/src/kids-checkin.spec.ts`

**Estimated scope:** Small (2 files)

---

### Task 2: Model Prisma `KidsServiceSchedule`, colunas em `KidsCheckinSession` e migration SQL

**Description:** Adicionar o enum `KidsSessionCloseReason`, o model `KidsServiceSchedule` (`kids_service_schedules`), a relação inversa em `Church` e os campos aditivos em `KidsCheckinSession` em `apps/api/prisma/schema.prisma`. Criar a migration SQL aditiva com `ENABLE ROW LEVEL SECURITY` em `public.kids_service_schedules`, `CHECK` constraints imutáveis, índice da FK `schedule_id`, índice único parcial `(church_id, schedule_id, session_date) WHERE schedule_id IS NOT NULL` e índice parcial `(church_id, scheduled_close_at) WHERE status = 'OPEN' AND scheduled_close_at IS NOT NULL`.

**Acceptance criteria:**

- [x] `KidsServiceSchedule` e colunas aditivas em `KidsCheckinSession` refletem exatamente a spec aprovada.
- [x] Migration SQL inclui RLS sem políticas permissivas para `anon`/`authenticated`, `CHECK` constraints imutáveis e ambos os índices parciais.
- [x] `prisma:generate` conclui sem erros.

**Verification:**

- [x] Generate succeeds: `pnpm --filter @comuniva/api prisma:generate`
- [x] Manual check: revisar SQL da migration para confirmar RLS, FKs, `CHECK` constraints e índices parciais.

**Dependencies:** Task 1

**Files likely touched:**

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/<timestamp>_add_kids_auto_sessions/migration.sql`

**Estimated scope:** Small (2 files)

---

### Checkpoint 1: Fundação

- [x] `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared typecheck && pnpm --filter @comuniva/shared lint` passam
- [x] `pnpm --filter @comuniva/api prisma:generate` conclui sem erros
- [x] Migration SQL revisada com RLS, `CHECK`s e índices parciais

---

## Phase 2: Backend API (`apps/api`)

### Task 3: CRUD de grade semanal (`/schedules`), `open-now`, `extend` e `autoCloseTime` em `POST /sessions`

**Description:** Implementar no `KidsCheckinService` e `KidsCheckinController` (com rotas estáticas antes de dinâmicas) os endpoints `GET/POST /api/v1/kids/schedules`, `PATCH/DELETE /api/v1/kids/schedules/:id`, `POST /api/v1/kids/schedules/:id/open-now` e `POST /api/v1/kids/sessions/:sessionId/extend`. Atualizar `openSession` para aceitar `autoCloseTime` opcional e calcular `scheduledCloseAt`/`safetyCloseAt` no `Church.timezone`. Cobrir RBAC e validações com testes unitários.

**Acceptance criteria:**

- [x] `POST/PATCH/DELETE /schedules` exigem `canManageKids` (`VOLUNTEER` recebe `403`); `GET /schedules`, `open-now` e `extend` aceitam `canOperateKids`.
- [x] `open-now` cria a sessão vinculada a `(scheduleId, sessionDate)` com `openedAutomatically = false` (idempotente se já `OPEN`; `409` se já `CLOSED` hoje).
- [x] `extend` desloca `scheduledCloseAt` (a partir de `max(scheduledCloseAt, now)`) e `safetyCloseAt` em `minutes` (`15..120`, padrão `30`) e acumula `extendedMinutesTotal`.

**Verification:**

- [x] Tests pass: `pnpm --filter @comuniva/api test -- kids-checkin`
- [x] Typecheck & lint: `pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint`

**Dependencies:** Task 1, Task 2

**Files likely touched:**

- `apps/api/src/modules/kids-checkin/kids-checkin.service.ts`
- `apps/api/src/modules/kids-checkin/kids-checkin.controller.ts`
- `apps/api/src/modules/kids-checkin/kids-checkin.service.spec.ts`
- `apps/api/src/modules/kids-checkin/kids-checkin.controller.spec.ts`

**Estimated scope:** Medium (4 files)

---

### Task 4: Reconciliação sob demanda, encerramento em 2 estágios, histórico limpo e filtro Holyrics

**Description:** Implementar `reconcileChurchSessions(churchId, now?)` idempotente (captura `P2002` na criação automática) e acioná-la no início de `listSessions`, `getSessionDetail`, `listMyChildrenCheckins`, `listAlerts` e `listPendingAlertsForBridge`. Atualizar `closeSession` (grava `MANUAL`, cancela alertas ativos e define `isHiddenFromHistory`), `checkoutCheckin` e `cancelCheckin` (encerramento `AUTO_AFTER_LAST_CHECKOUT` na mesma transação quando após `scheduledCloseAt` e sem `CHECKED_IN` restantes), `listSessions` (filtra `isHiddenFromHistory = false` por padrão e retorna `nextScheduledSession`) e `listPendingAlertsForBridge` (filtra `session: { status: OPEN }`). Cobrir todos os cenários com testes unitários.

**Acceptance criteria:**

- [x] Reconciliação abre regra dentro de `[openAt, scheduledCloseAt)`, ignora ocorrências já existentes/encerradas e captura `P2002` em concorrência.
- [x] Estágio 1 encerra com `AUTO_ON_TIME` quando `activeCheckinsCount === 0`; Estágio 2 mantém `OPEN` (`isAwaitingCheckoutClose = true`), encerra com `AUTO_AFTER_LAST_CHECKOUT` no último check-out/cancelamento ou com `AUTO_SAFETY_CAP` no teto `+2h` (cancelando alertas ativos sem fabricar check-out falso).
- [x] Sessões vinculadas a `scheduleId` encerradas com `0` check-ins válidos recebem `isHiddenFromHistory = true` e ficam ocultas de `listSessions` por padrão.
- [x] `listPendingAlertsForBridge` filtra `session: { status: OPEN }`.

**Verification:**

- [x] Tests pass: `pnpm --filter @comuniva/api test -- kids-checkin`
- [x] Build & typecheck: `pnpm --filter @comuniva/api build && pnpm --filter @comuniva/api typecheck`

**Dependencies:** Task 3

**Files likely touched:**

- `apps/api/src/modules/kids-checkin/kids-checkin.service.ts`
- `apps/api/src/modules/kids-checkin/kids-checkin.service.spec.ts`

**Estimated scope:** Small (2 files)

---

### Task 5: Testes E2E Supertest do ciclo automático (`kids-checkin.e2e-spec.ts`)

**Description:** Estender o mock em memória e os cenários de `apps/api/test/kids-checkin.e2e-spec.ts` para suportar `kidsServiceSchedule` e os novos campos de `kidsCheckinSession`, validando criação da grade, abertura automática idempotente, `open-now`, encerramento em 2 estágios (último check-out e teto `+2h`), prorrogação `+30 min`, `isHiddenFromHistory`, cancelamento de alertas ativos e isolamento `churchA` vs `churchB`.

**Acceptance criteria:**

- [x] Fluxo ponta a ponta passa com `supertest` (grade → abertura → check-in → aguardando retirada → último check-out fecha → não reabre no mesmo dia).
- [x] `churchB` não visualiza, edita nem remove regras ou sessões de `churchA`.
- [x] `VOLUNTEER` recebe `403` no CRUD de schedules mas consegue `open-now` e `extend`.

**Verification:**

- [x] E2E passes: `pnpm --filter @comuniva/api test:e2e -- kids-checkin`

**Dependencies:** Task 4

**Files likely touched:**

- `apps/api/test/kids-checkin.e2e-spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint 2: Backend

- [x] `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:cov && pnpm --filter @comuniva/api test:e2e && pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint` passam

---

## Phase 3: Frontend UX (`apps/web`)

### Task 6: Cliente API, hooks TanStack Query, helpers e `KidsScheduleSheet`

**Description:** Adicionar chamadas tipadas para `/schedules`, `/schedules/:id`, `/schedules/:id/open-now`, `/sessions/:sessionId/extend` e suporte a `autoCloseTime`/`includeHidden` em `kids-api.ts` e os hooks correspondentes em `kids-hooks.ts` (com invalidação segmentada). Adicionar labels pt-BR (dias da semana e motivos de encerramento automático) em `kids-helpers.ts` e criar `kids-schedule-sheet.tsx` para criar/editar regras com prévia ao vivo (`"Abre às 09:00 · Culto às 09:30 · Encerra às 12:00"`).

**Acceptance criteria:**

- [x] `kids-api.ts` valida respostas com schemas Zod de `@comuniva/shared`.
- [x] Hooks invalidam `schedules`, `sessions` e `sessionDetail` após mutações.
- [x] `KidsScheduleSheet` valida `autoCloseTime > startTime` e `openAt >= 00:00` e exibe prévia ao vivo clara em `pt-BR`.

**Verification:**

- [x] Typecheck & lint: `pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 1, Task 3

**Files likely touched:**

- `apps/web/src/features/kids/kids-api.ts`
- `apps/web/src/features/kids/kids-hooks.ts`
- `apps/web/src/features/kids/kids-helpers.ts`
- `apps/web/src/features/kids/kids-schedule-sheet.tsx`

**Estimated scope:** Medium (4 files)

---

### Task 7: Integração em `KidsPage` e testes RTL

**Description:** Integrar na aba **Configuração** (`canManageKids`) o card **Programação automática de cultos** (listar, criar, editar, pausar/ativar e excluir via `KidsScheduleSheet`). Na aba **Culto & Salas**, exibir card do próximo culto programado + botão **Abrir agora** quando não houver sessão aberta, campo opcional **Encerramento automático às** no formulário de culto avulso, resumo do horário + botão **Prorrogar +30 min** no culto aberto e banner âmbar quando `isAwaitingCheckoutClose === true`. Na aba **Histórico**, exibir selo discreto do modo de encerramento automático. Cobrir com testes RTL em `kids-page.spec.tsx`.

**Acceptance criteria:**

- [x] `canManageKids` gerencia a grade semanal na aba **Configuração**; `VOLUNTEER` não vê esse controle.
- [x] Sem sessão aberta, exibe o próximo culto programado com botão **Abrir agora** e opção **Abrir culto avulso** com `autoCloseTime` opcional.
- [x] Banner âmbar de `isAwaitingCheckoutClose` exibe contagem de crianças restantes e botões **Prorrogar +30 min** e **Encerrar agora**.
- [x] Testes RTL cobrem configuração, **Abrir agora**, banner aguardando retirada, prorrogação e selos no Histórico.

**Verification:**

- [x] Tests pass: `pnpm --filter @comuniva/web test -- kids-page`
- [x] Bundle budget: `pnpm --filter @comuniva/web build && pnpm perf:budget`

**Dependencies:** Task 6

**Files likely touched:**

- `apps/web/src/features/kids/kids-page.tsx`
- `apps/web/src/features/kids/kids-page.spec.tsx`

**Estimated scope:** Small (2 files)

---

### Checkpoint 3: Frontend & Performance

- [x] `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint` passam
- [x] `pnpm --filter @comuniva/web build && pnpm perf:budget` confirmam bundle inicial `≤ 200.00 kB gzip`

---

## Phase 4: Verificação Final Integrada & Fechamento

### Task 8: Verificação completa do monorepo e atualização das specs/backlog

**Description:** Executar todas as verificações do monorepo (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`, `pnpm perf:budget` e `prettier --check` nos arquivos alterados). Marcar critérios de sucesso em `spec/SPEC-kids-auto-sessions.md` (`Status: implemented`), consolidar o incremento em `spec/SPEC-kids-checkin.md` e atualizar `BL-012` para `Concluído` em `docs/backlog.md`.

**Acceptance criteria:**

- [x] Build, lint, typecheck, unit tests, E2E e bundle budget passam com código `0`.
- [x] `SPEC-kids-auto-sessions.md` marcado como `implemented`, resumo incorporado em `SPEC-kids-checkin.md` e `BL-012` marcado como `Concluído` em `docs/backlog.md`.

**Verification:**

- [x] `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e && pnpm perf:budget`

**Dependencies:** Task 1–7

**Files likely touched:**

- `spec/SPEC-kids-auto-sessions.md`
- `spec/SPEC-kids-checkin.md`
- `docs/backlog.md`
- `tasks/plan.md`
- `tasks/todo.md`

**Estimated scope:** Small (documentação e validação)

---

### Checkpoint 4: Pronto para entrega

- [x] Todos os critérios de sucesso de `SPEC-kids-auto-sessions.md` atendidos
- [x] Bundle inicial dentro do budget (`≤ 200.00 kB gzip`)
- [x] Pronto para revisão humana e commit/PR
