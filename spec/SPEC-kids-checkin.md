# Spec: Kids Ministry Check-in, Rooms & Parent Alerts (`kids-checkin`) — V2

- **Module id:** `kids-checkin`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md)), `people-family` ([SPEC-people-family.md](./SPEC-people-family.md))
- **Status:** approved (2026-12-19)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)
- **Declaração de Intenção:** [comuniva-v2-kids-holyrics.md](../docs/intent/comuniva-v2-kids-holyrics.md)

---

## Objective

Entregar a operação completa do **Ministério Infantil** no Comuniva V2 sobre a fundação `people` + `people-family`:

1. **Salas configuráveis por igreja e faixa etária** (com presets idempotentes e sugestão automática de sala pela idade na data do culto, sempre permitindo troca manual).
2. **Equipe e papéis híbridos do Ministério Infantil** (`LEADER`, `VOLUNTEER` e `MEDIA`), mantendo permissões granulares e privacidade (operador `MEDIA` vê apenas a Central de Avisos sem acessar alergias ou dados sensíveis das famílias).
3. **Alergias e cuidados médicos integrados ao cadastro híbrido:** pais com conta preenchem/atualizam alergias e cuidados dos **próprios filhos** em `/profile`; a equipe do infantil visualiza com destaque visual nas salas e mantém observações internas separadas (`internalNotes`, invisíveis para pais).
4. **Check-in e check-out rápidos no celular/tablet (cadastrados + visitante expresso sem login):** geração atômica de código sequencial curto por culto (`#01`, `#02`, ...), compartilhamento gratuito em 1 clique via link do WhatsApp (`wa.me`) ou cópia (sem impressora de etiquetas), troca de sala durante o culto, registro seguro de retirada com lista de responsáveis autorizados e histórico simples de presença.
5. **Fila de avisos para o telão com política de privacidade configurável por `ADMIN` + Central de Avisos web (`/kids/alerts`):** disparo discreto pelas salas (`CODE_ONLY` padrão ou `CODE_AND_FIRST_NAME`, nunca exibindo o motivo interno no telão), proteção anti-clique-duplo e painel web em tempo real (polling leve + destaque visual) que garante operação imediata no domingo e serve de contrato limpo para o próximo módulo [`holyrics-bridge`](./capability-map.md).

### Histórias de Usuário & Critérios de Aceitação

1. **Configuração de salas e equipe pela liderança do infantil (`ADMIN`, `LEADER` global ou `KidsTeamRole.LEADER`):**
   - Quero criar, editar, ordenar, desativar/reativar salas com faixa etária (`minAgeYears`..`maxAgeYears`) e capacidade informativa opcional, além de poder carregar 4 presets sugeridos idempotentes (_Berçário 0–2_, _Jardim 3–5_, _Primários 6–8_, _Juniores 9–11_).
   - Quero gerenciar a equipe do Ministério Infantil vinculando pessoas da igreja nos papéis `LEADER`, `VOLUNTEER` ou `MEDIA`.
   - Como líder do infantil (mesmo com papel global `MEMBER`), quero poder vincular um 2º responsável (ex.: cônjuge/avô) a uma criança da igreja delegando para a fachada de `PeopleService`.

2. **Configuração de privacidade do telão exclusiva de `ADMIN`:**
   - Como `ADMIN` global da igreja, quero definir em **Configuração do Telão** o modo de exibição (`CODE_ONLY` padrão vs. `CODE_AND_FIRST_NAME`), o prefixo (padrão `"Ministério Infantil"`) e a duração padrão do alerta em segundos (`5..120`, padrão `20`).
   - Usuários `LEADER`, `VOLUNTEER`, `MEDIA` ou `MEMBER` recebem `403 FORBIDDEN` ao tentar alterar essa configuração.

3. **Alergias e cuidados preenchidos pelos pais em `/profile`:**
   - Como pai/mãe com conta e cadastro próprio ativo, quero preencher e atualizar **Alergias**, **Cuidados médicos** e **Necessidades especiais** dos meus próprios filhos direto na seção **Meus Filhos e Dependentes** em `/profile`.
   - Nunca visualizo `internalNotes` da equipe nem consigo ler/editar cuidados de filhos de outras famílias (`404 NOT_FOUND`).

4. **Check-in de cadastrados e cadastro expresso de visitantes no domingo (`canOperateKids`):**
   - Quero abrir uma sessão de culto (ex.: _"Culto de Domingo — Manhã"_, data `AAAA-MM-DD`), buscar famílias cadastradas por nome da criança, nome do responsável ou telefone, ver a sala sugerida automaticamente pela idade + destaque de alergias e confirmar check-in em poucos toques.
   - Para uma família visitante (ou ainda sem cadastro), quero concluir um **Check-in Expresso de Visitante** em 1 formulário rápido (criança, data de nascimento ou idade aproximada, alergias/cuidados, responsável + telefone/WhatsApp, sala) que cria criança (`affiliation: VISITOR` por padrão), responsável, vínculo familiar, perfil de cuidados e check-in na mesma transação — sem exigir conta de login.
   - Cada check-in gera um código sequencial curto único na sessão (`01`, `02`, `03`...) e apresenta na confirmação o código destacado + botão gratuito **Enviar no WhatsApp** (`https://wa.me/...`) e **Copiar mensagem**.
   - Não é permitido realizar dois check-ins ativos simultâneos (`CHECKED_IN`) da mesma criança na mesma sessão (`409 CONFLICT`).

5. **Visão das salas, troca de sala e retirada segura (`canOperateKids`):**
   - Dentro de uma sala na sessão aberta, quero ver todas as crianças atualmente presentes com código, nome, idade, destaque visual para alergias/cuidados e lista de responsáveis autorizados com telefone/WhatsApp.
   - Quero poder trocar uma criança de sala durante o culto, cancelar um check-in lançado por engano e registrar a **retirada (check-out)** selecionando qual responsável autorizado buscou a criança (ou informando o nome de quem retirou), encerrando automaticamente alertas pendentes/exibidos daquele check-in.
   - Ao encerrar a sessão do culto, o sistema alerta se ainda houver crianças sem retirada registrada (exigindo confirmação explícita `forceCloseWithActiveCheckins: true`) e mantém o histórico resumido por culto e por sala (total, cadastrados vs. visitantes).

6. **Disparo de avisos pelas salas e Central de Avisos web (`/kids/alerts`):**
   - Como voluntária da sala, quero clicar em **Chamar pais** no cartão da criança presente, escolher opcionalmente um motivo interno (_Choro_, _Fralda/Banheiro_, _Alimentação_, _Saúde/Urgência_, _Outro_) e disparar um aviso `PENDING`.
   - O `displayMessage` salvo no alerta segue rigorosamente o `alertDisplayMode` vigente da igreja e **nunca** inclui o motivo interno nem o sobrenome da criança.
   - Cliques duplos acidentais no mesmo check-in enquanto houver alerta `PENDING` ou alerta `DISPLAYED` disparado há menos de `30` segundos são bloqueados com `409 CONFLICT` (`ALERT_COOLDOWN_ACTIVE`).
   - Como operador da mídia (`MEDIA`, `VOLUNTEER`, `LEADER` ou `ADMIN`), quero abrir `/kids/alerts` no PC da projeção para acompanhar avisos em tempo real (polling automático leve + destaque visual), copiar o texto pronto em 1 clique, marcar como **Exibido** (`DISPLAYED`) e **Atendido** (`RESOLVED`). Usuários com papel `MEDIA` recebem apenas dados públicos de projeção (`displayMessage`, `roomName`, `pickupCode`, `status`, horários) sem acesso a alergias, notas médicas, motivo interno ou telefones.

---

## Tech Stack

Herda integralmente a stack do monorepo (`NestJS 11`, `Prisma ORM`, `PostgreSQL / Supabase`, `React 19`, `Vite`, `Tailwind CSS v4`, `shadcn/ui`, `TanStack Query v5`, `Zod`, `Jest + Supertest`, `Vitest + RTL`), sem novas dependências de runtime.

---

## Commands

```bash
# Build, lint, formatação e checagem de tipos
pnpm build
pnpm lint
pnpm typecheck
pnpm format:check

# Testes (todos e por pacote)
pnpm test
pnpm --filter @comuniva/shared test
pnpm --filter @comuniva/api test
pnpm --filter @comuniva/api test:cov
pnpm --filter @comuniva/api test:e2e
pnpm --filter @comuniva/web test

# Banco de dados (Prisma)
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:dev --name add_kids_checkin_module
pnpm --filter @comuniva/api prisma:migrate:deploy
```

---

## Project Structure

```text
comuniva/
├── packages/shared/src/
│   ├── index.ts                                  # Reexporta ./kids-checkin
│   ├── kids-checkin.ts                           # Enums, helpers puros (código, sugestão de sala, mensagem de aviso, WhatsApp), schemas Zod e DTOs
│   └── kids-checkin.spec.ts                      # Testes unitários dos schemas e helpers puros
├── apps/api/
│   ├── prisma/
│   │   ├── schema.prisma                         # 6 enums + 7 models kids_* + relações inversas em Church/User/Person
│   │   └── migrations/
│   │       └── <ts>_add_kids_checkin_module/
│   │           └── migration.sql                 # 7 tabelas, CHECKs, índice único parcial de check-in ativo, índices FK e ENABLE ROW LEVEL SECURITY em todas
│   ├── src/
│   │   ├── app.module.ts                         # Registra KidsCheckinModule
│   │   └── modules/kids-checkin/
│   │       ├── kids-checkin.module.ts            # Importa PeopleModule; exporta KidsCheckinService (fachada para holyrics-bridge)
│   │       ├── kids-checkin.presets.ts           # 4 salas sugeridas idempotentes
│   │       ├── kids-checkin.controller.ts        # Rotas /api/v1/kids/* (estáticas antes de :id)
│   │       ├── kids-checkin.controller.spec.ts
│   │       ├── kids-checkin.service.ts           # RBAC híbrido, settings, equipe, salas, cuidados, sessões, check-in/out, avisos e fachada para holyrics-bridge
│   │       └── kids-checkin.service.spec.ts      # Cobertura ≥ 80%
│   └── test/
│       └── kids-checkin.e2e-spec.ts              # Supertest E2E cobrindo RBAC (ADMIN/LEADER/VOLUNTEER/MEDIA/pais), check-in/out, visitante expresso, avisos, cooldown e multi-igreja
├── apps/web/src/
│   ├── App.tsx                                   # Registra /kids e /kids/alerts sob ProtectedRoute
│   ├── components/layout/app-shell.tsx           # Adiciona link Infantil (/kids)
│   └── features/
│       ├── home/home-page.tsx                    # Adiciona card estático Ministério Infantil (sem queries extras na montagem de /)
│       ├── people/my-profile-page.tsx            # Integra edição de alergias/cuidados dos próprios filhos
│       └── kids/
│           ├── kids-api.ts                       # Cliente tipado com validação Zod para todos os endpoints /api/v1/kids/*
│           ├── kids-hooks.ts                     # Queries (incluindo polling leve em /kids/alerts) e mutations TanStack Query
│           ├── kids-helpers.ts                   # Labels pt-BR (papéis, motivos, status), som discreto Web Audio API
│           ├── kids-page.tsx                     # Tela principal /kids (abas Culto/Check-in, Histórico, Configuração)
│           ├── kids-alerts-page.tsx              # Tela dedicada /kids/alerts (Central de Avisos para operador da mídia)
│           ├── quick-checkin-sheet.tsx           # Check-in de família cadastrada + Check-in Expresso de Visitante + recibo código/WhatsApp
│           ├── checkout-sheet.tsx                # Registro seguro de retirada com responsáveis autorizados
│           ├── trigger-alert-sheet.tsx           # Disparo de aviso pela sala com motivo interno opcional
│           ├── child-care-sheet.tsx              # Edição de alergias/cuidados (usado pela equipe e reutilizado em /profile)
│           ├── kids-room-sheet.tsx               # Criação/edição de sala e faixa etária
│           ├── kids-page.spec.tsx                # Testes RTL de /kids (salas, check-in/out, visitante expresso, avisos, RBAC)
│           └── kids-alerts-page.spec.tsx         # Testes RTL da Central de Avisos (/kids/alerts) e privacidade do papel MEDIA
└── spec/
    └── SPEC-kids-checkin.md
```

---

## Data Model & Database Security

### Modelos Prisma (`apps/api/prisma/schema.prisma`)

```prisma
enum KidsTeamRole {
  LEADER
  VOLUNTEER
  MEDIA

  @@map("kids_team_role")
}

enum KidsAlertDisplayMode {
  CODE_ONLY
  CODE_AND_FIRST_NAME

  @@map("kids_alert_display_mode")
}

enum KidsSessionStatus {
  OPEN
  CLOSED

  @@map("kids_session_status")
}

enum KidsCheckinStatus {
  CHECKED_IN
  CHECKED_OUT
  CANCELLED

  @@map("kids_checkin_status")
}

enum KidsAlertReason {
  CRYING
  DIAPER_BATHROOM
  FEEDING
  HEALTH_URGENT
  OTHER

  @@map("kids_alert_reason")
}

enum KidsAlertStatus {
  PENDING
  DISPLAYED
  RESOLVED
  CANCELLED

  @@map("kids_alert_status")
}

model KidsChurchSettings {
  id                          String               @id @default(uuid()) @db.Uuid
  churchId                    String               @unique @map("church_id") @db.Uuid
  alertDisplayMode            KidsAlertDisplayMode @default(CODE_ONLY) @map("alert_display_mode")
  alertPrefix                 String               @default("Ministério Infantil") @map("alert_prefix") @db.VarChar(60)
  alertDefaultDurationSeconds Int                  @default(20) @map("alert_default_duration_seconds")
  createdAt                   DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt                   DateTime             @updatedAt @map("updated_at") @db.Timestamptz(6)

  church Church @relation(fields: [churchId], references: [id], onDelete: Restrict)

  @@map("kids_church_settings")
}

model KidsTeamMember {
  id        String       @id @default(uuid()) @db.Uuid
  churchId  String       @map("church_id") @db.Uuid
  personId  String       @map("person_id") @db.Uuid
  role      KidsTeamRole @default(VOLUNTEER)
  isActive  Boolean      @default(true) @map("is_active")
  notes     String?      @db.Text
  createdAt DateTime     @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime     @updatedAt @map("updated_at") @db.Timestamptz(6)

  church Church @relation(fields: [churchId], references: [id], onDelete: Restrict)
  person Person @relation(fields: [personId], references: [id], onDelete: Restrict)

  @@unique([churchId, personId])
  @@index([churchId, isActive])
  @@index([personId])
  @@map("kids_team_members")
}

model KidsRoom {
  id           String   @id @default(uuid()) @db.Uuid
  churchId     String   @map("church_id") @db.Uuid
  name         String   @db.VarChar(80)
  slug         String   @db.VarChar(80)
  minAgeYears  Int      @map("min_age_years")
  maxAgeYears  Int      @map("max_age_years")
  displayOrder Int      @default(0) @map("display_order")
  capacity     Int?
  notes        String?  @db.VarChar(240)
  isActive     Boolean  @default(true) @map("is_active")
  createdAt    DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt    DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church        Church             @relation(fields: [churchId], references: [id], onDelete: Restrict)
  childProfiles KidsChildProfile[]
  checkins      KidsCheckin[]
  parentAlerts  KidsParentAlert[]

  @@unique([churchId, slug])
  @@index([churchId, isActive, displayOrder, minAgeYears, name])
  @@map("kids_rooms")
}

model KidsChildProfile {
  id            String   @id @default(uuid()) @db.Uuid
  churchId      String   @map("church_id") @db.Uuid
  childPersonId String   @map("child_person_id") @db.Uuid
  allergies     String?  @db.VarChar(400)
  medicalNotes  String?  @map("medical_notes") @db.VarChar(400)
  specialNeeds  String?  @map("special_needs") @db.VarChar(400)
  defaultRoomId String?  @map("default_room_id") @db.Uuid
  internalNotes String?  @map("internal_notes") @db.Text
  createdAt     DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt     DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church      Church    @relation(fields: [churchId], references: [id], onDelete: Restrict)
  childPerson Person    @relation(fields: [childPersonId], references: [id], onDelete: Cascade)
  defaultRoom KidsRoom? @relation(fields: [defaultRoomId], references: [id], onDelete: SetNull)

  @@unique([churchId, childPersonId])
  @@index([childPersonId])
  @@index([defaultRoomId])
  @@map("kids_child_profiles")
}

model KidsCheckinSession {
  id               String            @id @default(uuid()) @db.Uuid
  churchId         String            @map("church_id") @db.Uuid
  title            String            @db.VarChar(100)
  sessionDate      DateTime          @map("session_date") @db.Date
  startTime        String?           @map("start_time") @db.VarChar(5)
  status           KidsSessionStatus @default(OPEN)
  nextPickupNumber Int               @default(1) @map("next_pickup_number")
  notes            String?           @db.Text
  openedByUserId   String?           @map("opened_by_user_id") @db.Uuid
  closedAt         DateTime?         @map("closed_at") @db.Timestamptz(6)
  closedByUserId   String?           @map("closed_by_user_id") @db.Uuid
  createdAt        DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt        DateTime          @updatedAt @map("updated_at") @db.Timestamptz(6)

  church       Church            @relation(fields: [churchId], references: [id], onDelete: Restrict)
  openedByUser User?             @relation("KidsSessionOpenedByUser", fields: [openedByUserId], references: [id], onDelete: SetNull)
  closedByUser User?             @relation("KidsSessionClosedByUser", fields: [closedByUserId], references: [id], onDelete: SetNull)
  checkins     KidsCheckin[]
  parentAlerts KidsParentAlert[]

  @@index([churchId, status, sessionDate, createdAt])
  @@index([openedByUserId])
  @@index([closedByUserId])
  @@map("kids_checkin_sessions")
}

model KidsCheckin {
  id                   String            @id @default(uuid()) @db.Uuid
  churchId             String            @map("church_id") @db.Uuid
  sessionId            String            @map("session_id") @db.Uuid
  childPersonId        String            @map("child_person_id") @db.Uuid
  roomId               String            @map("room_id") @db.Uuid
  pickupNumber         Int               @map("pickup_number")
  pickupCode           String            @map("pickup_code") @db.VarChar(12)
  status               KidsCheckinStatus @default(CHECKED_IN)
  droppedOffByPersonId String?           @map("dropped_off_by_person_id") @db.Uuid
  droppedOffByName     String?           @map("dropped_off_by_name") @db.VarChar(120)
  checkedInByUserId    String?           @map("checked_in_by_user_id") @db.Uuid
  checkedInAt          DateTime          @default(now()) @map("checked_in_at") @db.Timestamptz(6)
  checkedOutByPersonId String?           @map("checked_out_by_person_id") @db.Uuid
  checkedOutByName     String?           @map("checked_out_by_name") @db.VarChar(120)
  checkedOutByUserId   String?           @map("checked_out_by_user_id") @db.Uuid
  checkedOutAt         DateTime?         @map("checked_out_at") @db.Timestamptz(6)
  checkinNotes         String?           @map("checkin_notes") @db.VarChar(240)
  createdAt            DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt            DateTime          @updatedAt @map("updated_at") @db.Timestamptz(6)

  church             Church             @relation(fields: [churchId], references: [id], onDelete: Restrict)
  session            KidsCheckinSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  childPerson        Person             @relation("KidsCheckinChild", fields: [childPersonId], references: [id], onDelete: Restrict)
  room               KidsRoom           @relation(fields: [roomId], references: [id], onDelete: Restrict)
  droppedOffByPerson Person?            @relation("KidsCheckinDroppedOffBy", fields: [droppedOffByPersonId], references: [id], onDelete: SetNull)
  checkedInByUser    User?              @relation("KidsCheckinCheckedInByUser", fields: [checkedInByUserId], references: [id], onDelete: SetNull)
  checkedOutByPerson Person?            @relation("KidsCheckinCheckedOutBy", fields: [checkedOutByPersonId], references: [id], onDelete: SetNull)
  checkedOutByUser   User?              @relation("KidsCheckinCheckedOutByUser", fields: [checkedOutByUserId], references: [id], onDelete: SetNull)
  alerts             KidsParentAlert[]

  @@unique([sessionId, pickupNumber])
  @@index([churchId, sessionId, status, roomId])
  @@index([churchId, childPersonId, checkedInAt])
  @@index([sessionId])
  @@index([childPersonId])
  @@index([roomId])
  @@index([droppedOffByPersonId])
  @@index([checkedInByUserId])
  @@index([checkedOutByPersonId])
  @@index([checkedOutByUserId])
  @@map("kids_checkins")
}

model KidsParentAlert {
  id                  String               @id @default(uuid()) @db.Uuid
  churchId            String               @map("church_id") @db.Uuid
  sessionId           String               @map("session_id") @db.Uuid
  checkinId           String               @map("checkin_id") @db.Uuid
  roomId              String               @map("room_id") @db.Uuid
  pickupCode          String               @map("pickup_code") @db.VarChar(12)
  reason              KidsAlertReason      @default(OTHER)
  internalNote        String?              @map("internal_note") @db.VarChar(200)
  displayMessage      String               @map("display_message") @db.VarChar(240)
  displayModeSnapshot KidsAlertDisplayMode @map("display_mode_snapshot")
  durationSeconds     Int                  @map("duration_seconds")
  status              KidsAlertStatus      @default(PENDING)
  triggeredByUserId   String?              @map("triggered_by_user_id") @db.Uuid
  triggeredAt         DateTime             @default(now()) @map("triggered_at") @db.Timestamptz(6)
  displayedAt         DateTime?            @map("displayed_at") @db.Timestamptz(6)
  displayedBySource   String?              @map("displayed_by_source") @db.VarChar(40)
  resolvedAt          DateTime?            @map("resolved_at") @db.Timestamptz(6)
  resolvedByUserId    String?              @map("resolved_by_user_id") @db.Uuid
  createdAt           DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime             @updatedAt @map("updated_at") @db.Timestamptz(6)

  church          Church             @relation(fields: [churchId], references: [id], onDelete: Restrict)
  session         KidsCheckinSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  checkin         KidsCheckin        @relation(fields: [checkinId], references: [id], onDelete: Cascade)
  room            KidsRoom           @relation(fields: [roomId], references: [id], onDelete: Restrict)
  triggeredByUser User?              @relation("KidsAlertTriggeredByUser", fields: [triggeredByUserId], references: [id], onDelete: SetNull)
  resolvedByUser  User?              @relation("KidsAlertResolvedByUser", fields: [resolvedByUserId], references: [id], onDelete: SetNull)

  @@index([churchId, status, triggeredAt])
  @@index([sessionId, status, triggeredAt])
  @@index([checkinId, triggeredAt])
  @@index([roomId])
  @@index([triggeredByUserId])
  @@index([resolvedByUserId])
  @@map("kids_parent_alerts")
}
```

### Regras de Banco, Constraints e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório nas 7 tabelas:** a migration SQL deve incluir `ALTER TABLE "public"."<tabela>" ENABLE ROW LEVEL SECURITY;` em todas as 7 tabelas (`kids_church_settings`, `kids_team_members`, `kids_rooms`, `kids_child_profiles`, `kids_checkin_sessions`, `kids_checkins`, `kids_parent_alerts`), sem políticas permissivas para `anon` ou `authenticated`.
2. **Invariantes `CHECK` e índice único parcial:**
   - `kids_church_settings`: `CHECK ("alert_default_duration_seconds" BETWEEN 5 AND 120)`.
   - `kids_rooms`: `CHECK ("min_age_years" >= 0 AND "max_age_years" >= "min_age_years" AND "max_age_years" <= 18)` e `CHECK ("capacity" IS NULL OR "capacity" >= 1)`.
   - `kids_checkin_sessions`: `CHECK ("next_pickup_number" >= 1)`.
   - `kids_checkins`: `CHECK ("pickup_number" >= 1)` + índice único parcial:
     ```sql
     CREATE UNIQUE INDEX "kids_checkins_active_session_child_uidx"
       ON "public"."kids_checkins" ("session_id", "child_person_id")
       WHERE "status" = 'CHECKED_IN';
     ```
   - `kids_parent_alerts`: `CHECK ("duration_seconds" BETWEEN 5 AND 120)`.
3. **Sequência atômica de `pickupNumber`:** incremento de `kids_checkin_sessions.next_pickup_number` e inserção em `kids_checkins` executados dentro da mesma `prisma.$transaction`, impedindo colisão de códigos sob check-ins simultâneos em dois celulares na porta.

---

## API Contracts & Module Boundaries

### Endpoints REST (`/api/v1/kids`)

Controlador omite `@Roles(...)` a nível de classe para suportar RBAC híbrido (`KidsTeamRole` + pais em `/me/children/*`); apenas `PATCH /api/v1/kids/settings` aplica `@Roles(ChurchRole.ADMIN)`. Rotas estáticas são declaradas antes de segmentos dinâmicos.

| Método  | Rota                                                     | Acesso                                         | Status | Descrição                                                                                                                                        |
| ------- | -------------------------------------------------------- | ---------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`   | `/api/v1/kids/me/access`                                 | Autenticado                                    | `200`  | Retorna permissões efetivas do ator no módulo (`canManageKids`, `canOperateKids`, `canViewAlerts`, `canEditAlertSettings`, `role`).              |
| `GET`   | `/api/v1/kids/me/children/care`                          | Autenticado                                    | `200`  | Lista alergias/cuidados dos próprios filhos vinculados ao ator (sem `internalNotes`).                                                            |
| `PUT`   | `/api/v1/kids/me/children/:childPersonId/care`           | Autenticado (responsável vinculado)            | `200`  | Atualiza apenas `allergies`, `medicalNotes`, `specialNeeds` do próprio filho (`404` se não vinculado, `403` se inativo).                         |
| `GET`   | `/api/v1/kids/settings`                                  | `canOperateKids` \| `canViewAlerts` \| `ADMIN` | `200`  | Retorna configuração de avisos da igreja (ou valores padrão).                                                                                    |
| `PATCH` | `/api/v1/kids/settings`                                  | `ADMIN`                                        | `200`  | Atualiza `alertDisplayMode`, `alertPrefix`, `alertDefaultDurationSeconds`.                                                                       |
| `GET`   | `/api/v1/kids/team`                                      | `canManageKids`                                | `200`  | Lista membros da equipe do infantil e pessoas ativas vinculáveis.                                                                                |
| `POST`  | `/api/v1/kids/team`                                      | `canManageKids`                                | `201`  | Adiciona `Person` à equipe (`LEADER` \| `VOLUNTEER` \| `MEDIA`).                                                                                 |
| `PATCH` | `/api/v1/kids/team/:id`                                  | `canManageKids`                                | `200`  | Atualiza papel, status ativo ou notas da equipe.                                                                                                 |
| `GET`   | `/api/v1/kids/rooms`                                     | `canOperateKids` \| `canViewAlerts`            | `200`  | Lista salas configuradas da igreja ordenadas por `displayOrder`, `minAgeYears`, `name`.                                                          |
| `POST`  | `/api/v1/kids/rooms/seed-defaults`                       | `canManageKids`                                | `200`  | Cria idempotentemente as 4 salas padrão (Berçário, Jardim, Primários, Juniores).                                                                 |
| `POST`  | `/api/v1/kids/rooms`                                     | `canManageKids`                                | `201`  | Cria sala configurável.                                                                                                                          |
| `PATCH` | `/api/v1/kids/rooms/:id`                                 | `canManageKids`                                | `200`  | Edita nome, faixa etária, ordem, capacidade ou status ativo.                                                                                     |
| `GET`   | `/api/v1/kids/children`                                  | `canOperateKids`                               | `200`  | Busca crianças/famílias por nome da criança, nome do responsável ou telefone, retornando idade, responsáveis, alergias/cuidados e sala sugerida. |
| `PUT`   | `/api/v1/kids/children/:childPersonId/profile`           | `canOperateKids`                               | `200`  | Cria/atualiza `KidsChildProfile` completo (inclui `defaultRoomId` e `internalNotes`).                                                            |
| `POST`  | `/api/v1/kids/children/:childPersonId/guardians`         | `canManageKids`                                | `201`  | Permite ao líder do infantil vincular um 2º responsável via fachada `PeopleService.linkGuardianInChurch`.                                        |
| `GET`   | `/api/v1/kids/sessions`                                  | `canOperateKids` \| `canViewAlerts`            | `200`  | Lista sessões de culto com resumo (presentes, retirados, total, visitantes).                                                                     |
| `POST`  | `/api/v1/kids/sessions`                                  | `canOperateKids`                               | `201`  | Abre nova sessão de culto (`title`, `sessionDate`, `startTime?`, `notes?`).                                                                      |
| `GET`   | `/api/v1/kids/sessions/:sessionId`                       | `canOperateKids`                               | `200`  | Detalhe completo da sessão: salas + check-ins com alergias/cuidados, responsáveis autorizados e alertas ativos.                                  |
| `PATCH` | `/api/v1/kids/sessions/:sessionId/close`                 | `canOperateKids`                               | `200`  | Encerra sessão (`409` se houver `CHECKED_IN` sem `forceCloseWithActiveCheckins: true`).                                                          |
| `POST`  | `/api/v1/kids/sessions/:sessionId/checkins`              | `canOperateKids`                               | `201`  | Realiza check-in de criança cadastrada gerando `pickupCode` sequencial atomicamente.                                                             |
| `POST`  | `/api/v1/kids/sessions/:sessionId/quick-visitor-checkin` | `canOperateKids`                               | `201`  | Cadastro expresso + check-in em 1 transação (cria criança, responsável, vínculo familiar, cuidados e check-in).                                  |
| `PATCH` | `/api/v1/kids/checkins/:checkinId/room`                  | `canOperateKids`                               | `200`  | Move criança `CHECKED_IN` para outra sala ativa da igreja.                                                                                       |
| `POST`  | `/api/v1/kids/checkins/:checkinId/checkout`              | `canOperateKids`                               | `200`  | Registra retirada segura e resolve automaticamente alertas ativos (`PENDING`/`DISPLAYED`) daquele check-in.                                      |
| `POST`  | `/api/v1/kids/checkins/:checkinId/cancel`                | `canOperateKids`                               | `200`  | Cancela check-in equivocado e cancela alertas ativos daquele check-in.                                                                           |
| `POST`  | `/api/v1/kids/checkins/:checkinId/alerts`                | `canOperateKids`                               | `201`  | Dispara aviso para o telão (aplica `alertDisplayMode` + cooldown de 30s → `409 ALERT_COOLDOWN_ACTIVE`).                                          |
| `GET`   | `/api/v1/kids/alerts`                                    | `canOperateKids` \| `canViewAlerts`            | `200`  | Lista avisos (`?sessionId=`, `?status=ACTIVE\|ALL`). Para papel `MEDIA`, omite `reason`, `internalNote` e dados sensíveis da família.            |
| `PATCH` | `/api/v1/kids/alerts/:alertId/display`                   | `canOperateKids` \| `canViewAlerts`            | `200`  | Marca aviso como `DISPLAYED` (`displayedBySource: 'WEB_OPERATOR'`).                                                                              |
| `PATCH` | `/api/v1/kids/alerts/:alertId/resolve`                   | `canOperateKids` \| `canViewAlerts`            | `200`  | Marca aviso como `RESOLVED`.                                                                                                                     |
| `PATCH` | `/api/v1/kids/alerts/:alertId/cancel`                    | `canOperateKids`                               | `200`  | Cancela aviso `PENDING`/`DISPLAYED`.                                                                                                             |

### Helpers Puros Compartilhados (`packages/shared/src/kids-checkin.ts`)

- `formatPickupCode(pickupNumber: number): string` (`1 → "01"`, `12 → "12"`, `105 → "105"`)
- `suggestKidsRoomForAge(rooms, ageYears, defaultRoomId?): string | null`
- `extractChildFirstName(fullName, displayName?): string`
- `formatKidsAlertDisplayMessage({ mode, prefix, roomName, pickupCode, childFirstName }): string`
- `formatCheckinReceiptForWhatsApp({ churchName, sessionTitle, childName, roomName, pickupCode }): string`
- `buildWhatsAppShareUrl(phone, message): string | null` (custo zero via `https://wa.me/55...`)
- `slugifyKidsRoomName(name: string): string`

### Fachada Exportada para `holyrics-bridge` (`KidsCheckinService`)

```typescript
export interface BridgePendingAlertDto {
  id: string;
  churchId: string;
  sessionId: string;
  roomName: string;
  pickupCode: string;
  displayMessage: string;
  durationSeconds: number;
  triggeredAt: string;
}

// Métodos públicos estáveis em KidsCheckinService consumidos por holyrics-bridge:
// - resolveActorAccess(actor: AuthenticatedContext): Promise<KidsActorAccess>
// - listPendingAlertsForBridge(churchId: string): Promise<BridgePendingAlertDto[]>
// - markAlertDisplayedByBridge(churchId: string, alertId: string): Promise<boolean>
```

---

## Frontend UX (`apps/web`)

Textos em `pt-BR`, mobile-first (390px+):

1. **Navegação (`AppShell` + `HomePage`):**
   - Link/atalhos do Infantil aparecem apenas quando há vínculo (`hasKidsRelation`), sem disparar queries de sessões ou check-ins para usuários sem vínculo.
   - Quando o responsável tiver ao menos 1 filho com check-in ativo (`activeCheckins.length > 0` via `GET /api/v1/kids/me/checkins`), a `HomePage` exibe um **card destacado em largura total no topo da Home** (logo abaixo do `PageHeader`, acima das abas de liderança e das colunas principais), visível em qualquer perfil (inclusive `ADMIN`/`LEADER` tanto em **Minha agenda** quanto em **Visão liderança**).
   - O card unifica os dois estados (substituindo o banner de alerta separado):
     - **Normal ("Em sala"):** destaque visual verde suave (`bg-success-bg` + borda `success-border`), agrupando 1 ou mais filhos no mesmo card com nome do filho, badge **Em sala**, nome da **sala**, **código `#XX`** em destaque grande, horário de entrada (`Entrada às HH:MM`) e link **Ver no Infantil** (`/kids` ou `/kids?tab=my-kids` para quem opera o Infantil).
     - **Chamado ativo (`PENDING`/`DISPLAYED`):** o mesmo card muda para destaque de alerta âmbar (`warning`), exibindo _"A equipe do Infantil está chamando você!"_, a mensagem pública do chamado (`displayMessage`) e o horário do envio no filho correspondente.
   - **Ciclo de exibição e atualização:** aparece somente enquanto houver filho em sala agora (desaparece assim que todos forem retirados), com polling automático de **15s** enquanto houver filho em sala e **30s** quando o usuário tem dependentes mas nenhum em sala.
2. **Integração em `/profile` (`MyProfilePage`):** cada cartão de filho/dependente ganha visualização e botão **Alergias e cuidados** abrindo `child-care-sheet.tsx` (apenas `allergies`, `medicalNotes`, `specialNeeds`).
3. **Tela principal `/kids` (`KidsPage`):**
   - Usuário fora da equipe do infantil vê estado amigável explicando que o acesso é restrito à equipe do Ministério Infantil (sem disparar queries protegidas) e atalho para **Meu Perfil** caso queira gerenciar os próprios filhos.
   - Usuário `MEDIA` é direcionado diretamente para `/kids/alerts`.
   - Abas para `canOperateKids`:
     - **Culto & Salas:** abrir/selecionar culto aberto, visão rápida de **Recepção** (busca família + botão **Check-in Expresso Visitante**) e **Por Sala** (cartões das crianças presentes com destaque âmbar/vermelho para alergias/cuidados, código `#04`, responsáveis + link WhatsApp, botões **Chamar pais**, **Trocar sala** e **Registrar retirada**).
     - **Histórico:** sessões encerradas com totais por sala e breakdown cadastrados vs. visitantes.
     - **Configuração** (`canManageKids` / `ADMIN`): salas + presets, equipe do infantil e — somente para `ADMIN` — **Privacidade do Telão** (`Somente código + sala` vs. `Código + primeiro nome + sala`, prefixo e duração padrão).
4. **Central de Avisos (`/kids/alerts` — `KidsAlertsPage`):**
   - Polling leve automático (~5s enquanto a aba está visível), destaque visual dos avisos `PENDING`, botão **Copiar texto**, **Marcar exibido** e **Atendido**.

---

## Code Style

Segue integralmente o padrão do monorepo: TypeScript estrito (`strict: true`, sem `any`), validação Zod nas fronteiras, rotas estáticas antes de dinâmicas, helpers puros em `@comuniva/shared`, `pt-BR` na UI e identificadores técnicos em inglês.

```typescript
// Exemplo de referência: geração determinística do texto público sem vazar motivo ou sobrenome
export function formatKidsAlertDisplayMessage(input: {
  mode: KidsAlertDisplayMode;
  prefix: string;
  roomName: string;
  pickupCode: string;
  childFirstName: string;
}): string {
  const header = `${input.prefix.trim()} (${input.roomName.trim()})`;
  if (input.mode === KidsAlertDisplayMode.CODE_AND_FIRST_NAME) {
    return `${header} — Responsável por ${input.childFirstName} (#${input.pickupCode}), favor comparecer`;
  }
  return `${header} — Código #${input.pickupCode}, favor comparecer`;
}
```

---

## Testing Strategy

- **`@comuniva/shared` (`packages/shared/src/kids-checkin.spec.ts`, Vitest):** `formatPickupCode`, `suggestKidsRoomForAge` (prioridade `defaultRoomId`, limites inclusivos `minAgeYears`/`maxAgeYears`, sala inativa ignorada, `ageYears = null`), `extractChildFirstName`, `formatKidsAlertDisplayMessage` (garantindo ausência de sobrenome/motivo nos dois modos), `formatCheckinReceiptForWhatsApp`, `buildWhatsAppShareUrl`, `slugifyKidsRoomName` e schemas Zod.
- **Backend Unitários (`apps/api/src/modules/kids-checkin/*.spec.ts`, Jest — cobertura ≥ 80%):** RBAC híbrido (`ADMIN`, `LEADER`, `VOLUNTEER`, `MEDIA`, pai/mãe, não-membro), `PATCH /settings` restrito a `ADMIN`, seed idempotente de salas, check-in sequencial atômico, bloqueio de check-in duplo ativo (`409`), cadastro expresso de visitante, check-out resolvendo alertas ativos, cooldown de 30s em avisos (`409 ALERT_COOLDOWN_ACTIVE`), privacidade do papel `MEDIA` e fachada de ponte (`listPendingAlertsForBridge`, `markAlertDisplayedByBridge`).
- **Backend E2E (`apps/api/test/kids-checkin.e2e-spec.ts`, Jest + Supertest):** ciclo completo de domingo (admin configura privacidade → líder carrega salas → pai cadastra alergia em `/profile` → voluntária abre culto, faz check-in de cadastrado + check-in expresso de visitante, dispara aviso → operador `MEDIA` vê na Central de Avisos sem alergias/motivo interno → voluntária registra check-out → encerra sessão) + isolamento estrito `churchA` vs `churchB`.
- **Frontend (`apps/web/src/features/kids/*.spec.tsx` e `apps/web/src/features/home/home-page.spec.tsx`, Vitest + RTL):** `/kids` (recepção, visitante expresso + recibo WhatsApp, visão por sala com destaque de alergias, check-out, configuração restrita a `ADMIN`), `/kids/alerts` (polling, cópia, marcar exibido/atendido, privacidade `MEDIA`), `/profile` (edição de alergias pelo pai/mãe) e `/` (card destacado na Home: filho em sala sem alerta, transição unificada para alerta sem duplicar banner, múltiplos filhos no mesmo card, visibilidade para liderança em ambas as abas, ocultação quando não há check-in ativo e ausência de queries extras para `MEMBER` sem vínculo).

---

## Boundaries

- **Always:**
  - Escopar todas as queries e gravações explicitamente por `churchId` e habilitar `ENABLE ROW LEVEL SECURITY` em todas as 7 tabelas `kids_*`.
  - Consumir `people` / `person_guardians` exclusivamente pela fachada de `PeopleService`.
  - Garantir que `displayMessage` nunca contenha motivo interno (`reason`), alergias ou sobrenome da criança, e que `MEDIA` nunca receba dados sensíveis da família.
  - Não disparar queries do Infantil em `HomePage` para usuários sem vínculo com o Ministério Infantil nem introduzir novas queries/endpoints além de `GET /api/v1/kids/me/checkins`, mantendo 100% dos testes da V1, `people-family` e `kids-checkin` verdes.
- **Ask first:**
  - Adicionar dependências de runtime (ex.: WebSocket/Redis/impressão) fora da stack já aprovada.
  - Alterar contratos públicos já estabilizados de `people` / `people-family`.
- **Never:**
  - Criar dependência de `kids-checkin` para módulos `worship-*` ou dependência reversa de `people` para `kids-checkin`.
  - Permitir que não-`ADMIN` altere `kids_church_settings`.
  - Permitir acesso de pais (`/me/children/*`) a `internalNotes` ou a filhos de outras famílias.

---

## Success Criteria

- [x] Migration `add_kids_checkin_module` cria todas as 7 tabelas `kids_*` com `CHECK` constraints, índice único parcial de check-in ativo e `ENABLE ROW LEVEL SECURITY` em todas, aplicada sem erros no Supabase.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` e todas as suítes (`@comuniva/shared`, `@comuniva/api` unit + `test:cov` ≥ 80% em `kids-checkin` + `test:e2e`, `@comuniva/web`) passam com saída `0` e zero testes pulados.
- [x] Salas configuráveis por faixa etária (com presets), equipe híbrida (`LEADER`/`VOLUNTEER`/`MEDIA`) e configuração de privacidade do telão exclusiva de `ADMIN` funcionam ponta a ponta.
- [x] Check-in de cadastrados e check-in expresso de visitantes geram códigos sequenciais atômicos (`01`, `02`...) com compartilhamento gratuito via `wa.me`/cópia, troca de sala, check-out com responsáveis autorizados e encerramento com histórico.
- [x] Pais gerenciam alergias e cuidados dos próprios filhos em `/profile` sem acesso a `internalNotes` nem a outras famílias.
- [x] Avisos das salas respeitam `CODE_ONLY` / `CODE_AND_FIRST_NAME`, aplicam cooldown de 30s, exibem corretamente na Central de Avisos (`/kids/alerts`) com privacidade para `MEDIA` e expõem fachada pronta para `holyrics-bridge`.
- [x] Isolamento multi-igreja verificado em E2E e zero regressões na V1 e em `people-family`.

---

## Incrementos Pós-V2 Entregues

- **`BL-002` — Filtro de crianças na busca de check-in:** adultos foram filtrados da listagem exibida durante o fluxo de check-in do Ministério Infantil.
- **`BL-003` — Cancelamento e edição de check-in:** permite cancelar check-ins lançados erroneamente e editar os dados de check-ins de visitantes (`edit-visitor-checkin-sheet.tsx`).
- **`BL-012` — Abertura e encerramento automático de cultos (`kids-auto-sessions`):**
  - Grade semanal recorrente (`kids_service_schedules`, gerida por `ADMIN`/`LEADER` em **Configuração**) com múltiplos cultos por dia, antecedência de abertura (`openMinutesBefore`) e horário de encerramento previsto (`autoCloseTime`) no `Church.timezone`.
  - Reconciliação sob demanda idempotente (`reconcileChurchSessions` com índice único parcial e captura `P2002` para concorrência no Google Cloud Run), botão **Abrir agora** para antecipar sem duplicidade, e encerramento em 2 estágios (`AUTO_ON_TIME`, `AUTO_AFTER_LAST_CHECKOUT` no último check-out/cancelamento, `AUTO_SAFETY_CAP` em `+2h` cancelando alertas sem fabricar check-out falso).
  - Prorrogação **+30 min** (`POST /sessions/:sessionId/extend`), histórico limpo (`isHiddenFromHistory` para sessões automáticas encerradas com `0` check-ins válidos), filtro `session.status = OPEN` em `listPendingAlertsForBridge`, e proteções de confirmação em modal para **Abrir agora** (restrito ao dia do culto), **Encerrar culto / Encerrar agora** e **Cancelar abertura** (`DELETE /api/v1/kids/sessions/:sessionId`, com `0` check-ins e antes de `opensAt` quando vinculado à grade). Ver [SPEC-kids-auto-sessions.md](./SPEC-kids-auto-sessions.md).
- **`BL-013` — Sugestão automática de sala pela idade e confirmação de divergência de faixa etária:**
  - Helpers puros `isAgeWithinKidsRoom` e `evaluateKidsRoomAgeMatch` em `@comuniva/shared` (com `0` tratado como idade válida, limites inclusivos, respeito a faixas sobrepostas e `defaultRoomId`).
  - `QuickVisitorCheckinSchema` passa a exigir `childApproximateAgeYears` ou `childBirthDate`.
  - `KidsCheckinDto` expõe `defaultRoomId` (vindo de `KidsChildProfile`).
  - Nos 4 fluxos (**Visitante expresso**, **Cadastrados**, **Editar visitante** e **Trocar sala durante o culto**), a sala é sugerida/ajustada automaticamente pela idade, inicia vazia quando não há sugestão (sem fallback silencioso para a 1ª sala) e exibe confirmação amigável (`RoomAgeMismatchNotice`) quando a sala escolhida não cobre a idade — respeitando a **Sala padrão** configurada pela equipe sem alerta repetido.
  - Cards de crianças presentes exibem o selo discreto **"Fora da faixa"** sempre que a sala atual não cobrir `childAgeYears`.
- **Visão de check-in dos pais em `/kids`:** pais/responsáveis com vínculo familiar passaram a acompanhar o check-in dos próprios filhos em `/kids` (`parent-kids-view.tsx`), com ocultação automática do menu quando não há vínculo com o Infantil.

---

## Incremento Entregue — Card de Status do Filho na Home

### Objetivo e Público-Alvo

Exibir um **card destacado no topo da página inicial (`/`)** sempre que o usuário autenticado tiver ao menos 1 filho com check-in ativo (`CHECKED_IN`) no Ministério Infantil — incluindo perfis de liderança (`ADMIN`/`LEADER`) tanto em **Minha agenda** quanto em **Visão liderança** — para que o responsável veja imediatamente sala, código de retirada e eventual chamado da equipe sem precisar rolar a página ou navegar até `/kids`.

### Critérios de Aceitação

- [x] O card é exibido em largura total no topo da Home, logo abaixo do `PageHeader` e acima das abas de liderança e das colunas principais.
- [x] Aparece somente enquanto houver ao menos 1 filho em sala agora (`activeCheckins.length > 0`) e desaparece assim que todos forem retirados.
- [x] É visível em ambas as abas da Home (**Minha agenda** e **Visão liderança**) para usuários de liderança que tenham filho em sala.
- [x] No estado normal (**Em sala**, sem chamado ativo), utiliza destaque visual verde suave (`bg-success-bg` + borda `success-border`).
- [x] Quando qualquer filho em sala tiver chamado ativo (`PENDING`/`DISPLAYED`), o mesmo card muda para destaque de alerta âmbar (`warning`), exibindo _"A equipe do Infantil está chamando você!"_, a mensagem pública (`displayMessage`) e o horário de envio — substituindo o banner de alerta separado sem duplicação.
- [x] Cada filho listado no card exibe nome do filho, status (**Em sala** ou chamado ativo), nome da **sala**, **código `#XX`** em destaque grande e horário de entrada (`Entrada às HH:MM`).
- [x] Múltiplos filhos em sala (2+) são agrupados dentro do mesmo card.
- [x] Inclui link **Ver no Infantil** direcionando para `/kids` (ou `/kids?tab=my-kids` para quem opera o Infantil).
- [x] Mantém polling automático em `GET /api/v1/kids/me/checkins` a cada **15s** enquanto houver filho em sala e **30s** quando houver dependentes cadastrados mas nenhum em sala.
- [x] Preserva intactos o restante da Home (Hero "Próximo culto", "Sua rotina", "Meus filhos e dependentes") e não dispara queries do Infantil para usuários sem vínculo.

### Restrições Técnicas

- Alteração exclusivamente de frontend em `apps/web/src/features/home/` (`home-page.tsx` e `home-page.spec.tsx`).
- Reutilizar `GET /api/v1/kids/me/checkins` já existente, sem alterações de backend nem novos endpoints/queries.

### Fora de Escopo deste Incremento

- Exibir o card após a retirada (`recentCheckouts`).
- Exibir alergias, cuidados médicos, observações ou quem deixou a criança diretamente na Home (continuam em `/kids`).
- Modal em tela cheia para o código `#XX` ou botão de copiar código na Home.
- Notificações push.

---

## Out of Scope (Deferred)

- **Ponte local Windows + integração automática com a API Local do Holyrics (`apps/holyrics-bridge`, token de pareamento e heartbeat):** pertencem ao próximo módulo `holyrics-bridge` (`spec/SPEC-holyrics-bridge.md`).
- **Escala de voluntários/professoras do infantil:** postergada para `other-ministries` (V3+).
- **Impressão térmica de etiquetas / QR Code físico:** fora do escopo V2 (custo zero).
- **Envio automático pago via API oficial do WhatsApp (Meta Business):** substituído por compartilhamento gratuito via `wa.me`/cópia.
- **Currículo/lições bíblicas e fotos de crianças:** fora do escopo V2.

---

## Open Questions

Nenhuma no momento — todas as premissas de `kids-checkin` foram confirmadas em 2026-12-19.
