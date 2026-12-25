# Spec Delta: People Membership Profile & Complete Families (`people-members`) — V3

- **Module id:** `people-members` _(Delta Spec sobre `people` — [SPEC-people.md](./SPEC-people.md))_
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md))
- **Status:** approved (2026-12-25)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)
- **Declaração de Intenção:** [comuniva-v3-members.md](../docs/intent/comuniva-v3-members.md)

---

## Objective

Evoluir a fundação neutra [`people`](./SPEC-people.md) (já expandida com `people-family`) de forma 100% aditiva e retrocompatível para consolidar a **ficha completa de membros e núcleos familiares** no Comuniva V3:

1. **Situação na igreja e marcos eclesiásticos:** `membershipStatus` (`VISITOR` | `ATTENDEE` | `MEMBER`), `joinedChurchAt`, `maritalStatus` (`SINGLE` | `MARRIED` | `WIDOWED` | `DIVORCED`), `isBaptized` e `baptismDate`.
2. **Endereço estruturado e contato de emergência:** campos opcionais para localização e contato rápido em emergências.
3. **Edição híbrida com fronteira clara de privacidade:** o próprio membro atualiza dados pessoais em `/profile` (`maritalStatus`, `isBaptized`, `baptismDate`, endereço e contato de emergência) e visualiza situação na igreja + resumo do núcleo familiar em modo somente leitura; `ADMIN` e `LEADER` controlam status oficial, data de entrada, observações internas e vínculos entre adultos em `/people`.
4. **Núcleo familiar completo (`families` + `family_members`) integrado a `person_guardians`:** agrupamento familiar incluindo cônjuge e casais sem filhos, mantendo `person_guardians` dedicado à autorização de guarda/retirada no Infantil.
5. **Busca aprimorada e filtros combináveis em `/people`:** busca incluindo telefone e filtros por situação, estado civil, batismo, aniversariantes do mês (`birthMonth`) e existência de família.
6. **Fachada estável em `PeopleService` para `members-overview`:** evitando dependência reversa de `people` para os módulos de ministério (`worship-team`, `kids-checkin`).

---

## Current Behavior

Conforme [SPEC-people.md](./SPEC-people.md) (com `people-family` incorporado):

- `public.people` armazena `fullName`, `displayName`, `gender`, `birthDate`, `affiliation` (`CHURCH` | `VISITOR`), `email`, `phone`, `notes`, `isActive` e vínculo opcional 1:1 por igreja com `users` (`userId`).
- `public.person_guardians` relaciona `dependentPersonId` ↔ `guardianPersonId` (muitos-para-muitos) para pais/responsáveis e autorização de retirada no Infantil, mas não agrupa cônjuges nem famílias sem filhos.
- `/people` permite busca por nome/apelido/e-mail e filtros por `affiliation`, `gender`, `isActive` e `hasUser`.
- `/profile` permite autogestão dos campos básicos próprios e de filhos/dependentes (`/people/me/dependents`).

---

## New Behavior

### Histórias de Usuário & Critérios de Aceitação

1. **Situação na igreja e marcos (`ADMIN` e `LEADER`):**
   - Como `ADMIN` ou `LEADER`, quero gerenciar em `/people`:
     - `membershipStatus`: `VISITOR` ("Visitante"), `ATTENDEE` ("Congregado") ou `MEMBER` ("Membro");
     - `joinedChurchAt`: data de entrada na igreja (`AAAA-MM-DD`, opcional, ≥ `1900-01-01`, não futura);
     - `maritalStatus`: `SINGLE` ("Solteiro(a)"), `MARRIED` ("Casado(a)"), `WIDOWED` ("Viúvo(a)") ou `DIVORCED` ("Divorciado(a)");
     - `isBaptized`: booleano opcional (`true` / `false` / `null`);
     - `baptismDate`: data de batismo (`AAAA-MM-DD`, opcional, ≥ `1900-01-01`, não futura).
   - **Consistência de batismo:** informar `baptismDate` não nulo define/exige `isBaptized = true`; informar `isBaptized = false` exige `baptismDate = null` (combinação contraditória retorna `422 VALIDATION_ERROR`).
   - **Invariante de sincronização `affiliation ↔ membershipStatus`:**
     - `VISITOR ↔ VISITOR`;
     - `CHURCH ↔ ATTENDEE | MEMBER`.
     - Chamadores legados que enviam apenas `affiliation` continuam funcionando sem quebra: `VISITOR` → `membershipStatus = VISITOR`; `CHURCH` → preserva `ATTENDEE`/`MEMBER` existente ou define `ATTENDEE` se era `VISITOR`.
     - Enviar apenas `membershipStatus` sincroniza `affiliation` automaticamente (`VISITOR` → `VISITOR`; `ATTENDEE` ou `MEMBER` → `CHURCH`).
     - Enviar ambos em combinação contraditória retorna `422 VALIDATION_ERROR`.
   - **Migração de registros existentes:** `affiliation = 'VISITOR'` → `membership_status = 'VISITOR'`; `affiliation = 'CHURCH'` → `membership_status = 'ATTENDEE'` (padrão conservador para não classificar crianças/novos cadastros como membros oficiais automaticamente; ver [Resolved Decisions](#resolved-decisions)).

2. **Endereço estruturado e contato de emergência (modelo híbrido + ViaCEP):**
   - Campos opcionais em `Person`: `addressZipCode` (CEP, max 12), `addressStreet` (max 150), `addressNumber` (max 20), `addressComplement` (max 80), `addressNeighborhood` (max 80), `addressCity` (max 80), `addressState` (UF brasileira `AC`..`TO`, 2 chars maiúsculos), `emergencyContactName` (max 120) e `emergencyContactPhone` (max 30).
   - **Autopreenchimento via ViaCEP no frontend (`apps/web`):** ao informar 8 dígitos válidos no campo CEP (ou acionar **Buscar CEP**), o cliente consulta `https://viacep.com.br/ws/{cep}/json/` (timeout curto ~4s via `AbortController`, validando a resposta JSON externa com Zod), formata o CEP (`00000-000`) e preenche `addressStreet`, `addressNeighborhood`, `addressCity` e `addressState`, preservando `addressNumber` e `addressComplement` e mantendo todos os campos editáveis. Em caso de CEP não encontrado (`{ erro: true }`), timeout ou indisponibilidade da API externa, exibe aviso discreto inline e nunca bloqueia o preenchimento manual nem o salvamento.
   - Strings vazias ou apenas espaços são normalizadas para `null` na validação Zod.

3. **Edição híbrida e privacidade em `/profile` (`ADMIN`, `LEADER` e `MEMBER`):**
   - O membro autenticado pode preencher/atualizar em `POST/PATCH /api/v1/people/me`: `maritalStatus`, `isBaptized`, `baptismDate`, `address*` e `emergencyContact*` (além dos campos já existentes `fullName`, `displayName`, `phone`, `gender`, `birthDate`).
   - O membro **nunca** pode alterar `membershipStatus`, `affiliation`, `joinedChurchAt`, `notes`, `isActive` ou `userId` via `/people/me` (campos restritos a `ADMIN`/`LEADER`).
   - Em `GET /api/v1/people/me`, o membro visualiza sua própria `membershipStatus`, `joinedChurchAt` (somente leitura) e um resumo read-only do seu núcleo familiar (`family`: nome da família e integrantes básicos com papéis, sem `notes`).

4. **Núcleo familiar completo (`families` + `family_members`) integrado a `person_guardians`:**
   - Como `ADMIN` ou `LEADER`, quero criar, editar, consultar e remover grupos familiares (`families`) e gerenciar seus integrantes (`family_members`) com os papéis:
     - `SPOUSE` ("Cônjuge");
     - `RESPONSIBLE` ("Responsável");
     - `CHILD` ("Filho(a)");
     - `OTHER` ("Outro familiar").
   - Cada pessoa pertence a no máximo **1 núcleo familiar** por igreja (`@@unique([churchId, personId])`), evitando ambiguidade na contagem de famílias; `person_guardians` permanece muitos-para-muitos para autorização de guarda/retirada no Infantil.
   - Limite de **no máximo 2 integrantes com papel `SPOUSE`** por família (tentativa de 3º retorna `409 CONFLICT`).
   - Remover uma família ou desvincular um integrante apaga apenas o registro em `families`/`family_members`, nunca excluindo fisicamente registros de `people`.
   - `GET /api/v1/people/:id/family` retorna em uma única chamada `{ family, guardians, dependents }`, evitando waterfalls de rede na UI.

5. **Busca aprimorada e filtros combináveis em `/people` (`ADMIN` e `LEADER`):**
   - Busca por `fullName`, `displayName`, `email` ou `phone`.
   - Novos filtros opcionais combináveis em `GET /api/v1/people`:
     - `membershipStatus` (`VISITOR` | `ATTENDEE` | `MEMBER`);
     - `maritalStatus` (`SINGLE` | `MARRIED` | `WIDOWED` | `DIVORCED`);
     - `isBaptized` (`true` | `false`);
     - `birthMonth` (`1..12` — aniversariantes do mês, apoiado pela coluna `birth_month SMALLINT` sincronizada com `birth_date` e indexada);
     - `hasFamily` (`true` | `false`).
   - `?affiliation` permanece 100% funcional por retrocompatibilidade.

6. **Isolamento multi-igreja e privacidade:**
   - Todas as consultas e gravações em `people`, `families` e `family_members` filtram explicitamente por `churchId` (`404 NOT_FOUND` para recursos de outra igreja).
   - `notes` de `Person`, `PersonGuardian` e `Family` nunca são retornados em `/api/v1/people/me*` nem em resumos públicos.

---

## Tech Stack

Herda integralmente a stack de [SPEC-people.md](./SPEC-people.md), sem novas dependências de runtime.

---

## Commands

```bash
# Build, lint, formatação e checagem de tipos
pnpm build
pnpm lint
pnpm typecheck
pnpm format:check

# Testes e guard de bundle
pnpm test
pnpm --filter @comuniva/shared test
pnpm --filter @comuniva/api test
pnpm --filter @comuniva/api test:cov
pnpm --filter @comuniva/api test:e2e
pnpm --filter @comuniva/web test
pnpm perf:budget

# Banco de dados (Prisma)
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:dev --name add_people_members_delta
pnpm --filter @comuniva/api prisma:migrate:deploy
```

---

## Project Structure (Delta sobre `people`)

```text
comuniva/
├── packages/shared/src/
│   ├── people.ts                                  # + enums, schemas de data/UF/CEP, endereço, família, DTOs e ListPeopleQuerySchema estendido
│   └── people.spec.ts                             # + testes unitários dos novos schemas e helpers puros
├── apps/api/
│   ├── prisma/
│   │   ├── schema.prisma                          # + enums, colunas em Person, models Family e FamilyMember
│   │   └── migrations/
│   │       └── <ts>_add_people_members_delta/
│   │           └── migration.sql                  # ALTER TABLE people + CREATE TABLE families/family_members + CHECKs + backfill + RLS
│   ├── src/modules/people/
│   │   ├── people.controller.ts                   # + /families*, /:id/family (rotas estáticas antes de :id)
│   │   ├── people.controller.spec.ts              # + testes das novas rotas
│   │   ├── people.service.ts                      # + sincronização affiliation/membershipStatus, birthMonth, famílias e fachada para members-overview
│   │   └── people.service.spec.ts                 # + testes unitários (cobertura ≥ 80%)
│   └── test/
│       └── people-members.e2e-spec.ts             # E2E Supertest cobrindo membresia, famílias, invariantes, filtros e isolamento multi-igreja
├── apps/web/src/features/people/
│   ├── people-api.ts                              # + chamadas tipadas de famílias e /:id/family
│   ├── people-hooks.ts                            # + hooks TanStack Query de famílias e detalhe familiar
│   ├── people-helpers.ts                          # + labels pt-BR (situação, estado civil, papel familiar, mês, UF)
│   ├── viacep.ts                                  # NOVO: cliente ViaCEP no browser com validação Zod e timeout (~4s)
│   ├── viacep.spec.ts                             # NOVO: testes unitários do cliente ViaCEP
│   ├── people-page.tsx                            # + subabas Pessoas | Famílias e filtros combináveis
│   ├── families-tab.tsx                           # NOVO: listagem, criação, edição e gestão de integrantes de famílias
│   ├── person-form-sheet.tsx                      # + seções Membresia & Marcos, Endereço e Contato de emergência
│   ├── person-family-sheet.tsx                    # NOVO: sheet unificada (núcleo familiar + responsáveis/dependentes)
│   ├── my-profile-page.tsx                        # + seções Endereço, Emergência, Situação (read-only) e Meu Núcleo Familiar (read-only)
│   ├── people-page.spec.tsx                       # + testes RTL de filtros, membresia e famílias
│   └── my-profile-page.spec.tsx                   # + testes RTL de campos pessoais, batismo e resumo read-only
└── spec/
    └── SPEC-people-members.md
```

---

## Data Model & Database Security

### Alterações em `apps/api/prisma/schema.prisma`

```prisma
enum PersonMembershipStatus {
  VISITOR
  ATTENDEE
  MEMBER

  @@map("person_membership_status")
}

enum PersonMaritalStatus {
  SINGLE
  MARRIED
  WIDOWED
  DIVORCED

  @@map("person_marital_status")
}

enum FamilyMemberRole {
  SPOUSE
  RESPONSIBLE
  CHILD
  OTHER

  @@map("family_member_role")
}
```

Adições ao model `Person` (sem alterar colunas existentes):

```prisma
  membershipStatus      PersonMembershipStatus @default(ATTENDEE) @map("membership_status")
  birthMonth            Int?                   @map("birth_month") @db.SmallInt
  maritalStatus         PersonMaritalStatus?   @map("marital_status")
  isBaptized            Boolean?               @map("is_baptized")
  baptismDate           DateTime?              @map("baptism_date") @db.Date
  joinedChurchAt        DateTime?              @map("joined_church_at") @db.Date
  addressZipCode        String?                @map("address_zip_code") @db.VarChar(12)
  addressStreet         String?                @map("address_street") @db.VarChar(150)
  addressNumber         String?                @map("address_number") @db.VarChar(20)
  addressComplement     String?                @map("address_complement") @db.VarChar(80)
  addressNeighborhood   String?                @map("address_neighborhood") @db.VarChar(80)
  addressCity           String?                @map("address_city") @db.VarChar(80)
  addressState          String?                @map("address_state") @db.Char(2)
  emergencyContactName  String?                @map("emergency_contact_name") @db.VarChar(120)
  emergencyContactPhone String?                @map("emergency_contact_phone") @db.VarChar(30)

  familyMembership      FamilyMember?

  @@index([churchId, membershipStatus, isActive, fullName])
  @@index([churchId, isActive, birthMonth])
```

Novos models `Family` e `FamilyMember`:

```prisma
model Family {
  id        String         @id @default(uuid()) @db.Uuid
  churchId  String         @map("church_id") @db.Uuid
  name      String         @db.VarChar(120)
  notes     String?        @db.VarChar(500)
  createdAt DateTime       @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime       @updatedAt @map("updated_at") @db.Timestamptz(6)

  church  Church         @relation(fields: [churchId], references: [id], onDelete: Restrict)
  members FamilyMember[]

  @@index([churchId, name])
  @@map("families")
}

model FamilyMember {
  id        String           @id @default(uuid()) @db.Uuid
  churchId  String           @map("church_id") @db.Uuid
  familyId  String           @map("family_id") @db.Uuid
  personId  String           @map("person_id") @db.Uuid
  role      FamilyMemberRole @default(OTHER)
  createdAt DateTime         @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime         @updatedAt @map("updated_at") @db.Timestamptz(6)

  church Church @relation(fields: [churchId], references: [id], onDelete: Restrict)
  family Family @relation(fields: [familyId], references: [id], onDelete: Cascade)
  person Person @relation(fields: [personId], references: [id], onDelete: Cascade)

  @@unique([churchId, personId])
  @@unique([familyId, personId])
  @@index([churchId, familyId])
  @@index([familyId])
  @@index([personId])
  @@map("family_members")
}
```

Relações inversas em `Church`: `families Family[]` e `familyMembers FamilyMember[]`.

### Regras de Banco, Backfill, `CHECK` Constraints e RLS (PostgreSQL / Supabase)

1. **Backfill aditivo na migration `add_people_members_delta`:**
   ```sql
   UPDATE "public"."people"
   SET "membership_status" = CASE
     WHEN "affiliation" = 'VISITOR' THEN 'VISITOR'::"person_membership_status"
     ELSE 'ATTENDEE'::"person_membership_status"
   END,
   "birth_month" = CASE
     WHEN "birth_date" IS NOT NULL THEN EXTRACT(MONTH FROM "birth_date")::smallint
     ELSE NULL
   END;
   ```
2. **Constraints `CHECK` imutáveis no PostgreSQL** _(sem `CURRENT_DATE`, mantendo validação de data não futura na camada de serviço)_:
   - `people_affiliation_membership_status_check`:
     `("affiliation" = 'VISITOR' AND "membership_status" = 'VISITOR') OR ("affiliation" = 'CHURCH' AND "membership_status" IN ('ATTENDEE', 'MEMBER'))`
   - `people_birth_month_consistency_check`:
     `("birth_date" IS NULL AND "birth_month" IS NULL) OR ("birth_date" IS NOT NULL AND "birth_month" BETWEEN 1 AND 12)`
   - `people_baptism_consistency_check`:
     `("is_baptized" IS NOT FALSE OR "baptism_date" IS NULL)`
   - `people_baptism_date_min_check`:
     `("baptism_date" IS NULL OR "baptism_date" >= DATE '1900-01-01')`
   - `people_joined_church_at_min_check`:
     `("joined_church_at" IS NULL OR "joined_church_at" >= DATE '1900-01-01')`
   - `people_address_state_len_check`:
     `("address_state" IS NULL OR char_length("address_state") = 2)`
3. **RLS obrigatório:**
   ```sql
   ALTER TABLE "public"."families" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."family_members" ENABLE ROW LEVEL SECURITY;
   ```
   sem políticas permissivas para `anon` ou `authenticated`.
4. **Sem alteração em migrations passadas:** apenas uma nova migration aditiva (`add_people_members_delta`).

---

## API Contracts & Module Boundaries

### Endpoints REST (`/api/v1/people`)

Rotas estáticas (`/me*`, `/linkable-users`, `/families*`) devem permanecer declaradas **antes** de `/:id`.

| Método   | Rota                                                  | Acesso            | Status Sucesso   | Descrição                                                                                                                                                                                    |
| -------- | ----------------------------------------------------- | ----------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/people/me`                                   | Autenticado       | `200 OK`         | Estendido: inclui `membershipStatus`, `joinedChurchAt` (read-only), `maritalStatus`, `isBaptized`, `baptismDate`, `address*`, `emergencyContact*` e `family` (resumo read-only sem `notes`). |
| `POST`   | `/api/v1/people/me`                                   | Autenticado       | `201 Created`    | Estendido: aceita `maritalStatus`, `isBaptized`, `baptismDate`, `address*` e `emergencyContact*`; sempre cria com `affiliation = CHURCH` e `membershipStatus = ATTENDEE`.                    |
| `PATCH`  | `/api/v1/people/me`                                   | Autenticado       | `200 OK`         | Estendido: permite atualizar dados pessoais acima; ignora/rejeita alteração de `membershipStatus`, `affiliation`, `joinedChurchAt`, `notes`, `isActive` e `userId`.                          |
| `GET`    | `/api/v1/people`                                      | `ADMIN`, `LEADER` | `200 OK`         | Estendido: busca inclui `phone`; aceita `?membershipStatus`, `?maritalStatus`, `?isBaptized`, `?birthMonth` (`1..12`), `?hasFamily` (além dos filtros existentes e `?affiliation`).          |
| `POST`   | `/api/v1/people`                                      | `ADMIN`, `LEADER` | `201 Created`    | Estendido: aceita campos de membresia, marcos, endereço e emergência; sincroniza `affiliation ↔ membershipStatus` e `birthMonth`.                                                            |
| `GET`    | `/api/v1/people/:id`                                  | `ADMIN`, `LEADER` | `200 OK`         | Estendido: retorna `PersonDto` com todos os novos campos e resumo `family`.                                                                                                                  |
| `PATCH`  | `/api/v1/people/:id`                                  | `ADMIN`, `LEADER` | `200 OK`         | Estendido: atualização parcial com mesmas invariantes de `affiliation ↔ membershipStatus`, `isBaptized ↔ baptismDate` e `birthMonth`.                                                        |
| `GET`    | `/api/v1/people/:id/family`                           | `ADMIN`, `LEADER` | `200 OK`         | Retorna `{ family: FamilyDto \| null, guardians: PersonGuardianDto[], dependents: PersonGuardianDto[] }` em uma única chamada (`404` se pessoa não encontrada na igreja).                    |
| `GET`    | `/api/v1/people/families`                             | `ADMIN`, `LEADER` | `200 OK`         | Lista paginada (`PaginatedResponse<FamilyDto>`) com `?page`, `?pageSize` e `?search` (busca por nome da família ou nome de integrante).                                                      |
| `POST`   | `/api/v1/people/families`                             | `ADMIN`, `LEADER` | `201 Created`    | Cria núcleo familiar (`name`, `notes?`, `members?: [{ personId, role }]`). Rejeita pessoa de outra igreja (`404`), pessoa já em outra família (`409`) e >2 `SPOUSE` (`409`).                 |
| `GET`    | `/api/v1/people/families/:familyId`                   | `ADMIN`, `LEADER` | `200 OK`         | Retorna `FamilyDto` com integrantes e resumos básicos (`404` se inexistente ou de outra igreja).                                                                                             |
| `PATCH`  | `/api/v1/people/families/:familyId`                   | `ADMIN`, `LEADER` | `200 OK`         | Atualiza `name` e/ou `notes` da família.                                                                                                                                                     |
| `DELETE` | `/api/v1/people/families/:familyId`                   | `ADMIN`, `LEADER` | `204 No Content` | Remove o agrupamento familiar e vínculos em `family_members`, sem excluir registros de `people`.                                                                                             |
| `POST`   | `/api/v1/people/families/:familyId/members`           | `ADMIN`, `LEADER` | `201 Created`    | Adiciona integrante (`personId`, `role`) à família. `404` se família/pessoa não existir na igreja; `409` se pessoa já pertence a uma família ou se exceder 2 `SPOUSE`.                       |
| `PATCH`  | `/api/v1/people/families/:familyId/members/:personId` | `ADMIN`, `LEADER` | `200 OK`         | Atualiza o `role` do integrante na família (`409` se exceder 2 `SPOUSE`).                                                                                                                    |
| `DELETE` | `/api/v1/people/families/:familyId/members/:personId` | `ADMIN`, `LEADER` | `204 No Content` | Remove o integrante da família sem excluir registros de `people`.                                                                                                                            |

### Contratos Compartilhados (`packages/shared/src/people.ts`)

- Enums e schemas: `PersonMembershipStatus` (`'VISITOR' | 'ATTENDEE' | 'MEMBER'`), `PersonMaritalStatus` (`'SINGLE' | 'MARRIED' | 'WIDOWED' | 'DIVORCED'`), `FamilyMemberRole` (`'SPOUSE' | 'RESPONSIBLE' | 'CHILD' | 'OTHER'`).
- Validadores reutilizáveis:
  - `CalendarDateSchema` (`AAAA-MM-DD`, data real no calendário e ano ≥ `1900`, reutilizando a lógica de `BirthDateSchema`).
  - `BrazilianStateSchema` (enum com as 27 UFs brasileiras em maiúsculas; normaliza entrada trim/uppercase).
  - `ZipCodeSchema` (string aparada, max 12 chars).
- Novos DTOs: `PersonAddressDto`, `PersonFamilyMemberSummaryDto`, `PersonFamilySummaryDto`, `FamilyMemberDto`, `FamilyDto`, `PaginatedFamiliesResponse`, `PersonFamilyDetailResponseDto`, `PeopleOverviewCountsDto`.
- Schemas de entrada: `CreateFamilySchema`, `UpdateFamilySchema`, `AddFamilyMemberSchema`, `UpdateFamilyMemberSchema`, `ListFamiliesQuerySchema`, além da extensão retrocompatível de `CreatePersonSchema`, `UpdatePersonSchema`, `CreateMyPersonProfileSchema`, `UpdateMyPersonProfileSchema` e `ListPeopleQuerySchema`.

### Fachada Exportada para `members-overview` (`PeopleService`)

Sem quebrar nenhuma assinatura existente da V1/V2, `PeopleService` passa a exportar métodos read-only para o próximo módulo `members-overview`:

```typescript
// Novos métodos públicos estáveis em PeopleService:
// - listPeopleForOverview(
//     churchId: string,
//     query: ListPeopleQuery & { personIds?: string[]; excludePersonIds?: string[] },
//   ): Promise<PaginatedResponse<PersonDto>>
// - getPersonFullDetailForOverview(
//     churchId: string,
//     personId: string,
//   ): Promise<{ person: PersonDto; family: FamilyDto | null; guardians: PersonGuardianDto[]; dependents: PersonGuardianDto[] }>
// - getMembershipCountsForOverview(
//     churchId: string,
//     referenceMonth: number,
//   ): Promise<PeopleOverviewCountsDto>
//   // { totalActive, members, attendees, visitors, baptized, familiesWithActiveMembers, birthdaysThisMonth }
```

Módulos dependentes consomem exclusivamente essa fachada — nunca consultam `people`, `families` ou `family_members` diretamente pulando validações de `churchId`.

---

## Frontend UX (`apps/web`)

Textos em `pt-BR`, design mobile-first (390px+) mantendo a linguagem visual Maritime V2:

1. **`/people` (`ADMIN` e `LEADER`):**
   - Subabas no topo: **Pessoas | Famílias**.
   - **Aba Pessoas:**
     - Busca por nome, apelido, e-mail ou telefone (debounce 250ms).
     - Filtros combináveis: **Situação** (`Da igreja`, `Membros`, `Congregados`, `Visitantes`, `Todos`), **Estado civil**, **Batismo** (`Todos`, `Batizados`, `Não batizados`), **Aniversariantes do mês** (`Todos`, `Jan..Dez`), **Família** (`Todas`, `Com família`, `Sem família`), **Status**, **Gênero** e **Conta**.
     - `person-form-sheet.tsx` organizado por seções claras: _Dados básicos_, _Membresia & Marcos_, _Endereço_ (com autopreenchimento via ViaCEP, indicador de busca e fallback manual), _Contato de emergência_ e _Acesso & Observações internas_.
     - Ação **Família** abre `person-family-sheet.tsx` (visão unificada de núcleo familiar + responsáveis/dependentes via `GET /api/v1/people/:id/family`).
   - **Aba Famílias (`families-tab.tsx`):**
     - Busca por nome da família ou integrante, listagem em cartões com contagem de integrantes e papéis, criação/edição/remoção de família e adição/remoção/alteração de papel dos integrantes.
2. **`/profile` (todos os papéis):**
   - Formulário organizado em seções: _Dados pessoais_ (inclui estado civil e batismo), _Endereço_ (com autopreenchimento via ViaCEP, indicador de busca e fallback manual) e _Contato de emergência_.
   - Card somente leitura **Situação na igreja** exibindo badge de `membershipStatus` e `joinedChurchAt` (se informada).
   - Card somente leitura **Meu Núcleo Familiar** exibindo o nome da família e integrantes básicos com papéis (sem `notes`), quando a pessoa integrar uma família.
   - Mantém integralmente as seções **Meus Filhos e Dependentes** e cuidados/alergias do Infantil.

---

## Code Style

Herda integralmente o padrão de [SPEC-people.md](./SPEC-people.md): TypeScript estrito sem `any`, Zod nas fronteiras, rotas estáticas antes de `:id`, enums `UPPER_SNAKE_CASE`, UI/erros em `pt-BR` e identificadores técnicos em inglês.

```typescript
// Exemplo de referência: rotas estáticas /families antes de /:id
@Get('families')
@Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
async listFamilies(
  @ChurchId() churchId: string,
  @Query(new ZodValidationPipe(ListFamiliesQuerySchema)) query: ListFamiliesQuery,
): Promise<PaginatedResponse<FamilyDto>> {
  return this.peopleService.listFamilies(churchId, query);
}

@Get(':id/family')
@Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
async getPersonFamily(
  @ChurchId() churchId: string,
  @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
): Promise<PersonFamilyDetailResponseDto> {
  return this.peopleService.getPersonFamily(churchId, id);
}
```

---

## Testing Strategy

- **`@comuniva/shared` (`packages/shared/src/people.spec.ts`, Vitest):** validação de `CalendarDateSchema`, `BrazilianStateSchema`, `ZipCodeSchema`, `PersonMembershipStatusSchema`, `PersonMaritalStatusSchema`, `FamilyMemberRoleSchema`, `CreateFamilySchema`, `ListPeopleQuerySchema` (`birthMonth`, `isBaptized`, `hasFamily`, `membershipStatus`).
- **Backend Unitários (`apps/api/src/modules/people/*.spec.ts`, Jest — cobertura ≥ 80%):** sincronização `affiliation ↔ membershipStatus` (legado e novo, conflito `422`), consistência `isBaptized ↔ baptismDate`, cálculo/limpeza automática de `birthMonth`, rejeição de datas futuras (`422`), edição híbrida em `/people/me` (bloqueio de campos administrativos), CRUD de `families` e `family_members` (única família por pessoa `409`, máximo 2 `SPOUSE` `409`, remoção sem deletar `people`), `GET /:id/family`, filtros combináveis e fachada `listPeopleForOverview`/`getPersonFullDetailForOverview`/`getMembershipCountsForOverview`.
- **Backend E2E (`apps/api/test/people-members.e2e-spec.ts`, Jest + Supertest):** fluxo completo de cadastro/edição de membro e endereço + atualização pessoal pelo `MEMBER` em `/profile` (sem alterar `membershipStatus` nem ver `notes`) + criação de família com cônjuges e filhos + limite de 2 `SPOUSE` + filtros combináveis + isolamento estrito `churchA` vs `churchB`.
- **Frontend (`apps/web/src/features/people/*.spec.tsx`, Vitest + RTL):** cliente `viacep.spec.ts` (sucesso com normalização de CEP/UF, `{ erro: true }`, timeout/erro de rede), autopreenchimento de endereço via ViaCEP em formulário (com fallback manual), subabas **Pessoas | Famílias** em `/people`, filtros combináveis, seções de `person-form-sheet.tsx`, `person-family-sheet.tsx`, e `/profile` com seções pessoais + cards read-only de situação e núcleo familiar.

---

## Boundaries (Delta sobre `SPEC-people.md`)

Herda todos os limites de [SPEC-people.md](./SPEC-people.md#boundaries) e acrescenta:

- **Always:**
  - Habilitar `ENABLE ROW LEVEL SECURITY` em `public.families` e `public.family_members` sem políticas permissivas para `anon`/`authenticated`.
  - Incluir `churchId` explícito em toda consulta e gravação de `people`, `families` e `family_members`.
  - Manter `affiliation ↔ membershipStatus` e `birthMonth` sempre consistentes no banco e na aplicação.
  - Validar respostas do ViaCEP com Zod na fronteira do cliente e garantir fallback manual sem bloquear salvamento.
  - Manter todos os testes existentes de V1 e V2 passando sem regressão e respeitar `pnpm perf:budget`.
- **Ask first:**
  - Alterar o comportamento padrão de `GET /api/v1/people` (API) ou quebrar assinaturas públicas de `PeopleService` consumidas por `worship-team` e `kids-checkin`.
  - Adicionar integrações externas além do ViaCEP no cliente (sempre sem bloquear salvamento).
- **Never:**
  - Fazer chamadas HTTP ao ViaCEP no backend (`apps/api`) para evitar SSRF e latência adicional no Cloud Run.
  - Criar dependência de `people` para `worship-*` ou `kids-*`.
  - Permitir que `MEMBER` altere `membershipStatus`, `affiliation`, `joinedChurchAt`, `notes`, `isActive` ou `userId` via `/people/me`.
  - Criar `CHECK` constraint no PostgreSQL usando `CURRENT_DATE`.
  - Excluir fisicamente registros de `people` ao remover famílias ou integrantes.

---

## Success Criteria

- [x] Migration aditiva `add_people_members_delta` adiciona as colunas de membresia/marcos/endereço/emergência em `public.people`, cria `public.families` e `public.family_members` com índices, `CHECK` constraints imutáveis, backfill de `membership_status`/`birth_month` e `ENABLE ROW LEVEL SECURITY` em ambas as novas tabelas.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm perf:budget` e todas as suítes de teste (`@comuniva/shared`, `@comuniva/api` unit + `test:cov` ≥ 80% em `people` + `test:e2e`, `@comuniva/web`) passam com saída `0` e zero testes pulados.
- [x] `ADMIN` e `LEADER` gerenciam situação na igreja, marcos, endereço, contato de emergência e núcleos familiares (incluindo cônjuges e casais sem filhos) em `/people` com filtros combináveis (incluindo aniversariantes do mês).
- [x] Membros atualizam seus dados pessoais em `/profile` (estado civil, batismo, endereço, emergência) e visualizam situação na igreja e núcleo familiar em modo somente leitura, sem acesso a campos administrativos nem a `notes`.
- [x] Autopreenchimento de endereço via ViaCEP funciona no frontend (`/people` e `/profile`) com validação Zod, preservação de número/complemento e fallback manual garantido em erro ou CEP inexistente.
- [x] Isolamento multi-igreja verificado em E2E e fachada read-only de `PeopleService` pronta para `members-overview`.
- [x] Zero regressões em todos os módulos da V1 e da V2.

---

## Out of Scope (Deferred)

- **Visão 360º com ministérios (`worship-team`, `kids-checkin`), resumo numérico/cards, filtro por ministério e exportação CSV/WhatsApp:** pertencem ao próximo módulo `members-overview` (`spec/SPEC-members-overview.md`).
- **Financeiro, grupos caseiros/células e discipulado:** postergados para módulos futuros (V4+).
- **PDFs/fichas impressas, gráficos complexos, importação em massa (CSV) e upload de foto própria:** fora do escopo da V3.

---

## Resolved Decisions

1. **Migração de registros `CHURCH` existentes:** migrados como `ATTENDEE` (Congregado — padrão conservador para não classificar crianças/novos cadastros como membros oficiais automaticamente).
2. **Papéis do núcleo familiar:** confirmados os 4 papéis (`SPOUSE` = Cônjuge, `RESPONSIBLE` = Responsável, `CHILD` = Filho(a), `OTHER` = Outro familiar), com no máximo 1 família por pessoa e no máximo 2 `SPOUSE` por família.
3. **Autopreenchimento de CEP via ViaCEP:** consulta executada exclusivamente no frontend (`apps/web`) com validação Zod da resposta externa, timeout curto (~4s) e fallback manual garantido.
