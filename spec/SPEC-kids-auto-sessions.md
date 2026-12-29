# Spec Delta: Automatic Kids Check-in Sessions & Weekly Schedule (`kids-auto-sessions`)

- **Module id:** `kids-auto-sessions` _(Delta Spec sobre `kids-checkin` — [SPEC-kids-checkin.md](./SPEC-kids-checkin.md))_
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md)), `kids-checkin` ([SPEC-kids-checkin.md](./SPEC-kids-checkin.md))
- **Status:** implemented (2026-12-29)
- **Backlog:** `BL-012` em [docs/backlog.md](../docs/backlog.md)

---

## Objective

Permitir que o Ministério Infantil abra e encerre sessões de check-in automaticamente com base em uma **grade semanal recorrente** configurável por igreja (no `timezone` da igreja, padrão `America/Sao_Paulo`), reduzindo o risco de cultos esquecidos abertos ou atrasos na recepção sem adicionar custos de infraestrutura ao **Google Cloud Run + Supabase + Vercel**.

---

## Resolved Decisions (from `/grill-me`)

1. **Grade semanal recorrente:** configurada na aba **Configuração** de `/kids` (junto com _Salas_ e _Equipe_), permitindo múltiplos cultos no mesmo dia e ativar/pausar cada regra sem excluir, mais abertura manual para cultos avulsos/especiais.
2. **Campos de horário por regra:** horário do culto (`startTime`, ex.: `09:30`), antecedência de abertura da recepção (`openMinutesBefore`, ex.: `30 min` → abre às `09:00`) e horário de encerramento previsto (`autoCloseTime`, ex.: `12:00`), exibindo prévia clara na tela.
3. **Encerramento inteligente em 2 estágios:** fecha imediatamente no horário previsto se houver `0` crianças presentes; se ainda houver crianças `CHECKED_IN`, mantém aberto aguardando retirada (fechando logo após o último check-out) com um **teto máximo de segurança de `+2h`** após o encerramento previsto (deslocado junto em prorrogações).
4. **Histórico limpo:** sessões automáticas encerradas com `0` check-ins válidos no total (ex.: feriado ou culto cancelado) não poluem a aba **Histórico**, sendo ocultadas da listagem padrão enquanto preservam o controle interno contra reabertura na mesma data.
5. **Controle manual e exceções:** encerrar manualmente antes da hora nunca reabre aquela ocorrência no mesmo dia; durante um culto em andamento é possível **Prorrogar +30 min**; e ao abrir um culto avulso manual é possível informar opcionalmente um `autoCloseTime`.
6. **Permissões:** `ADMIN` e `LEADER` do Infantil (`canManageKids`) gerenciam a grade semanal; voluntários, líderes e admins (`canOperateKids`) podem **Abrir agora**, **Prorrogar +30 min** e **Encerrar manualmente**.
7. **Experiência sem culto aberto:** a aba **Culto & Salas** exibe o próximo culto programado (ex.: _"Culto Domingo Manhã · abre às 09:00"_) com botão **Abrir agora** (antecipando a mesma ocorrência sem duplicar no horário programado), além de **Abrir culto avulso**.
8. **Arquitetura sem custo extra (Google Cloud Run):** reconciliação automática **sob demanda** e idempotente nos acessos ao módulo Infantil e na ponte Holyrics, com trava/constraint única no PostgreSQL — compatível com _scale-to-zero_ e múltiplas instâncias, com **zero novas dependências NPM** e sem cron/worker pago.

---

## Current Behavior

Em [SPEC-kids-checkin.md](./SPEC-kids-checkin.md):

- Sessões (`kids_checkin_sessions`) são criadas e encerradas exclusivamente de forma manual (`POST /api/v1/kids/sessions` e `PATCH /api/v1/kids/sessions/:sessionId/close`).
- `closeSession` exige `forceCloseWithActiveCheckins: true` quando ainda existem crianças `CHECKED_IN`, mas não cancela alertas `PENDING`/`DISPLAYED` residuais da sessão ao encerrar.
- `listPendingAlertsForBridge` busca alertas `PENDING` da igreja sem filtrar se a sessão pai está `OPEN`.
- Não existe tabela de grade semanal nem reconciliação automática de abertura/fechamento.

---

## New Behavior

### 1. Grade semanal recorrente (`kids_service_schedules`)

- Cada igreja pode cadastrar múltiplas regras semanais ativas ou pausadas:
  - `title` (`2..100` caracteres, ex.: `"Culto Domingo Manhã"`)
  - `dayOfWeek` (`0..6`, onde `0 = Domingo`, `6 = Sábado`)
  - `startTime` (`HH:MM`, ex.: `"09:30"`)
  - `openMinutesBefore` (`0..180` minutos inteiros, padrão `30`)
  - `autoCloseTime` (`HH:MM`, deve ser estritamente posterior a `startTime` no mesmo dia local; e `startTime - openMinutesBefore` deve permanecer `>= 00:00` no mesmo dia local)
  - `isActive` (boolean, padrão `true`)
  - `displayOrder` (`0..999`, padrão `0`)
  - `notes` (opcional, até `500` caracteres)
- Toda interpretação de data, dia da semana e horário usa `Church.timezone` (padrão `America/Sao_Paulo`).

### 2. Abertura automática e antecipação (`Abrir agora`)

- Uma regra ativa abre automaticamente uma sessão quando `openAt <= now < scheduledCloseAt` na data local atual (`sessionDate`), **desde que** não exista nenhuma sessão para `(churchId, scheduleId, sessionDate)` (seja `OPEN` ou `CLOSED`).
- A sessão criada automaticamente registra:
  - `scheduleId = rule.id`
  - `sessionDate = YYYY-MM-DD` (data local no `Church.timezone`)
  - `startTime = rule.startTime`
  - `openedAutomatically = true`
  - `scheduledCloseAt =` instante UTC correspondente a `sessionDate + rule.autoCloseTime` no `Church.timezone`
  - `safetyCloseAt = scheduledCloseAt + 120 minutos`
- Quando não houver culto aberto e for **o próprio dia do culto** (`isToday === true`), a equipe vê o botão **Abrir agora** no próximo culto programado (`POST /api/v1/kids/schedules/:id/open-now`, bloqueado com `409` fora do dia), sempre pedindo confirmação em modal antes de abrir:
  - Cria a sessão vinculada a `scheduleId` + `sessionDate` da próxima ocorrência com `openedAutomatically = false`, herdando `scheduledCloseAt` e `safetyCloseAt` — impedindo qualquer duplicidade quando chegar o horário programado.
  - Se a ocorrência já existir (por exemplo, clique duplo ou outra aba abriu antes), retorna a sessão existente (`200`/`201` idempotente) se estiver `OPEN`, ou `409 CONFLICT` se já tiver sido encerrada hoje.
- **Desfazer abertura acidental (`DELETE /api/v1/kids/sessions/:sessionId`):** enquanto a sessão estiver `OPEN` com `0` check-ins válidos (`CHECKED_IN` + `CHECKED_OUT` = 0) e ainda **antes** de `opensAt` (para cultos da grade; a qualquer momento com `0` check-ins para cultos avulsos), `canCancelOpening = true` libera o botão **Cancelar abertura** (com modal de confirmação próprio), que apaga a sessão sem sujar o Histórico e libera a abertura automática para disparar normalmente na hora certa.
- **Abrir culto avulso (`POST /api/v1/kids/sessions`):** continua funcionando normalmente e aceita opcionalmente `autoCloseTime` (`HH:MM`, posterior a `startTime` quando informado). Quando informado, calcula `scheduledCloseAt` e `safetyCloseAt = scheduledCloseAt + 120 minutos` no `Church.timezone`.

### 3. Encerramento automático inteligente em 2 estágios

Aplicado a toda sessão `OPEN` que possua `scheduledCloseAt !== null`:

- **Estágio 1 — Horário previsto atingido (`now >= scheduledCloseAt`):**
  - Se `activeCheckinsCount === 0` (`status = 'CHECKED_IN'`): encerra imediatamente (`status = CLOSED`, `closedAt = now`, `closedByUserId = null`, `closeReason = AUTO_ON_TIME`) e cancela eventuais alertas `PENDING`/`DISPLAYED` residuais da sessão.
  - Se `activeCheckinsCount > 0`: **não encerra**. A sessão permanece `OPEN` com `isAwaitingCheckoutClose = true` na API e banner âmbar discreto na UI (_"Horário previsto encerrado às HH:MM — aguardando retirada de X criança(s)"_) com botões **Prorrogar +30 min** e **Encerrar agora**.
- **Estágio 2 — Aguardando retirada (`activeCheckinsCount > 0` após `scheduledCloseAt`):**
  - **Último check-out:** em `checkoutCheckin` (e também em `cancelCheckin`, caso o último `CHECKED_IN` tenha sido cancelado por engano), dentro da mesma transação: se a sessão possuir `scheduledCloseAt !== null`, `now >= scheduledCloseAt` e o número restante de `CHECKED_IN` for `0`, encerra automaticamente a sessão (`status = CLOSED`, `closedAt = now`, `closeReason = AUTO_AFTER_LAST_CHECKOUT`).
  - **Teto máximo de segurança (`now >= safetyCloseAt`, padrão `+2h` após `scheduledCloseAt`):** encerra automaticamente (`status = CLOSED`, `closedAt = now`, `closedByUserId = null`, `closeReason = AUTO_SAFETY_CAP`), cancela todos os alertas `PENDING`/`DISPLAYED` da sessão e **não fabrica check-out falso** (os registros `KidsCheckin` permanecem `CHECKED_IN` para auditoria real). Como a Home dos pais filtra `session.status = OPEN`, o card **"Em sala"** desaparece automaticamente para os responsáveis.

### 4. Prorrogação e encerramento manual antecipado

- **Prorrogar (`POST /api/v1/kids/sessions/:sessionId/extend`):** acessível a `canOperateKids`, disponível para sessões `OPEN`. Desloca `scheduledCloseAt` e `safetyCloseAt` para frente em `minutes` (`15..120`, padrão `30`). Se a sessão não tinha `scheduledCloseAt`, define `base = now` e aplica `+minutes` / `safetyCloseAt = scheduledCloseAt + 120 min`. Se já tinha `scheduledCloseAt`, soma sobre `max(scheduledCloseAt, now)` para garantir efeito real imediato mesmo se já estava atrasada. Incrementa `extendedCount` e `extendedMinutesTotal` (ou deriva apenas pelas datas + `extendedMinutesTotal`).
- **Encerramento manual (`PATCH /api/v1/kids/sessions/:sessionId/close`):** grava `closeReason = MANUAL` e `closedByUserId = actor.userId`, e passa a cancelar alertas `PENDING`/`DISPLAYED` da sessão na mesma transação. Quando a sessão é vinculada a `scheduleId`, o registro permanece no banco impedindo reabertura automática na mesma data.

### 5. Histórico limpo (`isHiddenFromHistory`)

- Sempre que uma sessão vinculada a `scheduleId` (`scheduleId !== null`) é encerrada (automaticamente ou manualmente) com **`0` check-ins válidos no total** (contando `CHECKED_IN` + `CHECKED_OUT`, ignorando `CANCELLED`), o backend grava `isHiddenFromHistory = true`.
- `GET /api/v1/kids/sessions` oculta por padrão sessões com `isHiddenFromHistory = true`, mantendo o registro no banco para que a constraint única `(church_id, schedule_id, session_date)` continue bloqueando reabertura automática no mesmo dia.
- Opcionalmente, `GET /api/v1/kids/sessions?includeHidden=true` permite inspeção futura sem mudar o comportamento padrão.

### 6. Reconciliação sob demanda (`reconcileChurchSessions`) e ponte Holyrics

- Função interna idempotente `reconcileChurchSessions(churchId: string, now?: Date)` no `KidsCheckinService`:
  1. Carrega `church.timezone`, regras ativas em `kids_service_schedules` e sessões `OPEN` com `scheduledCloseAt <= now` (consulta indexada).
  2. Fecha sessões elegíveis ao Estágio 1 (`activeCheckinsCount === 0` → `AUTO_ON_TIME`) e ao teto de segurança (`now >= safetyCloseAt` → `AUTO_SAFETY_CAP`), cancelando alertas `PENDING`/`DISPLAYED` na mesma transação e marcando `isHiddenFromHistory = true` quando vinculadas a `scheduleId` e sem check-ins válidos.
  3. Para cada regra ativa cuja janela `[openAt, scheduledCloseAt)` contém `now`, tenta criar a sessão de forma idempotente; se houver corrida entre duas instâncias do Cloud Run, captura `P2002` (violação de unicidade) e segue normalmente sem erro.
- Chamada automaticamente no início de:
  - `listSessions`
  - `getSessionDetail`
  - `listMyChildrenCheckins`
  - `listAlerts`
  - `listPendingAlertsForBridge`
- `listPendingAlertsForBridge` passa a filtrar `session: { status: PrismaKidsSessionStatus.OPEN }` para nunca projetar alertas de uma sessão já encerrada.

---

## Data Model & Database Security (`apps/api/prisma`)

### Novo Enum

```prisma
enum KidsSessionCloseReason {
  MANUAL
  AUTO_ON_TIME
  AUTO_AFTER_LAST_CHECKOUT
  AUTO_SAFETY_CAP

  @@map("kids_session_close_reason")
}
```

### Nova Tabela: `kids_service_schedules`

```prisma
model KidsServiceSchedule {
  id                String   @id @default(uuid()) @db.Uuid
  churchId          String   @map("church_id") @db.Uuid
  title             String   @db.VarChar(100)
  dayOfWeek         Int      @map("day_of_week") @db.SmallInt
  startTime         String   @map("start_time") @db.VarChar(5)
  openMinutesBefore Int      @default(30) @map("open_minutes_before") @db.SmallInt
  autoCloseTime     String   @map("auto_close_time") @db.VarChar(5)
  isActive          Boolean  @default(true) @map("is_active")
  displayOrder      Int      @default(0) @map("display_order") @db.SmallInt
  notes             String?  @db.VarChar(500)
  createdAt         DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt         DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church   Church               @relation(fields: [churchId], references: [id], onDelete: Restrict)
  sessions KidsCheckinSession[]

  @@index([churchId, isActive, dayOfWeek, startTime])
  @@map("kids_service_schedules")
}
```

### Alterações aditivas em `KidsCheckinSession` (`kids_checkin_sessions`)

```prisma
  scheduleId            String?                 @map("schedule_id") @db.Uuid
  autoCloseTime         String?                 @map("auto_close_time") @db.VarChar(5)
  scheduledCloseAt      DateTime?               @map("scheduled_close_at") @db.Timestamptz(6)
  safetyCloseAt         DateTime?               @map("safety_close_at") @db.Timestamptz(6)
  openedAutomatically   Boolean                 @default(false) @map("opened_automatically")
  closeReason           KidsSessionCloseReason? @map("close_reason")
  isHiddenFromHistory   Boolean                 @default(false) @map("is_hidden_from_history")
  extendedMinutesTotal  Int                     @default(0) @map("extended_minutes_total") @db.SmallInt

  schedule KidsServiceSchedule? @relation(fields: [scheduleId], references: [id], onDelete: SetNull)
```

Relação inversa adicionada em `Church`:

```prisma
  kidsServiceSchedules KidsServiceSchedule[]
```

### Segurança & Constraints SQL (Migration aditiva)

1. `ALTER TABLE "public"."kids_service_schedules" ENABLE ROW LEVEL SECURITY;` (sem políticas permissivas para `anon` ou `authenticated`).
2. `CHECK` constraints imutáveis (sem `NOW()`/`CURRENT_DATE`):
   - `kids_service_schedules`:
     - `CHECK ("day_of_week" BETWEEN 0 AND 6)`
     - `CHECK ("open_minutes_before" BETWEEN 0 AND 180)`
     - `CHECK ("display_order" BETWEEN 0 AND 999)`
     - `CHECK ("start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`
     - `CHECK ("auto_close_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`
     - `CHECK ("auto_close_time" > "start_time")`
   - `kids_checkin_sessions`:
     - `CHECK ("auto_close_time" IS NULL OR "auto_close_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`
     - `CHECK ("safety_close_at" IS NULL OR "scheduled_close_at" IS NULL OR "safety_close_at" >= "scheduled_close_at")`
     - `CHECK ("extended_minutes_total" >= 0)`
3. Índices:
   - `CREATE INDEX "kids_checkin_sessions_schedule_id_idx" ON "public"."kids_checkin_sessions" ("schedule_id");`
   - Índice único parcial contra duplicidade por ocorrência:
     ```sql
     CREATE UNIQUE INDEX "kids_checkin_sessions_schedule_date_uidx"
       ON "public"."kids_checkin_sessions" ("church_id", "schedule_id", "session_date")
       WHERE "schedule_id" IS NOT NULL;
     ```
   - Índice parcial para reconciliação rápida de sessões abertas com prazo:
     ```sql
     CREATE INDEX "kids_checkin_sessions_open_auto_close_idx"
       ON "public"."kids_checkin_sessions" ("church_id", "scheduled_close_at")
       WHERE "status" = 'OPEN' AND "scheduled_close_at" IS NOT NULL;
     ```

---

## API Contracts & Shared Helpers

### Novos endpoints em `/api/v1/kids` (rotas estáticas antes de dinâmicas)

| Método   | Rota                                      | Acesso           | Status      | Descrição                                                                          |
| -------- | ----------------------------------------- | ---------------- | ----------- | ---------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/kids/schedules`                  | `canOperateKids` | `200`       | Lista regras semanais configuradas + `nextScheduledSession` calculado.             |
| `POST`   | `/api/v1/kids/schedules`                  | `canManageKids`  | `201`       | Cria regra semanal recorrente (valida `openAt >= 00:00` e `close > startTime`).    |
| `PATCH`  | `/api/v1/kids/schedules/:id`              | `canManageKids`  | `200`       | Edita, reordena ou ativa/pausa uma regra semanal.                                  |
| `DELETE` | `/api/v1/kids/schedules/:id`              | `canManageKids`  | `204`       | Remove regra semanal (`sessions.scheduleId` vira `NULL` via `ON DELETE SET NULL`). |
| `POST`   | `/api/v1/kids/schedules/:id/open-now`     | `canOperateKids` | `201`/`200` | Antecipa a ocorrência do próprio dia (`409` fora do dia) sem duplicar depois.      |
| `DELETE` | `/api/v1/kids/sessions/:sessionId`        | `canOperateKids` | `204`       | Cancela abertura acidental (`0` check-ins e antes de `opensAt` se da grade).       |
| `POST`   | `/api/v1/kids/sessions/:sessionId/extend` | `canOperateKids` | `200`       | Prorroga `scheduledCloseAt` e `safetyCloseAt` (`minutes: 15..120`, padrão `30`).   |

### Alterações aditivas e retrocompatíveis em endpoints existentes

- `POST /api/v1/kids/sessions`: aceita `autoCloseTime?: string | null` (`HH:MM`, deve ser `> startTime` quando ambos informados).
- `GET /api/v1/kids/sessions`: aceita `includeHidden?: boolean` (padrão `false`) e retorna também `nextScheduledSession?: NextScheduledKidsSessionDto | null` na resposta `KidsSessionsListResponseDto`.
- `KidsSessionSummaryDto` recebe campos aditivos com defaults seguros:
  - `scheduleId: string | null`
  - `autoCloseTime: string | null`
  - `scheduledCloseAt: string | null`
  - `safetyCloseAt: string | null`
  - `openedAutomatically: boolean`
  - `closeReason: KidsSessionCloseReason | null`
  - `isAwaitingCheckoutClose: boolean`
  - `isHiddenFromHistory: boolean`
  - `extendedMinutesTotal: number`
  - `canCancelOpening: boolean`
  - `scheduledOpenTime: string | null`

### Helpers puros em `packages/shared/src/kids-checkin.ts` (zero novas libs, `Intl.DateTimeFormat`)

- `KIDS_AUTO_SESSION_SAFETY_CAP_MINUTES = 120`
- `DEFAULT_KIDS_SESSION_EXTEND_MINUTES = 30`
- `DEFAULT_KIDS_OPEN_MINUTES_BEFORE = 30`
- `parseTimeToMinutes(time: string): number`
- `subtractMinutesFromTime(time: string, minutes: number): string` (para prévia `"Abre às 09:00"`)
- `zonedLocalToUtc(dateIso: string, time: string, timeZone: string): Date`
- `getZonedDateParts(now: Date, timeZone: string): { dateIso: string; dayOfWeek: number; minutesOfDay: number }`
- `computeNextScheduledKidsSession(schedules, now, timeZone, existingOccurrenceKeys): NextScheduledKidsSessionDto | null`

---

## Frontend UX (`apps/web/src/features/kids`)

Textos em `pt-BR`, mobile-first (390px+):

1. **Aba `Configuração` (`canManageKids`):**
   - Novo card **Programação automática de cultos** (junto com _Salas_ e _Equipe_).
   - Lista cada regra com dia da semana, título, faixa clara (**"Abre às 09:00 · Culto às 09:30 · Encerra às 12:00"**), badge **Ativo/Pausado** e ações **Editar**, **Pausar/Ativar** e **Excluir**.
   - `KidsScheduleSheet` para criar/editar regra com prévia ao vivo do horário de abertura da recepção.
2. **Aba `Culto & Salas` (`canOperateKids`):**
   - Sem culto aberto: exibe card destacado do **próximo culto programado** (ex.: _"Próximo culto automático: Culto Domingo Manhã · abre às 09:00"_) com botão **Abrir agora**, além do botão **Abrir culto avulso** (formulário com campo opcional **Encerramento automático às**).
   - Com culto aberto e horário programado: exibe resumo discreto do horário de encerramento (ex.: _"Encerra às 12:00"_) e botão **Prorrogar +30 min**.
   - Quando `isAwaitingCheckoutClose === true` (após `scheduledCloseAt` com crianças ainda presentes): exibe **banner âmbar** com contagem de crianças restantes (_"Horário previsto encerrado às 12:00 — aguardando retirada de X criança(s)"_) e ações rápidas **Prorrogar +30 min** e **Encerrar agora**.
3. **Aba `Histórico`:**
   - Sessões automáticas com `0` check-ins válidos (`isHiddenFromHistory = true`) não aparecem na lista.
   - Sessões encerradas exibem selo discreto do modo de encerramento quando automático (**"Encerrado automaticamente"**, **"Após última retirada"** ou **"Teto de segurança"**).

---

## Testing Strategy

- **`@comuniva/shared` (`packages/shared/src/kids-checkin.spec.ts`, Vitest):**
  - Validação Zod (`CreateKidsServiceScheduleSchema`, `UpdateKidsServiceScheduleSchema`, `ExtendKidsSessionSchema`, `autoCloseTime > startTime`, `startTime - openMinutesBefore >= 00:00`).
  - Helpers puros (`zonedLocalToUtc`, `getZonedDateParts`, `subtractMinutesFromTime`, `computeNextScheduledKidsSession` pulando ocorrências já existentes/fechadas e regras inativas).
- **Backend Unitários (`apps/api/src/modules/kids-checkin/*.spec.ts`, Jest — cobertura ≥ 80%):**
  - RBAC (`canManageKids` para CRUD de schedules; `VOLUNTEER` pode `open-now` e `extend`, mas recebe `403` em CRUD de schedules).
  - Abertura automática dentro da janela `[openAt, scheduledCloseAt)` e não-abertura fora da janela ou para ocorrência já encerrada manualmente.
  - Concorrência multi-instância (tratamento de `P2002` na criação automática).
  - Encerramento em 2 estágios (`AUTO_ON_TIME` com 0 presentes, `isAwaitingCheckoutClose` com presentes, `AUTO_AFTER_LAST_CHECKOUT` no último check-out e no último cancelamento, `AUTO_SAFETY_CAP` cancelando alertas sem fabricar check-out falso).
  - Prorrogação `+30 min` deslocando `scheduledCloseAt` e `safetyCloseAt`.
  - `isHiddenFromHistory` para sessão automática vazia e visibilidade normal quando houve ao menos 1 check-in válido.
  - `listPendingAlertsForBridge` filtrando `session.status = OPEN`.
- **Backend E2E (`apps/api/test/kids-checkin.e2e-spec.ts`, Jest + Supertest):**
  - Ciclo ponta a ponta (grade criada → reconciliação abre sessão → check-in → horário previsto mantém aberto → último check-out fecha automaticamente → ocorrência não reabre no mesmo dia → isolamento `churchA` vs `churchB`).
- **Frontend (`apps/web/src/features/kids/kids-page.spec.tsx`, Vitest + RTL):**
  - CRUD da grade na aba **Configuração** com prévia ao vivo.
  - Exibição do próximo culto + botão **Abrir agora** quando não há sessão aberta.
  - Banner âmbar de `isAwaitingCheckoutClose` + ação **Prorrogar +30 min**.
  - `pnpm --filter @comuniva/web build && pnpm perf:budget` mantendo bundle inicial `≤ 200.00 kB gzip`.

---

## Boundaries

- **Always:**
  - Escopar todas as queries e gravações por `churchId` e habilitar `ENABLE ROW LEVEL SECURITY` em `kids_service_schedules`.
  - Calcular janelas de abertura/encerramento sempre no `Church.timezone`.
  - Preservar integralmente os contratos existentes de `kids-checkin` e `holyrics-bridge` (alterações 100% aditivas).
  - Cancelar alertas `PENDING`/`DISPLAYED` sempre que uma sessão for encerrada (manual ou automaticamente).
- **Ask first:**
  - Adicionar dependências NPM (ex.: libs de timezone ou agendamento) ou serviços pagos (ex.: Cloud Scheduler).
  - Alterar o teto padrão de segurança (`+2h`) ou permitir turnos cruzando meia-noite na grade semanal.
- **Never:**
  - Fabricar registros falsos de check-out ao atingir o teto máximo de segurança (`AUTO_SAFETY_CAP`).
  - Reabrir automaticamente uma ocorrência `(scheduleId, sessionDate)` que já foi encerrada no mesmo dia.
  - Criar dependência de `kids-checkin` para `worship-*`.

---

## Success Criteria

- [x] Migration aditiva cria `kids_service_schedules`, enum `kids_session_close_reason` e colunas novas em `kids_checkin_sessions` com `CHECK` constraints, índices parciais e `ENABLE ROW LEVEL SECURITY`.
- [x] `ADMIN` e `LEADER` do Infantil criam, editam, pausam e removem regras semanais na aba **Configuração** com prévia clara de abertura/culto/encerramento.
- [x] Abertura automática ocorre dentro da janela `[openAt, scheduledCloseAt)` sem duplicar ocorrências em concorrência, e o botão **Abrir agora** antecipa a mesma ocorrência sem duplicá-la depois.
- [x] Encerramento em 2 estágios funciona nos 3 caminhos (`AUTO_ON_TIME`, `AUTO_AFTER_LAST_CHECKOUT`, `AUTO_SAFETY_CAP`), cancelando alertas ativos e sem fabricar check-out falso.
- [x] Sessões automáticas encerradas com `0` check-ins válidos ficam ocultas do Histórico sem reabrir no mesmo dia.
- [x] `canOperateKids` consegue **Prorrogar +30 min** (deslocando também `safetyCloseAt`) e encerrar manualmente antes da hora.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm perf:budget` passam com código `0`.

---

## Out of Scope (Deferred)

- Agendamento prévio de datas avulsas futuras na mesma tela — será avaliado junto à Central de Eventos (`BL-009`).
- Notificações externas automáticas (push/e-mail/WhatsApp) avisando pais ou equipe sobre encerramento.
- Regras semanais que cruzam meia-noite (ex.: vigília 22:00 → 02:00 — podem ser abertas como culto avulso).
- Job de cron em background (Cloud Scheduler) — desnecessário com reconciliação sob demanda + heartbeat da ponte Holyrics.

---

## Open Questions

- Nenhuma pendência de produto — todos os pontos foram fechados no `/grill-me`.
