# Spec: Kids Ministry Rotation Scheduling & Room Lessons (`kids-scheduling`)

- **Module id:** `kids-scheduling`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md)), `kids-checkin` ([SPEC-kids-checkin.md](./SPEC-kids-checkin.md))
- **Status:** implemented (2026-12-29)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Entregar a gestão da **escala anual por rodízio de equipes**, a **programação de lições e entrega de material por sala**, a **exportação em imagem PNG / WhatsApp** e a **integração leve com a Tela Inicial e o Check-in** para o **Ministério Infantil**, sobre a fundação já entregue em `kids-checkin`.

Diferente de `worship-scheduling` (que monta cultos mensais a partir de restrições individuais via solver), o Ministério Infantil opera com **equipes fixas por cor em rodízio contínuo** ao longo do ano, sem coleta de indisponibilidades e sem registro de trocas pontuais no sistema.

---

## Resolved Decisions (from `/grill-me`)

1. **Equipes configuráveis por ciclo anual:** cada ano possui suas próprias equipes configuráveis (nome, cor hexadecimal e ordem no rodízio), com preset sugerido **Equipe Azul**, **Equipe Vermelha** e **Equipe Amarela** e opção de **clonar equipes e membros do ano anterior** ao criar um novo ciclo. Os integrantes são vinculados às salas existentes (`KidsRoom`) e aos membros ativos da equipe do Infantil (`KidsTeamMember` com papel `LEADER` ou `VOLUNTEER`, excluindo `MEDIA`), permitindo exceção de uma pessoa em mais de uma equipe/sala.
2. **Ciclo anual (`DRAFT` / `PUBLISHED`):** a líder pode montar o próximo ano em **Rascunho** (`DRAFT`) sem afetar o ano corrente em andamento, publicar quando estiver pronto (`PUBLISHED`) e continuar editando entradas e saídas de voluntários ao longo do ano sem alterar o histórico de outros anos.
3. **Geração automática do calendário e exceções pontuais:** geração anual (ou por intervalo) por regra de rodízio (padrão: domingos, com suporte opcional a outros dias da semana ou múltiplos cultos), rodando em fila contínua a partir de uma data/equipe inicial. Ajustes pontuais pela líder permitem trocar a equipe de uma data, adicionar culto extra ou marcar **"Sem infantil"** (`NO_KIDS`), escolhendo se **pula a vez** daquela equipe ou **desloca** as datas seguintes da fila.
4. **Sem indisponibilidades e sem trocas no sistema:** por decisão da liderança do ministério, não haverá coleta de indisponibilidades nem fluxo de solicitação/aprovação/registro de trocas pontuais no app. As trocas continuam sendo combinadas diretamente entre voluntários da mesma sala, e a UI destaca claramente os colegas da mesma sala nas demais equipes para facilitar esse contato.
5. **Programação de lições e controle explícito de material por `(data, sala)`:** cada combinação de ocorrência da escala × sala possui título da lição (`lessonTitle`, opcional), status explícito de entrega de material (`materialStatus`: `PENDING` ou `DELIVERED`), observação opcional (`materialNotes`) e link opcional (`materialUrl`, apenas `http`/`https`).
6. **Exportação e compartilhamento completos (PNG + WhatsApp):** gerador PNG client-side em HTML5 Canvas 2D carregado sob demanda (`React.lazy`, zero novas dependências NPM) para o **Calendário Anual** (12 meses com bolinhas coloridas + legenda das equipes/salas) e para a **Tabela de Lições por Sala** (matriz equipes × datas do período), ambos com temas Claro/Escuro, além de cópia em texto formatado para WhatsApp (próximo culto, mês ou programação por sala).
7. **Integração completa no Comuniva:** nova rota `/kids/schedules` (**"Escalas"**) no grupo **Infantil** da barra lateral e no `KidsSubNav` mobile, visível apenas para `ADMIN`, `LEADER` e `VOLUNTEER` (oculta para `MEDIA` e pais fora da equipe); card **"Próxima escala — Infantil"** na Tela Inicial (`Minha agenda`); e badge discreto da **equipe escalada do dia + resumo da lição por sala** na tela de Check-in (`/kids`).

### Histórias de Usuário & Critérios de Aceitação

1. **Líder / Admin — Ciclo anual e equipes:**
   - Quero criar um ciclo anual (ex.: `2026` ou `2027`) em `DRAFT`, opcionalmente clonando equipes e integrantes do ano anterior ou usando o preset **Azul / Vermelha / Amarela**.
   - Quero editar nomes, cores, ordem do rodízio e vínculos de voluntários por sala ao longo do ano sem que isso altere outros anos.
   - Quero impedir que voluntários com papel `MEDIA` sejam adicionados às equipes de sala (`400`/`422`).
   - Se um voluntário já alocado for posteriormente desativado em `kids_team_members`, a escala deve preservá-lo no histórico e exibir um aviso visual (`isTeamMemberActive: false`) para que a líder decida a substituição.

2. **Líder / Admin — Geração do calendário e exceções:**
   - Quero gerar as ocorrências de um ano (ou intervalo) informando dias da semana/horários, equipe inicial e modo (`FILL_MISSING` ou `REPLACE_RANGE`), preservando as lições já cadastradas quando houver correspondência de `(serviceDate, startTime)`.
   - Quero poder adicionar um culto extra, trocar manualmente a equipe de uma data específica ou marcar **"Sem infantil"** escolhendo entre pular a vez daquela equipe ou deslocar toda a fila seguinte.
   - Quero publicar (`PUBLISHED`) e, se necessário, voltar para rascunho (`DRAFT`), mantendo o acesso dos voluntários restrito a ciclos publicados.

3. **Líder / Admin — Lições e material por sala:**
   - Quero visualizar uma matriz por sala cruzando **equipes × datas do período** (semelhante à tabela de referência da sala _Kids_) e atualizar rapidamente `lessonTitle`, `materialStatus` (`Pendente`/`Entregue`), `materialNotes` e `materialUrl` — individualmente ou em lote.
   - Ao marcar como `DELIVERED`, o sistema registra automaticamente `materialDeliveredAt`; ao reverter para `PENDING`, limpa esse timestamp.

4. **Voluntário (`VOLUNTEER`) — Consulta e coordenação:**
   - Quero consultar apenas escalas `PUBLISHED`, ver minha próxima escala em destaque (cor da equipe, sala, data, lição, status do material) tanto em `/kids/schedules` quanto na Tela Inicial (`Minha agenda`).
   - Quero ver facilmente quem são os colegas da minha sala nas outras equipes para combinar uma eventual troca fora do sistema.
   - Não consigo criar, editar, publicar ou excluir ciclos, equipes, ocorrências ou lições (`403 FORBIDDEN`).

5. **Isolamento de `MEDIA` e pais fora da equipe:**
   - Operadores `MEDIA` e pais/membros sem vínculo `LEADER`/`VOLUNTEER` no Infantil não veem o link **Escalas** no menu nem o card na Tela Inicial, e recebem `403 FORBIDDEN` ao chamar qualquer rota de `/api/v1/kids-scheduling/*`.

6. **Exportação e compartilhamento:**
   - Quero gerar e baixar/copiar/compartilhar o **PNG do Calendário Anual** colorido com legenda completa das equipes/salas e o **PNG da Tabela de Lições por Sala** por período selecionado (temas Claro e Escuro).
   - Quero copiar em 1 clique o texto formatado para WhatsApp do próximo culto, do mês ou da programação por sala.

7. **Integração no Check-in (`/kids`):**
   - Durante um culto aberto em `/kids`, se houver escala do Infantil para a data da sessão (`GET /api/v1/kids-scheduling/by-date`), a equipe operacional (`canOperateKids`) vê um badge discreto com a **equipe escalada do dia** no cabeçalho da sessão e o **resumo da lição** junto às salas. Se não houver escala cadastrada para a data, nada extra é exibido.

---

## Architecture & Boundary Rules

- **Dependência unidirecional (sem ciclos):**
  ```text
  identity → people → kids-checkin → kids-scheduling
  ```
- `KidsSchedulingModule` importa `KidsCheckinModule` e reutiliza `KidsCheckinService.resolveActorAccess` para autorização híbrida (`ADMIN`, `Kids LEADER`, `Kids VOLUNTEER`, `Kids MEDIA`).
- `KidsCheckinModule` **NÃO** pode importar `KidsSchedulingModule`. A tela de Check-in (`/kids`) consulta `GET /api/v1/kids-scheduling/by-date` diretamente no cliente apenas quando `canOperateKids === true`.
- **Prefixo de API dedicado:** `/api/v1/kids-scheduling/*` para evitar colisão com `/api/v1/kids/schedules` (que já pertence à grade semanal de sessões automáticas `KidsServiceSchedule` em `kids-checkin`).
- **Frontend:** nova pasta lazy-loaded `apps/web/src/features/kids-scheduling/` servida na rota `/kids/schedules`.
- **Contratos compartilhados:** `packages/shared/src/kids-scheduling.ts` + `packages/shared/src/kids-scheduling.spec.ts`.
- **Zero novas dependências de runtime:** exportação PNG usa exclusivamente HTML5 Canvas 2D carregado via `React.lazy`, seguindo o padrão de `BL-011` e os budgets de [`PERF.md`](../PERF.md).

---

## Data Model & Database Security (`apps/api/prisma`)

### Novos Enums

```prisma
enum KidsAnnualScheduleStatus {
  DRAFT
  PUBLISHED

  @@map("kids_annual_schedule_status")
}

enum KidsRotationOccurrenceStatus {
  SCHEDULED
  NO_KIDS

  @@map("kids_rotation_occurrence_status")
}

enum KidsLessonMaterialStatus {
  PENDING
  DELIVERED

  @@map("kids_lesson_material_status")
}
```

### Novos Modelos

#### 1. `KidsAnnualSchedule` (`kids_annual_schedules`)

```prisma
model KidsAnnualSchedule {
  id              String                   @id @default(uuid()) @db.Uuid
  churchId        String                   @map("church_id") @db.Uuid
  year            Int                      @db.SmallInt
  title           String                   @db.VarChar(120)
  status          KidsAnnualScheduleStatus @default(DRAFT)
  notes           String?                  @db.Text
  publishedAt     DateTime?                @map("published_at") @db.Timestamptz(6)
  createdByUserId String?                  @map("created_by_user_id") @db.Uuid
  createdAt       DateTime                 @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt       DateTime                 @updatedAt @map("updated_at") @db.Timestamptz(6)

  church        Church                   @relation(fields: [churchId], references: [id], onDelete: Restrict)
  createdByUser User?                    @relation("KidsAnnualScheduleCreatedByUser", fields: [createdByUserId], references: [id], onDelete: SetNull)
  teams         KidsRotationTeam[]
  teamMembers   KidsRotationTeamMember[]
  occurrences   KidsScheduleOccurrence[]

  @@unique([churchId, year])
  @@index([churchId, status, year])
  @@index([createdByUserId])
  @@map("kids_annual_schedules")
}
```

#### 2. `KidsRotationTeam` (`kids_rotation_teams`)

```prisma
model KidsRotationTeam {
  id               String   @id @default(uuid()) @db.Uuid
  churchId         String   @map("church_id") @db.Uuid
  annualScheduleId String   @map("annual_schedule_id") @db.Uuid
  name             String   @db.VarChar(60)
  colorHex         String   @map("color_hex") @db.VarChar(7)
  rotationOrder    Int      @db.SmallInt @map("rotation_order")
  isActive         Boolean  @default(true) @map("is_active")
  createdAt        DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt        DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church         Church                   @relation(fields: [churchId], references: [id], onDelete: Restrict)
  annualSchedule KidsAnnualSchedule       @relation(fields: [annualScheduleId], references: [id], onDelete: Cascade)
  members        KidsRotationTeamMember[]
  occurrences    KidsScheduleOccurrence[]

  @@unique([annualScheduleId, name])
  @@index([churchId, annualScheduleId, rotationOrder])
  @@index([annualScheduleId])
  @@map("kids_rotation_teams")
}
```

#### 3. `KidsRotationTeamMember` (`kids_rotation_team_members`)

```prisma
model KidsRotationTeamMember {
  id               String   @id @default(uuid()) @db.Uuid
  churchId         String   @map("church_id") @db.Uuid
  annualScheduleId String   @map("annual_schedule_id") @db.Uuid
  teamId           String   @map("team_id") @db.Uuid
  roomId           String   @map("room_id") @db.Uuid
  kidsTeamMemberId String   @map("kids_team_member_id") @db.Uuid
  displayOrder     Int      @default(0) @db.SmallInt @map("display_order")
  notes            String?  @db.VarChar(200)
  createdAt        DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt        DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church         Church             @relation(fields: [churchId], references: [id], onDelete: Restrict)
  annualSchedule KidsAnnualSchedule @relation(fields: [annualScheduleId], references: [id], onDelete: Cascade)
  team           KidsRotationTeam   @relation(fields: [teamId], references: [id], onDelete: Cascade)
  room           KidsRoom           @relation(fields: [roomId], references: [id], onDelete: Restrict)
  kidsTeamMember KidsTeamMember     @relation(fields: [kidsTeamMemberId], references: [id], onDelete: Restrict)

  @@unique([teamId, roomId, kidsTeamMemberId])
  @@index([churchId, annualScheduleId])
  @@index([teamId, roomId, displayOrder])
  @@index([roomId])
  @@index([kidsTeamMemberId])
  @@map("kids_rotation_team_members")
}
```

#### 4. `KidsScheduleOccurrence` (`kids_schedule_occurrences`)

```prisma
model KidsScheduleOccurrence {
  id               String                       @id @default(uuid()) @db.Uuid
  churchId         String                       @map("church_id") @db.Uuid
  annualScheduleId String                       @map("annual_schedule_id") @db.Uuid
  serviceDate      DateTime                     @map("service_date") @db.Date
  startTime        String?                      @map("start_time") @db.VarChar(5)
  title            String                       @db.VarChar(100)
  teamId           String?                      @map("team_id") @db.Uuid
  status           KidsRotationOccurrenceStatus @default(SCHEDULED)
  isExtraService   Boolean                      @default(false) @map("is_extra_service")
  isTeamOverride   Boolean                      @default(false) @map("is_team_override")
  notes            String?                      @db.VarChar(300)
  createdAt        DateTime                     @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt        DateTime                     @updatedAt @map("updated_at") @db.Timestamptz(6)

  church         Church                   @relation(fields: [churchId], references: [id], onDelete: Restrict)
  annualSchedule KidsAnnualSchedule       @relation(fields: [annualScheduleId], references: [id], onDelete: Cascade)
  team           KidsRotationTeam?        @relation(fields: [teamId], references: [id], onDelete: SetNull)
  lessons        KidsScheduleRoomLesson[]

  @@index([churchId, serviceDate])
  @@index([annualScheduleId, serviceDate])
  @@index([teamId])
  @@map("kids_schedule_occurrences")
}
```

#### 5. `KidsScheduleRoomLesson` (`kids_schedule_room_lessons`)

```prisma
model KidsScheduleRoomLesson {
  id                  String                   @id @default(uuid()) @db.Uuid
  churchId            String                   @map("church_id") @db.Uuid
  occurrenceId        String                   @map("occurrence_id") @db.Uuid
  roomId              String                   @map("room_id") @db.Uuid
  lessonTitle         String?                  @map("lesson_title") @db.VarChar(160)
  materialStatus      KidsLessonMaterialStatus @default(PENDING) @map("material_status")
  materialDeliveredAt DateTime?                @map("material_delivered_at") @db.Timestamptz(6)
  materialNotes       String?                  @map("material_notes") @db.VarChar(400)
  materialUrl         String?                  @map("material_url") @db.Text
  updatedByUserId     String?                  @map("updated_by_user_id") @db.Uuid
  createdAt           DateTime                 @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime                 @updatedAt @map("updated_at") @db.Timestamptz(6)

  church        Church                 @relation(fields: [churchId], references: [id], onDelete: Restrict)
  occurrence    KidsScheduleOccurrence @relation(fields: [occurrenceId], references: [id], onDelete: Cascade)
  room          KidsRoom               @relation(fields: [roomId], references: [id], onDelete: Restrict)
  updatedByUser User?                  @relation("KidsScheduleRoomLessonUpdatedByUser", fields: [updatedByUserId], references: [id], onDelete: SetNull)

  @@unique([occurrenceId, roomId])
  @@index([churchId, roomId])
  @@index([occurrenceId])
  @@index([roomId])
  @@index([updatedByUserId])
  @@map("kids_schedule_room_lessons")
}
```

### Relações inversas adicionadas

- `Church`: `kidsAnnualSchedules`, `kidsRotationTeams`, `kidsRotationTeamMembers`, `kidsScheduleOccurrences`, `kidsScheduleRoomLessons`
- `User`: `createdKidsAnnualSchedules`, `updatedKidsScheduleRoomLessons`
- `KidsRoom`: `rotationTeamMembers`, `scheduleRoomLessons`
- `KidsTeamMember`: `rotationTeamMembers`

### Segurança & Constraints SQL (Migration aditiva)

1. **`ENABLE ROW LEVEL SECURITY`** nas 5 novas tabelas (sem políticas permissivas para `anon` ou `authenticated`).
2. **Índice único por expressão** em `kids_schedule_occurrences` (impede duplicidade mesmo quando `start_time` é `NULL`):
   ```sql
   CREATE UNIQUE INDEX "kids_schedule_occurrences_schedule_date_time_uidx"
     ON "public"."kids_schedule_occurrences" ("annual_schedule_id", "service_date", COALESCE("start_time", ''));
   ```
3. **`CHECK` constraints imutáveis** (sem `NOW()` ou `CURRENT_DATE`):
   - `kids_annual_schedules`:
     - `CHECK ("year" BETWEEN 2020 AND 2100)`
   - `kids_rotation_teams`:
     - `CHECK ("color_hex" ~ '^#[0-9A-Fa-f]{6}$')`
     - `CHECK ("rotation_order" BETWEEN 0 AND 99)`
   - `kids_rotation_team_members`:
     - `CHECK ("display_order" BETWEEN 0 AND 999)`
   - `kids_schedule_occurrences`:
     - `CHECK ("start_time" IS NULL OR "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`
     - `CHECK (("status" = 'NO_KIDS' AND "team_id" IS NULL) OR ("status" = 'SCHEDULED' AND "team_id" IS NOT NULL))`
4. **Índices explícitos em todas as chaves estrangeiras** já declarados acima.

---

## Domain Rules & Pure Engine (`packages/shared/src/kids-scheduling.ts`)

### Presets e paleta de cores

- Presets iniciais sugeridos:
  1. `Equipe Azul` — `#0E86A8` (`rotationOrder: 0`)
  2. `Equipe Vermelha` — `#E11D48` (`rotationOrder: 1`)
  3. `Equipe Amarela` — `#EAB308` (`rotationOrder: 2`)
- Paleta curada de 8 cores de bom contraste para seleção rápida na UI (permitindo também hex customizado `#RRGGBB`).

### Motor determinístico de geração do rodízio

- Ordenação canônica das datas geradas e existentes: `(serviceDate ASC, COALESCE(startTime, '00:00') ASC)`.
- Equipes elegíveis: equipes com `isActive = true`, ordenadas por `(rotationOrder ASC, name ASC)`.
- A partir de `startingTeamId`, atribui equipes de forma cíclica `(startIndex + i) % activeTeams.length`.
- Modos de geração (`POST /years/:id/occurrences/generate`):
  - `FILL_MISSING`: cria apenas datas/horários ainda não existentes no intervalo informado, continuando a fila a partir de `startingTeamId`.
  - `REPLACE_RANGE`: substitui as ocorrências não-extras no intervalo informado (`isExtraService = false`), **preservando automaticamente as lições (`kids_schedule_room_lessons`)** cujo par `(serviceDate, startTime)` coincida com uma ocorrência recriada.

### Regra de `"Sem infantil"` (`NO_KIDS`)

- Ao atualizar uma ocorrência para `status = 'NO_KIDS'`, `teamId` é obrigatoriamente limpo para `null`.
- O payload aceita `shiftSubsequentTeams?: boolean` (padrão `false`):
  - `false` (**Pular a vez**): apenas aquela ocorrência fica `NO_KIDS`; todas as demais mantêm sua equipe.
  - `true` (**Deslocar fila**): pega todas as ocorrências posteriores do ciclo com `status = 'SCHEDULED'`, `isExtraService = false` e `isTeamOverride = false` (ordenadas cronologicamente) e avança a fila em 1 posição cíclica para que nenhuma equipe perca ou repita indevidamente a vez.

### Elegibilidade de voluntários

- Apenas registros de `KidsTeamMember` pertencentes à mesma `churchId`, com `isActive = true` e `role IN ('LEADER', 'VOLUNTEER')`, podem ser adicionados em `kids_rotation_team_members`.
- Tentativas de vincular membros com papel `MEDIA` ou inativos retornam erro de validação (`400`/`422`).
- Uma mesma pessoa **pode** aparecer em mais de uma equipe ou sala no mesmo ciclo anual (exceção permitida), mas não duplicada na mesma combinação `(teamId, roomId, kidsTeamMemberId)`.
- Se um voluntário já escalado for desativado posteriormente no módulo `kids-checkin`, seu vínculo permanece visível no DTO com `isTeamMemberActive: false` para aviso à líder.

### Programação de lições e material

- `lessonTitle`: string opcional/nullable (`max 160`).
- `materialStatus`: `'PENDING' | 'DELIVERED'` (padrão `'PENDING'`).
- `materialDeliveredAt`: preenchido automaticamente com `now()` na transição para `'DELIVERED'`; limpo (`null`) ao voltar para `'PENDING'`.
- `materialNotes`: string opcional/nullable (`max 400`).
- `materialUrl`: string opcional/nullable (`max 500`), aceitando exclusivamente URLs `http://` ou `https://`.

### Formatadores puros para WhatsApp

- `formatKidsNextServiceWhatsApp(input)` — data, título, equipe (cor), integrantes agrupados por sala e lição/status de material.
- `formatKidsMonthWhatsApp(input)` — resumo das datas do mês selecionado com equipe e aviso de "Sem infantil".
- `formatKidsRoomLessonsWhatsApp(input)` — programação da sala por período (equipe + datas + lições/pendência de material).

---

## REST API Contracts (`/api/v1/kids-scheduling/*`)

### Matriz de Permissões (RBAC)

| Perfil                                 | `GET /me/upcoming`, `GET /by-date`, `GET /years` (apenas `PUBLISHED`) | `GET /years` (incluindo `DRAFT`) | Criar/editar/publicar ciclos, equipes, ocorrências e lições |
| -------------------------------------- | --------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------- |
| `ADMIN`                                | Permitido                                                             | Permitido                        | Permitido                                                   |
| `Kids LEADER`                          | Permitido                                                             | Permitido                        | Permitido                                                   |
| `Kids VOLUNTEER`                       | Permitido                                                             | Bloqueado (`403` / filtrado)     | Bloqueado (`403`)                                           |
| `Kids MEDIA`                           | Bloqueado (`403`)                                                     | Bloqueado (`403`)                | Bloqueado (`403`)                                           |
| `MEMBER` / Pai fora da equipe Infantil | Bloqueado (`403`)                                                     | Bloqueado (`403`)                | Bloqueado (`403`)                                           |

### Endpoints (rotas estáticas registradas antes de `:id`)

| Método   | Rota                                                                   | Acesso           | Status | Descrição                                                                             |
| -------- | ---------------------------------------------------------------------- | ---------------- | ------ | ------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/kids-scheduling/me/upcoming`                                  | `canOperateKids` | `200`  | Retorna próximas escalas publicadas do voluntário (com equipe, sala, lição e pares).  |
| `GET`    | `/api/v1/kids-scheduling/by-date`                                      | `canOperateKids` | `200`  | Consulta escala e lições por data (`?date=YYYY-MM-DD&includeDraft=boolean`).          |
| `GET`    | `/api/v1/kids-scheduling/years`                                        | `canOperateKids` | `200`  | Lista ciclos anuais (filtra `DRAFT` para não-gerentes; `?includeLatestDetail=true`).  |
| `POST`   | `/api/v1/kids-scheduling/years`                                        | `canManageKids`  | `201`  | Cria ciclo anual (`DRAFT`), com opção de `applyPresetTeams` ou `cloneFromYearId`.     |
| `GET`    | `/api/v1/kids-scheduling/years/:id`                                    | `canOperateKids` | `200`  | Detalhe completo do ano (equipes, membros, ocorrências, lições e colegas por sala).   |
| `PATCH`  | `/api/v1/kids-scheduling/years/:id`                                    | `canManageKids`  | `200`  | Atualiza `title` e `notes` do ciclo anual.                                            |
| `POST`   | `/api/v1/kids-scheduling/years/:id/publish`                            | `canManageKids`  | `200`  | Publica o ciclo (`PUBLISHED`, exige ao menos 1 equipe ativa).                         |
| `POST`   | `/api/v1/kids-scheduling/years/:id/unpublish`                          | `canManageKids`  | `200`  | Retorna o ciclo para `DRAFT`.                                                         |
| `DELETE` | `/api/v1/kids-scheduling/years/:id`                                    | `canManageKids`  | `204`  | Exclui ciclo anual (permitido apenas em `DRAFT`; `409` se `PUBLISHED`).               |
| `POST`   | `/api/v1/kids-scheduling/years/:id/teams`                              | `canManageKids`  | `201`  | Cria nova equipe de rodízio no ciclo.                                                 |
| `PATCH`  | `/api/v1/kids-scheduling/years/:id/teams/:teamId`                      | `canManageKids`  | `200`  | Edita nome, cor, ordem ou ativa/pausa equipe.                                         |
| `DELETE` | `/api/v1/kids-scheduling/years/:id/teams/:teamId`                      | `canManageKids`  | `204`  | Remove equipe (`409` se houver ocorrências `SCHEDULED` vinculadas).                   |
| `PUT`    | `/api/v1/kids-scheduling/years/:id/teams/:teamId/members`              | `canManageKids`  | `200`  | Substitui atomicamente os vínculos `(roomId, kidsTeamMemberId)` da equipe.            |
| `POST`   | `/api/v1/kids-scheduling/years/:id/occurrences/generate`               | `canManageKids`  | `200`  | Gera ocorrências por regra de rodízio (`FILL_MISSING` / `REPLACE_RANGE`).             |
| `POST`   | `/api/v1/kids-scheduling/years/:id/occurrences`                        | `canManageKids`  | `201`  | Cria ocorrência manual / culto extra.                                                 |
| `PATCH`  | `/api/v1/kids-scheduling/years/:id/occurrences/:occId`                 | `canManageKids`  | `200`  | Atualiza título, equipe (`isTeamOverride`), notas ou `NO_KIDS` (+ opção de deslocar). |
| `DELETE` | `/api/v1/kids-scheduling/years/:id/occurrences/:occId`                 | `canManageKids`  | `204`  | Remove ocorrência manual/extra (ou qualquer ocorrência do ciclo).                     |
| `PUT`    | `/api/v1/kids-scheduling/years/:id/occurrences/:occId/lessons/:roomId` | `canManageKids`  | `200`  | Upsert da lição e status de material de uma sala na ocorrência.                       |
| `PUT`    | `/api/v1/kids-scheduling/years/:id/lessons/batch`                      | `canManageKids`  | `200`  | Upsert atômico de múltiplas lições (edição rápida na matriz por sala).                |

> Nota: `includeDraft=true` em `GET /by-date` é ignorado para usuários sem `canManageKids`.

---

## Frontend UX, PNG Export & Integrations (`apps/web`)

### Navegação e Rotas

- **`apps/web/src/App.tsx`:** registra `/kids/schedules` (lazy-loaded) sob `<ProtectedRoute>`.
- **`apps/web/src/components/layout/app-shell.tsx`:** adiciona item **`Escalas`** (`/kids/schedules`, ícone `Calendar`) no grupo **Infantil** quando `canOperateKids === true` (oculto para `MEDIA` e pais fora da equipe).
- **`apps/web/src/features/kids/kids-subnav.tsx`:** exibe **`Escalas`** junto de **`Check-in e salas`** e **`Central de Avisos`** no mobile quando `canOperateKids === true`.

### Página `/kids/schedules` (`apps/web/src/features/kids-scheduling/`)

- **Cabeçalho:** seletor de ano (`2026`, `2027`, ...), badge de status (`Rascunho` / `Publicada`), ações da líder (**Novo ano**, **Publicar/Despublicar**, **Exportar PNG**, **Copiar WhatsApp**).
- **Card em destaque (voluntários):** **"Sua próxima escala"** com cor da equipe, data, sala, lição, status do material e atalho **"Ver colegas da sala"**.
- **3 abas (`SegmentedTabs`):**
  1. **Calendário Anual:** grade responsiva de 12 meses com marcação colorida por equipe, legenda de equipes/salas no rodapé, botões para **Gerar rodízio**, **Adicionar data extra** e clique em qualquer data para editar equipe, marcar **Sem infantil** (pular/deslocar) ou abrir lições.
  2. **Lições por Sala:** seletor de sala + filtro de período (trimestre/intervalo), exibindo matriz **Equipes × Datas** com título da lição, badge `Entregue` / `Pendente`, edição rápida individual ou em lote e botão **Exportar tabela PNG** / **Copiar sala p/ WhatsApp**.
  3. **Equipes:** cards por equipe (cor, ordem, status) com integrantes agrupados por sala, aviso discreto para membros desativados no Infantil e lista rápida dos colegas de outras equipes na mesma sala. No modo gerente, abre editor para adicionar/remover voluntários e editar cor/nome/ordem.
- **Exportação PNG (`KidsScheduleImageModal`, lazy-loaded via `React.lazy`):**
  - Modo **Calendário Anual**: pôster 12 meses em alta resolução (2×) com identidade da igreja, datas coloridas por equipe e legenda completa no rodapé.
  - Modo **Tabela de Lições por Sala**: matriz limpa por sala e período selecionado com destaque visual para material `Pendente` vs `Entregue`.
  - Temas **Claro** e **Escuro**, com botões **Baixar PNG**, **Copiar imagem** e **Compartilhar** (Web Share API quando suportado).

### Integração na Tela Inicial (`apps/web/src/features/home/home-page.tsx`)

- Na perspectiva **Minha agenda**, renderiza card **"Próxima escala — Infantil"** exibindo cor/nome da equipe, data, sala, lição (ou aviso de lição pendente) e link para `/kids/schedules`.
- A query `GET /api/v1/kids-scheduling/me/upcoming` é **estritamente condicionada a `canOperateKids === true`** (zero requisições extras para membros/pais/mídia).

### Integração no Check-in (`/kids`)

- Quando há uma sessão `OPEN` em `/kids`, o frontend consulta `GET /api/v1/kids-scheduling/by-date?date=<sessionDate>` (somente se `canOperateKids === true`).
- Se houver ocorrência `SCHEDULED` para a data, exibe um **badge discreto da equipe escalada do dia** no cabeçalho da sessão e um **resumo compacto da lição** por sala (sem poluir o fluxo rápido de check-in/check-out).

---

## Test & Verification Strategy

1. **Testes unitários compartilhados (`packages/shared/src/kids-scheduling.spec.ts`):**
   - Validação dos schemas Zod (cores hex, URLs `http`/`https`, `year`, `startTime`).
   - Motor de geração do rodízio (ciclo contínuo, `FILL_MISSING`, `REPLACE_RANGE` preservando lições).
   - Lógica de `NO_KIDS` (`skip` vs `shift`).
   - Formatadores WhatsApp (próximo culto, mês, sala).
2. **Testes unitários e E2E da API (`apps/api`):**
   - `kids-scheduling.service.spec.ts` e `kids-scheduling.controller.spec.ts` (cobertura ≥ 80%).
   - `apps/api/test/kids-scheduling.e2e-spec.ts`: matriz RBAC completa (`ADMIN`, `LEADER`, `VOLUNTEER`, `MEDIA`, `MEMBER`/Pai), bloqueio de `DRAFT` para voluntários, bloqueio de `MEDIA` em equipe, isolamento multi-igreja, clonagem anual, geração preservando lições, `NO_KIDS` (pular vs deslocar), upsert individual e em lote de lições, `/me/upcoming` e `/by-date`.
3. **Testes frontend (`apps/web`, Vitest + RTL):**
   - `kids-scheduling-page.spec.tsx` (3 abas, edição líder vs leitura voluntário, modal `NO_KIDS`, matriz de lições).
   - `kids-schedule-image-exporter.spec.ts` (layout/dados dos geradores Canvas 2D anual e por sala).
   - Atualizações em `app-shell.spec.tsx`, `home-page.spec.tsx` e `kids-page.spec.tsx`.
4. **Gates de qualidade:**
   - `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check`, `pnpm perf:budget`.
