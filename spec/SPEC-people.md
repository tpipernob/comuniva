# Spec: People Directory & Member Profiles (`people`) — V1 + Delta V2 (`people-family`)

- **Module id:** `people`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md))
- **Status:** approved (2026-12-17) · Delta `people-family` incorporado (2026-12-20)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)
- **Delta Spec incorporada:** [SPEC-people-family.md](./SPEC-people-family.md)

---

## Objective

Estabelecer o cadastro mínimo compartilhado de pessoas/membros da igreja no **Comuniva**: uma base isolada por `church_id` que armazena dados básicos (`fullName`, `displayName`, `gender`, `birthDate`, `affiliation`, `email`, `phone`, `notes`, `isActive`), mantém vínculo opcional 1:1 por igreja com uma conta de usuário (`users` do módulo `identity`) e gerencia vínculos familiares entre dependentes e responsáveis (`person_guardians`).

O módulo `people` serve como fundação neutra compartilhada para os módulos `worship-team`, `kids-checkin` (e futuros módulos como `members-full` e outros ministérios), sem vazar regras específicas de louvor ou infantil nem alterar papéis globais de `church_memberships`.

### Histórias de Usuário & Critérios de Aceitação

1. **Cadastro e manutenção do diretório de pessoas pela liderança (`ADMIN` / `LEADER`):**
   - Como `ADMIN` ou `LEADER` da igreja, quero listar, buscar, filtrar (por status ativo/inativo, gênero e existência de conta vinculada), criar, editar e desativar/reativar pessoas da minha igreja, inclusive pessoas que ainda não possuem conta de login ou e-mail (ex.: voluntários que apenas recebem a escala no WhatsApp).
   - O diretório completo (`/api/v1/people` e tela `/people`) é estritamente restrito a `ADMIN` e `LEADER`; usuários com papel `MEMBER` recebem `403 FORBIDDEN` na API e não acessam o diretório na UI, evitando exposição de dados pessoais a contas autocadastradas.
   - A desativação usa exclusão lógica (`isActive = false`) com possibilidade de reativação, sem exclusão física (`DELETE`), preservando integridade referencial de históricos futuros (escalas, ministérios).

2. **Vínculo opcional automático e manual entre `Person` e conta de usuário (`User`):**
   - Como `ADMIN` ou `LEADER`, ao cadastrar uma pessoa informando um `email` (normalizado) sem especificar `userId`, se já existir uma conta ativa com `ChurchMembership` na mesma igreja com aquele e-mail e ainda não vinculada a outra pessoa, quero que o vínculo (`userId`) seja estabelecido automaticamente.
   - O mesmo vínculo automático ocorre quando uma pessoa ainda sem conta (`userId = null`) tem seu `email` preenchido/alterado via `PATCH /api/v1/people/:id`, ou quando um usuário autenticado acessa seu próprio perfil (`GET /api/v1/people/me` ou `PATCH /api/v1/people/me`) e existe uma `Person` ativa sem vínculo naquela igreja com o mesmo e-mail normalizado — de forma **idempotente** mesmo sob requisições concorrentes.
   - Como `ADMIN` ou `LEADER`, também quero poder vincular manualmente uma conta de usuário disponível da igreja (`GET /api/v1/people/linkable-users`) ou desvincular uma conta existente (`userId: null` no `PATCH /api/v1/people/:id`).
   - O primeiro login em `identity` **não** cria registros em `people` silenciosamente; o cadastro em `people` nasce ou pela liderança em `/people` (com ou sem conta), ou quando o próprio usuário preenche **Completar meu cadastro** em `/profile` (`POST /api/v1/people/me`).

3. **Autocadastro e autogestão mínima do próprio perfil (`ADMIN`, `LEADER` e `MEMBER`):**
   - Como qualquer usuário autenticado (`MEMBER`, `LEADER` ou `ADMIN`), quero acessar `/api/v1/people/me` (e a tela **Meu Perfil** em `/profile`) para ver meus dados de pessoa vinculada na igreja atual e atualizar meus campos básicos permitidos: **nome completo** (`fullName`), **apelido/nome de exibição** (`displayName`), **telefone/WhatsApp** (`phone`) e **gênero** (`gender`).
   - Caso minha conta ainda não esteja vinculada a nenhuma pessoa (nem por vínculo prévio nem por auto-vínculo de e-mail), `GET /api/v1/people/me` retorna `200 OK` com `{ person: null }` e a tela `/profile` exibe o formulário **Completar meu cadastro** (pré-preenchido com nome e e-mail do login) para criar minha própria `Person` via `POST /api/v1/people/me` — permitindo tanto o cadastro rápido da equipe de louvor quanto a futura abertura para os ~150 membros da igreja sem aprovação manual 1 por 1.
   - A criação própria herda automaticamente o e-mail verificado normalizado da conta (`actor.email`) e vincula `userId = actor.userId`, mantendo o papel `MEMBER` (sem acesso ao diretório `/people`, sem acesso a `notes` e sem entrada automática em ministérios).
   - O campo administrativo `notes` nunca é retornado nem editável em `/api/v1/people/me`.
   - Caso minha `Person` vinculada esteja inativa (`isActive = false`), `GET /api/v1/people/me` exibe o estado inativo, `POST /api/v1/people/me` retorna `409 CONFLICT` e `PATCH /api/v1/people/me` retorna `403 FORBIDDEN`.

4. **Data de nascimento, vínculo com a igreja (`CHURCH` vs. `VISITOR`) e gestão de responsáveis (`ADMIN` / `LEADER` — Delta V2 `people-family`):**
   - Como `ADMIN` ou `LEADER`, quero informar/editar `birthDate` (`AAAA-MM-DD`, opcional, não futura e ≥ `1900-01-01`) e `affiliation` (`CHURCH` = "Da igreja" ou `VISITOR` = "Visitante"), filtrando no diretório `/people` entre **Da igreja** (padrão na UI), **Visitantes** e **Todos** — preservando retrocompatibilidade da API quando `?affiliation` é omitido.
   - Um visitante pode ser promovido para `CHURCH` via `PATCH /api/v1/people/:id` sem perder histórico ou vínculos.
   - Como `ADMIN` ou `LEADER`, quero gerenciar vínculos de responsáveis e dependentes (`GET/POST /api/v1/people/:id/guardians`, `PATCH/DELETE /api/v1/people/:id/guardians/:linkId`), incluindo vincular um 2º responsável/cônjuge. Auto-vínculo retorna `422`, duplicado retorna `409` e outra igreja retorna `404`. Remover vínculo apaga apenas a associação em `person_guardians`, nunca registros de `people`.

5. **Autogestão de filhos/dependentes pelos pais em `/profile` (Delta V2 `people-family`):**
   - Como usuário autenticado com cadastro próprio ativo em `/profile`, quero informar minha própria `birthDate` e listar/cadastrar/editar meus filhos via `/api/v1/people/me/dependents`, com alerta suave anti-duplicidade com proteção de privacidade (`409` com `reason: 'ALREADY_LINKED_DEPENDENT' | 'POSSIBLE_DUPLICATE_DEPENDENT'` sem expor dados de outra família e opção explícita `confirmNotDuplicate: true`).

6. **Isolamento multi-igreja e privacidade:**
   - Toda leitura, escrita, busca de contas vinculáveis, verificação de duplicidade e tentativa de vínculo valida pertencimento explícito ao `churchId` do ator autenticado.
   - Tentativas de acessar, editar ou vincular `personId` ou `userId` de outra igreja retornam `404 NOT_FOUND` sem vazar a existência do recurso.
   - `notes` de `Person` e `notes` de `PersonGuardian` nunca são retornados em `/api/v1/people/me*` nem em `PersonSummary`.

---

## Tech Stack

Herda integralmente a stack definida em [SPEC-identity.md](./SPEC-identity.md), sem novas dependências de runtime:

- **Backend (`apps/api`):** NestJS 11, Prisma ORM (`@prisma/client`), PostgreSQL (Supabase), `zod`, `@nestjs/swagger`
- **Frontend (`apps/web`):** React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, React Router v7, TanStack Query v5 (`@tanstack/react-query`, já instalado), `lucide-react`
- **Contratos Compartilhados (`packages/shared`):** Schemas Zod, DTOs, `APIError`, `PaginatedResponse<T>`, `normalizeEmail`
- **Testes:** Jest + Supertest (`apps/api`), Vitest + React Testing Library (`apps/web`, `packages/shared`)

---

## Commands

```bash
# Build, lint e checagem de tipos no monorepo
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
pnpm --filter @comuniva/api prisma:migrate:dev --name add_people_module
pnpm --filter @comuniva/api prisma:migrate:deploy

# Desenvolvimento local
pnpm dev
```

---

## Project Structure

Adições e atualizações previstas para o módulo `people`:

```text
comuniva/
├── packages/
│   └── shared/
│       └── src/
│           ├── index.ts                      # Reexporta ./people
│           ├── people.ts                     # PersonGender, schemas Zod e DTOs de people
│           └── people.spec.ts                # Testes unitários dos schemas Zod de people
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma                 # Enum PersonGender + model Person + relações em Church/User
│   │   │   └── migrations/
│   │   │       └── <ts>_add_people_module/
│   │   │           └── migration.sql         # Tabela people, índices e ALTER TABLE public.people ENABLE ROW LEVEL SECURITY
│   │   ├── src/
│   │   │   ├── app.module.ts                 # Registra PeopleModule
│   │   │   └── modules/
│   │   │       └── people/
│   │   │           ├── people.module.ts      # Exporta PeopleService para módulos dependentes
│   │   │           ├── people.controller.ts  # Rotas /api/v1/people/*
│   │   │           ├── people.controller.spec.ts
│   │   │           ├── people.service.ts     # CRUD, auto-vínculo, vínculo manual e fachada para outros módulos
│   │   │           └── people.service.spec.ts
│   │   └── test/
│   │       └── people.e2e-spec.ts            # E2E Supertest cobrindo RBAC, auto-vínculo, conflitos e isolamento
│   └── web/
│       └── src/
│           ├── App.tsx                       # QueryClientProvider + rotas /people e /profile sob AppShell
│           ├── components/
│           │   ├── layout/
│           │   │   └── app-shell.tsx         # Cabeçalho e navegação responsiva compartilhados (Início, Pessoas, Meu Perfil)
│           │   └── ui/                       # Componentes base adicionais necessários (ex.: select/textarea/dialog ou drawer acessível)
│           └── features/
│               ├── home/
│               │   └── home-page.tsx         # Cards de acesso rápido (Pessoas para ADMIN/LEADER, Meu Perfil para todos)
│               └── people/
│                   ├── people-api.ts         # Chamadas tipadas via ApiClient + schemas de @comuniva/shared
│                   ├── people-hooks.ts       # Hooks TanStack Query (list, detail, myProfile, linkableUsers, mutations)
│                   ├── people-helpers.ts     # Labels pt-BR (gênero, status), formatação de exibição
│                   ├── people-page.tsx       # Diretório paginado mobile-first (ADMIN/LEADER) + busca/filtros
│                   ├── person-form-sheet.tsx # Criação/edição de pessoa, conta vinculável, birthDate e affiliation
│                   ├── person-guardians-sheet.tsx # Gestão de responsáveis/dependentes pela liderança (Delta V2)
│                   ├── my-profile-page.tsx   # Tela Meu Perfil (/profile) + Meus Filhos e Dependentes
│                   ├── dependent-form-sheet.tsx # Cadastro/edição de filho com alerta anti-duplicidade (Delta V2)
│                   ├── people-page.spec.tsx  # Testes RTL do diretório, filtros e responsáveis
│                   └── my-profile-page.spec.tsx # Testes RTL de Meu Perfil e dependentes
└── spec/
    └── SPEC-people.md
```

---

## Data Model & Database Security

### Modelos Prisma (`people`)

Adição em `apps/api/prisma/schema.prisma`:

```prisma
enum PersonGender {
  MALE
  FEMALE

  @@map("person_gender")
}

enum PersonAffiliation {
  CHURCH
  VISITOR

  @@map("person_affiliation")
}

enum GuardianRelationship {
  PARENT
  GRANDPARENT
  RELATIVE
  AUTHORIZED
  OTHER

  @@map("guardian_relationship")
}

model Person {
  id          String            @id @default(uuid()) @db.Uuid
  churchId    String            @map("church_id") @db.Uuid
  userId      String?           @map("user_id") @db.Uuid
  fullName    String            @map("full_name") @db.VarChar(120)
  displayName String?           @map("display_name") @db.VarChar(60)
  gender      PersonGender?
  birthDate   DateTime?         @map("birth_date") @db.Date
  affiliation PersonAffiliation @default(CHURCH)
  email       String?           @db.VarChar(255)
  phone       String?           @db.VarChar(30)
  notes       String?           @db.Text
  isActive    Boolean           @default(true) @map("is_active")
  createdAt   DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt   DateTime          @updatedAt @map("updated_at") @db.Timestamptz(6)

  church         Church           @relation(fields: [churchId], references: [id], onDelete: Restrict)
  user           User?            @relation(fields: [userId], references: [id], onDelete: SetNull)
  guardianLinks  PersonGuardian[] @relation("DependentGuardianLinks")
  dependentLinks PersonGuardian[] @relation("GuardianDependentLinks")

  @@unique([churchId, userId])
  @@unique([churchId, email])
  @@index([churchId, isActive, fullName])
  @@index([churchId, affiliation, isActive, fullName])
  @@index([churchId, birthDate])
  @@index([userId])
  @@map("people")
}

model PersonGuardian {
  id                String               @id @default(uuid()) @db.Uuid
  churchId          String               @map("church_id") @db.Uuid
  dependentPersonId String               @map("dependent_person_id") @db.Uuid
  guardianPersonId  String               @map("guardian_person_id") @db.Uuid
  relationship      GuardianRelationship @default(PARENT)
  isPrimary         Boolean              @default(false) @map("is_primary")
  canPickup         Boolean              @default(true) @map("can_pickup")
  notes             String?              @db.VarChar(240)
  createdAt         DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt         DateTime             @updatedAt @map("updated_at") @db.Timestamptz(6)

  church          Church @relation(fields: [churchId], references: [id], onDelete: Restrict)
  dependentPerson Person @relation("DependentGuardianLinks", fields: [dependentPersonId], references: [id], onDelete: Cascade)
  guardianPerson  Person @relation("GuardianDependentLinks", fields: [guardianPersonId], references: [id], onDelete: Cascade)

  @@unique([dependentPersonId, guardianPersonId])
  @@index([churchId, dependentPersonId])
  @@index([churchId, guardianPersonId])
  @@index([dependentPersonId])
  @@index([guardianPersonId])
  @@map("person_guardians")
}
```

Relações inversas adicionadas sem alterar tabelas existentes:

- Em `Church`: `people Person[]` e `personGuardians PersonGuardian[]`
- Em `User`: `people Person[]`

### Regras de Banco, Índices e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório:** As migrations SQL de `people` e `person_guardians` incluem explicitamente:
   ```sql
   ALTER TABLE "public"."people" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."person_guardians" ENABLE ROW LEVEL SECURITY;
   ```
   sem políticas permissivas para `anon` ou `authenticated`, mantendo o PostgREST/Data API fechado por padrão.
2. **Invariantes `CHECK` no banco (`add_people_family_delta`):**
   - `public.people`: `CHECK ("birth_date" IS NULL OR "birth_date" >= DATE '1900-01-01')` _(validação de data não futura ocorre na camada de serviço)_.
   - `public.person_guardians`: `CHECK ("dependent_person_id" <> "guardian_person_id")`.
3. **Unicidade com `NULL`s distintos (padrão PostgreSQL):**
   - `@@unique([churchId, userId])` garante vínculo 1:1 entre pessoa e conta dentro de cada igreja, permitindo múltiplas pessoas sem conta (`user_id IS NULL`).
   - `@@unique([churchId, email])` impede duplicidade de e-mail dentro da mesma igreja, permitindo múltiplas pessoas sem e-mail (`email IS NULL`).
   - Strings vazias ou apenas espaços em campos opcionais (`displayName`, `email`, `phone`, `notes`) são normalizadas para `null` na validação Zod para nunca gravar `""` no banco.
4. **Índices de consulta e FK:**
   - Índice composto `(church_id, is_active, full_name)` cobre filtragem por igreja, filtro por status ativo/inativo e ordenação alfabética.
   - Índice explícito em `user_id` garante `JOIN`s e `ON DELETE SET NULL` sem _sequential scan_.
5. **Integridade referencial segura:**
   - `church_id` usa `ON DELETE RESTRICT`.
   - `user_id` usa `ON DELETE SET NULL` para que eventual remoção de uma conta de autenticação nunca apague o histórico de pessoa/escalas.
6. **Escopo de igreja obrigatório:** Toda query de `PeopleService` inclui `churchId` no filtro (`where`).

---

## API Contracts & Module Boundaries

### Regras de Vínculo `Person` ↔ `User`

- **Escopo da igreja:** Um `Person` da igreja `C` só pode ser vinculado a um `User` que seja ativo (`User.isActive = true`) e possua `ChurchMembership` na igreja `C`. Caso contrário, a API retorna `404 NOT_FOUND` (nunca vaza usuários de outras igrejas).
- **Auto-vínculo ao criar (`POST /api/v1/people`):**
  - Se `userId` não for informado (`undefined`) e `email` for informado, busca um `User` ativo com `ChurchMembership` em `churchId`, mesmo `email` normalizado e que não esteja vinculado a nenhuma `Person` em `churchId`; se encontrado, grava `userId` automaticamente.
  - Se `userId` for informado explicitamente (UUID), valida pertencimento à igreja e disponibilidade (se já vinculado a outra pessoa em `churchId`, retorna `409 CONFLICT`).
  - Se `userId: null` for enviado explicitamente, cria a pessoa sem vínculo (desabilita auto-vínculo nessa chamada).
- **Auto-vínculo e vínculo manual ao editar (`PATCH /api/v1/people/:id`):**
  - `userId: null` desvincula explicitamente a conta (`userId = null`).
  - `userId: <uuid>` valida pertencimento à igreja e disponibilidade (`409 CONFLICT` se já vinculado a outra pessoa da mesma igreja).
  - `userId` omitido (`undefined`): preserva o vínculo atual; se a pessoa atualmente não tiver vínculo (`userId === null`) e o `email` tiver sido definido/alterado para um valor não nulo, executa a mesma verificação de auto-vínculo por e-mail normalizado.
  - Se a pessoa **já tiver** `userId` e apenas `email` for editado, o vínculo existente é preservado (não troca nem desvincula silenciosamente).
- **Auto-vínculo idempotente e autocadastro do próprio usuário (`/api/v1/people/me`):**
  - Em `GET` e `PATCH /api/v1/people/me`, busca primeiro `Person` com `{ churchId, userId: actor.userId }`. Se não encontrar, procura `Person` **ativa** (`isActive: true`) e **sem vínculo** (`userId: null`) em `churchId` com `email = normalizeEmail(actor.email)` e executa atualização atômica condicionada (`updateMany` com `where: { id, churchId, userId: null, isActive: true }` ou captura de `P2002` seguida de nova leitura por `{ churchId, userId }`), garantindo idempotência total sob requisições concorrentes.
  - Em `POST /api/v1/people/me`, cria o cadastro de `Person` vinculado ao ator (`userId = actor.userId`, `email = normalizeEmail(actor.email)`, `isActive = true`) com `fullName`, `displayName`, `phone` e `gender`. Se já existir `Person` vinculada ao ator em `churchId`, retorna `409 CONFLICT`. Se existir `Person` ativa sem vínculo com o mesmo `email` em `churchId` (ex.: pré-cadastrada enquanto a tela estava aberta), vincula atomicamente e atualiza os dados sem duplicar. Se o `email` pertencer a uma `Person` **inativa** em `churchId`, retorna `409 CONFLICT` orientando o usuário a procurar a liderança.

### Endpoints REST (`/api/v1/people`)

Todas as rotas exigem autenticação via `JwtAuthGuard` global e autorização via `RolesGuard` contra `church_memberships`. As rotas estáticas `/me` e `/linkable-users` devem ser declaradas antes de `/:id` no controller.

| Método   | Rota                                        | Acesso                                    | Status Sucesso   | Descrição                                                                                                                                                                                                                                                                                                                                                   |
| -------- | ------------------------------------------- | ----------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/people/me`                         | Autenticado (`ADMIN`, `LEADER`, `MEMBER`) | `200 OK`         | Retorna `{ person: MyPersonProfileDto \| null }` do usuário autenticado na igreja atual (com auto-vínculo idempotente por e-mail). Nunca retorna `notes`.                                                                                                                                                                                                   |
| `POST`   | `/api/v1/people/me`                         | Autenticado (`ADMIN`, `LEADER`, `MEMBER`) | `201 Created`    | Cria o próprio cadastro de `Person` (`fullName`, `displayName`, `phone`, `gender`) vinculado à conta atual e herdando `email` normalizado do login (ou vincula atomicamente caso haja `Person` ativa sem vínculo com o mesmo e-mail). Retorna `409 CONFLICT` se já houver cadastro vinculado ou cadastro inativo com o mesmo e-mail. Nunca retorna `notes`. |
| `PATCH`  | `/api/v1/people/me`                         | Autenticado (`ADMIN`, `LEADER`, `MEMBER`) | `200 OK`         | Atualiza `fullName`, `displayName`, `phone` e/ou `gender` da própria `Person` vinculada. Retorna `404 NOT_FOUND` se não houver pessoa vinculada e `403 FORBIDDEN` se a pessoa estiver inativa (`isActive = false`).                                                                                                                                         |
| `GET`    | `/api/v1/people/linkable-users`             | `ADMIN`, `LEADER`                         | `200 OK`         | Retorna `{ data: LinkableUserDto[] }` com usuários ativos da igreja atual ainda não vinculados a nenhuma `Person` (suporta `?search=` e `?includeUserId=<uuid>` para manter a conta atual selecionável na edição).                                                                                                                                          |
| `GET`    | `/api/v1/people`                            | `ADMIN`, `LEADER`                         | `200 OK`         | Lista paginada (`PaginatedResponse<PersonDto>`) da igreja atual ordenada por `fullName ASC`, com filtros `?page`, `?pageSize`, `?search`, `?gender`, `?isActive`, `?hasUser`.                                                                                                                                                                               |
| `POST`   | `/api/v1/people`                            | `ADMIN`, `LEADER`                         | `201 Created`    | Cria pessoa na igreja atual e retorna `PersonDto`. Retorna `409 CONFLICT` para e-mail duplicado na igreja ou conta já vinculada; `404 NOT_FOUND` para `userId` inexistente na igreja; `422 VALIDATION_ERROR` para entrada inválida.                                                                                                                         |
| `GET`    | `/api/v1/people/:id`                        | `ADMIN`, `LEADER`                         | `200 OK`         | Retorna `PersonDto` da igreja atual (`404 NOT_FOUND` se inexistente ou de outra igreja; `422 VALIDATION_ERROR` se `:id` não for UUID válido).                                                                                                                                                                                                               |
| `PATCH`  | `/api/v1/people/:id`                        | `ADMIN`, `LEADER`                         | `200 OK`         | Atualização parcial (`fullName`, `displayName`, `gender`, `birthDate`, `affiliation`, `email`, `phone`, `notes`, `isActive`, `userId`), incluindo promoção `VISITOR → CHURCH`. Mesmas garantias de conflito/isolamento de `POST`.                                                                                                                           |
| `GET`    | `/api/v1/people/me/dependents`              | Autenticado (`ADMIN`, `LEADER`, `MEMBER`) | `200 OK`         | Lista dependentes vinculados ao `Person` do ator (`{ data: MyDependentDto[] }`, com `coGuardians` sem `notes`). Retorna `{ data: [] }` se sem `Person`; `403` se `Person` inativa.                                                                                                                                                                          |
| `POST`   | `/api/v1/people/me/dependents`              | Autenticado (`ADMIN`, `LEADER`, `MEMBER`) | `201 Created`    | Cria filho/dependente + vínculo `PersonGuardian` (`isPrimary: true`, `canPickup: true`) com alerta suave anti-duplicidade (`409` `ALREADY_LINKED_DEPENDENT` / `POSSIBLE_DUPLICATE_DEPENDENT` e confirmação `confirmNotDuplicate: true`).                                                                                                                    |
| `PATCH`  | `/api/v1/people/me/dependents/:dependentId` | Autenticado (`ADMIN`, `LEADER`, `MEMBER`) | `200 OK`         | Atualiza dados básicos (`fullName`, `displayName`, `birthDate`, `gender`) e/ou `relationship` do vínculo do ator. `404` se não vinculado; `403` se ator ou dependente inativos.                                                                                                                                                                             |
| `GET`    | `/api/v1/people/:id/guardians`              | `ADMIN`, `LEADER`                         | `200 OK`         | Retorna `{ guardians: PersonGuardianDto[], dependents: PersonGuardianDto[] }` da pessoa `:id` na igreja atual.                                                                                                                                                                                                                                              |
| `POST`   | `/api/v1/people/:id/guardians`              | `ADMIN`, `LEADER`                         | `201 Created`    | Vincula `guardianPersonId` como responsável de `:id` (incluindo 2º responsável). `422` auto-vínculo, `404` outra igreja, `409` duplicado.                                                                                                                                                                                                                   |
| `PATCH`  | `/api/v1/people/:id/guardians/:linkId`      | `ADMIN`, `LEADER`                         | `200 OK`         | Atualiza `relationship`, `isPrimary`, `canPickup` e/ou `notes` do vínculo familiar `:linkId`.                                                                                                                                                                                                                                                               |
| `DELETE` | `/api/v1/people/:id/guardians/:linkId`      | `ADMIN`, `LEADER`                         | `204 No Content` | Remove apenas o vínculo familiar `:linkId` (`404` se não encontrado), sem apagar registros de `people`.                                                                                                                                                                                                                                                     |

> As rotas estáticas `/me`, `/me/dependents`, `/me/dependents/:dependentId` e `/linkable-users` são declaradas antes de `/:id`. `GET /api/v1/people` aceita também `?affiliation=CHURCH|VISITOR` (omitir retorna todos).

### Contratos Compartilhados (`packages/shared/src/people.ts`)

- `PersonGender`: `'MALE' | 'FEMALE'` (`PersonGenderSchema`)
- `LinkedUserSummaryDto`: `{ id: string; email: string; name: string; avatarUrl: string | null; isActive: boolean }`
- `PersonDto`: `{ id, churchId, userId, fullName, displayName, gender, email, phone, notes, isActive, linkedUser, createdAt, updatedAt }`
- `MyPersonProfileDto`: `{ id, churchId, userId, fullName, displayName, gender, email, phone, isActive }` (**sem `notes`**)
- `MyPersonResponseDto`: `{ person: MyPersonProfileDto | null }`
- `LinkableUserDto`: `{ id, email, name, avatarUrl, role }`
- `LinkableUsersResponseDto`: `{ data: LinkableUserDto[] }`
- `CreatePersonSchema` / `UpdatePersonSchema` / `CreateMyPersonProfileSchema` / `UpdateMyPersonProfileSchema`
- `ListPeopleQuerySchema` (estende `PaginationQuerySchema`, convertendo `'true'`/`'false'` explicitamente sem usar `z.coerce.boolean()`)
- `LinkableUsersQuerySchema` (`search?`, `includeUserId?`)
- `UuidParamSchema` (para validação de `:id` na fronteira do controller)

### Interfaces Exportadas para Módulos Dependentes

Os módulos futuros (`worship-team`, `worship-scheduling`, `kids-holyrics`, etc.) consomem exclusivamente esta superfície exportada por `PeopleModule` (`PeopleService`) e `@comuniva/shared`:

```typescript
export interface PersonSummary {
  id: string;
  churchId: string;
  userId: string | null;
  fullName: string;
  displayName: string | null;
  gender: PersonGender | null;
  birthDate: string | null;
  affiliation: PersonAffiliation;
  email: string | null;
  phone: string | null;
  isActive: boolean;
}

// Métodos públicos estáveis em PeopleService para outros módulos NestJS:
// - findSummaryByIdInChurch(churchId: string, personId: string): Promise<PersonSummary | null>
// - findSummariesByIdsInChurch(churchId: string, personIds: string[]): Promise<PersonSummary[]>
// - listActiveSummariesInChurch(churchId: string, options?: { affiliation?: PersonAffiliation }): Promise<PersonSummary[]>
// - resolvePersonForUser(churchId: string, userId: string, email: string): Promise<PersonSummary | null>
// - createPersonForModule(churchId: string, input: CreatePersonInput): Promise<PersonSummary>
// - updatePersonBasicForModule(churchId: string, personId: string, input: UpdatePersonBasicInput): Promise<PersonSummary>
// - listGuardiansForDependentsInChurch(churchId: string, dependentPersonIds: string[]): Promise<PersonGuardianSummary[]>
// - listDependentsForGuardianInChurch(churchId: string, guardianPersonId: string): Promise<PersonGuardianSummary[]>
// - linkGuardianInChurch(churchId: string, dependentPersonId: string, input: CreatePersonGuardianInput): Promise<PersonGuardianDto>
// - unlinkGuardianInChurch(churchId: string, dependentPersonId: string, linkId: string): Promise<void>
```

Módulos dependentes **não** devem ler a tabela `people` pulando as regras de `churchId` nem expor `notes` administrativos para papéis não autorizados.

---

## Frontend UX (`apps/web`)

Todos os textos visíveis em `pt-BR`, design mobile-first (testável em viewport 390px) mantendo a linguagem visual de `identity`:

1. **`AppShell` compartilhado:**
   - Cabeçalho fixo com marca **Comuniva**, nome da igreja, botão **Sair** e barra de navegação responsiva:
     - `ADMIN` / `LEADER`: **Início** (`/`), **Pessoas** (`/people`), **Meu Perfil** (`/profile`).
     - `MEMBER`: **Início** (`/`), **Meu Perfil** (`/profile`).
2. **Página Inicial (`/`):**
   - Mantém o cartão de sessão atual e substitui o placeholder por cartões de navegação reais para **Pessoas** (visível apenas para `ADMIN` e `LEADER`) e **Meu Perfil** (visível para todos).
3. **Diretório de Pessoas (`/people` — `ADMIN` e `LEADER`):**
   - Guarda de papel na rota: se `role === MEMBER`, redireciona para `/profile` (ou exibe estado de acesso restrito) sem disparar chamadas administrativas.
   - Barra de busca por nome, apelido ou e-mail (com debounce) + filtros claros para **Vínculo** (`Da igreja` padrão na UI, `Visitantes`, `Todos`), **Status** (`Ativas` padrão, `Inativas`, `Todas`), **Gênero** (`Todos`, `Masculino`, `Feminino`) e **Conta** (`Todas`, `Com conta`, `Sem conta`).
   - Lista responsiva exibindo nome completo, apelido (se houver), badge **Visitante** (quando `VISITOR`), idade calculada (quando `birthDate` informada), badge de gênero (`Masculino`/`Feminino`), badge de status (`Ativa`/`Inativa`), badge de conta vinculada (com e-mail ou `Sem conta vinculada`) e ações de **Editar**, **Família / Responsáveis** (`person-guardians-sheet.tsx`) e **Desativar / Reativar**.
   - Paginação com indicadores de página e total de registros.
   - Formulário em painel lateral / modal acessível (**Nova pessoa** / **Editar pessoa**):
     - Campos: Nome completo (obrigatório), Apelido / nome nas escalas, Data de nascimento, Vínculo com a igreja (`Da igreja` / `Visitante`), Gênero (`Não informado`, `Masculino`, `Feminino`), E-mail, Telefone / WhatsApp, Conta vinculada (select populado por `/people/linkable-users` + texto auxiliar explicando o auto-vínculo por e-mail), Observações internas da liderança, e controle de ativo/inativo na edição.
     - Mensagens de erro amigáveis em `pt-BR` para validação e conflitos (`409`).
4. **Meu Perfil (`/profile` — todos os papéis):**
   - Carrega `/api/v1/people/me` via TanStack Query.
   - **Estado sem vínculo (`person: null`):** exibe o formulário **Completar meu cadastro** (pré-preenchido com o nome do login e exibindo o e-mail da conta como somente leitura) para o usuário preencher **Nome completo**, **Apelido**, **Data de nascimento**, **Telefone / WhatsApp** e **Gênero** e enviar via `POST /api/v1/people/me`.
   - **Estado vinculado ativo:** exibe o e-mail vinculado e formulário para editar **Nome completo**, **Apelido**, **Data de nascimento**, **Telefone / WhatsApp** e **Gênero** (`PATCH /api/v1/people/me`), com feedback visual de salvamento, além da seção **Meus Filhos e Dependentes** (`dependent-form-sheet.tsx`) com fluxo de alerta suave anti-duplicidade (`POSSIBLE_DUPLICATE_DEPENDENT` + confirmação explícita).
   - **Estado vinculado inativo:** exibe alerta claro informando que o cadastro está inativo e desabilita o salvamento.

---

## Code Style

Segue integralmente o padrão de [SPEC-identity.md](./SPEC-identity.md):

- TypeScript estrito (`strict: true`, proibido `any`).
- Rotas REST no plural sem verbos (`/api/v1/people`, `/api/v1/people/me`, `/api/v1/people/linkable-users`, `/api/v1/people/:id`); payloads e query params em `camelCase`; enums em `UPPER_SNAKE_CASE`; booleanos com prefixo `is`/`has`.
- Validação Zod exclusivamente nas fronteiras (`@Body`, `@Query`, `@Param` via `ZodValidationPipe`).
- Conversão segura de booleanos em query string (`'true'` → `true`, `'false'` → `false`, nunca `z.coerce.boolean()`).
- Textos da UI e mensagens de erro ao usuário em `pt-BR`; identificadores técnicos, colunas e rotas em inglês.

```typescript
// Exemplo de referência: rotas estáticas antes de :id e validação Zod na fronteira
@ApiTags('people')
@ApiBearerAuth()
@Controller('people')
export class PeopleController {
  constructor(private readonly peopleService: PeopleService) {}

  @Get('me')
  async getMyProfile(@CurrentUser() actor: AuthenticatedContext): Promise<MyPersonResponseDto> {
    return this.peopleService.getMyProfile(actor);
  }

  @Post('me')
  async createMyProfile(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateMyPersonProfileSchema)) input: CreateMyPersonProfileInput,
  ): Promise<MyPersonProfileDto> {
    return this.peopleService.createMyProfile(actor, input);
  }

  @Patch('me')
  async updateMyProfile(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(UpdateMyPersonProfileSchema)) input: UpdateMyPersonProfileInput,
  ): Promise<MyPersonProfileDto> {
    return this.peopleService.updateMyProfile(actor, input);
  }

  @Get()
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  async list(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(ListPeopleQuerySchema)) query: ListPeopleQuery,
  ): Promise<PaginatedResponse<PersonDto>> {
    return this.peopleService.list(churchId, query);
  }
}
```

---

## Testing Strategy

- **Schemas Compartilhados (`packages/shared/src/people.spec.ts`, Vitest):**
  - Validação de `CreatePersonSchema`, `UpdatePersonSchema`, `CreateMyPersonProfileSchema`, `UpdateMyPersonProfileSchema`, `ListPeopleQuerySchema` (incluindo `'false'` → `false` e rejeição de valores inválidos), normalização de e-mail, conversão de strings vazias em `null` e rejeição de `PATCH` sem nenhum campo.
- **Unitários Backend (`apps/api/src/modules/people/*.spec.ts`, Jest):**
  - Cobertura ≥ 80% em `PeopleService` e `PeopleController`.
  - Casos obrigatórios: criação com auto-vínculo por e-mail, criação sem e-mail, vínculo manual válido, rejeição `404` ao vincular `userId` de outra igreja ou inativo, rejeição `409` para e-mail duplicado na igreja ou `userId` já vinculado, desvínculo manual (`userId: null`), preservação de `userId` ao alterar e-mail de pessoa já vinculada, auto-vínculo idempotente sob concorrência em `getMyProfile`, criação própria em `createMyProfile` (incluindo claim idempotente de `Person` ativa sem vínculo com mesmo e-mail e conflito `409` para usuário já vinculado ou e-mail de cadastro inativo), omissão de `notes` em `getMyProfile`/`createMyProfile`/`updateMyProfile`, bloqueio `403` em `updateMyProfile` para pessoa inativa e `404` quando sem vínculo, soft deactivate/reactivate, paginação e filtros.
- **Integração / E2E (`apps/api/test/people.e2e-spec.ts`, Jest + Supertest):**
  - Sobe a aplicação NestJS com `AuthTokenVerifier` stub determinístico e valida de ponta a ponta:
    - RBAC: `MEMBER` recebe `403` em `GET/POST/PATCH /api/v1/people` e `GET /api/v1/people/linkable-users`, mas consegue acessar `GET/POST/PATCH /api/v1/people/me`.
    - Fluxo completo de pré-cadastro por `LEADER` com e-mail + primeiro acesso do `MEMBER` em `GET /api/v1/people/me` realizando auto-vínculo e permitindo `PATCH /api/v1/people/me` sem expor `notes`.
    - Fluxo completo de autocadastro próprio via `POST /api/v1/people/me` por `MEMBER` sem pré-cadastro, herdando e-mail da conta e bloqueando segunda criação com `409`.
    - Conflitos `409`, validações `422` (incluindo `:id` inválido), soft deactivate/reactivate e isolamento estrito entre duas igrejas (`churchA` vs `churchB`).
- **Frontend (`apps/web/src/features/people/*.spec.tsx`, Vitest + React Testing Library):**
  - Diretório `/people`: renderização de lista, filtros/busca, criação e edição de pessoa com seletor de conta vinculável, desativação/reativação, tratamento de conflito `409` e bloqueio de acesso para `MEMBER`.
  - Meu Perfil `/profile`: estado sem vínculo exibindo formulário "Completar meu cadastro" (`POST /api/v1/people/me`), estado vinculado com edição bem-sucedida de nome/apelido/telefone/gênero (`PATCH /api/v1/people/me`) e estado inativo desabilitado.

---

## Boundaries

- **Always:**
  - Incluir `churchId` explícito em todas as consultas e gravações em `people`.
  - Habilitar `ENABLE ROW LEVEL SECURITY` na migration de `public.people` sem políticas permissivas para `anon`/`authenticated`.
  - Validar body, query params e path params (`:id`) com Zod na fronteira.
  - Omitir `notes` em qualquer endpoint acessível por `MEMBER` (`/people/me`) e na fachada `PersonSummary`.
  - Rodar `pnpm lint`, `pnpm typecheck`, `pnpm build` e `pnpm test` (incluindo `test:e2e`) antes de concluir tarefas.
- **Ask first:**
  - Alterar migrations já aplicadas no banco (`20261217131500_init_identity` ou futuras migrations já publicadas).
  - Adicionar novas dependências de runtime fora das listadas em `Tech Stack`.
  - Alterar contratos públicos já estabilizados do módulo `identity`.
- **Never:**
  - Criar dependência reversa de `identity` para `people` (respeitar direção `identity → people`).
  - Alterar `church_memberships.role` ou criar contas de autenticação a partir do módulo `people`.
  - Adicionar colunas ou regras específicas de louvor (instrumentos, funções, papéis do ministério, escalas) na tabela `people`.
  - Implementar `DELETE` físico de pessoas ou usar `z.coerce.boolean()` para query strings.
  - Remover, pular ou enfraquecer testes para passar o build.

---

## Success Criteria

- [x] Migration `add_people_module` cria `person_gender` e `public.people` com índices, constraints únicas `(church_id, user_id)` e `(church_id, email)` e `ALTER TABLE "public"."people" ENABLE ROW LEVEL SECURITY;`, aplicada sem erros no Supabase.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck` e `prettier --check` nos arquivos do módulo executam com código de saída `0`.
- [x] `pnpm --filter @comuniva/shared test`, `pnpm --filter @comuniva/api test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm --filter @comuniva/web test` passam integralmente sem testes pulados.
- [x] `GET/POST/PATCH /api/v1/people` e `GET /api/v1/people/linkable-users` funcionam para `ADMIN` e `LEADER` e retornam `403 FORBIDDEN` para `MEMBER`.
- [x] `GET /api/v1/people/me` realiza auto-vínculo idempotente por e-mail normalizado para `Person` ativa sem vínculo, retorna `{ person: null }` quando não há vínculo e nunca expõe `notes`.
- [x] `POST /api/v1/people/me` permite ao usuário autenticado sem vínculo criar seu próprio cadastro básico (`fullName`, `displayName`, `phone`, `gender`, herdando o e-mail verificado da conta) ou reivindicar atomicamente `Person` ativa sem vínculo com o mesmo e-mail, retornando `409` se já houver vínculo ou cadastro inativo com o mesmo e-mail.
- [x] `PATCH /api/v1/people/me` atualiza apenas `fullName`, `displayName`, `phone` e `gender` do próprio usuário vinculado, bloqueia com `403` se inativo e retorna `404` se não vinculado.
- [x] Isolamento multi-igreja verificado em E2E: recursos e usuários de outra igreja nunca são listados, lidos, editados ou vinculados.
- [x] Em `apps/web` (viewport mobile 390px e desktop), `ADMIN`/`LEADER` gerenciam pessoas em `/people` e todos os papéis completam/editam seu próprio perfil em `/profile` em `pt-BR`.
- [x] Delta V2 `people-family` entregue (`20261220154000_add_people_family_delta` com `birth_date`, `affiliation`, `person_guardians` e RLS): filtro de vínculo e gestão de responsáveis em `/people`, autogestão de filhos/dependentes com alerta anti-duplicidade em `/profile` e E2E `people-family.e2e-spec.ts` aprovado.

---

## Out of Scope (Deferred)

- **Papéis do ministério de louvor, instrumentos/funções e combinações simultâneas:** pertencem ao módulo `worship-team` (`spec/SPEC-worship-team.md`).
- **Alteração de papel global na igreja (`ADMIN`/`LEADER`/`MEMBER`) e desativação de `User`:** mantidos fora de `people` para respeitar a fronteira com `identity` (poderão entrar em um delta específico de `identity` quando necessário).
- **Código/link de convite único da igreja e mesclagem de duplicados:** evoluções aditivas para a V3+ (`members-full`).
- **Cadastro completo de membresia** (endereço, batismo, estado civil, células, discipulado, financeiro): postergado para V3+ (`members-full`).
- **Fluxo self-service de convite entre cônjuges / aprovação de vínculo entre contas:** hoje o 2º responsável é vinculado pela liderança ou equipe do infantil.
- **Importação em massa (CSV/planilha) e envio de convites por e-mail:** não necessários com o autocadastro em `/profile`; podem ser adicionados em iteração futura sem alterar o schema.
- **Upload de foto própria em `people`:** na V1 o avatar continua vindo da conta vinculada (`linkedUser.avatarUrl`) quando houver.

---

## Resolved Decisions

1. **Vínculo `Person` ↔ `User` e escalabilidade para a igreja toda:** O login em `identity` não cria `Person` silenciosamente, mas o próprio usuário autenticado pode preencher **Completar meu cadastro** em `/profile` (`POST /api/v1/people/me`), evitando que a liderança precise cadastrar ou aprovar ~150 membros 1 por 1 no futuro. Mantém-se o vínculo automático por e-mail normalizado (ao criar/editar pessoa pela liderança ou ao acessar `/people/me`) e a opção de vínculo/desvínculo manual pela liderança (`linkable-users` + `userId` no `POST`/`PATCH`).
2. **Acesso de `MEMBER` em `people`:** Diretório `/people` restrito a `ADMIN` e `LEADER`; `MEMBER` acessa apenas o próprio perfil (`/people/me`) para completar seu cadastro inicial (`POST`) e editar seus campos básicos (`fullName`, `displayName`, `phone`, `gender`), sem acesso ao diretório nem a `notes` e sem entrada automática em ministérios.
3. **Papel global (`ChurchRole`):** Mantido fora de `people` na V1 para preservar a fronteira limpa do mapa de capacidades (`identity → people → worship-team`).
4. **Campo de gênero e dados mínimos:** Utilizar apenas `gender` (`MALE` | `FEMALE`, opcional) em vez de "gênero vocal", mantendo `people` neutro e reutilizável por futuros ministérios, acompanhado de `fullName` (obrigatório), `displayName`, `email`, `phone`, `notes` (interno à liderança) e `isActive` (exclusão lógica).
