# Spec: Worship Repertoire, Song Catalog & Minister Key Memory (`worship-repertoire`) — V1

- **Module id:** `worship-repertoire`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md)), `worship-team` ([SPEC-worship-team.md](./SPEC-worship-team.md)), `worship-scheduling` ([SPEC-worship-scheduling.md](./SPEC-worship-scheduling.md))
- **Status:** approved (2026-12-17)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Modelar e entregar o ciclo completo de **catálogo de canções, montagem colaborativa do repertório por culto, memória automática de tom por ministro, alerta de repetição recente e cópia formatada para WhatsApp** no **Comuniva V1**: fechando a jornada semanal do Ministério de Louvor após a publicação da escala mensal.

O módulo consome exclusivamente as fachadas públicas de `WorshipTeamModule` (`WorshipTeamService.resolveActorAccess`) e `WorshipSchedulingModule` (`WorshipSchedulingService.findServiceForRepertoire`, `listServicesForRepertoire` e `isMemberAssignedAsMinister`) — sem acessar diretamente tabelas internas de outros módulos para regras de negócio — mantendo isolamento estrito por `church_id` e RLS obrigatório em todas as tabelas `public`.

### Histórias de Usuário & Critérios de Aceitação

1. **Catálogo de canções da igreja e tags temáticas:**
   - Como gerente do louvor (`ChurchRole.ADMIN`/`LEADER` global ou `WorshipTeamRole.LEADER` ativo) ou ministro ativo (`WorshipTeamRole.MINISTER`), quero cadastrar e editar canções do repertório da igreja contendo:
     - **Título** (`title`, obrigatório, até 140 caracteres);
     - **Artista / Ministério** (`artist`, opcional, até 120 caracteres);
     - **Primeira frase da música** (`openingLine`, opcional, até 240 caracteres — pesquisável e exibida no catálogo e no seletor de músicas para identificação rápida antes mesmo do título ser lembrado);
     - **Tom padrão** (`defaultKey`, opcional, validado no catálogo padrão de tons musicais);
     - **Tons frequentes** (`frequentKeys`, lista editável de tons musicais usados pela equipe);
     - **Link externo da cifra** (`chordChartUrl`, URL `http`/`https` opcional, ex.: Google Docs, Cifra Club);
     - **Link externo de referência** (`referenceUrl`, URL `http`/`https` opcional, ex.: YouTube, Spotify);
     - **Letra completa** (`lyrics`, texto longo opcional para consulta rápida da equipe e projeção manual);
     - **Observações da canção** (`notes`, texto opcional);
     - **Tags temáticas** (`tags`, ex.: _Celebração_, _Adoração / Lenta_, _Santa Ceia_, _Morte de Cristo_, _Abertura_, _Ministração_), com carga idempotente de **6 tags padrão sugeridas** e criação livre de novas tags por líderes e ministros ativos.
   - **Permissões no catálogo:**
     - Líderes (`canManageWorshipTeam`) têm gestão completa do catálogo (criar, editar, arquivar/desativar, reativar músicas; carregar presets, criar, renomear e excluir tags).
     - Ministros ativos (`WorshipTeamRole.MINISTER`) podem **criar e editar** canções ativas e **criar novas tags**, mas **não** podem arquivar/desativar/reativar canções nem renomear/excluir/carregar presets de tags (`403 FORBIDDEN`).
     - Demais membros ativos do louvor (`WorshipTeamRole.MEMBER`) podem consultar canções ativas, letras, tons, tags e links de referência/cifra.
   - Canções usam exclusão lógica (`isActive = false`) para nunca quebrar históricos de repertórios de cultos anteriores.

2. **Repertório por culto montado ao longo do mês & visibilidade (`COLLECTING` vs. `PUBLISHED`):**
   - Integrado aos cultos criados em `worship-scheduling`:
     - Enquanto a escala do mês está `COLLECTING`, apenas gerentes (`canManageWorshipTeam`) visualizam e podem pré-montar repertórios daquele mês — evitando vazar atribuições ainda em rascunho para a equipe.
     - Quando a escala do mês está `PUBLISHED`, o repertório montado ao longo do mês fica visível em tempo real para toda a equipe ativa do louvor (sem status separado de rascunho/publicado por repertório na V1).
   - **Quem monta/edita o repertório de um culto:**
     - Gerente do louvor (`canManageWorshipTeam`) pode editar o repertório de qualquer culto da igreja.
     - Ministro ativo (`WorshipTeamRole.MINISTER`) pode adicionar, editar, reordenar (subir/descer) e remover canções **nos cultos em que estiver escalado como `MINISTER`** (verificado via `WorshipSchedulingService.isMemberAssignedAsMinister`), recebendo `403 FORBIDDEN` ao tentar alterar repertório de outro ministro.
   - Cada item do repertório do culto armazena: ordem sequencial (`position` `1..N`), canção (`songId`), tom escolhido (`musicalKey`, opcional), ministro responsável pela condução da música (`ministerTeamMemberId`, preenchido automaticamente quando o culto possui exatamente 1 ministro escalado e selecionável quando possui 2+ ministros) e observação da execução naquele culto (`notes`, opcional, até 300 caracteres, ex.: _"Começar só voz e teclado"_).
   - A mesma canção não pode ser adicionada duas vezes no mesmo culto (`409 CONFLICT`), mantendo unicidade `(serviceId, songId)`.

3. **Memória automática do tom preferido por ministro + pré-sugestão determinística:**
   - Sempre que uma canção é adicionada ou atualizada no repertório de um culto com `musicalKey` informado e um `ministerTeamMemberId` definido, o backend atualiza automaticamente (via `upsert`) o registro `(churchId, songId, ministerTeamMemberId) → preferredKey` e `lastUsedServiceDate` em `worship_song_minister_keys`.
   - Ao selecionar uma música para um culto (na UI e em helper puro compartilhado `suggestKeyForSongAndMinister`), a sugestão automática de tom segue a prioridade determinística:
     1. **Memória do ministro** (`MINISTER_MEMORY`) — tom salvo para `(songId, ministerTeamMemberId)`;
     2. **Tom padrão da música** (`SONG_DEFAULT`) — `song.defaultKey`;
     3. **Primeiro tom frequente** (`FREQUENT_KEY`) — `song.frequentKeys[0]`;
     4. **Sem sugestão automática** (`NONE`) — ministro escolhe livremente no catálogo de tons válidos.
   - `frequentKeys` continua editável manualmente no cadastro da canção, e a interface destaca ao lado os tons já memorizados pelos ministros da equipe.

4. **Alerta de repetição recente (não-bloqueante, janela padrão de 30 dias):**
   - Ao consultar ou montar o repertório de um culto (`serviceDate`), o sistema calcula de forma pura e determinística (`evaluateRecentSongRepetitions`) todas as ocorrências da mesma canção em outros cultos da igreja dentro da janela fixa de **30 dias** (`RECENT_REPETITION_WINDOW_DAYS = 30`, ou seja, `|otherServiceDate - targetServiceDate| <= 30` dias, excluindo o próprio culto):
     - `SAME_DAY` (outro culto na mesma data);
     - `PAST` (_"Tocada há 14 dias — Culto Domingo (03/05)"_);
     - `UPCOMING` (_"Prevista em 7 dias — Culto Domingo (24/05)"_).
   - O alerta é **100% não-bloqueante** — aparece no seletor de músicas ao adicionar/trocar canções e nos cards dos itens já adicionados ao culto, apoiando a decisão pastoral do ministro/líder sem impedir repetições intencionais.

5. **Cópia formatada para WhatsApp em 1 clique:**
   - Em cada culto, botão **Copiar repertório p/ WhatsApp** gera texto pronto em `pt-BR` via helper puro `formatRepertoireForWhatsApp` em `@comuniva/shared`:
     - Cabeçalho `*Repertório — <Título> (<Dia>, DD/MM às HH:mm)*`;
     - Linha `Ministro(s): <nomes>` (quando houver ministro escalado) e `_Obs. do culto: <notes>_` (quando preenchida);
     - Lista numerada `1. *<Título>* — <Artista> (Tom: <Tom>)` (omitindo artista/tom quando nulos);
     - Sublinhas opcionais `Cifra: <url>`, `Referência: <url>` e `Obs.: <notes do item>` (sem colar a letra inteira no texto do WhatsApp).

---

## Tech Stack

Herda integralmente a stack de [SPEC-identity.md](./SPEC-identity.md), [SPEC-people.md](./SPEC-people.md), [SPEC-worship-team.md](./SPEC-worship-team.md) e [SPEC-worship-scheduling.md](./SPEC-worship-scheduling.md), sem novas dependências de runtime:

- **Backend (`apps/api`):** NestJS 11, Prisma ORM (`@prisma/client`), PostgreSQL (Supabase), `zod`, `@nestjs/swagger`
- **Frontend (`apps/web`):** React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, React Router v7, TanStack Query v5, `lucide-react`
- **Contratos Compartilhados (`packages/shared`):** Schemas Zod, DTOs, `APIError`, catálogo de tons musicais, helpers puros de sugestão de tom/normalização de slug e formatador WhatsApp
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

Adições e atualizações previstas para o módulo `worship-repertoire`:

```text
comuniva/
├── packages/
│   └── shared/
│       └── src/
│           ├── index.ts                                  # Reexporta ./worship-repertoire
│           ├── worship-repertoire.ts                     # Catálogo de tons, enums, schemas Zod, DTOs, suggestKeyForSongAndMinister, formatRepertoireForWhatsApp
│           └── worship-repertoire.spec.ts                # Testes unitários dos schemas Zod, sugestão de tom e formatador WhatsApp
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma                             # 5 modelos de worship-repertoire + relações inversas
│   │   │   └── migrations/
│   │   │       └── <ts>_add_worship_repertoire_module/
│   │   │           └── migration.sql                     # Tabelas, CHECKs, índices, FKs e RLS nas 5 tabelas
│   │   ├── src/
│   │   │   ├── app.module.ts                             # Registra WorshipRepertoireModule
│   │   │   └── modules/
│   │   │       └── worship-repertoire/
│   │   │           ├── worship-repertoire.module.ts      # Importa WorshipTeamModule e WorshipSchedulingModule
│   │   │           ├── worship-repertoire.controller.ts  # Rotas /api/v1/worship-repertoire/*
│   │   │           ├── worship-repertoire.controller.spec.ts
│   │   │           ├── worship-repertoire.service.ts     # Catálogo de canções, tags, repertório por culto e memória de tom
│   │   │           ├── worship-repertoire.service.spec.ts
│   │   │           ├── worship-repertoire.helpers.ts     # Lógica pura: janela de repetição 30 dias, normalização de tags/tons
│   │   │           ├── worship-repertoire.helpers.spec.ts
│   │   │           └── worship-repertoire.presets.ts     # 6 tags temáticas padrão idempotentes
│   │   └── test/
│   │       └── worship-repertoire.e2e-spec.ts            # E2E Supertest (RBAC líder/ministro/membro, memória de tom, repetição 30d, isolamento)
│   └── web/
│       └── src/
│           ├── App.tsx                                   # Rota /worship/repertoire sob ProtectedRoute
│           ├── components/
│           │   └── layout/
│           │       └── app-shell.tsx                     # Link "Repertório" (/worship/repertoire) na navegação
│           ├── lib/
│           │   └── api-client.ts                         # Suporte a PUT sem body / endpoints worship-repertoire (se necessário)
│           └── features/
│               ├── home/
│               │   └── home-page.tsx                     # Card de atalho "Repertório de Louvor"
│               └── worship-repertoire/
│                   ├── worship-repertoire-api.ts         # Chamadas tipadas via ApiClient + schemas @comuniva/shared
│                   ├── worship-repertoire-hooks.ts       # Hooks TanStack Query + invalidações
│                   ├── worship-repertoire-helpers.ts     # Labels pt-BR (origens de sugestão de tom, alertas de repetição, datas)
│                   ├── worship-repertoire-page.tsx       # Tela principal (/worship/repertoire): abas "Repertório dos Cultos" e "Catálogo de Músicas"
│                   ├── song-editor-sheet.tsx             # Modal/Sheet criar/editar canção (título, artista, primeira frase, tons, links, letra, tags)
│                   ├── song-lyrics-sheet.tsx             # Modal/Sheet de leitura limpa da letra + links + tons memorizados
│                   ├── tags-manager-sheet.tsx            # Modal/Sheet de tags temáticas (presets, criar, renomear, excluir)
│                   ├── repertoire-item-sheet.tsx         # Modal/Sheet adicionar/editar música no culto com busca (título/artista/1ª frase), sugestão de tom e alerta 30d
│                   └── worship-repertoire-page.spec.tsx  # Testes RTL completos (fora do louvor, membro, ministro escalado e líder)
└── spec/
    └── SPEC-worship-repertoire.md
```

---

## Data Model & Database Security

### Modelos Prisma (`worship-repertoire`)

Adições em `apps/api/prisma/schema.prisma`:

```prisma
model WorshipSongTag {
  id        String   @id @default(uuid()) @db.Uuid
  churchId  String   @map("church_id") @db.Uuid
  name      String   @db.VarChar(60)
  slug      String   @db.VarChar(60)
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church      Church                     @relation(fields: [churchId], references: [id], onDelete: Restrict)
  assignments WorshipSongTagAssignment[]

  @@unique([churchId, slug])
  @@index([churchId, name])
  @@map("worship_song_tags")
}

model WorshipSong {
  id            String   @id @default(uuid()) @db.Uuid
  churchId      String   @map("church_id") @db.Uuid
  title         String   @db.VarChar(140)
  artist        String?  @db.VarChar(120)
  openingLine   String?  @map("opening_line") @db.VarChar(240)
  defaultKey    String?  @map("default_key") @db.VarChar(6)
  frequentKeys  String[] @default([]) @map("frequent_keys")
  chordChartUrl String?  @map("chord_chart_url") @db.Text
  referenceUrl  String?  @map("reference_url") @db.Text
  lyrics        String?  @db.Text
  notes         String?  @db.Text
  isActive      Boolean  @default(true) @map("is_active")
  createdByUserId String? @map("created_by_user_id") @db.Uuid
  createdAt     DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt     DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church          Church                       @relation(fields: [churchId], references: [id], onDelete: Restrict)
  createdByUser   User?                        @relation("SongCreatedByUser", fields: [createdByUserId], references: [id], onDelete: SetNull)
  tagAssignments  WorshipSongTagAssignment[]
  ministerKeys    WorshipSongMinisterKey[]
  repertoireItems WorshipServiceRepertoireItem[]

  @@index([churchId, isActive, title])
  @@index([createdByUserId])
  @@map("worship_songs")
}

model WorshipSongTagAssignment {
  id        String   @id @default(uuid()) @db.Uuid
  churchId  String   @map("church_id") @db.Uuid
  songId    String   @map("song_id") @db.Uuid
  tagId     String   @map("tag_id") @db.Uuid
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  church Church         @relation(fields: [churchId], references: [id], onDelete: Restrict)
  song   WorshipSong    @relation(fields: [songId], references: [id], onDelete: Cascade)
  tag    WorshipSongTag @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@unique([songId, tagId])
  @@index([churchId, tagId])
  @@index([songId])
  @@map("worship_song_tag_assignments")
}

model WorshipSongMinisterKey {
  id                   String   @id @default(uuid()) @db.Uuid
  churchId             String   @map("church_id") @db.Uuid
  songId               String   @map("song_id") @db.Uuid
  ministerTeamMemberId String   @map("minister_team_member_id") @db.Uuid
  preferredKey         String   @map("preferred_key") @db.VarChar(6)
  lastUsedServiceDate  DateTime @map("last_used_service_date") @db.Date
  createdAt            DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt            DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church             Church            @relation(fields: [churchId], references: [id], onDelete: Restrict)
  song               WorshipSong       @relation(fields: [songId], references: [id], onDelete: Cascade)
  ministerTeamMember WorshipTeamMember @relation(fields: [ministerTeamMemberId], references: [id], onDelete: Restrict)

  @@unique([songId, ministerTeamMemberId])
  @@index([churchId, ministerTeamMemberId])
  @@index([songId])
  @@map("worship_song_minister_keys")
}

model WorshipServiceRepertoireItem {
  id                   String   @id @default(uuid()) @db.Uuid
  churchId             String   @map("church_id") @db.Uuid
  serviceId            String   @map("service_id") @db.Uuid
  songId               String   @map("song_id") @db.Uuid
  position             Int
  musicalKey           String?  @map("musical_key") @db.VarChar(6)
  ministerTeamMemberId String?  @map("minister_team_member_id") @db.Uuid
  notes                String?  @db.VarChar(300)
  createdByUserId      String?  @map("created_by_user_id") @db.Uuid
  createdAt            DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt            DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church             Church                 @relation(fields: [churchId], references: [id], onDelete: Restrict)
  service            WorshipScheduleService @relation(fields: [serviceId], references: [id], onDelete: Cascade)
  song               WorshipSong            @relation(fields: [songId], references: [id], onDelete: Restrict)
  ministerTeamMember WorshipTeamMember?     @relation(fields: [ministerTeamMemberId], references: [id], onDelete: Restrict)
  createdByUser      User?                  @relation("RepertoireItemCreatedByUser", fields: [createdByUserId], references: [id], onDelete: SetNull)

  @@unique([serviceId, songId])
  @@index([churchId, serviceId, position])
  @@index([churchId, songId])
  @@index([ministerTeamMemberId])
  @@index([createdByUserId])
  @@map("worship_service_repertoire_items")
}
```

Relações inversas adicionadas sem alterar colunas ou tabelas existentes:

- Em `Church`: `worshipSongTags`, `worshipSongs`, `worshipSongTagAssignments`, `worshipSongMinisterKeys`, `worshipServiceRepertoireItems`
- Em `User`: `createdWorshipSongs WorshipSong[] @relation("SongCreatedByUser")`, `createdRepertoireItems WorshipServiceRepertoireItem[] @relation("RepertoireItemCreatedByUser")`
- Em `WorshipTeamMember`: `songMinisterKeys WorshipSongMinisterKey[]`, `repertoireItems WorshipServiceRepertoireItem[]`
- Em `WorshipScheduleService`: `repertoireItems WorshipServiceRepertoireItem[]`

### Regras de Banco, Invariantes e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório em todas as 5 tabelas novas:**

   ```sql
   ALTER TABLE "public"."worship_song_tags" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_songs" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_song_tag_assignments" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_song_minister_keys" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_service_repertoire_items" ENABLE ROW LEVEL SECURITY;
   ```

   sem políticas permissivas para `anon` ou `authenticated`.

2. **Constraints `CHECK` de integridade estrutural na migration SQL:**
   - `worship_songs`:
     - `CHECK ("default_key" IS NULL OR "default_key" ~ '^[A-G](#|b)?m?$')`
     - `CHECK ("chord_chart_url" IS NULL OR "chord_chart_url" ~* '^https?://')`
     - `CHECK ("reference_url" IS NULL OR "reference_url" ~* '^https?://')`
   - `worship_song_minister_keys`:
     - `CHECK ("preferred_key" ~ '^[A-G](#|b)?m?$')`
   - `worship_service_repertoire_items`:
     - `CHECK ("position" >= 1)`
     - `CHECK ("musical_key" IS NULL OR "musical_key" ~ '^[A-G](#|b)?m?$')`

3. **Integridade referencial:** `ON DELETE RESTRICT` para `church_id`, `song_id` em `worship_service_repertoire_items` (preservando histórico via `isActive = false` na canção) e `minister_team_member_id`; `ON DELETE CASCADE` apenas para `service_id` (ao excluir um culto na escala) e vínculos dependentes de `song_id` / `tag_id` em `worship_song_tag_assignments` e `worship_song_minister_keys`; `ON DELETE SET NULL` em `created_by_user_id`.

---

## API Contracts & Module Boundaries

### Regras de Autorização (`worship-repertoire`)

Toda autorização consulta `WorshipTeamService.resolveActorAccess(actor)` e, nos endpoints de culto, `WorshipSchedulingService`:

- **Gerente do louvor (`canManage`):**
  - `access.canManageWorshipTeam === true` (`ChurchRole.ADMIN`/`LEADER` global **ou** `WorshipTeamRole.LEADER` ativo na igreja).
  - Acesso total ao catálogo de músicas (incluindo arquivar/reativar `isActive`), gestão completa de tags (`seed-defaults`, criar, renomear, excluir) e edição de repertório de **qualquer culto** (mesmo quando `scheduleStatus === COLLECTING`).
- **Ministro ativo (`access.isTeamMemberActive && access.teamRole === WorshipTeamRole.MINISTER`):**
  - Pode **criar e editar** canções ativas (`isActive = true`) e **criar novas tags** no catálogo, mas recebe `403 FORBIDDEN` ao tentar alterar `isActive` de canções, executar `seed-defaults` ou renomear/excluir tags.
  - Quando a escala do culto está `PUBLISHED`, pode adicionar, editar, reordenar e remover itens do repertório **exclusivamente dos cultos em que estiver escalado como `MINISTER`** (`WorshipSchedulingService.isMemberAssignedAsMinister(churchId, serviceId, access.teamMemberId) === true`); em cultos de outros ministros ou escalas em `COLLECTING`, recebe `403 FORBIDDEN` ao tentar editar.
- **Membro ativo comum (`access.canViewWorshipTeam && !canManage && teamRole === MEMBER`):**
  - Pode consultar tags, canções ativas e repertórios de cultos cuja escala esteja `PUBLISHED`. Recebe `403 FORBIDDEN` em qualquer mutação e ao consultar cultos cuja escala esteja `COLLECTING`.
- **Usuário fora do louvor (`!access.canViewWorshipTeam`):**
  - Recebe `403 FORBIDDEN` em todas as rotas de `/api/v1/worship-repertoire/*`.

### Endpoints REST (`/api/v1/worship-repertoire`)

Todas as rotas exigem autenticação via `JwtAuthGuard` global. Rotas estáticas (`/tags/seed-defaults`, `/items/reorder`) são declaradas antes de parâmetros dinâmicos (`:id`, `:itemId`).

| Método   | Rota                                                           | Acesso                             | Status        | Descrição                                                                                                                                                                                                                                                                                                     |
| -------- | -------------------------------------------------------------- | ---------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/worship-repertoire/tags`                              | `canViewTeam`                      | `200 OK`      | Lista tags temáticas da igreja ordenadas por `name ASC` com contagem de canções ativas (`songCount`).                                                                                                                                                                                                         |
| `POST`   | `/api/v1/worship-repertoire/tags/seed-defaults`                | `canManage`                        | `200 OK`      | Carrega de forma idempotente as 6 tags padrão sugeridas e retorna `{ createdCount, data }`.                                                                                                                                                                                                                   |
| `POST`   | `/api/v1/worship-repertoire/tags`                              | `canManage` ou `MINISTER` ativo    | `201 Created` | Cria tag temática (`name`), gerando `slug` único na igreja (`409 CONFLICT` se já existir).                                                                                                                                                                                                                    |
| `PATCH`  | `/api/v1/worship-repertoire/tags/:id`                          | `canManage`                        | `200 OK`      | Renomeia tag existente recalculando `slug` (`404` se fora da igreja, `409` se colidir).                                                                                                                                                                                                                       |
| `DELETE` | `/api/v1/worship-repertoire/tags/:id`                          | `canManage`                        | `200 OK`      | Remove a tag (cascateando apenas vínculos em `worship_song_tag_assignments`) e retorna `{ deletedTagId }`.                                                                                                                                                                                                    |
| `GET`    | `/api/v1/worship-repertoire/songs`                             | `canViewTeam`                      | `200 OK`      | Lista canções da igreja com filtros `?search=` (busca case-insensitive em `title`, `artist` e `openingLine`), `?tagId=`, `?key=` e `?isActive=` (para não-gerentes, força `isActive=true`). Inclui `tags` e `ministerKeys` memorizados.                                                                       |
| `POST`   | `/api/v1/worship-repertoire/songs`                             | `canManage` ou `MINISTER` ativo    | `201 Created` | Cria canção (`title`, `artist?`, `openingLine?`, `defaultKey?`, `frequentKeys?`, `chordChartUrl?`, `referenceUrl?`, `lyrics?`, `notes?`, `tagIds?`), validando tons e pertencimento das tags à igreja.                                                                                                        |
| `GET`    | `/api/v1/worship-repertoire/songs/:id`                         | `canViewTeam`                      | `200 OK`      | Retorna detalhes completos da canção (`WorshipSongDto`), incluindo `lyrics`, `tags` e `ministerKeys` (`404` se fora da igreja ou inativa para não-gerente).                                                                                                                                                   |
| `PATCH`  | `/api/v1/worship-repertoire/songs/:id`                         | `canManage` ou `MINISTER` ativo    | `200 OK`      | Atualiza campos da canção e substitui `tagIds` quando enviado (`403` se não-gerente enviar `isActive` ou tentar editar canção inativa).                                                                                                                                                                       |
| `GET`    | `/api/v1/worship-repertoire/services`                          | `canViewTeam`                      | `200 OK`      | Lista cultos retornados por `WorshipSchedulingService.listServicesForRepertoire` (`?year=`, `?month=`), ocultando cultos em `COLLECTING` para não-gerentes, com `ministers`, `itemCount`, `canEdit`, e preview dos títulos das músicas.                                                                       |
| `GET`    | `/api/v1/worship-repertoire/services/:serviceId`               | `canViewTeam`                      | `200 OK`      | Retorna contexto completo do culto (`service`, `ministers`, `canEdit`, `items` ordenados por `position ASC`, `recentRepetitions` na janela de 30 dias para todas as canções ativas e `recentRepetitions` dos próprios itens). Retorna `403` se `scheduleStatus === COLLECTING` e `!canManage`.                |
| `POST`   | `/api/v1/worship-repertoire/services/:serviceId/items`         | `canManage` ou `MINISTER` escalado | `201 Created` | Adiciona canção ativa ao repertório do culto (`songId`, `musicalKey?`, `ministerTeamMemberId?`, `notes?`), atribuindo próxima `position`, atualizando memória `(songId, ministerTeamMemberId)` se houver tom + ministro, e retornando detalhe atualizado do culto (`409` se a canção já estiver neste culto). |
| `PATCH`  | `/api/v1/worship-repertoire/services/:serviceId/items/:itemId` | `canManage` ou `MINISTER` escalado | `200 OK`      | Atualiza `musicalKey`, `ministerTeamMemberId` e/ou `notes` do item, sincronizando memória de tom se houver tom + ministro, e retorna detalhe atualizado do culto.                                                                                                                                             |
| `PUT`    | `/api/v1/worship-repertoire/services/:serviceId/items/reorder` | `canManage` ou `MINISTER` escalado | `200 OK`      | Reordena atomicamente os itens do culto (`itemIds[]` contendo exatamente todos os itens do culto) em transação e retorna detalhe atualizado do culto.                                                                                                                                                         |
| `DELETE` | `/api/v1/worship-repertoire/services/:serviceId/items/:itemId` | `canManage` ou `MINISTER` escalado | `200 OK`      | Remove o item do culto, renumera `position` (`1..N`) em transação e retorna detalhe atualizado do culto.                                                                                                                                                                                                      |

### Contratos Compartilhados (`packages/shared/src/worship-repertoire.ts`)

- **Catálogo de Tons & Constantes:**
  - `RECENT_REPETITION_WINDOW_DAYS = 30`
  - `MUSICAL_KEYS`: 34 tons suportados (`C`, `C#`, `Db`, `D`, `D#`, `Eb`, `E`, `F`, `F#`, `Gb`, `G`, `G#`, `Ab`, `A`, `A#`, `Bb`, `B`, `Cm`, `C#m`, `Dbm`, `Dm`, `D#m`, `Ebm`, `Em`, `Fm`, `F#m`, `Gbm`, `Gm`, `G#m`, `Abm`, `Am`, `A#m`, `Bbm`, `Bm`) + `MusicalKeySchema`
  - `WorshipKeySuggestionSource`: `'MINISTER_MEMORY' | 'SONG_DEFAULT' | 'FREQUENT_KEY' | 'NONE'`
  - `WorshipSongRepetitionDirection`: `'PAST' | 'SAME_DAY' | 'UPCOMING'`
- **Helpers Puros:**
  - `slugifyWorshipTagName(name)`: normaliza acentos pt-BR para slug único (ex.: `Adoração / Lenta` → `adoracao-lenta`, `Santa Ceia` → `santa-ceia`)
  - `suggestKeyForSongAndMinister(song, ministerTeamMemberId)`: retorna `{ suggestedKey: string | null, source: WorshipKeySuggestionSource }`
  - `formatRepertoireForWhatsApp(serviceDetail)`: gera texto formatado para WhatsApp em `pt-BR` (sem incluir a letra completa)
- **Inputs & Queries Zod:**
  - `CreateWorshipSongTagSchema`, `UpdateWorshipTagSchema` (`UpdateWorshipSongTagSchema`)
  - `ListWorshipSongsQuerySchema` (query booleana `isActive` com parser explícito `'true'`/`'false'`, nunca `z.coerce.boolean()`)
  - `CreateWorshipSongSchema` (`title`, `artist?`, `openingLine?`, `defaultKey?`, `frequentKeys?`, `chordChartUrl?`, `referenceUrl?`, `lyrics?`, `notes?`, `tagIds?`), `UpdateWorshipSongSchema` (estende com `isActive?`)
  - `ListRepertoireServicesQuerySchema` (`year?`, `month?`)
  - `AddRepertoireItemSchema` (`songId`, `musicalKey?`, `ministerTeamMemberId?`, `notes?`)
  - `UpdateRepertoireItemSchema` (`musicalKey?`, `ministerTeamMemberId?`, `notes?`)
  - `ReorderRepertoireItemsSchema` (`itemIds: uuid[]`, sem duplicatas via `superRefine`)
- **DTOs de Resposta:**
  - `WorshipSongTagDto`: `{ id, churchId, name, slug, songCount, createdAt, updatedAt }`
  - `WorshipSongMinisterKeyDto`: `{ id, songId, ministerTeamMemberId, ministerName, preferredKey, lastUsedServiceDate }`
  - `WorshipSongDto`: `{ id, churchId, title, artist, openingLine, defaultKey, frequentKeys, chordChartUrl, referenceUrl, lyrics, notes, isActive, tags, ministerKeys, createdAt, updatedAt }`
  - `WorshipSongRepetitionDto`: `{ songId, serviceId, serviceTitle, serviceDate, startTime, daysDiff, direction: 'PAST' | 'SAME_DAY' | 'UPCOMING', musicalKey: string | null, ministerName: string | null }`
  - `WorshipServiceRepertoireItemDto`: `{ id, serviceId, songId, position, title, artist, openingLine, musicalKey, defaultKey, frequentKeys, chordChartUrl, referenceUrl, hasLyrics, notes, ministerTeamMemberId, ministerName, tags, recentRepetitions }`
  - `WorshipServiceRepertoireSummaryDto`: `{ serviceId, scheduleId, year, month, scheduleStatus, title, serviceDate, startTime, notes, ministers, canEdit, itemCount, songTitles }`
  - `WorshipServiceRepertoireDetailDto`: `{ serviceId, scheduleId, year, month, scheduleStatus, title, serviceDate, startTime, notes, ministers, canEdit, items, songRepetitionsBySongId: Record<string, WorshipSongRepetitionDto[]> }`

### Presets Iniciais de Tags Temáticas (`seed-defaults`)

| Nome             | Slug              |
| ---------------- | ----------------- |
| Celebração       | `celebracao`      |
| Adoração / Lenta | `adoracao-lenta`  |
| Santa Ceia       | `santa-ceia`      |
| Morte de Cristo  | `morte-de-cristo` |
| Abertura         | `abertura`        |
| Ministração      | `ministracao`     |

---

## Frontend UX (`apps/web`)

Todos os textos visíveis em `pt-BR`, mobile-first (`390px+`), seguindo os tokens visuais de `apps/web/src/index.css`:

1. **`AppShell` e `HomePage`:**
   - Adiciona o link **Repertório** (`/worship/repertoire`) no `AppShell` e o card **Repertório de Louvor** na `HomePage` (com proteção segura por perfil na rota).

2. **Tela Repertório de Louvor (`/worship/repertoire`):**
   - Consulta `GET /api/v1/worship-team/me` primeiro:
     - **Usuário fora do louvor:** cartão informativo amigável (sem chamadas administrativas), com atalho para `/profile` ou `/worship/team`.
   - **Duas abas principais para membros ativos e líderes:**
     - **Aba 1 — Repertório dos Cultos:**
       - Filtro por mês/ano (auto-selecionando mês atual/próximo disponível) e lista de cultos programados (exibindo banner explicativo quando não houver escalas publicadas para não-gerentes).
       - Ao selecionar um culto:
         - Cabeçalho com título, data/hora, ministro(s) escalado(s), badge `Você ministra neste culto` / `Somente consulta` e botão **Copiar p/ WhatsApp** (1 clique).
         - Lista ordenada de canções do culto exibindo: número de ordem, título, artista, **primeira frase** (quando preenchida), badge de **Tom** (`musicalKey`), ministro da música, observação do item, botões rápidos para abrir **Cifra**, **Referência** e **Ver letra** (`SongLyricsSheet`), além de **badge de alerta não-bloqueante** caso a música tenha repetição nos últimos/próximos 30 dias.
         - Para quem tem `canEdit`: botões **Adicionar música** (`RepertoireItemSheet`), **Subir / Descer** (`reorder`), **Editar tom/obs** e **Remover**.
         - `RepertoireItemSheet`: busca por título, artista ou **primeira frase**, filtro por tag temática, indicador visual de repetição recente (30 dias) direto na lista de escolha, seletor de ministro (auto-preenchido quando há 1 ministro no culto) e **seletor de tom pré-preenchido** pela memória do ministro (com selo explicativo: _"Tom habitual de `<Ministro>`"_, _"Tom padrão da música"_ ou _"Tom frequente"_).
     - **Aba 2 — Catálogo de Músicas:**
       - Busca por título, artista ou **primeira frase**, filtro por **Tag temática**, filtro por **Tom** e (para `canManage`) filtro **Ativas / Arquivadas / Todas**.
       - Botões **Gerenciar tags** (líderes) e **Nova música** (líderes e ministros ativos).
       - Cards exibindo título, artista, **primeira frase** em destaque discreto, badges de tags, `defaultKey` + `frequentKeys` + tons memorizados por ministros, atalhos externos seguros (`rel="noopener noreferrer"`) de Cifra/Referência, **Ver letra** e ações **Editar** (líderes e ministros) e **Arquivar / Reativar** (apenas líderes).
       - `SongEditorSheet`: campos Título, Artista, **Primeira frase**, Tom padrão, seletor múltiplo de Tons frequentes, Link da cifra (`https://...`), Link de referência (`https://...`), Tags temáticas (com criação rápida de nova tag inline quando permitido), Letra completa e Observações.

---

## Code Style

Segue integralmente [SPEC-identity.md](./SPEC-identity.md), [SPEC-people.md](./SPEC-people.md), [SPEC-worship-team.md](./SPEC-worship-team.md) e [SPEC-worship-scheduling.md](./SPEC-worship-scheduling.md):

- TypeScript estrito (`strict: true`, proibido `any`).
- Validação Zod na fronteira (`ZodValidationPipe` em `@Body`, `@Query`, `@Param`).
- Queries booleanas convertidas com parser explícito (`'true'`/`'false'`, nunca `z.coerce.boolean()`).
- Alterações compostas (`reorderItems`, `removeItem` com renumeração, `createSong`/`updateSong` com `tagIds`, `addRepertoireItem` com `upsert` de memória de tom) executadas em `prisma.$transaction`.
- Lógica de sugestão de tom, janela de repetição de 30 dias e formatação WhatsApp 100% pura e determinística.
- Textos de UI e mensagens de erro em `pt-BR`; identificadores técnicos, rotas e colunas em inglês.

```typescript
// Exemplo de referência: pré-sugestão determinística de tom por ministro e canção
export function suggestKeyForSongAndMinister(
  song: {
    defaultKey: string | null;
    frequentKeys: string[];
    ministerKeys: Array<{ ministerTeamMemberId: string; preferredKey: string }>;
  },
  ministerTeamMemberId: string | null,
): { suggestedKey: string | null; source: WorshipKeySuggestionSource } {
  if (ministerTeamMemberId) {
    const memorized = song.ministerKeys.find(
      (entry) => entry.ministerTeamMemberId === ministerTeamMemberId,
    );
    if (memorized) {
      return { suggestedKey: memorized.preferredKey, source: 'MINISTER_MEMORY' };
    }
  }

  if (song.defaultKey) {
    return { suggestedKey: song.defaultKey, source: 'SONG_DEFAULT' };
  }

  if (song.frequentKeys.length > 0) {
    return { suggestedKey: song.frequentKeys[0] ?? null, source: 'FREQUENT_KEY' };
  }

  return { suggestedKey: null, source: 'NONE' };
}
```

---

## Testing Strategy

- **Schemas Compartilhados & Formatador (`packages/shared/src/worship-repertoire.spec.ts`, Vitest):**
  - Validação do catálogo de 34 tons musicais (rejeitando strings inválidas), validação de `chordChartUrl`/`referenceUrl` aceitando apenas `http`/`https`, validação de `openingLine` (limite 240 chars e normalização de string vazia para `null`), `slugifyWorshipTagName` com acentos pt-BR, rejeição de `itemIds` duplicados em `ReorderRepertoireItemsSchema`, todos os ramos de `suggestKeyForSongAndMinister` e formatação `formatRepertoireForWhatsApp` (sem incluir a letra inteira).
- **Helpers Puros (`apps/api/src/modules/worship-repertoire/worship-repertoire.helpers.spec.ts`, Jest):**
  - Testes da janela de repetição de 30 dias (`PAST`, `SAME_DAY`, `UPCOMING`), exclusão do próprio culto, ordenação estável por proximidade absoluta (`|daysDiff| ASC`) e limite exato de 30 vs 31 dias.
- **Serviço e Controller (`apps/api/src/modules/worship-repertoire/*.spec.ts`, Jest):**
  - Cobertura ≥ 80% em `WorshipRepertoireService` e `WorshipRepertoireController`.
  - Casos obrigatórios: idempotência de `seedDefaults` das 6 tags, busca por `openingLine`/`title`/`artist`, atualização automática da memória `(songId, ministerTeamMemberId)` ao adicionar/editar item com tom, reordenação e renumeração ao excluir item, bloqueios de permissão para `MINISTER` tentar arquivar música (`isActive`) ou gerenciar tags existentes.
- **Integração / E2E (`apps/api/test/worship-repertoire.e2e-spec.ts`, Jest + Supertest):**
  - Sobe `AppModule` com `InMemoryPrismaService` + stub `AuthTokenVerifier`:
    - RBAC completo: líder cria tags padrão, gerencia catálogo e qualquer culto; ministro ativo cria e edita músicas e cria tags, mas recebe `403` ao tentar arquivar música ou excluir tag; ministro edita repertório **somente** dos cultos em que está escalado como `MINISTER` (`403` em culto de outro ministro); membro comum apenas consulta e usuário fora do louvor recebe `403`.
    - Privacidade `COLLECTING` vs `PUBLISHED`: cultos em `COLLECTING` ficam ocultos/bloqueados para não-gerentes e liberados após `PUBLISHED`.
    - Memória de tom por ministro: ministro A toca em `G`, ministro B toca em `A`, e consultas subsequentes refletem ambas as preferências independentes.
    - Alerta de repetição de 30 dias aparecendo de forma não-bloqueante para músicas usadas em cultos recentes.
    - Isolamento multi-igreja (`churchA` vs `churchB`) retornando `404` sem vazamento de canções, tags ou repertórios.
- **Frontend (`apps/web/src/features/worship-repertoire/worship-repertoire-page.spec.tsx`, Vitest + RTL):**
  - Usuário fora do louvor (cartão informativo).
  - Membro comum (consulta catálogo/letra e repertório publicado sem botões de edição).
  - Ministro escalado (cria/edita canção com primeira frase, abre culto em que está escalado, vê sugestão automática pelo tom memorizado e alerta de repetição 30d, adiciona/reordena músicas e copia para WhatsApp).
  - Líder (carrega tags padrão, arquiva/reativa canção e gerencia repertório).

---

## Boundaries

- **Always:**
  - Incluir `churchId` explícito em todas as consultas e gravações das 5 tabelas de `worship-repertoire`.
  - Habilitar `ENABLE ROW LEVEL SECURITY` nas 5 tabelas na migration SQL sem políticas permissivas para `anon`/`authenticated`.
  - Consumir dados de equipe e cultos/ministros exclusivamente via `WorshipTeamService` e `WorshipSchedulingService`.
  - Manter a janela de alerta de repetição recente (30 dias) e a edição de repertório estritamente não-bloqueantes.
  - Omitir letra completa do texto copiado para WhatsApp e validar links externos com protocolo `http`/`https`.
- **Ask first:**
  - Alterar migrations já aplicadas (`init_identity`, `add_people_module`, `add_worship_team_module`, `add_worship_scheduling_module`).
  - Adicionar novas dependências de runtime fora da stack aprovada.
  - Alterar contratos públicos estabilizados de `identity`, `people`, `worship-team` ou `worship-scheduling`.
- **Never:**
  - Criar dependência reversa de `worship-scheduling`, `worship-team`, `people` ou `identity` para `worship-repertoire`.
  - Implementar editor/transpositor próprio de cifras ou envio automático via API oficial do WhatsApp na V1.
  - Permitir exclusão física (`DELETE`) de canções (usar `isActive = false`).
  - Remover, pular ou afrouxar testes para passar o build.

---

## Success Criteria

- [x] Migration `add_worship_repertoire_module` cria as 5 tabelas (`worship_song_tags`, `worship_songs`, `worship_song_tag_assignments`, `worship_song_minister_keys`, `worship_service_repertoire_items`), `CHECK` constraints, índices e `ENABLE ROW LEVEL SECURITY` nas 5 tabelas, aplicada sem erros no Supabase.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck` e `prettier --check` nos arquivos do módulo executam com código de saída `0`.
- [x] `pnpm --filter @comuniva/shared test`, `pnpm --filter @comuniva/api test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm --filter @comuniva/web test` passam integralmente sem testes pulados, com cobertura ≥ 80% no módulo `worship-repertoire`.
- [x] Canções suportam `openingLine` (primeira frase pesquisável), `defaultKey`, `frequentKeys`, `chordChartUrl`, `referenceUrl`, `lyrics`, `notes`, `tags` e `isActive`.
- [x] Autorização validada em E2E: `LEADER` gerencia catálogo/tags/cultos; `MINISTER` cria/edita canções e cria tags (sem arquivar/excluir) e edita apenas cultos onde é `MINISTER`; `MEMBER` apenas consulta cultos `PUBLISHED` e canções ativas; `COLLECTING` oculto para não-gerentes; isolamento multi-igreja retorna `404`.
- [x] Memória automática de tom por `(songId, ministerTeamMemberId)` atualiza no banco ao salvar item e alimenta a pré-sugestão determinística; alerta de repetição nos últimos/próximos 30 dias aparece de forma não-bloqueante.
- [x] Em `apps/web` (mobile 390px e desktop), equipe consulta catálogo/letras e repertórios e ministros/líderes montam o repertório do culto e copiam para WhatsApp em 1 clique.

---

## Out of Scope (Deferred)

- **Editor/transpositor próprio de cifras:** links externos (Google Docs, Cifra Club, etc.) atendem a V1 (`chord-editor` no backlog V2+).
- **Envio automático via API oficial do WhatsApp:** mantida cópia formatada em 1 clique a custo zero.
- **Janela de alerta de repetição configurável por igreja e status `DRAFT`/`PUBLISHED` separado por repertório:** V1 usa janela padrão fixa de 30 dias e segue a visibilidade da escala (`COLLECTING`/`PUBLISHED`).
- **Campo BPM, assinatura de compasso ou histórico de ensaios com gravações:** podem ser adicionados de forma aditiva pós-V1 conforme uso real da equipe.
- **Integração com projeção / telão Holyrics:** pertence ao backlog V2+ (`kids-holyrics` / projeção).

---

## Resolved Decisions

1. **Catálogo de canções para ministros:** `WorshipTeamRole.MINISTER` ativo pode criar e editar canções ativas e criar novas tags; arquivar/desativar/reativar canções e renomear/excluir/carregar presets de tags fica exclusivo de `canManage` (`LEADER` ou `ADMIN`/`LEADER` global).
2. **Alerta de repetição recente:** janela padrão fixa de **30 dias** relativos à `serviceDate` do culto-alvo (não-bloqueante).
3. **Memória de tom por ministro e tons frequentes:** atualização automática em `worship_song_minister_keys` para `(songId, ministerTeamMemberId)` ao salvar item com tom e ministro definido; pré-sugestão na ordem `MINISTER_MEMORY → SONG_DEFAULT → FREQUENT_KEY → livre`, mantendo `frequentKeys` editável manualmente na canção.
4. **Visibilidade do repertório:** acompanha a escala do mês (`COLLECTING` restrito ao líder; `PUBLISHED` visível para toda a equipe do louvor em tempo real enquanto ministro escalado/líder montam o repertório).
5. **Campos da canção e WhatsApp:** inclusão do campo **`openingLine` (primeira frase da música)** no catálogo e busca, além de cópia em 1 clique formatada para WhatsApp sem incluir a letra inteira.
