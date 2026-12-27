# Spec: Worship Scheduling, Constraints & Deterministic Solver (`worship-scheduling`) — V1

- **Module id:** `worship-scheduling`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md)), `worship-team` ([SPEC-worship-team.md](./SPEC-worship-team.md))
- **Status:** approved (2026-12-17)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Modelar e entregar o fluxo completo de **planejamento mensal, coleta de restrições/preferências e geração explicável da escala do Ministério de Louvor** no **Comuniva V1**: configuração dos cultos do mês (recorrência semanal em lote ou avulsos, com suporte a múltiplos cultos no mesmo dia e observação por culto), prazo visual de envio, vagas reutilizáveis por igreja com contagem de vocais M/F integrada ao Ministro de Louvor, coleta de regras obrigatórias (`HARD`) vs. preferências (`SOFT`) pelo próprio membro ou pelo líder, motor determinístico puro gerando opções **A / B / C** com diagnóstico de conflitos, edição manual livre com alertas não-bloqueantes e cópia em 1 clique formatada para WhatsApp.

O módulo consome exclusivamente a fronteira pública de `WorshipTeamModule` (`WorshipTeamService`) — sem acessar diretamente tabelas internas de `people` ou `worship-team` para regras de negócio — e expõe a fachada estável `WorshipSchedulingService` para alimentar o último módulo da V1 (`worship-repertoire`).

### Histórias de Usuário & Critérios de Aceitação

1. **Gestão mensal de cultos, prazo visual e vagas padrão:**
   - Como gerente do ministério de louvor (`ChurchRole.ADMIN`/`LEADER` global ou `WorshipTeamRole.LEADER` ativo), quero criar uma escala mensal única por `(churchId, year, month)` com prazo visual opcional (`constraintDeadlineAt`, apenas informativo — nunca bloqueia envios nem edições), observações gerais do mês (`notes`) e status `COLLECTING` (padrão) ou `PUBLISHED`.
   - Quero gerar cultos em lote por **recorrência semanal** (ex.: Domingos 19:00, Domingos 09:30, Quartas 20:00) e/ou adicionar, editar e remover cultos avulsos (suportando **mais de um culto no mesmo dia**, ex.: Manhã e Noite), cada um contendo título, data (`YYYY-MM-DD` dentro de `year`/`month`), horário local (`HH:mm` no `church.timezone`) e observação do culto (`notes`, ex.: _"Santa Ceia"_, _"Ensaio às 17h30"_).
   - Quero manter uma configuração reutilizável de **vagas padrão da igreja** (`worship_default_slots`), aplicada automaticamente a novos cultos (com opção de aplicar em lote aos cultos do mês ou copiar a configuração de vagas do mês anterior) e ajustável individualmente por culto.
   - **Regra de contagem de vagas Ministro vs. Vocais M/F:**
     - Funções de categoria `VOCAL` configuram quantidades por `WorshipSlotGender` (`MALE`, `FEMALE`, `ANY`), representando a **cota total de vozes daquele gênero no culto, incluindo quem estiver escalado como `MINISTER`**.
     - Cada membro escalado em uma função de categoria `MINISTER` **abate automaticamente `1` vaga da cota vocal correspondente ao seu `Person.gender`**:
       - `MALE` → abate `1` de `MALE` (ou `ANY`, se não houver saldo `MALE`);
       - `FEMALE` → abate `1` de `FEMALE` (ou `ANY`, se não houver saldo `FEMALE`);
       - `null` (sem gênero cadastrado) → abate `1` de `ANY`.
     - Funções de categoria `MINISTER`, `INSTRUMENT` e `SUPPORT` usam sempre `vocalGender = ANY`.

2. **Coleta de restrições e preferências (membro e líder em nome de membros):**
   - Como membro ativo do louvor (`MEMBER` ou `MINISTER`), quero consultar os cultos do mês e o prazo visual, e cadastrar, editar ou remover minhas próprias restrições/preferências.
   - Como gerente do louvor, quero também cadastrar, editar ou remover restrições/preferências em nome de qualquer membro ativo da equipe.
   - **Catálogo enxuto da V1** (todas com severidade escolhível `HARD` = Obrigatória ou `SOFT` = Preferência e campo `reason` opcional):
     - `UNAVAILABLE_SERVICE` — Indisponibilidade / evitar um culto específico do mês (`serviceId`). Na criação, a UI oferece seleção múltipla por checkboxes com atalhos **"Selecionar todos"**, **"Inverter seleção"** (facilitando informar o único culto disponível) e **"Limpar"**, desabilitando cultos já cadastrados (`"Já cadastrado"`) e persistindo atomicamente em lote.
     - `MAX_SERVICES_PER_MONTH` — Limite máximo de **cultos distintos** no mês (`maxServices` inteiro `0..31`; um membro que acumula 2 funções simultâneas no mesmo culto conta como `1` culto).
     - `PAIR_WITH_MEMBER` — Vínculo com outro membro ativo da equipe (`targetTeamMemberId`), com **modo escolhível** (`pairMode`):
       - `SYMMETRIC` (_"Sempre juntos"_): em cada culto do mês, ambos vão ou nenhum dos dois vai.
       - `DEPENDENCY` (_"Só vou se X for"_): o dono da regra (`teamMemberId`) só pode ir a um culto se o colega (`targetTeamMemberId`) também estiver escalado naquele culto, mas o colega pode ser escalado sozinho.

3. **Motor determinístico e explicável em TypeScript puro (Opções A / B / C):**
   - Como gerente do louvor, quero rodar o solver determinístico (sem mutar o banco automaticamente) e receber até **3 opções distintas e explicáveis** (deduplicadas por assinatura canônica de atribuições — nunca devolvendo opções idênticas):
     - **Opção A — Equilibrada (Recomendada):** minimiza vagas descobertas → minimiza violações `SOFT` → distribui igualmente a carga mensal entre membros elegíveis (contando cultos distintos) → prioriza `PRIMARY` sobre `SECONDARY` → minimiza acúmulo simultâneo (dobras) quando há outro membro livre — **explicitamente SEM penalizar cultos seguidos**.
     - **Opção B — Titulares primeiro (`PRIMARY`):** minimiza vagas descobertas → minimiza violações `SOFT` → prioriza fortemente escalar membros em sua habilidade `PRIMARY` e evitar dobras simultâneas, aceitando distribuição mensal menos uniforme.
     - **Opção C — Alternativa / Rodízio:** minimiza vagas descobertas → minimiza violações `SOFT` → penaliza repetir as mesmas atribuições `(serviceId, functionId, teamMemberId)` e ministros das opções A/B, mantendo todas as regras `HARD` intactas.
   - O solver respeita estritamente regras `HARD`: indisponibilidade, limite mensal por cultos distintos, `PAIR_WITH_MEMBER HARD` (`SYMMETRIC` e `DEPENDENCY`), habilidades cadastradas, pares canônicos de `allowedCombinations` (no máximo 2 funções simultâneas auto-atribuídas por membro no mesmo culto, e nunca `MINISTER + VOCAL` redundante no mesmo culto) e cota vocal M/F com abatimento automático do `MINISTER`.
   - Cada opção retorna diagnóstico explicável completo: `unfilledSlots` com motivos objetivos (ex.: sem membro habilitado disponível, bloqueado por `UNAVAILABLE_SERVICE HARD`, limite mensal `HARD`, ausência de gênero vocal cadastrado), `hardViolations`, `softViolations`, `warnings` (incluindo `VOCALIST_MISSING_GENDER`), `suggestions` concretas de flexibilização (ex.: relaxar uma regra `HARD` específica para `SOFT` ou preencher gênero em `people`) e `memberWorkloads`.

4. **Visibilidade (`COLLECTING` vs. `PUBLISHED`), edição livre e cópia para WhatsApp:**
   - Enquanto `status === COLLECTING`, membros não-gerentes veem apenas os cultos do mês, o prazo visual e suas próprias restrições — rascunhos, opções A/B/C e atribuições ainda em montagem pelo líder ficam ocultos para evitar ruído na equipe.
   - Ao publicar (`status === PUBLISHED`), a escala ativa fica visível para toda a equipe do louvor (e disponível para `worship-repertoire`), podendo o líder voltar para `COLLECTING` se desejar ocultar novamente.
   - **Edição livre pelo líder:** antes ou depois de publicar, o líder pode aplicar uma opção do solver e fazer qualquer inclusão, troca ou remoção manual sem travas. Tanto o backend quanto a UI recalculam `evaluateScheduleDiagnostics` em tempo real e exibem **alertas visuais não-bloqueantes** para qualquer violação `HARD`/`SOFT`, acúmulo sem combinação permitida, membro sem habilidade cadastrada ou estouro/descobertura de cota vocal M/F.
   - **Cópia para WhatsApp em 1 clique:** botão para copiar a **escala completa do mês** e também **cada culto individual**, formatada em `pt-BR` com `displayName ?? fullName`, data/hora local no fuso da igreja, **observação do culto (`notes`)** (e observação do mês na escala completa, quando preenchidas) e funções na ordem do catálogo.

---

## Tech Stack

Herda integralmente a stack de [SPEC-identity.md](./SPEC-identity.md), [SPEC-people.md](./SPEC-people.md) e [SPEC-worship-team.md](./SPEC-worship-team.md), sem novas dependências de runtime:

- **Backend (`apps/api`):** NestJS 11, Prisma ORM (`@prisma/client`), PostgreSQL (Supabase), `zod`, `@nestjs/swagger`
- **Frontend (`apps/web`):** React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, React Router v7, TanStack Query v5, `lucide-react`
- **Contratos Compartilhados (`packages/shared`):** Schemas Zod, DTOs, `APIError`, helpers puros de formatação para WhatsApp e catálogo compartilhado de enums
- **Testes:** Jest + Supertest (`apps/api`), Vitest + React Testing Library (`apps/web`, `packages/shared`)

---

## Commands

```bash
# Build, lint e checagem de tipos no monorepo
pnpm build
pnpm lint
pnpm typecheck

# Testes (todos e por pacote)
pnpm test
pnpm --filter @comuniva/shared test
pnpm --filter @comuniva/api test
pnpm --filter @comuniva/api test:cov
pnpm --filter @comuniva/api test:e2e
pnpm --filter @comuniva/web test

# Banco de dados (Prisma)
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:deploy

# Desenvolvimento local
pnpm dev
```

---

## Project Structure

Adições e atualizações previstas para o módulo `worship-scheduling`:

```text
comuniva/
├── packages/
│   └── shared/
│       └── src/
│           ├── index.ts                                  # Reexporta ./worship-scheduling
│           ├── worship-scheduling.ts                     # Enums, DTOs, schemas Zod, helpers de validação e formatadores WhatsApp
│           └── worship-scheduling.spec.ts                # Testes unitários dos schemas Zod e formatadores WhatsApp
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma                             # 5 enums + 6 modelos de worship-scheduling + relações inversas
│   │   │   └── migrations/
│   │   │       └── <ts>_add_worship_scheduling_module/
│   │   │           └── migration.sql                     # Tabelas, CHECKs, índices parciais únicos e RLS nas 6 tabelas
│   │   ├── src/
│   │   │   ├── app.module.ts                             # Registra WorshipSchedulingModule
│   │   │   └── modules/
│   │   │       └── worship-scheduling/
│   │   │           ├── worship-scheduling.module.ts      # Importa WorshipTeamModule, exporta WorshipSchedulingService
│   │   │           ├── worship-scheduling.controller.ts  # Rotas /api/v1/worship-scheduling/*
│   │   │           ├── worship-scheduling.controller.spec.ts
│   │   │           ├── worship-scheduling.service.ts     # CRUD de meses/cultos/vagas/restrições/atribuições + fachada p/ repertoire
│   │   │           ├── worship-scheduling.service.spec.ts
│   │   │           ├── worship-scheduling.solver.ts      # Motor determinístico puro (Opções A/B/C), cotas vocais e diagnósticos
│   │   │           ├── worship-scheduling.solver.spec.ts
│   │   │           ├── worship-scheduling.recurrence.ts  # Helper puro de geração de datas por recorrência semanal no mês
│   │   │           └── worship-scheduling.recurrence.spec.ts
│   │   └── test/
│   │       └── worship-scheduling.e2e-spec.ts            # E2E Supertest (RBAC, COLLECTING vs PUBLISHED, solver, edição livre, isolamento)
│   └── web/
│       └── src/
│           ├── App.tsx                                   # Rota /worship/schedules sob ProtectedRoute
│           ├── components/
│           │   └── layout/
│           │       └── app-shell.tsx                     # Link "Escalas" (/worship/schedules) na navegação
│           └── features/
│               ├── home/
│               │   └── home-page.tsx                     # Card de atalho "Escalas de Louvor"
│               └── worship-scheduling/
│                   ├── worship-scheduling-api.ts         # Chamadas tipadas via ApiClient + schemas @comuniva/shared
│                   ├── worship-scheduling-hooks.ts       # Hooks TanStack Query + invalidações
│                   ├── worship-scheduling-helpers.ts     # Labels pt-BR (status, severidades, tipos, diagnósticos, datas)
│                   ├── worship-scheduling-page.tsx       # Tela principal (/worship/schedules): visão Membro vs Gerente
│                   ├── schedule-create-sheet.tsx         # Modal/Sheet criar/editar mês (ano, mês, prazo visual, copiar vagas, notas)
│                   ├── service-editor-sheet.tsx          # Modal/Sheet culto avulso ou geração em lote por recorrência + vagas
│                   ├── default-slots-sheet.tsx           # Modal/Sheet vagas padrão da igreja
│                   ├── constraint-sheet.tsx              # Modal/Sheet cadastrar/editar restrição/preferência (própria ou por membro)
│                   ├── solver-options-panel.tsx          # Painel Opções A/B/C, conflitos, sugestões e botão "Aplicar opção"
│                   ├── schedule-assignments-editor.tsx   # Editor livre da escala por culto com alertas não-bloqueantes + cópia WhatsApp
│                   └── worship-scheduling-page.spec.tsx  # Testes RTL completos (fora do louvor, membro e gerente)
└── spec/
    └── SPEC-worship-scheduling.md
```

---

## Data Model & Database Security

### Modelos Prisma (`worship-scheduling`)

Adições em `apps/api/prisma/schema.prisma`:

```prisma
enum WorshipScheduleStatus {
  COLLECTING
  PUBLISHED

  @@map("worship_schedule_status")
}

enum WorshipSlotGender {
  ANY
  MALE
  FEMALE

  @@map("worship_slot_gender")
}

enum WorshipConstraintType {
  UNAVAILABLE_SERVICE
  MAX_SERVICES_PER_MONTH
  PAIR_WITH_MEMBER

  @@map("worship_constraint_type")
}

enum WorshipConstraintSeverity {
  HARD
  SOFT

  @@map("worship_constraint_severity")
}

enum WorshipPairMode {
  SYMMETRIC
  DEPENDENCY

  @@map("worship_pair_mode")
}

model WorshipDefaultSlot {
  id            String            @id @default(uuid()) @db.Uuid
  churchId      String            @map("church_id") @db.Uuid
  functionId    String            @map("function_id") @db.Uuid
  vocalGender   WorshipSlotGender @default(ANY) @map("vocal_gender")
  requiredCount Int               @default(1) @map("required_count")
  createdAt     DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt     DateTime          @updatedAt @map("updated_at") @db.Timestamptz(6)

  church   Church          @relation(fields: [churchId], references: [id], onDelete: Restrict)
  function WorshipFunction @relation(fields: [functionId], references: [id], onDelete: Restrict)

  @@unique([churchId, functionId, vocalGender])
  @@index([churchId])
  @@index([functionId])
  @@map("worship_default_slots")
}

model WorshipSchedule {
  id                   String                @id @default(uuid()) @db.Uuid
  churchId             String                @map("church_id") @db.Uuid
  year                 Int
  month                Int
  status               WorshipScheduleStatus @default(COLLECTING)
  constraintDeadlineAt DateTime?             @map("constraint_deadline_at") @db.Timestamptz(6)
  notes                String?               @db.Text
  publishedAt          DateTime?             @map("published_at") @db.Timestamptz(6)
  createdAt            DateTime              @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt            DateTime              @updatedAt @map("updated_at") @db.Timestamptz(6)

  church      Church                       @relation(fields: [churchId], references: [id], onDelete: Restrict)
  services    WorshipScheduleService[]
  constraints WorshipScheduleConstraint[]

  @@unique([churchId, year, month])
  @@index([churchId, status, year, month])
  @@map("worship_schedules")
}

model WorshipScheduleService {
  id          String   @id @default(uuid()) @db.Uuid
  churchId    String   @map("church_id") @db.Uuid
  scheduleId  String   @map("schedule_id") @db.Uuid
  title       String   @db.VarChar(100)
  serviceDate DateTime @map("service_date") @db.Date
  startTime   String   @map("start_time") @db.VarChar(5)
  notes       String?  @db.Text
  createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt   DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church      Church                       @relation(fields: [churchId], references: [id], onDelete: Restrict)
  schedule    WorshipSchedule              @relation(fields: [scheduleId], references: [id], onDelete: Cascade)
  slots       WorshipServiceSlot[]
  assignments WorshipServiceAssignment[]
  constraints WorshipScheduleConstraint[]

  @@index([churchId, serviceDate, startTime])
  @@index([scheduleId, serviceDate, startTime])
  @@map("worship_schedule_services")
}

model WorshipServiceSlot {
  id            String            @id @default(uuid()) @db.Uuid
  churchId      String            @map("church_id") @db.Uuid
  serviceId     String            @map("service_id") @db.Uuid
  functionId    String            @map("function_id") @db.Uuid
  vocalGender   WorshipSlotGender @default(ANY) @map("vocal_gender")
  requiredCount Int               @default(1) @map("required_count")
  createdAt     DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt     DateTime          @updatedAt @map("updated_at") @db.Timestamptz(6)

  church   Church                 @relation(fields: [churchId], references: [id], onDelete: Restrict)
  service  WorshipScheduleService @relation(fields: [serviceId], references: [id], onDelete: Cascade)
  function WorshipFunction        @relation(fields: [functionId], references: [id], onDelete: Restrict)

  @@unique([serviceId, functionId, vocalGender])
  @@index([churchId, serviceId])
  @@index([functionId])
  @@map("worship_service_slots")
}

model WorshipScheduleConstraint {
  id                 String                    @id @default(uuid()) @db.Uuid
  churchId           String                    @map("church_id") @db.Uuid
  scheduleId         String                    @map("schedule_id") @db.Uuid
  teamMemberId       String                    @map("team_member_id") @db.Uuid
  type               WorshipConstraintType
  severity           WorshipConstraintSeverity
  serviceId          String?                   @map("service_id") @db.Uuid
  maxServices        Int?                      @map("max_services")
  targetTeamMemberId String?                   @map("target_team_member_id") @db.Uuid
  pairMode           WorshipPairMode?          @map("pair_mode")
  reason             String?                   @db.VarChar(240)
  createdByUserId    String?                   @map("created_by_user_id") @db.Uuid
  createdAt          DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt          DateTime                  @updatedAt @map("updated_at") @db.Timestamptz(6)

  church           Church                  @relation(fields: [churchId], references: [id], onDelete: Restrict)
  schedule         WorshipSchedule         @relation(fields: [scheduleId], references: [id], onDelete: Cascade)
  teamMember       WorshipTeamMember       @relation("ConstraintOwnerMember", fields: [teamMemberId], references: [id], onDelete: Restrict)
  service          WorshipScheduleService? @relation(fields: [serviceId], references: [id], onDelete: Cascade)
  targetTeamMember WorshipTeamMember?      @relation("ConstraintTargetMember", fields: [targetTeamMemberId], references: [id], onDelete: Restrict)
  createdByUser    User?                   @relation("ConstraintCreatedByUser", fields: [createdByUserId], references: [id], onDelete: SetNull)

  @@index([churchId, scheduleId, teamMemberId])
  @@index([scheduleId, type])
  @@index([serviceId])
  @@index([targetTeamMemberId])
  @@index([createdByUserId])
  @@map("worship_schedule_constraints")
}

model WorshipServiceAssignment {
  id           String   @id @default(uuid()) @db.Uuid
  churchId     String   @map("church_id") @db.Uuid
  serviceId    String   @map("service_id") @db.Uuid
  functionId   String   @map("function_id") @db.Uuid
  teamMemberId String   @map("team_member_id") @db.Uuid
  createdAt    DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt    DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church     Church                 @relation(fields: [churchId], references: [id], onDelete: Restrict)
  service    WorshipScheduleService @relation(fields: [serviceId], references: [id], onDelete: Cascade)
  function   WorshipFunction        @relation(fields: [functionId], references: [id], onDelete: Restrict)
  teamMember WorshipTeamMember      @relation(fields: [teamMemberId], references: [id], onDelete: Restrict)

  @@unique([serviceId, functionId, teamMemberId])
  @@index([churchId, serviceId])
  @@index([teamMemberId])
  @@index([functionId])
  @@map("worship_service_assignments")
}
```

Relações inversas adicionadas sem alterar colunas ou tabelas existentes:

- Em `Church`: `worshipDefaultSlots`, `worshipSchedules`, `worshipScheduleServices`, `worshipServiceSlots`, `worshipScheduleConstraints`, `worshipServiceAssignments`
- Em `User`: `createdWorshipConstraints WorshipScheduleConstraint[] @relation("ConstraintCreatedByUser")`
- Em `WorshipFunction`: `defaultSlots`, `serviceSlots`, `serviceAssignments`
- Em `WorshipTeamMember`: `scheduleConstraints WorshipScheduleConstraint[] @relation("ConstraintOwnerMember")`, `targetedByConstraints WorshipScheduleConstraint[] @relation("ConstraintTargetMember")`, `serviceAssignments WorshipServiceAssignment[]`

### Regras de Banco, Invariantes e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório em todas as 6 tabelas novas:**

   ```sql
   ALTER TABLE "public"."worship_default_slots" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_schedules" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_schedule_services" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_service_slots" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_schedule_constraints" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_service_assignments" ENABLE ROW LEVEL SECURITY;
   ```

   sem políticas permissivas para `anon` ou `authenticated`.

2. **Constraints `CHECK` de integridade estrutural na migration SQL:**
   - `worship_schedules`:
     - `CHECK ("year" BETWEEN 2020 AND 2100)`
     - `CHECK ("month" BETWEEN 1 AND 12)`
   - `worship_schedule_services`:
     - `CHECK ("start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`
   - `worship_default_slots` e `worship_service_slots`:
     - `CHECK ("required_count" BETWEEN 0 AND 20)`
   - `worship_schedule_constraints`:
     - Integridade por tipo (`CHECK`):
       - `UNAVAILABLE_SERVICE` → `service_id IS NOT NULL AND max_services IS NULL AND target_team_member_id IS NULL AND pair_mode IS NULL`
       - `MAX_SERVICES_PER_MONTH` → `service_id IS NULL AND max_services IS NOT NULL AND max_services BETWEEN 0 AND 31 AND target_team_member_id IS NULL AND pair_mode IS NULL`
       - `PAIR_WITH_MEMBER` → `service_id IS NULL AND max_services IS NULL AND target_team_member_id IS NOT NULL AND target_team_member_id <> team_member_id AND pair_mode IS NOT NULL`

3. **Índices únicos parciais anti-duplicidade em `worship_schedule_constraints`:**

   ```sql
   CREATE UNIQUE INDEX "worship_constraints_unavail_unique"
     ON "public"."worship_schedule_constraints" ("schedule_id", "team_member_id", "service_id")
     WHERE "type" = 'UNAVAILABLE_SERVICE';

   CREATE UNIQUE INDEX "worship_constraints_max_unique"
     ON "public"."worship_schedule_constraints" ("schedule_id", "team_member_id")
     WHERE "type" = 'MAX_SERVICES_PER_MONTH';

   CREATE UNIQUE INDEX "worship_constraints_pair_unique"
     ON "public"."worship_schedule_constraints" ("schedule_id", "team_member_id", "target_team_member_id")
     WHERE "type" = 'PAIR_WITH_MEMBER';
   ```

4. **Integridade referencial:** `ON DELETE RESTRICT` para `church_id`, `function_id` e `team_member_id`/`target_team_member_id` (preservando histórico); `ON DELETE CASCADE` apenas para registros estruturais do mês/culto quando um rascunho de escala ou culto é excluído (`schedule_id` → `services`/`constraints`; `service_id` → `slots`/`assignments`/`constraints` de indisponibilidade daquele culto); `ON DELETE SET NULL` em `created_by_user_id`.

---

## API Contracts & Module Boundaries

### Regras de Autorização (`worship-scheduling`)

Toda autorização consulta `WorshipTeamService.resolveActorAccess(actor)`:

- **Gerente de escalas (`canManage`):**
  - `access.canManageWorshipTeam === true` (`ChurchRole.ADMIN`/`LEADER` global **ou** `WorshipTeamRole.LEADER` ativo na igreja).
  - Pode criar/editar/excluir escalas em `COLLECTING`, publicar/despublicar, configurar vagas padrão e por culto, cadastrar/editar/remover restrições de **qualquer** membro ativo, rodar o solver (`generate`) e editar/aplicar atribuições livremente.
- **Membro ativo do louvor (`canViewTeam && !canManage`):**
  - `WorshipTeamRole.MINISTER` ou `WorshipTeamRole.MEMBER` ativo na igreja (`access.isTeamMemberActive === true`).
  - Pode listar e visualizar escalas do mês (cultos, vagas e prazo visual), porém **atribuições (`assignments`) e diagnósticos da escala ficam visíveis apenas quando `status === PUBLISHED`** (em `COLLECTING`, retorna `assignments: []` e não expõe rascunhos do líder).
  - Pode visualizar, criar, editar e excluir **apenas suas próprias** restrições/preferências (`teamMemberId === access.teamMemberId`), recebendo `403 FORBIDDEN` ao tentar consultar ou modificar restrições de terceiros.
- **Usuário fora do louvor (`!access.canViewWorshipTeam`):**
  - Recebe `403 FORBIDDEN` em todas as rotas de `/api/v1/worship-scheduling/*`.

### Endpoints REST (`/api/v1/worship-scheduling`)

Todas as rotas exigem autenticação via `JwtAuthGuard` global.

| Método   | Rota                                                                                     | Acesso                        | Status        | Descrição                                                                                                                                                                                                                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------- | ----------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/worship-scheduling/default-slots`                                               | `canManage`                   | `200 OK`      | Lista vagas padrão ativas da igreja ordenadas pela ordem da função e gênero vocal.                                                                                                                                                                                                                              |
| `PUT`    | `/api/v1/worship-scheduling/default-slots`                                               | `canManage`                   | `200 OK`      | Substitui atomicamente as vagas padrão da igreja (`slots[]`), validando funções ativas e regra de gênero (`vocalGender = ANY` fora de `VOCAL`).                                                                                                                                                                 |
| `GET`    | `/api/v1/worship-scheduling/schedules`                                                   | `canViewTeam`                 | `200 OK`      | Lista escalas mensais da igreja (`?year=`), ordenadas por `year DESC, month DESC`, com contadores de cultos, restrições e vagas preenchidas (contadores de atribuições ocultados/zerados para não-gerentes quando `COLLECTING`).                                                                                |
| `POST`   | `/api/v1/worship-scheduling/schedules`                                                   | `canManage`                   | `201 Created` | Cria escala mensal `(year, month, constraintDeadlineAt?, notes?)`; opcionalmente gera cultos iniciais por recorrência semanal (`recurrences[]`) e copia vagas padrão ou de um mês anterior (`slotSource`: `'DEFAULT' \| 'PREVIOUS_SCHEDULE' \| 'NONE'`). Retorna `409` se `(churchId, year, month)` já existir. |
| `GET`    | `/api/v1/worship-scheduling/schedules/:id`                                               | `canViewTeam`                 | `200 OK`      | Retorna detalhes completos do mês: `schedule`, `services` (com `slots` e `assignments` quando `canManage \|\| status === PUBLISHED`), `myConstraints` (ou `constraints` completas para gerente) e `diagnostics` (somente se `canManage \|\| status === PUBLISHED`).                                             |
| `PATCH`  | `/api/v1/worship-scheduling/schedules/:id`                                               | `canManage`                   | `200 OK`      | Atualiza `status` (`COLLECTING` ↔ `PUBLISHED`, definindo/limpando `publishedAt`), `constraintDeadlineAt` e/ou `notes`.                                                                                                                                                                                          |
| `DELETE` | `/api/v1/worship-scheduling/schedules/:id`                                               | `canManage`                   | `200 OK`      | Exclui uma escala em `COLLECTING` (`409 CONFLICT` se `status === PUBLISHED`, exigindo voltar para `COLLECTING` antes).                                                                                                                                                                                          |
| `POST`   | `/api/v1/worship-scheduling/schedules/:id/services`                                      | `canManage`                   | `201 Created` | Adiciona culto avulso (`title`, `serviceDate`, `startTime`, `notes?`, `slots?`). Se `slots` omitido, aplica `worship_default_slots`. Valida `serviceDate` pertencente a `(year, month)`.                                                                                                                        |
| `POST`   | `/api/v1/worship-scheduling/schedules/:id/services/batch`                                | `canManage`                   | `201 Created` | Gera cultos em lote dentro do mês a partir de regras semanais (`weekday` `0..6`, `startTime`, `title`, `notes?`, `slots?`), ignorando ou evitando duplicata exata `(serviceDate, startTime, title)` se já existir.                                                                                              |
| `PATCH`  | `/api/v1/worship-scheduling/schedules/:id/services/:serviceId`                           | `canManage`                   | `200 OK`      | Atualiza `title`, `serviceDate` (no mês), `startTime`, `notes` e/ou substitui `slots` do culto. Se `slots` mudar, recalcula e devolve `diagnostics` atualizado.                                                                                                                                                 |
| `DELETE` | `/api/v1/worship-scheduling/schedules/:id/services/:serviceId`                           | `canManage`                   | `200 OK`      | Remove culto do mês (cascateia `slots`, `assignments` e `UNAVAILABLE_SERVICE` daquele culto) e devolve `diagnostics` atualizado.                                                                                                                                                                                |
| `POST`   | `/api/v1/worship-scheduling/schedules/:id/apply-default-slots`                           | `canManage`                   | `200 OK`      | Aplica `worship_default_slots` (ou `sourceScheduleId`) aos cultos do mês (todos ou `serviceIds[]`), sem apagar atribuições manuais existentes.                                                                                                                                                                  |
| `GET`    | `/api/v1/worship-scheduling/schedules/:id/constraints`                                   | `canViewTeam`                 | `200 OK`      | Gerente lista todas as restrições do mês (com filtros `?teamMemberId=`, `?type=`, `?severity=`); membro comum recebe exclusivamente suas próprias restrições (`teamMemberId === access.teamMemberId`).                                                                                                          |
| `POST`   | `/api/v1/worship-scheduling/schedules/:id/constraints/batch`                             | `canManage` ou próprio membro | `201 Created` | Cadastra indisponibilidades (`UNAVAILABLE_SERVICE`) em lote atômico para múltiplos `serviceIds` de uma só vez (`403` para terceiros se não gerente, `404` se algum culto não pertencer à escala, `409` sem criação parcial se algum já existir).                                                                |
| `POST`   | `/api/v1/worship-scheduling/schedules/:id/constraints`                                   | `canManage` ou próprio membro | `201 Created` | Cria restrição/preferência para `teamMemberId` (membro comum só pode enviar o próprio `teamMemberId`, `403` para terceiros). Valida `serviceId` no mesmo mês, `targetTeamMemberId` ativo na equipe (`!= teamMemberId`), e retorna `409` em duplicata.                                                           |
| `PATCH`  | `/api/v1/worship-scheduling/schedules/:id/constraints/:constraintId`                     | `canManage` ou dono           | `200 OK`      | Atualiza `severity`, `serviceId`, `maxServices`, `targetTeamMemberId`, `pairMode` e/ou `reason` (validando integridade por tipo).                                                                                                                                                                               |
| `DELETE` | `/api/v1/worship-scheduling/schedules/:id/constraints/:constraintId`                     | `canManage` ou dono           | `200 OK`      | Remove a restrição/preferência.                                                                                                                                                                                                                                                                                 |
| `POST`   | `/api/v1/worship-scheduling/schedules/:id/generate`                                      | `canManage`                   | `200 OK`      | Executa o solver determinístico em memória com os cultos, vagas, elenco ativo e restrições atuais do mês, retornando `{ options: WorshipSolverOptionDto[] }` (1 a 3 opções `A`/`B`/`C` deduplicadas) sem mutar o banco.                                                                                         |
| `PUT`    | `/api/v1/worship-scheduling/schedules/:id/assignments`                                   | `canManage`                   | `200 OK`      | Substitui atomicamente em transação as atribuições do mês (ex.: ao aplicar opção `A`, `B` ou `C`, ou salvar edição em lote), validando pertencimento de `serviceId`, `functionId` e `teamMemberId` à igreja, e retorna `{ schedule, diagnostics }` com alertas não-bloqueantes.                                 |
| `POST`   | `/api/v1/worship-scheduling/schedules/:id/services/:serviceId/assignments`               | `canManage`                   | `201 Created` | Adiciona livremente 1 atribuição `(functionId, teamMemberId)` ao culto (`409` apenas se exatamente o mesmo par `(serviceId, functionId, teamMemberId)` já existir), retornando o culto e `diagnostics` atualizados (com alertas não-bloqueantes se houver conflito).                                            |
| `DELETE` | `/api/v1/worship-scheduling/schedules/:id/services/:serviceId/assignments/:assignmentId` | `canManage`                   | `200 OK`      | Remove livremente uma atribuição do culto e retorna `diagnostics` atualizado.                                                                                                                                                                                                                                   |

### Contratos Compartilhados (`packages/shared/src/worship-scheduling.ts`)

- **Enums & Schemas Zod:** `WorshipScheduleStatus`, `WorshipSlotGender`, `WorshipConstraintType`, `WorshipConstraintSeverity`, `WorshipPairMode`, `ScheduleSlotSource` (`'DEFAULT' | 'PREVIOUS_SCHEDULE' | 'NONE'`), `SolverOptionKey` (`'A' | 'B' | 'C'`).
- **Inputs & Queries:**
  - `ReplaceDefaultSlotsSchema` (`slots: WorshipSlotInput[]`, rejeitando `(functionId, vocalGender)` duplicado)
  - `CreateWorshipScheduleSchema` (`year`, `month`, `constraintDeadlineAt?`, `notes?`, `slotSource?`, `previousScheduleId?`, `recurrences?`)
  - `UpdateWorshipScheduleSchema` (`status?`, `constraintDeadlineAt?`, `notes?`)
  - `CreateWorshipServiceSchema`, `BatchCreateWorshipServicesSchema`, `UpdateWorshipServiceSchema`, `ApplyDefaultSlotsSchema`
  - `CreateWorshipConstraintSchema`, `BatchCreateWorshipConstraintsSchema`, `UpdateWorshipConstraintSchema`, `ListWorshipConstraintsQuerySchema` (com `superRefine` garantindo exatamente os campos válidos para cada `WorshipConstraintType` e impedindo `targetTeamMemberId === teamMemberId`)
  - `ReplaceScheduleAssignmentsSchema`, `CreateServiceAssignmentSchema`
- **DTOs de Resposta e Diagnóstico:**
  - `WorshipSlotDto`: `{ id, functionId, functionName, functionCategory, functionDisplayOrder, vocalGender, requiredCount }`
  - `WorshipServiceAssignmentDto`: `{ id, serviceId, functionId, functionName, functionCategory, functionDisplayOrder, teamMemberId, personId, memberName, memberGender }`
  - `WorshipScheduleServiceDto`: `{ id, scheduleId, title, serviceDate, startTime, notes, slots, assignments }` (`serviceDate` como `'YYYY-MM-DD'`)
  - `WorshipConstraintDto`: `{ id, scheduleId, teamMemberId, memberName, type, severity, serviceId, serviceTitle, serviceDate, startTime, maxServices, targetTeamMemberId, targetMemberName, pairMode, reason, createdAt, updatedAt }`
  - `WorshipScheduleSummaryDto`, `WorshipScheduleDetailDto`
  - `WorshipScheduleDiagnosticsDto`:
    - `unfilledSlots`: `{ serviceId, serviceTitle, serviceDate, startTime, functionId, functionName, vocalGender, requiredCount, effectiveRequiredCount, assignedCount, missingCount, reasons: string[] }[]`
    - `hardViolations`: `{ code, message, serviceId?, teamMemberId?, constraintId? }[]`
    - `softViolations`: `{ code, message, serviceId?, teamMemberId?, constraintId? }[]`
    - `warnings`: `{ code, message, serviceId?, teamMemberId?, functionId? }[]` (ex.: `VOCALIST_MISSING_GENDER`, `UNALLOWED_COMBINATION`, `MISSING_SKILL`, `REDUNDANT_MINISTER_VOCAL`, `VOCAL_QUOTA_EXCEEDED`)
    - `suggestions`: `string[]` (sugestões acionáveis em `pt-BR`)
    - `memberWorkloads`: `{ teamMemberId, memberName, serviceCount, assignmentCount, primaryCount, secondaryCount }[]`
  - `WorshipSolverOptionDto`: `{ optionKey: 'A' | 'B' | 'C', label: string, description: string, assignments: { serviceId, functionId, teamMemberId }[], diagnostics: WorshipScheduleDiagnosticsDto, scoreBreakdown: { unfilledCount, hardViolationCount, softViolationCount, secondaryCount, doubleDutyCount, maxWorkloadSpread } }`
- **Formatadores Puros para WhatsApp (em `@comuniva/shared`):**
  - `formatServiceForWhatsApp(service, options?)`: gera bloco pronto para WhatsApp com cabeçalho em `pt-BR` (`*Culto — Dom, 03/05 às 19:00*`), linha de observação quando `service.notes` existir (`_Obs.: ..._`), lista de funções preenchidas na ordem `functionDisplayOrder` (usando `memberName` = `displayName ?? fullName`; para função `VOCAL`, exibindo gênero quando pertinente ou agrupado com clareza) e aviso discreto se houver vagas descobertas.
  - `formatScheduleForWhatsApp(scheduleDetail)`: gera o texto completo do mês (`*Escala de Louvor — Maio/2026*`), observação mensal quando `schedule.notes` existir, seguido dos blocos de todos os cultos ordenados por `(serviceDate ASC, startTime ASC)`.

### Interfaces Exportadas para o Módulo Dependente (`worship-repertoire`)

`WorshipSchedulingModule` exporta `WorshipSchedulingService` com esta superfície estável para `worship-repertoire`:

```typescript
export interface RepertoireServiceContext {
  serviceId: string;
  scheduleId: string;
  churchId: string;
  year: number;
  month: number;
  scheduleStatus: WorshipScheduleStatus;
  title: string;
  serviceDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  notes: string | null;
  ministers: Array<{
    teamMemberId: string;
    personId: string;
    memberName: string;
  }>;
}

// Métodos públicos estáveis em WorshipSchedulingService:
// - findServiceForRepertoire(churchId: string, serviceId: string): Promise<RepertoireServiceContext | null>
// - listServicesForRepertoire(churchId: string, query?: { year?: number; month?: number }): Promise<RepertoireServiceContext[]>
// - isMemberAssignedAsMinister(churchId: string, serviceId: string, teamMemberId: string): Promise<boolean>
```

---

## Deterministic Solver Specification (`worship-scheduling.solver.ts`)

1. **Entradas puras (`SolveWorshipScheduleInput`):**
   - `services`: lista ordenada por `(serviceDate ASC, startTime ASC, id ASC)` com seus `slots` configurados;
   - `functions`: catálogo ativo ordenado por `(displayOrder ASC, name ASC, id ASC)`;
   - `roster`: `WorshipRosterMember[]` retornado por `WorshipTeamService.listActiveRosterForScheduling` ordenado deterministicamente por `teamMemberId ASC`;
   - `constraints`: lista de restrições ativas do mês (`UNAVAILABLE_SERVICE`, `MAX_SERVICES_PER_MONTH`, `PAIR_WITH_MEMBER`).

2. **Regra de contagem Ministro → Cota Vocal M/F (`computeEffectiveVocalQuotas`):**
   - As vagas `MINISTER` de cada culto são alocadas antes das vagas `VOCAL`.
   - Para cada membro escalado em função de categoria `MINISTER` no culto:
     - Se `member.gender === 'MALE'`: abate `1` de `VOCAL(MALE)` se `remainingMale > 0`; caso contrário abate `1` de `VOCAL(ANY)` se `remainingAny > 0`.
     - Se `member.gender === 'FEMALE'`: abate `1` de `VOCAL(FEMALE)` se `remainingFemale > 0`; caso contrário abate `1` de `VOCAL(ANY)` se `remainingAny > 0`.
     - Se `member.gender === null`: abate `1` de `VOCAL(ANY)` se `remainingAny > 0`.
   - Membros já escalados como `MINISTER` no culto **não** são elegíveis para preencher vaga `VOCAL` adicional nesse mesmo culto (evita redundância Ministro + Vocal).
   - Membros com habilidade `VOCAL` e `gender === null`:
     - Só podem ocupar vagas `VOCAL(ANY)` (nunca `MALE` ou `FEMALE`);
     - Geram warning `VOCALIST_MISSING_GENDER` + sugestão para preencher o gênero em `Pessoas`.

3. **Invariantes `HARD` respeitados pelo solver:**
   - **Habilidade:** membro precisa possuir a função em `skills`.
   - **Combinação simultânea no mesmo culto:** um membro pode acumular no máximo `2` funções no mesmo culto apenas se o par canônico `(min(f1, f2), max(f1, f2))` existir em `member.allowedCombinations` (e nunca `MINISTER + VOCAL`).
   - **Indisponibilidade `HARD`:** membro com `UNAVAILABLE_SERVICE (HARD)` para `serviceId` é bloqueado naquele culto.
   - **Limite mensal `HARD`:** número de **cultos distintos** em que o membro aparece `<= maxServices` (acumular 2 funções no mesmo culto conta como `1` culto).
   - **Vínculo `PAIR_WITH_MEMBER (HARD)`:**
     - `SYMMETRIC`: para todo culto `s`, `escalado(A, s) === escalado(B, s)`.
     - `DEPENDENCY`: para todo culto `s`, `escalado(A, s) => escalado(B, s)` (`B` pode ir sem `A`, mas `A` nunca vai sem `B`).
     - _(Nota operacional)_: se no mesmo culto `A` e `B` não tiverem interseção viável nas vagas disponíveis, nenhum dos dois entra nesse culto ou o solver reporta conflito explicativo.

4. **Estratégia determinística de busca e perfis A / B / C:**
   - Para cada culto, expande os slots em unidades atômicas na ordem: `MINISTER` → `VOCAL (MALE, FEMALE, ANY)` → `INSTRUMENT` → `SUPPORT` (com desempate determinístico por `functionDisplayOrder ASC, functionId ASC`).
   - Utiliza **busca construtiva determinística com backtracking limitado / beam search** (ordenação de slots por menor número de candidatos elegíveis — _Minimum Remaining Values_, com fallback permitindo deixar o slot descoberto quando nenhuma atribuição válida existe para minimizar lacunas globais).
   - **Perfis de pontuação lexicográfica:**
     - **Opção A — Equilibrada (Recomendada):**
       1. Menor número de vagas descobertas (`unfilledCount`);
       2. Menor penalidade de violações `SOFT` (`UNAVAILABLE_SERVICE`, excesso sobre `MAX_SERVICES_PER_MONTH`, quebra de `PAIR_WITH_MEMBER SOFT`);
       3. Menor dispersão de carga mensal (`maxServicesPerMember - minServicesPerMember` entre elegíveis + variância de carga em cultos distintos);
       4. Menor quantidade de atribuições `SECONDARY`;
       5. Menor quantidade de dobras simultâneas no mesmo culto;
       - **Sem qualquer penalidade por escalar o mesmo membro em cultos seguidos.**
     - **Opção B — Titulares primeiro:**
       1. Menor `unfilledCount`;
       2. Menor penalidade `SOFT`;
       3. Menor quantidade de atribuições `SECONDARY` (peso dominante);
       4. Menor quantidade de dobras simultâneas;
       5. Menor dispersão de carga mensal.
     - **Opção C — Alternativa / Rodízio:**
       1. Menor `unfilledCount`;
       2. Menor penalidade `SOFT`;
       3. Maior diversidade em relação às soluções `A` e `B` (penaliza repetir `(serviceId, functionId, teamMemberId)` e repetir o mesmo ministro nos mesmos cultos);
       4. Menor quantidade de `SECONDARY` e dispersão equilibrada.
   - **Deduplicação canônica:** cada opção gera assinatura ordenada de `serviceId:functionId:teamMemberId`. Se `B` ou `C` produzir exatamente a mesma assinatura de uma opção anterior, o solver tenta variar escolhas de desempate respeitando `unfilledCount` e regras `HARD`; se o espaço de soluções válidas não comportar alternativa distinta, retorna apenas as opções realmente distintas (`1` a `3` opções, nunca clones).

5. **Diagnóstico unificado (`evaluateScheduleDiagnostics`):**
   - Função pura reutilizada tanto pelo solver quanto após qualquer edição manual no banco.
   - Verifica: vagas não preenchidas + motivos objetivos (`sem membro habilitado`, `todos bloqueados por indisponibilidade/limite/casal`, `cota vocal sem gênero cadastrado`), violações `HARD` (em edições manuais), violações `SOFT`, combinações simultâneas sem permissão em `allowedCombinations`, atribuições sem habilidade cadastrada, acúmulo redundante `MINISTER + VOCAL`, e excesso sobre cota vocal M/F.

---

## Frontend UX (`apps/web`)

Todos os textos visíveis em `pt-BR`, mobile-first (`390px+`), seguindo os tokens visuais de `apps/web/src/index.css`:

1. **`AppShell` e `HomePage`:**
   - Adiciona o link **Escalas** (`/worship/schedules`) no `AppShell` (mantendo proteção segura por perfil na rota) e o card **Escalas de Louvor** na `HomePage`.

2. **Tela Escalas de Louvor (`/worship/schedules`):**
   - Consulta `GET /api/v1/worship-team/me` + `GET /api/v1/worship-scheduling/schedules`:
     - **Usuário fora do louvor:** cartão informativo (sem chamadas administrativas), com atalho para `/profile` ou `/worship/team`.
     - **Seletor de mês:** lista de meses cadastrados (selecionando automaticamente o mês atual/próximo mais recente) + banner de **prazo visual** (_"Envie suas restrições até DD/MM HH:mm"_ — sempre com indicação de que é um lembrete visual e não bloqueia envios).
   - **Visão de Membro (`MEMBER` / `MINISTER`):**
     - Bloco **Minhas restrições e preferências**: botão **Nova restrição**, lista clara dos cultos do mês, chips de severidade (`Obrigatória` em destaque vs `Preferência` neutra) e modo de vínculo (`Sempre juntos` / `Só vou se X for`), com editar/excluir.
     - Bloco **Escala do mês**:
       - Se `status === COLLECTING`: cartão claro informando _"Escala em montagem pela liderança"_ (listando apenas os cultos programados + observações de cada culto).
       - Se `status === PUBLISHED`: exibe a escala completa publicada do mês (destacando onde o próprio usuário está escalado), com botão **Copiar para WhatsApp** (mês inteiro e culto individual).
   - **Visão de Gerente (`canManage === true`):**
     - Cabeçalho com seletor de mês, botões **Novo mês**, **Vagas padrão**, badge de status (`Em coleta` / `Publicada`), botão **Publicar escala** (ou **Voltar para coleta**) e **Copiar mês p/ WhatsApp**.
     - **3 abas claras:**
       - **Aba 1 — Cultos e Vagas:**
         - Botões **Gerar em lote (recorrência)**, **Novo culto** e **Aplicar vagas padrão**.
         - Cards por culto com data, dia da semana, hora, título, observação do culto (`notes`) e resumo das vagas configuradas (com nota clara na UI de `VOCAL` explicando que o Ministro abate automaticamente 1 vaga vocal do respectivo gênero).
       - **Aba 2 — Restrições da Equipe:**
         - Filtro por membro / tipo / severidade e botão **Adicionar para membro** (o líder escolhe o membro, o tipo, `Obrigatória` ou `Preferência`, e `Sempre juntos` ou `Só vou se X for` quando for vínculo).
       - **Aba 3 — Montar Escala:**
         - Botão **Gerar opções (A / B / C)** abrindo `SolverOptionsPanel` com comparação objetiva (vagas preenchidas, preferências atendidas, uso de titulares vs reservas, dobras, lista de conflitos e sugestões) e botão **Usar esta opção** para cada alternativa gerada.
         - `ScheduleAssignmentsEditor`: visualização por culto permitindo **adicionar, trocar ou remover qualquer pessoa livremente**, exibindo **alertas visuais não-bloqueantes** em tempo real sempre que a edição gerar conflito `HARD`/`SOFT`, dobra não autorizada ou excesso na cota vocal M/F, além do botão **Copiar culto p/ WhatsApp** em cada card.

---

## Code Style

Segue integralmente [SPEC-identity.md](./SPEC-identity.md), [SPEC-people.md](./SPEC-people.md) e [SPEC-worship-team.md](./SPEC-worship-team.md):

- TypeScript estrito (`strict: true`, proibido `any`).
- Validação Zod na fronteira (`ZodValidationPipe` em `@Body`, `@Query`, `@Param`).
- Solver e formatadores WhatsApp 100% puros (sem I/O, sem `Date.now()` ou `Math.random()`).
- Alterações compostas (`createSchedule`, `replaceAssignments`, `replaceDefaultSlots`) executadas em `prisma.$transaction`.
- Textos de UI, validações e explicações de conflitos em `pt-BR`; identificadores técnicos, rotas e colunas em inglês.

```typescript
// Exemplo de referência: abatimento automático da cota vocal M/F pelos ministros escalados
export function computeEffectiveVocalQuotas(
  vocalSlots: { male: number; female: number; any: number },
  assignedMinisters: Array<{ gender: PersonGender | null }>,
): { male: number; female: number; any: number } {
  let male = vocalSlots.male;
  let female = vocalSlots.female;
  let any = vocalSlots.any;

  for (const minister of assignedMinisters) {
    if (minister.gender === PersonGender.MALE) {
      if (male > 0) male -= 1;
      else if (any > 0) any -= 1;
    } else if (minister.gender === PersonGender.FEMALE) {
      if (female > 0) female -= 1;
      else if (any > 0) any -= 1;
    } else if (any > 0) {
      any -= 1;
    }
  }

  return { male, female, any };
}
```

---

## Testing Strategy

- **Schemas Compartilhados & Formatadores (`packages/shared/src/worship-scheduling.spec.ts`, Vitest):**
  - Validação condicional por `WorshipConstraintType` (`UNAVAILABLE_SERVICE`, `MAX_SERVICES_PER_MONTH`, `PAIR_WITH_MEMBER` com `SYMMETRIC`/`DEPENDENCY` e bloqueio de auto-vínculo), rejeição de `(functionId, vocalGender)` duplicado em slots, validação de `serviceDate`/`startTime` e testes de `formatServiceForWhatsApp` / `formatScheduleForWhatsApp` (incluindo observação do culto e observação do mês).
- **Motor Determinístico & Recorrência (`apps/api/src/modules/worship-scheduling/*.spec.ts`, Jest):**
  - Testes puros de recorrência mensal (`worship-scheduling.recurrence.spec.ts`: múltiplos dias da semana, anos bissextos, ordenação estável).
  - Bateria dedicada ao solver (`worship-scheduling.solver.spec.ts`):
    - Abatimento correto de `MINISTER` masculino/feminino/sem gênero sobre cotas `VOCAL(MALE/FEMALE/ANY)` e bloqueio de `MINISTER + VOCAL` redundante;
    - Membro `VOCAL` com `gender: null` só entra em `VOCAL(ANY)` e gera warning `VOCALIST_MISSING_GENDER`;
    - `PAIR_WITH_MEMBER` `HARD` e `SOFT` nos modos `SYMMETRIC` (ambos ou nenhum) e `DEPENDENCY` (dono exige alvo, alvo pode ir sozinho);
    - `MAX_SERVICES_PER_MONTH` contando **cultos distintos** mesmo quando o membro acumula 2 funções simultâneas permitidas no mesmo culto;
    - **Opção A** equilibrada verificando explicitamente que **cultos seguidos NÃO são penalizados**;
    - **Opção B** priorizando `PRIMARY` sobre `SECONDARY` e evitando dobras;
    - **Opção C** gerando alternativa realmente distinta de `A`/`B`, e deduplicação evitando clones quando há menos de 3 soluções distintas;
    - Cenários com lacunas parciais gerando `unfilledSlots` explicáveis e `suggestions` acionáveis;
    - Determinismo estrito (execuções repetidas produzem resultado idêntico bit a bit);
    - `evaluateScheduleDiagnostics` detectando edições manuais que violam regras `HARD`, combinações não permitidas ou estouro de cota vocal.
- **Serviço e Controller (`apps/api/src/modules/worship-scheduling/*.spec.ts`, Jest):**
  - Cobertura ≥ 80% em `WorshipSchedulingService` e `WorshipSchedulingController`.
- **Integração / E2E (`apps/api/test/worship-scheduling.e2e-spec.ts`, Jest + Supertest):**
  - Sobe `AppModule` com `InMemoryPrismaService` + stub `AuthTokenVerifier`:
    - RBAC: gerente (`WorshipTeamRole.LEADER` mesmo com `ChurchRole.MEMBER` global) cria mês, cultos em lote, vagas padrão e restrições em nome de membros; membro comum cadastra apenas suas próprias restrições (`403` ao tentar mexer nas de outro membro); usuário fora do louvor recebe `403`.
    - Privacidade `COLLECTING` vs `PUBLISHED`: membro não vê atribuições em rascunho até publicação; após publicar vê a escala e o líder continua editando livremente (com alertas no diagnóstico e sem bloqueio).
    - Isolamento multi-igreja (`churchA` vs `churchB`) retornando `404` sem vazamento de escalas, cultos, restrições ou atribuições.
- **Frontend (`apps/web/src/features/worship-scheduling/worship-scheduling-page.spec.tsx`, Vitest + RTL):**
  - Usuário fora do louvor (cartão informativo).
  - Visão de membro: prazo visual, cadastro de restrição com severidade e modo de vínculo, estado `COLLECTING` ocultando escala e estado `PUBLISHED` exibindo escala + cópia WhatsApp.
  - Visão de gerente: criar mês com geração em lote, ajustar vagas padrão/culto, cadastrar restrição para membro, gerar opções A/B/C, aplicar opção, editar atribuição manualmente exibindo alerta não-bloqueante, publicar e copiar escala formatada (com observações) para área de transferência.

---

## Boundaries

- **Always:**
  - Incluir `churchId` explícito em todas as consultas e gravações das 6 tabelas de `worship-scheduling`.
  - Habilitar `ENABLE ROW LEVEL SECURITY` nas 6 tabelas na migration SQL sem políticas permissivas para `anon`/`authenticated`.
  - Consumir dados de equipe, papéis, habilidades e combinações exclusivamente via `WorshipTeamService`.
  - Manter o solver (`worship-scheduling.solver.ts`) 100% puro e determinístico (sem Prisma, sem aleatoriedade, sem relógio de parede).
  - Tratar `constraintDeadlineAt` como prazo apenas visual e permitir edição manual livre pelo líder (com alertas não-bloqueantes).
- **Ask first:**
  - Alterar migrations já aplicadas (`init_identity`, `add_people_module`, `add_worship_team_module`).
  - Adicionar novas dependências de runtime fora da stack aprovada.
  - Alterar contratos públicos estabilizados de `identity`, `people` ou `worship-team`.
- **Never:**
  - Criar dependência reversa de `worship-team`, `people` ou `identity` para `worship-scheduling`.
  - Implementar catálogo de músicas, repertório por culto ou memória de tom dentro de `worship-scheduling` (pertencem a `worship-repertoire`).
  - Bloquear edição manual do líder ou envio de restrições após o prazo visual.
  - Remover, pular ou afrouxar testes para passar o build.

---

## Success Criteria

- [x] Migration `add_worship_scheduling_module` cria os 5 enums, as 6 tabelas (`worship_default_slots`, `worship_schedules`, `worship_schedule_services`, `worship_service_slots`, `worship_schedule_constraints`, `worship_service_assignments`), `CHECK` constraints, índices únicos parciais e `ENABLE ROW LEVEL SECURITY` nas 6 tabelas, aplicada sem erros no Supabase.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck` e `prettier --check` nos arquivos do módulo executam com código de saída `0`.
- [x] `pnpm --filter @comuniva/shared test`, `pnpm --filter @comuniva/api test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm --filter @comuniva/web test` passam integralmente sem testes pulados, com cobertura ≥ 80% em `worship-scheduling`.
- [x] O solver puro é 100% determinístico, gera até 3 opções distintas (`A` sem penalizar cultos seguidos, `B` titulares primeiro, `C` rodízio), abate automaticamente 1 vaga vocal do gênero do `MINISTER` escalado, respeita `PAIR_WITH_MEMBER` (`SYMMETRIC` e `DEPENDENCY`) e `MAX_SERVICES_PER_MONTH` por cultos distintos, e emite diagnósticos explicáveis.
- [x] Autorização e privacidade validadas em E2E: `COLLECTING` oculta rascunhos de membros comuns, `PUBLISHED` libera visualização, líder gerencia restrições de terceiros e edita atribuições livremente com alertas não-bloqueantes, e isolamento multi-igreja entre `churchA` e `churchB` retorna `404`.
- [x] Em `apps/web` (mobile 390px e desktop), membros enviam restrições e consultam escalas publicadas, e líderes gerenciam o ciclo mensal completo e copiam mês/culto (com observações) para WhatsApp em 1 clique.

---

## Out of Scope (Deferred)

- **Repertório musical por culto, catálogo de canções e memória de tom por ministro:** pertencem ao próximo módulo `worship-repertoire` (`spec/SPEC-worship-repertoire.md`).
- **Preferência explícita por culto (`PREFER_SERVICE`) e regra explícita de evitar cultos seguidos (`AVOID_CONSECUTIVE`):** descartadas da V1 após alinhamento de produto; podem entrar como extensão aditiva se surgirem necessidades reais pós-uso.
- **Templates nomeados múltiplos de culto salvos no banco (ex.: "Culto Domingo Manhã", "Culto Quarta"):** na V1 a igreja mantém um conjunto único de vagas padrão (`worship_default_slots`) + cópia do mês anterior + ajuste por culto.
- **Envio automático via API oficial do WhatsApp:** mantida cópia formatada em 1 clique para zero custo operacional.
- **Escalas para outros ministérios além do louvor:** backlog V2+ (`other-ministries`).

---

## Resolved Decisions

1. **Cultos do mês e vagas padrão:** geração em lote por recorrência semanal + cultos avulsos (suportando múltiplos cultos no mesmo dia) + `worship_default_slots` reutilizável e cópia de mês anterior; templates nomeados múltiplos ficam fora da V1.
2. **Visibilidade da escala:** `COLLECTING` mantém atribuições/rascunhos A/B/C privados para o líder enquanto membros enviam restrições; `PUBLISHED` libera visualização para toda a equipe mantendo edição livre pelo líder.
3. **Catálogo de restrições:** `UNAVAILABLE_SERVICE`, `MAX_SERVICES_PER_MONTH` e `PAIR_WITH_MEMBER` (com modo escolhível `SYMMETRIC` = _"Sempre juntos"_ ou `DEPENDENCY` = _"Só vou se X for"_), todas com severidade `HARD`/`SOFT` escolhível por membro ou líder; `PREFER_SERVICE` e `AVOID_CONSECUTIVE` fora da V1.
4. **Ministro vs. Vocais M/F:** o membro escalado como `MINISTER` conta dentro da cota vocal do seu gênero (`Person.gender`), abatendo automaticamente `1` vaga da cota `VOCAL` correspondente (`MALE`, `FEMALE` ou fallback `ANY`).
5. **Opções do solver:** `A` Equilibrada (sem penalizar cultos seguidos), `B` Titulares primeiro (`PRIMARY`) e `C` Alternativa/Rodízio, deduplicadas e com diagnóstico explicável + edição manual livre com alertas não-bloqueantes.
6. **Cópia para WhatsApp:** cópia em 1 clique do mês completo e de cada culto individual, incluindo as observações (`notes`) do culto e do mês.
