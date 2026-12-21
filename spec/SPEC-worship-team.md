# Spec: Worship Team, Functions & Multi-Role Skills (`worship-team`) — V1

- **Module id:** `worship-team`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md))
- **Status:** approved (2026-12-17)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Modelar e gerenciar a estrutura da equipe do **Ministério de Louvor** no **Comuniva V1**: catálogo configurável por igreja de instrumentos e funções (com sugestões iniciais prontas), vínculo de pessoas cadastradas em `people` à equipe de louvor com papéis de ministério (`LEADER`, `MINISTER`, `MEMBER`), habilidades multi-função com prioridade (`PRIMARY` / `SECONDARY`) e regras individuais de **combinações simultâneas permitidas no mesmo culto** (ex.: `Violão + Vocal`, `Ministro de Louvor + Teclado`).

O módulo fornece o elenco estruturado e tipado que alimentará o motor determinístico de escalas (`worship-scheduling`) e as permissões de repertório (`worship-repertoire`), mantendo isolamento estrito por `church_id`, RLS obrigatório em todas as tabelas `public` e respeito integral à fronteira de `people` (sem duplicar dados pessoais nem vazar anotações privadas).

### Histórias de Usuário & Critérios de Aceitação

1. **Catálogo configurável de instrumentos e funções da igreja:**
   - Como gerente do ministério de louvor (`ADMIN`/`LEADER` global da igreja ou `WorshipTeamRole.LEADER` ativo), quero carregar com 1 clique um conjunto inicial de 8 funções sugeridas (`Ministro de Louvor`, `Vocal`, `Violão`, `Guitarra`, `Teclado`, `Contrabaixo`, `Bateria`, `Mesa de Som`) de forma idempotente, além de criar, renomear, reordenar e desativar/reativar funções (ex.: `Cajón`, `Saxofone`, `Projeção`).
   - Cada função possui uma categoria explícita (`MINISTER`, `VOCAL`, `INSTRUMENT`, `SUPPORT`) para que o solver de `worship-scheduling` identifique automaticamente vagas de ministração, vagas vocais masculinas/femininas (cruzando com `Person.gender`) e vagas instrumentais/apoio sem depender de comparação de texto.
   - Funções usam exclusão lógica (`isActive = false`) para nunca quebrar históricos futuros de escalas.

2. **Gestão de membros da equipe de louvor e papéis do ministério:**
   - Como gerente do louvor, quero adicionar pessoas ativas cadastradas em `people` à equipe de louvor atribuindo um papel no ministério (`LEADER`, `MINISTER` ou `MEMBER`), observações internas do ministério (`notes`) e status ativo/inativo independente do cadastro geral em `people`.
   - O papel do ministério (`LEADER`, `MINISTER`, `MEMBER`) governa permissões no módulo de louvor (e futuramente em escalas/repertório), enquanto a elegibilidade para ser escalado como ministro em um culto é definida pela presença da função de categoria `MINISTER` nas habilidades da pessoa — permitindo que um líder administrativo que apenas toca instrumento não entre automaticamente como ministro na escala, e que um líder que também canta marque essa habilidade.
   - Um usuário com `ChurchRole.MEMBER` global promovido a `WorshipTeamRole.LEADER` ativo pode gerenciar a equipe de louvor, funções, habilidades e combinações simultâneas **sem** ganhar acesso ao diretório geral da igreja (`/people`).

3. **Habilidades multi-função (`PRIMARY` / `SECONDARY`) e combinações simultâneas por pessoa:**
   - Como gerente do louvor, quero atribuir múltiplas funções a cada membro indicando para cada uma se é **Principal (`PRIMARY`)** ou **Reserva (`SECONDARY`)**.
   - Como gerente do louvor, quero configurar **por pessoa** quais pares de funções aquele membro consegue acumular simultaneamente no mesmo culto (ex.: `Ministro de Louvor + Violão`, `Violão + Vocal`), com sugestões rápidas na interface a partir das habilidades marcadas do membro.
   - Uma combinação simultânea só pode referenciar funções ativas da igreja que façam parte das habilidades do próprio membro, e é sempre normalizada como par não-ordenado canônico (`functionAId < functionBId`) para impedir duplicatas `(A, B)` / `(B, A)` e auto-combinações `(A, A)`. Ao remover uma habilidade de um membro, combinações que dependiam dela são removidas atomicamente na mesma transação.

4. **Autogestão de habilidades e visibilidade segura para membros do louvor vs. contas fora do ministério:**
   - Como membro ativo da equipe de louvor (`MEMBER` ou `MINISTER`), quero consultar minhas próprias funções/combinações (`/api/v1/worship-team/me`), atualizar minhas próprias habilidades e combinações simultâneas (`PATCH /api/v1/worship-team/me`, sem alterar papel, status ativo ou `notes`) e visualizar a lista somente-leitura dos colegas ativos da equipe (nome/apelido, papel, funções e combinações — **sem** `notes` administrativos e **sem** dados de contato privados).
   - Como usuário autenticado com papel global `MEMBER` que ainda **não** foi adicionado à equipe de louvor, recebo `{ membership: null, canManage: false }` em `/api/v1/worship-team/me` e `403 FORBIDDEN` nas demais rotas do módulo, garantindo que autocadastros da igreja não exponham a equipe nem concedam acesso ao ministério.

---

## Tech Stack

Herda integralmente a stack de [SPEC-identity.md](./SPEC-identity.md) e [SPEC-people.md](./SPEC-people.md), sem novas dependências de runtime:

- **Backend (`apps/api`):** NestJS 11, Prisma ORM (`@prisma/client`), PostgreSQL (Supabase), `zod`, `@nestjs/swagger`
- **Frontend (`apps/web`):** React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, React Router v7, TanStack Query v5, `lucide-react`
- **Contratos Compartilhados (`packages/shared`):** Schemas Zod, DTOs, `APIError`, `PersonGender`, `PersonSummary`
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

Adições e atualizações previstas para o módulo `worship-team`:

```text
comuniva/
├── packages/
│   └── shared/
│       └── src/
│           ├── index.ts                              # Reexporta ./worship-team
│           ├── worship-team.ts                       # Enums, DTOs, schemas Zod e normalização de slug/pares
│           └── worship-team.spec.ts                  # Testes unitários dos schemas Zod de worship-team
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma                         # Enums e 4 tabelas de worship-team + relações em Church/Person
│   │   │   └── migrations/
│   │   │       └── <ts>_add_worship_team_module/
│   │   │           └── migration.sql                 # Tabelas, índices, CHECK (function_a_id < function_b_id) e RLS nas 4 tabelas
│   │   ├── src/
│   │   │   ├── app.module.ts                         # Registra WorshipTeamModule
│   │   │   └── modules/
│   │   │       ├── people/
│   │   │       │   └── people.service.ts             # Adiciona listActiveSummariesInChurch para pessoas elegíveis (se necessário)
│   │   │       └── worship-team/
│   │   │           ├── worship-team.module.ts        # Importa PeopleModule, exporta WorshipTeamService
│   │   │           ├── worship-team.controller.ts    # Rotas /api/v1/worship-team/*
│   │   │           ├── worship-team.controller.spec.ts
│   │   │           ├── worship-team.service.ts       # Funções, presets, membros, habilidades, combinações e fachada para solver
│   │   │           ├── worship-team.service.spec.ts
│   │   │           └── worship-team.presets.ts       # Catálogo inicial das 8 funções recomendadas + helper de slug
│   │   └── test/
│   │       └── worship-team.e2e-spec.ts              # E2E Supertest (RBAC global vs louvor, presets, skills, combinações, isolamento)
│   └── web/
│       └── src/
│           ├── App.tsx                               # Rota /worship/team sob ProtectedRoute
│           ├── components/
│           │   └── layout/
│           │       └── app-shell.tsx                 # Link "Louvor" (/worship/team) na navegação
│           └── features/
│               ├── home/
│               │   └── home-page.tsx                 # Card de atalho "Equipe de Louvor"
│               └── worship-team/
│                   ├── worship-team-api.ts           # Chamadas tipadas via ApiClient + schemas @comuniva/shared
│                   ├── worship-team-hooks.ts         # Hooks TanStack Query + invalidações
│                   ├── worship-team-helpers.ts       # Labels pt-BR (papéis, categorias, prioridades, sugestões de combinações)
│                   ├── worship-team-page.tsx         # Tela principal (/worship/team): abas Equipe e Funções (ou visão de membro)
│                   ├── worship-member-sheet.tsx      # Modal/Sheet para adicionar/editar membro, habilidades e combinações
│                   ├── worship-function-sheet.tsx    # Modal/Sheet para criar/editar função/instrumento
│                   └── worship-team-page.spec.tsx    # Testes RTL completos (gerente, membro ativo e usuário fora do louvor)
└── spec/
    └── SPEC-worship-team.md
```

---

## Data Model & Database Security

### Modelos Prisma (`worship-team`)

Adições em `apps/api/prisma/schema.prisma`:

```prisma
enum WorshipFunctionCategory {
  MINISTER
  VOCAL
  INSTRUMENT
  SUPPORT

  @@map("worship_function_category")
}

enum WorshipTeamRole {
  LEADER
  MINISTER
  MEMBER

  @@map("worship_team_role")
}

enum WorshipSkillPriority {
  PRIMARY
  SECONDARY

  @@map("worship_skill_priority")
}

model WorshipFunction {
  id           String                  @id @default(uuid()) @db.Uuid
  churchId     String                  @map("church_id") @db.Uuid
  name         String                  @db.VarChar(80)
  slug         String                  @db.VarChar(80)
  category     WorshipFunctionCategory
  displayOrder Int                     @default(0) @map("display_order")
  isActive     Boolean                 @default(true) @map("is_active")
  createdAt    DateTime                @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt    DateTime                @updatedAt @map("updated_at") @db.Timestamptz(6)

  church               Church                            @relation(fields: [churchId], references: [id], onDelete: Restrict)
  memberSkills         WorshipMemberSkill[]
  combinationsAsFirst  WorshipMemberAllowedCombination[] @relation("CombinationFunctionA")
  combinationsAsSecond WorshipMemberAllowedCombination[] @relation("CombinationFunctionB")

  @@unique([churchId, slug])
  @@index([churchId, isActive, displayOrder, name])
  @@map("worship_functions")
}

model WorshipTeamMember {
  id        String          @id @default(uuid()) @db.Uuid
  churchId  String          @map("church_id") @db.Uuid
  personId  String          @map("person_id") @db.Uuid
  role      WorshipTeamRole @default(MEMBER)
  isActive  Boolean         @default(true) @map("is_active")
  notes     String?         @db.Text
  createdAt DateTime        @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime        @updatedAt @map("updated_at") @db.Timestamptz(6)

  church              Church                            @relation(fields: [churchId], references: [id], onDelete: Restrict)
  person              Person                            @relation(fields: [personId], references: [id], onDelete: Restrict)
  skills              WorshipMemberSkill[]
  allowedCombinations WorshipMemberAllowedCombination[]

  @@unique([churchId, personId])
  @@index([churchId, isActive])
  @@index([personId])
  @@map("worship_team_members")
}

model WorshipMemberSkill {
  id           String               @id @default(uuid()) @db.Uuid
  churchId     String               @map("church_id") @db.Uuid
  teamMemberId String               @map("team_member_id") @db.Uuid
  functionId   String               @map("function_id") @db.Uuid
  priority     WorshipSkillPriority
  createdAt    DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt    DateTime             @updatedAt @map("updated_at") @db.Timestamptz(6)

  church     Church            @relation(fields: [churchId], references: [id], onDelete: Restrict)
  teamMember WorshipTeamMember @relation(fields: [teamMemberId], references: [id], onDelete: Cascade)
  function   WorshipFunction   @relation(fields: [functionId], references: [id], onDelete: Restrict)

  @@unique([teamMemberId, functionId])
  @@index([churchId, functionId, priority])
  @@index([teamMemberId])
  @@map("worship_member_skills")
}

model WorshipMemberAllowedCombination {
  id           String   @id @default(uuid()) @db.Uuid
  churchId     String   @map("church_id") @db.Uuid
  teamMemberId String   @map("team_member_id") @db.Uuid
  functionAId  String   @map("function_a_id") @db.Uuid
  functionBId  String   @map("function_b_id") @db.Uuid
  createdAt    DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  church     Church            @relation(fields: [churchId], references: [id], onDelete: Restrict)
  teamMember WorshipTeamMember @relation(fields: [teamMemberId], references: [id], onDelete: Cascade)
  functionA  WorshipFunction   @relation("CombinationFunctionA", fields: [functionAId], references: [id], onDelete: Restrict)
  functionB  WorshipFunction   @relation("CombinationFunctionB", fields: [functionBId], references: [id], onDelete: Restrict)

  @@unique([teamMemberId, functionAId, functionBId])
  @@index([churchId, teamMemberId])
  @@index([functionAId])
  @@index([functionBId])
  @@map("worship_member_allowed_combinations")
}
```

Relações inversas adicionadas sem alterar tabelas existentes:

- Em `Church`: `worshipFunctions`, `worshipTeamMembers`, `worshipMemberSkills`, `worshipMemberAllowedCombinations`
- Em `Person`: `worshipTeamMembers WorshipTeamMember[]`

### Regras de Banco, Invariantes e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório em todas as 4 tabelas novas:**
   ```sql
   ALTER TABLE "public"."worship_functions" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_team_members" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_member_skills" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_member_allowed_combinations" ENABLE ROW LEVEL SECURITY;
   ```
   sem políticas permissivas para `anon` ou `authenticated`.
2. **Ordenação canônica no banco para combinações simultâneas:**
   A migration inclui constraint SQL explícita:
   ```sql
   ALTER TABLE "public"."worship_member_allowed_combinations"
     ADD CONSTRAINT "worship_member_allowed_combinations_order_check"
     CHECK ("function_a_id" < "function_b_id");
   ```
   combinada com `@@unique([teamMemberId, functionAId, functionBId])`, garantindo unicidade absoluta de pares não-ordenados e impedindo auto-combinações `(A, A)`.
3. **Índices em todas as FKs e padrões de consulta do solver:**
   - `(church_id, is_active, display_order, name)` em `worship_functions`.
   - `(church_id, is_active)` e `(person_id)` em `worship_team_members`.
   - `(church_id, function_id, priority)` e `(team_member_id)` em `worship_member_skills`.
   - `(church_id, team_member_id)`, `(function_a_id)` e `(function_b_id)` em `worship_member_allowed_combinations`.
4. **Integridade referencial:** `ON DELETE RESTRICT` para `church_id`, `person_id` e `function_id` (exclusão lógica via `is_active`); `ON DELETE CASCADE` apenas para registros filhos dependentes (`skills`, `allowed_combinations`) de `team_member_id`.

---

## API Contracts & Module Boundaries

### Regras de Autorização (`worship-team`)

- **Gerente do louvor (`canManage`):**
  - `actor.role === ChurchRole.ADMIN || actor.role === ChurchRole.LEADER` (liderança global em `church_memberships`), **OU**
  - Existe `WorshipTeamMember` ativo na igreja para a `Person` vinculada ao `actor` (resolvida via `PeopleService.resolvePersonForUser`) com `role === WorshipTeamRole.LEADER` e `Person.isActive === true`.
- **Visualizador do louvor (`canViewTeam`):**
  - `canManage === true`, **OU**
  - Existe `WorshipTeamMember` ativo na igreja para a `Person` vinculada ao `actor` com `Person.isActive === true` (`MEMBER` ou `MINISTER`).
- **Usuário fora do louvor:**
  - Pode chamar `GET /api/v1/worship-team/me` (recebendo `{ membership: null, canManage: false }`); todas as demais rotas retornam `403 FORBIDDEN`.

#### Matriz de Papéis no Ministério (`WorshipTeamRole`) e Fronteira com Próximos Módulos

| Papel em `worship-team`                     | Neste módulo (`worship-team`)                                                   | Em `worship-scheduling`                                                       | Em `worship-repertoire`                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **`LEADER`** _(ou `ADMIN`/`LEADER` global)_ | Gerencia funções, membros, habilidades e combinações simultâneas                | Configura cultos/vagas, cadastra restrições por membros, gera e edita escalas | Gerencia catálogo de músicas e repertório de **qualquer culto**                                                           |
| **`MINISTER`**                              | Visualiza próprias funções/combinações e colegas ativos da equipe (sem `notes`) | Envia próprias restrições/preferências e consulta escalas                     | **Inclui e edita músicas/tons do repertório dos cultos em que estiver escalado** (além de consultar/alimentar o catálogo) |
| **`MEMBER`**                                | Visualiza próprias funções/combinações e colegas ativos da equipe (sem `notes`) | Envia próprias restrições/preferências e consulta escalas                     | Consulta repertório, letras, tons e links de cifras/referências                                                           |

### Presets Iniciais de Funções (`seed-defaults`)

| Nome               | Slug                 | Categoria    | Ordem |
| ------------------ | -------------------- | ------------ | ----- |
| Ministro de Louvor | `ministro-de-louvor` | `MINISTER`   | `10`  |
| Vocal              | `vocal`              | `VOCAL`      | `20`  |
| Violão             | `violao`             | `INSTRUMENT` | `30`  |
| Guitarra           | `guitarra`           | `INSTRUMENT` | `40`  |
| Teclado            | `teclado`            | `INSTRUMENT` | `50`  |
| Contrabaixo        | `contrabaixo`        | `INSTRUMENT` | `60`  |
| Bateria            | `bateria`            | `INSTRUMENT` | `70`  |
| Mesa de Som        | `mesa-de-som`        | `SUPPORT`    | `80`  |

### Regras de Habilidades & Combinações Simultâneas

- Ao criar ou atualizar um membro com `skills`:
  - Não permite `functionId` duplicado na lista (`422 VALIDATION_ERROR`).
  - Todas as funções referenciadas devem existir na `churchId` atual (`404 NOT_FOUND` se inexistente ou de outra igreja) e estar ativas ao serem adicionadas (`422 VALIDATION_ERROR` se função inativa for adicionada pela primeira vez).
- Ao criar ou atualizar `allowedCombinations`:
  - Cada par `{ functionAId, functionBId }` é rejeitado se `functionAId === functionBId` (`422 VALIDATION_ERROR`), normalizado para `[min, max]` e deduplicado.
  - Ambas as funções do par devem pertencer ao conjunto final de habilidades (`skills`) daquele membro (`422 VALIDATION_ERROR` caso contrário).
  - Em `PATCH /members/:id`: se apenas `skills` for enviado (sem `allowedCombinations`), combinações existentes que referenciem funções removidas são limpas automaticamente na mesma transação.

### Endpoints REST (`/api/v1/worship-team`)

Todas as rotas exigem autenticação via `JwtAuthGuard` global. Rotas estáticas (`/me`, `/functions/seed-defaults`, `/eligible-people`) são declaradas antes de `:id`.

| Método  | Rota                                           | Acesso                 | Status        | Descrição                                                                                                                                                                                                                                                                |
| ------- | ---------------------------------------------- | ---------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`   | `/api/v1/worship-team/me`                      | Autenticado            | `200 OK`      | Retorna `{ membership: WorshipTeamMemberPublicDto \| null, canManage: boolean }` do ator na igreja atual. Nunca expõe `notes`.                                                                                                                                           |
| `PATCH` | `/api/v1/worship-team/me`                      | Membro ativo do louvor | `200 OK`      | Atualiza apenas `skills` e `allowedCombinations` do próprio membro ativo (com as mesmas regras transacionais e sem expor `notes`, sem alterar `role`, `isActive` ou `notes`). Retorna `403` para quem não é membro ativo.                                                |
| `GET`   | `/api/v1/worship-team/functions`               | `canViewTeam`          | `200 OK`      | Retorna `{ data: WorshipFunctionDto[] }` ordenado por `displayOrder ASC, name ASC`. Aceita `?isActive=true\|false` (para não-gerentes, força `isActive=true`).                                                                                                           |
| `POST`  | `/api/v1/worship-team/functions`               | `canManage`            | `201 Created` | Cria função/instrumento (`name`, `category`, `displayOrder?`), gerando `slug` único na igreja (`409 CONFLICT` se duplicado).                                                                                                                                             |
| `POST`  | `/api/v1/worship-team/functions/seed-defaults` | `canManage`            | `200 OK`      | Cria de forma idempotente as 8 funções padrão na igreja e retorna `{ createdCount: number, data: WorshipFunctionDto[] }`.                                                                                                                                                |
| `PATCH` | `/api/v1/worship-team/functions/:id`           | `canManage`            | `200 OK`      | Atualiza `name`, `category`, `displayOrder` e/ou `isActive` (`404` se fora da igreja, `409` se novo `slug` colidir).                                                                                                                                                     |
| `GET`   | `/api/v1/worship-team/eligible-people`         | `canManage`            | `200 OK`      | Retorna `{ data: EligibleWorshipPersonDto[] }` com pessoas ativas da igreja ainda não vinculadas a `worship_team_members` (`?search=`), contendo apenas `{ id, fullName, displayName, gender }`.                                                                         |
| `GET`   | `/api/v1/worship-team/members`                 | `canViewTeam`          | `200 OK`      | Retorna `{ data: WorshipTeamMemberDto[] }` (ou sem `notes` para não-gerentes) com filtros `?search`, `?role`, `?functionId`, `?isActive` (não-gerentes veem apenas `isActive=true` e pessoas ativas). Ordenado por nome da pessoa `ASC`.                                 |
| `POST`  | `/api/v1/worship-team/members`                 | `canManage`            | `201 Created` | Adiciona `Person` ativa da igreja ao ministério (`personId`, `role`, `notes?`, `skills`, `allowedCombinations`). Retorna `404` se pessoa/função não pertence à igreja, `409` se pessoa já está na equipe e `422` para pessoa inativa ou combinação fora das habilidades. |
| `GET`   | `/api/v1/worship-team/members/:id`             | `canManage`            | `200 OK`      | Retorna detalhes completos de `WorshipTeamMemberDto` na igreja (`404` se fora da igreja).                                                                                                                                                                                |
| `PATCH` | `/api/v1/worship-team/members/:id`             | `canManage`            | `200 OK`      | Atualiza `role`, `isActive`, `notes`, e/ou substitui `skills` e `allowedCombinations` atomicamente em transação.                                                                                                                                                         |

### Contratos Compartilhados (`packages/shared/src/worship-team.ts`)

- Enums: `WorshipFunctionCategory`, `WorshipTeamRole`, `WorshipSkillPriority` + schemas Zod.
- Helper puro `canonicalizeFunctionPair(a, b)` e `slugifyWorshipFunctionName(name)`.
- DTOs:
  - `WorshipFunctionDto`: `{ id, churchId, name, slug, category, displayOrder, isActive, createdAt, updatedAt }`
  - `WorshipMemberSkillDto`: `{ id, functionId, functionName, functionSlug, functionCategory, priority }`
  - `WorshipAllowedCombinationDto`: `{ id, functionAId, functionAName, functionBId, functionBName }`
  - `WorshipTeamPersonRefDto`: `{ id, fullName, displayName, gender, isActive, hasLinkedUser }`
  - `WorshipTeamMemberDto`: `{ id, churchId, personId, person, role, isActive, notes, skills, allowedCombinations, createdAt, updatedAt }` (`notes: string | null` sempre `null` / omitido em `WorshipTeamMemberPublicDto` para não-gerentes!)
  - `MyWorshipTeamResponseDto`: `{ membership: WorshipTeamMemberPublicDto | null, canManage: boolean }`
  - `EligibleWorshipPersonDto`: `{ id, fullName, displayName, gender }`
- Inputs & Queries: `CreateWorshipFunctionSchema`, `UpdateWorshipFunctionSchema`, `ListWorshipFunctionsQuerySchema`, `CreateWorshipTeamMemberSchema`, `UpdateWorshipTeamMemberSchema`, `UpdateMyWorshipSkillsSchema`, `ListWorshipTeamMembersQuerySchema`, `EligibleWorshipPeopleQuerySchema`.

### Interfaces Exportadas para Módulos Dependentes (`worship-scheduling` e `worship-repertoire`)

`WorshipTeamModule` exporta `WorshipTeamService` com esta superfície estável:

```typescript
export interface WorshipActorAccess {
  personId: string | null;
  teamMemberId: string | null;
  teamRole: WorshipTeamRole | null;
  isTeamMemberActive: boolean;
  canManageWorshipTeam: boolean;
  canViewWorshipTeam: boolean;
}

export interface WorshipRosterMember {
  teamMemberId: string;
  personId: string;
  fullName: string;
  displayName: string | null;
  gender: PersonGender | null;
  role: WorshipTeamRole;
  skills: Array<{
    functionId: string;
    functionName: string;
    category: WorshipFunctionCategory;
    priority: WorshipSkillPriority;
  }>;
  allowedCombinations: Array<{
    functionAId: string;
    functionBId: string;
  }>;
}

// Métodos públicos estáveis em WorshipTeamService:
// - resolveActorAccess(actor: AuthenticatedContext): Promise<WorshipActorAccess>
// - listActiveFunctionsInChurch(churchId: string): Promise<WorshipFunctionDto[]>
// - listActiveRosterForScheduling(churchId: string): Promise<WorshipRosterMember[]>
```

---

## Frontend UX (`apps/web`)

Todos os textos visíveis em `pt-BR`, design mobile-first (390px+) coerente com os tokens de `apps/web/src/index.css`:

1. **`AppShell` e `HomePage`:**
   - Adiciona o item de navegação **Louvor** (`/worship/team`) no `AppShell` e o cartão **Equipe de Louvor** na `HomePage` (exibidos para gerentes e membros ativos do louvor, ou mantendo acesso seguro na rota `/worship/team`).
2. **Tela Equipe de Louvor (`/worship/team`):**
   - Consulta `GET /api/v1/worship-team/me` primeiro para descobrir `canManage` e `membership`.
   - **Usuário fora do louvor (`!canManage && membership === null`):** exibe cartão acolhedor explicando que a conta ainda não foi adicionada à equipe de louvor da igreja (com atalho para `/profile` para completar o cadastro de pessoa se ainda não tiver feito).
   - **Visão de Membro (`!canManage && membership !== null`):**
     - Cartão de destaque **Minhas funções no louvor** (papel, badges de funções **Principal** / **Reserva**, combinações simultâneas permitidas e botão **Editar minhas funções** abrindo o modal em modo autogestão sem papel/notas/status).
     - Lista somente-leitura de colegas ativos da equipe (busca por nome + filtro por função).
   - **Visão de Gerente (`canManage === true`):** duas abas claras:
     - **Aba 1 — Equipe:**
       - Botão **Adicionar membro**, busca por nome/apelido e filtros por **Papel** (`Todos`, `Líder`, `Ministro`, `Membro`), **Função** (carregada das funções da igreja) e **Status** (`Ativos` padrão, `Inativos`, `Todos`).
       - Cards responsivos exibindo nome/apelido, gênero, badge de papel (`Líder` / `Ministro` / `Membro`), status (`Ativo` / `Inativo`), chips de habilidades (verde para **Principal**, neutro para **Reserva**), chips de combinações simultâneas (ex.: `Violão + Vocal`), notas internas e ações **Editar** / **Desativar-Reativar**.
       - **`WorshipMemberSheet`:** seleção de pessoa elegível (na criação, carregada de `/eligible-people`, com aviso caso não haja pessoas elegíveis), seletor de papel no louvor, lista de funções ativas com checkbox + escolha **Principal / Reserva**, seção **Combinações simultâneas permitidas no mesmo culto** (gerando automaticamente os pares elegíveis a partir das 2+ habilidades marcadas, destacando combinações comuns sugeridas como `Ministro + Instrumento`, `Ministro + Vocal` e `Instrumento + Vocal`), campo de observações internas e toggle `Ativo` na edição.
     - **Aba 2 — Funções e Instrumentos:**
       - Botões **Carregar funções padrão** (idempotente) e **Nova função**.
       - Lista ordenada exibindo nome, categoria (`Ministração`, `Vocal`, `Instrumento`, `Apoio`), ordem de exibição, status (`Ativa` / `Inativa`) e ações **Editar** / **Desativar-Reativar**.
       - **`WorshipFunctionSheet`:** campos Nome, Categoria (`MINISTER`, `VOCAL`, `INSTRUMENT`, `SUPPORT`), Ordem de exibição e status ativo (na edição).

---

## Code Style

Segue integralmente [SPEC-identity.md](./SPEC-identity.md) e [SPEC-people.md](./SPEC-people.md):

- TypeScript estrito (`strict: true`, proibido `any`).
- Validação Zod na fronteira (`ZodValidationPipe` em `@Body`, `@Query`, `@Param`).
- Queries booleanas convertidas com parser explícito (`'true'`/`'false'`, nunca `z.coerce.boolean()`).
- Operações de escrita compostas (`createMember`, `updateMember` com `skills` + `allowedCombinations`) executadas em transação Prisma (`prisma.$transaction`) garantindo atomicidade.
- Textos de UI e mensagens de erro em `pt-BR`; identificadores técnicos, rotas e colunas em inglês.

```typescript
// Exemplo de referência: canonicalização de par de combinações simultâneas
export function canonicalizeFunctionPair(
  a: string,
  b: string,
): { functionAId: string; functionBId: string } {
  return a < b ? { functionAId: a, functionBId: b } : { functionAId: b, functionBId: a };
}
```

---

## Testing Strategy

- **Schemas Compartilhados (`packages/shared/src/worship-team.spec.ts`, Vitest):**
  - Validação de `slugifyWorshipFunctionName` (acentos pt-BR: `Violão` → `violao`, `Mesa de Som` → `mesa-de-som`), `canonicalizeFunctionPair`, rejeição de habilidades duplicadas, rejeição de auto-combinação `(A, A)`, rejeição de combinação com função fora de `skills` e validação de queries booleanas.
- **Unitários Backend (`apps/api/src/modules/worship-team/*.spec.ts`, Jest):**
  - Cobertura ≥ 80% em `WorshipTeamService` e `WorshipTeamController`.
  - Casos obrigatórios: idempotência de `seedDefaults`, criação/edição de funções e conflito `409` por slug, autorização híbrida (`ChurchRole.ADMIN`/`LEADER` global vs `WorshipTeamRole.LEADER` com `ChurchRole.MEMBER` vs membro comum vs usuário fora do louvor), adição de membro validando `Person` ativa da igreja, rejeição de combinações fora das habilidades, limpeza automática de combinações órfãs ao remover habilidade no `PATCH`, canonicalização `(B, A) → (A, B)`, omissão de `notes` para não-gerentes e retorno estruturado de `listActiveRosterForScheduling`.
- **Integração / E2E (`apps/api/test/worship-team.e2e-spec.ts`, Jest + Supertest):**
  - Sobe `AppModule` com `InMemoryPrismaService` + stub `AuthTokenVerifier`:
    - `seed-defaults` idempotente (2ª chamada cria `0` novos itens).
    - `ADMIN` cria membro com `WorshipTeamRole.LEADER` (mesmo sendo `ChurchRole.MEMBER` global) → esse líder consegue gerenciar funções e adicionar outros membros, mas continua recebendo `403` em `/api/v1/people`!
    - Membro comum do louvor acessa `/me`, `/functions` e `/members` (vendo apenas colegas ativos e sem `notes`), mas recebe `403` em `POST`/`PATCH` e `/eligible-people`.
    - Usuário fora do louvor recebe `{ membership: null, canManage: false }` em `/me` e `403` nas demais rotas.
    - Combinação `(B, A)` é persistida de forma canônica e removida automaticamente quando uma das habilidades é retirada; isolamento multi-igreja (`churchA` vs `churchB`) retorna `404` e nunca vaza funções, pessoas elegíveis ou membros.
- **Frontend (`apps/web/src/features/worship-team/worship-team-page.spec.tsx`, Vitest + RTL):**
  - Visão de usuário fora do louvor (estado informativo sem chamadas administrativas).
  - Visão de membro comum (minhas funções + colegas ativos sem `notes` nem botões de edição).
  - Visão de gerente: carregar funções padrão, criar função, adicionar membro elegível com habilidades `PRIMARY`/`SECONDARY` e combinação simultânea sugerida, editar membro, filtrar por papel/função/status e desativar/reativar.

---

## Boundaries

- **Always:**
  - Incluir `churchId` explícito em todas as consultas e gravações das 4 tabelas de `worship-team`.
  - Habilitar `ENABLE ROW LEVEL SECURITY` nas 4 tabelas na migration SQL sem políticas permissivas para `anon`/`authenticated`.
  - Consumir dados de pessoas através da fronteira de `PeopleModule` (`PeopleService`) respeitando direção `identity → people → worship-team`.
  - Validar todas as entradas com Zod na fronteira e executar atualizações de habilidades/combinações em transação atômica.
  - Omitir `notes` administrativos para não-gerentes.
- **Ask first:**
  - Alterar migrations já aplicadas (`init_identity`, `add_people_module`).
  - Adicionar novas dependências de runtime fora da stack aprovada.
  - Mudar contratos públicos já estabilizados de `identity` ou `people`.
- **Never:**
  - Criar dependência reversa de `people` ou `identity` para `worship-team`.
  - Implementar cultos, restrições mensais, solver ou repertório dentro de `worship-team` (pertencem a `worship-scheduling` e `worship-repertoire`).
  - Usar exclusão física (`DELETE`) para funções ou membros da equipe (usar `isActive = false`).
  - Remover, pular ou afrouxar testes para passar o build.

---

## Success Criteria

- [x] Migration `add_worship_team_module` cria os 3 enums, as 4 tabelas (`worship_functions`, `worship_team_members`, `worship_member_skills`, `worship_member_allowed_combinations`), índices, `CHECK ("function_a_id" < "function_b_id")` e `ENABLE ROW LEVEL SECURITY` nas 4 tabelas, aplicada sem erros no Supabase.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck` e `prettier --check` nos arquivos do módulo executam com código de saída `0`.
- [x] `pnpm --filter @comuniva/shared test`, `pnpm --filter @comuniva/api test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm --filter @comuniva/web test` passam integralmente sem testes pulados, com cobertura ≥ 80% no módulo `worship-team`.
- [x] `POST /api/v1/worship-team/functions/seed-defaults` é idempotente e cria os 8 presets recomendados com categorias corretas (`MINISTER`, `VOCAL`, `INSTRUMENT`, `SUPPORT`).
- [x] Autorização validada em E2E: `ChurchRole.ADMIN`/`LEADER` global e `WorshipTeamRole.LEADER` ativo gerenciam o louvor; `WorshipTeamRole.MEMBER`/`MINISTER` visualizam apenas dados ativos sem `notes`; contas fora do louvor recebem `403` (e `{ membership: null, canManage: false }` em `/me`).
- [x] Habilidades (`PRIMARY`/`SECONDARY`) e combinações simultâneas por pessoa validam pertencimento, normalizam pares `(A, B)` canonicamente e limpam combinações órfãs ao remover habilidades.
- [x] Isolamento multi-igreja verificado em E2E entre `churchA` e `churchB`.
- [x] Em `apps/web` (mobile 390px e desktop), gerentes configuram funções, membros, habilidades e combinações em `/worship/team` e membros visualizam suas funções e colegas em `pt-BR`.

---

## Out of Scope (Deferred)

- **Cultos do mês, restrições/preferências, vagas por culto e solver determinístico (A/B/C):** pertencem ao próximo módulo `worship-scheduling` (`spec/SPEC-worship-scheduling.md`).
- **Catálogo de canções, repertório por culto e memória de tom por ministro:** pertencem ao módulo `worship-repertoire` (`spec/SPEC-worship-repertoire.md`).
- **Regras globais da igreja para combinações simultâneas com herança/sobrescrita:** na V1 a configuração é por pessoa com sugestões rápidas na interface; regras globais podem ser adicionadas de forma aditiva no futuro se necessário.
- **Gestão de papéis globais da igreja (`ADMIN`/`LEADER`/`MEMBER`):** mantida fora de `worship-team` (delta futuro de `identity`).
- **Outros ministérios (ex.: `kids-holyrics`):** módulos independentes futuros sobre a mesma base `people`.

---

## Resolved Decisions

1. **Catálogo de funções/instrumentos:** Lista configurável por igreja com 8 sugestões iniciais carregáveis de forma idempotente (`Ministro de Louvor`, `Vocal`, `Violão`, `Guitarra`, `Teclado`, `Contrabaixo`, `Bateria`, `Mesa de Som`), categorizadas em `MINISTER`, `VOCAL`, `INSTRUMENT` e `SUPPORT` (permitindo ao solver separar vocais M/F via `Person.gender`).
2. **Papel no ministério vs. função de Ministrar:** Papel único hierárquico (`LEADER`, `MINISTER`, `MEMBER`) para permissões do ministério + função de categoria `MINISTER` nas habilidades para controlar quem entra como ministro nas escalas.
3. **Prioridade multi-função:** Dois níveis claros — Principal (`PRIMARY`) e Reserva (`SECONDARY`).
4. **Combinações simultâneas permitidas no mesmo culto:** Configuráveis por pessoa (armazenadas como pares canônicos `function_a_id < function_b_id` validados contra as habilidades do membro), com sugestões comuns na UI (ex.: `Ministro + Instrumento`, `Instrumento + Vocal`).
