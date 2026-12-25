# Spec Delta: People Family, Birth Date & Affiliation (`people-family`) — V2

- **Module id:** `people-family` _(Delta Spec sobre `people` — [SPEC-people.md](./SPEC-people.md))_
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md))
- **Status:** implemented & incorporated into [SPEC-people.md](./SPEC-people.md) (2026-12-20)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)
- **Declaração de Intenção:** [comuniva-v2-kids-holyrics.md](../docs/intent/comuniva-v2-kids-holyrics.md)

---

## Objective

Evoluir a fundação neutra [`people`](./SPEC-people.md) de forma estritamente aditiva e retrocompatível para suportar:

1. **Data de nascimento (`birthDate`)** em `Person` — permitindo cálculo determinístico de idade para salas por faixa etária no `kids-checkin` e futuros recursos de `members-full`.
2. **Classificação de vínculo com a igreja (`affiliation`: `CHURCH` | `VISITOR`)** — evitando que famílias visitantes cadastradas no Ministério Infantil poluam o diretório principal da igreja, mas permitindo promovê-las para `CHURCH` em 1 clique sem duplicar registros.
3. **Vínculos de responsabilidade familiar (`person_guardians`)** — relação muitos-para-muitos entre `dependentPersonId` e `guardianPersonId` (pais, avós, tios, responsáveis autorizados a retirar), suportando 2º responsável (ex.: pai e mãe vinculados à mesma criança) com isolamento multi-igreja e RLS obrigatório.
4. **Autogestão de filhos/dependentes pelos pais em `/profile`** — usuários autenticados com cadastro próprio ativo podem cadastrar e manter dados básicos dos seus filhos sem expor dados de outras famílias, contando com alerta suave anti-duplicidade com proteção de privacidade.
5. **Fachada estável em `PeopleService`** — para que `kids-checkin` (e futuramente `members-full`) consumam pessoas, visitantes e vínculos de responsáveis respeitando a direção unidirecional `identity → people (+ people-family) → kids-checkin`.

---

## Current Behavior

Conforme [SPEC-people.md](./SPEC-people.md):

- `public.people` armazena `fullName`, `displayName`, `gender`, `email`, `phone`, `notes`, `isActive` e vínculo opcional 1:1 por igreja com `users` (`userId`).
- Não existem data de nascimento, diferenciação entre pessoa da igreja e visitante, nem vínculos entre responsáveis e dependentes.
- `/profile` (`GET/POST/PATCH /api/v1/people/me`) gerencia apenas o próprio cadastro do usuário autenticado.
- `/people` (`GET/POST/PATCH /api/v1/people`) é exclusivo de `ADMIN` e `LEADER` e lista todas as pessoas da igreja com filtros de busca, status, gênero e conta vinculada.

---

## New Behavior

### Histórias de Usuário & Critérios de Aceitação

1. **Data de nascimento e vínculo (`CHURCH` vs. `VISITOR`) em `/people` (`ADMIN` e `LEADER`):**
   - Como `ADMIN` ou `LEADER`, quero informar e editar `birthDate` (`AAAA-MM-DD`, opcional, não futura e ≥ `1900-01-01`) e `affiliation` (`CHURCH` = "Da igreja" ou `VISITOR` = "Visitante") em qualquer pessoa da igreja.
   - Na tela `/people`, o filtro de vínculo oferece **Da igreja** (padrão na UI), **Visitantes** e **Todos**, evitando que visitantes do infantil poluam o diretório habitual da igreja. Na API (`GET /api/v1/people`), omitir `?affiliation` continua retornando todos os registros para preservar 100% de retrocompatibilidade.
   - Um visitante pode ser promovido para `CHURCH` via `PATCH /api/v1/people/:id` preservando histórico e vínculos existentes.

2. **Gestão de responsáveis e dependentes pela liderança (`ADMIN` e `LEADER`):**
   - Como `ADMIN` ou `LEADER`, quero consultar os responsáveis e dependentes de qualquer pessoa (`GET /api/v1/people/:id/guardians`), vincular um responsável existente da mesma igreja (`POST /api/v1/people/:id/guardians` — incluindo vincular o 2º responsável/cônjuge em 1 clique), atualizar atributos do vínculo (`relationship`, `isPrimary`, `canPickup`, `notes`) via `PATCH /api/v1/people/:id/guardians/:linkId` e remover um vínculo incorreto (`DELETE /api/v1/people/:id/guardians/:linkId`).
   - O sistema impede auto-vínculo (`dependentPersonId === guardianPersonId` → `422 VALIDATION_ERROR`), vínculos duplicados (`409 CONFLICT`) e vínculos entre igrejas diferentes (`404 NOT_FOUND`).
   - Remover um vínculo `PersonGuardian` remove apenas a associação familiar; nunca apaga fisicamente registros de `Person`.

3. **Autogestão de filhos/dependentes pelos pais em `/profile` (`ADMIN`, `LEADER` e `MEMBER`):**
   - Como usuário autenticado com cadastro próprio ativo em `/profile`, quero informar minha própria `birthDate` (opcional) e gerenciar a seção **Meus Filhos e Dependentes**:
     - **Listar** (`GET /api/v1/people/me/dependents`): retorna todos os dependentes vinculados ao meu `Person` (ordenados por nome), incluindo `coGuardians` (apenas nome de exibição/completo, telefone e parentesco de outros responsáveis vinculados à mesma criança — nunca `notes` internos). Se minha conta ainda não tiver `Person` vinculada, retorna `200 OK` com `{ data: [] }`. Se minha `Person` estiver inativa, retorna `403 FORBIDDEN`.
     - **Cadastrar** (`POST /api/v1/people/me/dependents`): cria a `Person` dependente (`userId: null`, `affiliation: CHURCH`, `isActive: true`) e o vínculo `PersonGuardian` (`isPrimary: true`, `canPickup: true`) na mesma transação. Requer `fullName` e `birthDate` obrigatórios, além de `displayName`, `gender` e `relationship` (padrão `PARENT`) opcionais.
     - **Alerta suave anti-duplicidade com proteção de privacidade:** antes de criar em `POST /api/v1/people/me/dependents`, o serviço verifica pessoas ativas da mesma igreja com a mesma `birthDate` e nome normalizado compatível (`normalizePersonNameForMatch`: igualdade exata do nome completo normalizado, ou mesma combinação de primeiro + último termo quando ambos têm ≥ 2 palavras):
       - Se o candidato **já estiver vinculado** ao ator → `409 CONFLICT` com `details: { reason: 'ALREADY_LINKED_DEPENDENT' }`.
       - Se o candidato existir na igreja sem vínculo com o ator e `confirmNotDuplicate !== true` → `409 CONFLICT` com `details: { reason: 'POSSIBLE_DUPLICATE_DEPENDENT' }` e mensagem orientando a pedir à equipe para vincular como 2º responsável ou confirmar caso seja outra criança — **nunca retornando ID, nome completo ou dados da outra família**.
       - Se `confirmNotDuplicate === true` → cria normalmente (cobrindo homônimos reais).
     - **Editar** (`PATCH /api/v1/people/me/dependents/:dependentId`): permite atualizar apenas `fullName`, `displayName`, `birthDate`, `gender` do dependente e/ou `relationship` do próprio vínculo. Retorna `404 NOT_FOUND` se o dependente não estiver vinculado ao ator na igreja e `403 FORBIDDEN` se o ator ou o dependente estiverem inativos. Nunca expõe ou altera `notes`, `isActive`, `affiliation` ou `userId`.

4. **Isolamento multi-igreja e privacidade:**
   - Todas as consultas, verificações de duplicidade e operações de vínculo filtram explicitamente por `churchId`.
   - `notes` de `Person` e `notes` de `PersonGuardian` nunca são retornados em nenhum endpoint `/api/v1/people/me*` nem em `PersonSummary`.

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

# Testes (todos e por pacote)
pnpm test
pnpm --filter @comuniva/shared test
pnpm --filter @comuniva/api test
pnpm --filter @comuniva/api test:cov
pnpm --filter @comuniva/api test:e2e
pnpm --filter @comuniva/web test

# Banco de dados (Prisma)
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:dev --name add_people_family_delta
pnpm --filter @comuniva/api prisma:migrate:deploy
```

---

## Project Structure (Delta sobre `people`)

Arquivos criados ou atualizados neste delta:

```text
comuniva/
├── packages/shared/src/
│   ├── people.ts                                  # + PersonAffiliation, GuardianRelationship, BirthDateSchema, helpers puros, DTOs e schemas de dependentes/responsáveis
│   └── people.spec.ts                             # + testes unitários dos novos schemas e helpers puros
├── apps/api/
│   ├── prisma/
│   │   ├── schema.prisma                          # + enums PersonAffiliation, GuardianRelationship; + campos em Person; + model PersonGuardian
│   │   └── migrations/
│   │       └── <ts>_add_people_family_delta/
│   │           └── migration.sql                  # ALTER TABLE people + CREATE TABLE person_guardians + CHECKs + índices + ENABLE ROW LEVEL SECURITY
│   ├── src/modules/people/
│   │   ├── people.controller.ts                   # + /me/dependents, /:id/guardians (estáticas antes de :id)
│   │   ├── people.controller.spec.ts              # + testes das novas rotas
│   │   ├── people.service.ts                      # + birthDate, affiliation, dependentes /me, gestão de responsáveis e fachada para módulos dependentes
│   │   └── people.service.spec.ts                 # + testes unitários (cobertura ≥ 80%)
│   └── test/
│       └── people-family.e2e-spec.ts              # E2E Supertest cobrindo dependentes /me, anti-duplicidade, responsáveis, filtros e isolamento multi-igreja
├── apps/web/src/features/people/
│   ├── people-api.ts                              # + chamadas tipadas de /me/dependents e /:id/guardians
│   ├── people-hooks.ts                            # + hooks TanStack Query de dependentes e responsáveis
│   ├── people-helpers.ts                          # + labels pt-BR de vínculo/parentesco e formatação de idade/data
│   ├── people-page.tsx                            # + filtro Da igreja / Visitantes / Todos, badge Visitante/idade e ação Família/Responsáveis
│   ├── person-form-sheet.tsx                      # + campos Data de nascimento e Vínculo com a igreja
│   ├── person-guardians-sheet.tsx                 # NOVO: gestão de responsáveis e dependentes pela liderança (inclui vincular 2º responsável)
│   ├── my-profile-page.tsx                        # + birthDate próprio + seção Meus Filhos e Dependentes
│   ├── dependent-form-sheet.tsx                   # NOVO: cadastro/edição de filho pelo pai/mãe com fluxo de alerta anti-duplicidade
│   ├── people-page.spec.tsx                       # + testes de filtro affiliation e gestão de responsáveis
│   └── my-profile-page.spec.tsx                   # + testes de dependentes e alerta anti-duplicidade
└── spec/
    └── SPEC-people-family.md
```

---

## Data Model & Database Security

### Alterações em `apps/api/prisma/schema.prisma`

```prisma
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
```

Adições ao model `Person` (sem alterar colunas existentes):

```prisma
  birthDate          DateTime?          @map("birth_date") @db.Date
  affiliation        PersonAffiliation  @default(CHURCH)

  guardianLinks      PersonGuardian[]   @relation("DependentGuardianLinks")
  dependentLinks     PersonGuardian[]   @relation("GuardianDependentLinks")

  @@index([churchId, affiliation, isActive, fullName])
  @@index([churchId, birthDate])
```

Novo model `PersonGuardian`:

```prisma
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

Relação inversa em `Church`: `personGuardians PersonGuardian[]`.

### Regras de Banco, Constraints e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório:** A migration SQL deve habilitar explicitamente:
   ```sql
   ALTER TABLE "public"."person_guardians" ENABLE ROW LEVEL SECURITY;
   ```
   sem políticas permissivas para `anon` ou `authenticated`.
2. **Invariantes `CHECK` no banco:**
   - Em `public.people`: `CHECK ("birth_date" IS NULL OR "birth_date" >= DATE '1900-01-01')`. _(A validação de data não futura ocorre na camada de aplicação/serviço para evitar `CHECK` não-imutável com `CURRENT_DATE` no PostgreSQL.)_
   - Em `public.person_guardians`: `CHECK ("dependent_person_id" <> "guardian_person_id")`.
3. **Sem alteração em migrations passadas:** Apenas uma nova migration aditiva (`add_people_family_delta`), mantendo `affiliation = 'CHURCH'` e `birth_date = NULL` para todos os registros existentes em `people`.
4. **Múltiplos responsáveis principais permitidos:** `isPrimary` atua como indicador de contato principal (ex.: pai e mãe podem ambos ser `isPrimary = true`), com ordenação determinística `isPrimary DESC, createdAt ASC`.

---

## API Contracts & Module Boundaries

### Endpoints REST (`/api/v1/people`)

Rotas estáticas (`/me`, `/me/dependents`, `/me/dependents/:dependentId`, `/linkable-users`) devem permanecer declaradas **antes** de `/:id`.

| Método   | Rota                                        | Acesso            | Status Sucesso   | Descrição                                                                                                                                                                                                                                                                                                                                                                                      |
| -------- | ------------------------------------------- | ----------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/people/me`                         | Autenticado       | `200 OK`         | Atualizado: inclui `birthDate` e `affiliation` em `MyPersonProfileDto` (sem `notes`).                                                                                                                                                                                                                                                                                                          |
| `POST`   | `/api/v1/people/me`                         | Autenticado       | `201 Created`    | Atualizado: aceita `birthDate` opcional; sempre cria com `affiliation = CHURCH`.                                                                                                                                                                                                                                                                                                               |
| `PATCH`  | `/api/v1/people/me`                         | Autenticado       | `200 OK`         | Atualizado: aceita `birthDate` opcional (nunca permite alterar `affiliation`).                                                                                                                                                                                                                                                                                                                 |
| `GET`    | `/api/v1/people/me/dependents`              | Autenticado       | `200 OK`         | Lista dependentes vinculados ao `Person` do ator (`{ data: MyDependentDto[] }`, incluindo `coGuardians` sem `notes`). Retorna `{ data: [] }` se ainda sem `Person`; `403` se `Person` inativa.                                                                                                                                                                                                 |
| `POST`   | `/api/v1/people/me/dependents`              | Autenticado       | `201 Created`    | Cria filho/dependente (`fullName`, `birthDate` obrigatórios; `displayName`, `gender`, `relationship` opcionais) + vínculo `PersonGuardian` (`isPrimary: true`, `canPickup: true`). Valida duplicidade com proteção de privacidade (`409` com `reason: 'ALREADY_LINKED_DEPENDENT' \| 'POSSIBLE_DUPLICATE_DEPENDENT'`). Retorna `404` se ator ainda não completou `/profile` e `403` se inativo. |
| `PATCH`  | `/api/v1/people/me/dependents/:dependentId` | Autenticado       | `200 OK`         | Atualiza `fullName`, `displayName`, `birthDate`, `gender` do dependente e/ou `relationship` do vínculo do ator. Retorna `404` se dependente não vinculado ao ator e `403` se ator ou dependente inativos.                                                                                                                                                                                      |
| `GET`    | `/api/v1/people`                            | `ADMIN`, `LEADER` | `200 OK`         | Atualizado: aceita `?affiliation=CHURCH\|VISITOR` e retorna `birthDate` e `affiliation` em cada `PersonDto`.                                                                                                                                                                                                                                                                                   |
| `POST`   | `/api/v1/people`                            | `ADMIN`, `LEADER` | `201 Created`    | Atualizado: aceita `birthDate` opcional e `affiliation` opcional (padrão `CHURCH`).                                                                                                                                                                                                                                                                                                            |
| `PATCH`  | `/api/v1/people/:id`                        | `ADMIN`, `LEADER` | `200 OK`         | Atualizado: aceita `birthDate` e `affiliation` (incluindo promoção `VISITOR → CHURCH`).                                                                                                                                                                                                                                                                                                        |
| `GET`    | `/api/v1/people/:id/guardians`              | `ADMIN`, `LEADER` | `200 OK`         | Retorna `{ guardians: PersonGuardianDto[], dependents: PersonGuardianDto[] }` da pessoa `:id` na igreja atual (`404` se inexistente ou de outra igreja).                                                                                                                                                                                                                                       |
| `POST`   | `/api/v1/people/:id/guardians`              | `ADMIN`, `LEADER` | `201 Created`    | Vincula `guardianPersonId` como responsável da pessoa `:id` (`relationship`, `isPrimary`, `canPickup`, `notes`). `422` se auto-vínculo, `404` se qualquer pessoa não pertencer à igreja, `409` se vínculo já existir.                                                                                                                                                                          |
| `PATCH`  | `/api/v1/people/:id/guardians/:linkId`      | `ADMIN`, `LEADER` | `200 OK`         | Atualiza `relationship`, `isPrimary`, `canPickup` e/ou `notes` do vínculo `:linkId` pertencente ao dependente `:id` na igreja atual.                                                                                                                                                                                                                                                           |
| `DELETE` | `/api/v1/people/:id/guardians/:linkId`      | `ADMIN`, `LEADER` | `204 No Content` | Remove o vínculo familiar `:linkId` do dependente `:id` na igreja atual (`404` se não encontrado).                                                                                                                                                                                                                                                                                             |

### Contratos Compartilhados & Helpers Puros (`packages/shared/src/people.ts`)

- `PersonAffiliation` (`'CHURCH' | 'VISITOR'`) e `PersonAffiliationSchema`
- `GuardianRelationship` (`'PARENT' | 'GRANDPARENT' | 'RELATIVE' | 'AUTHORIZED' | 'OTHER'`) e `GuardianRelationshipSchema`
- `BirthDateSchema`: string `AAAA-MM-DD`, data real no calendário e ano ≥ `1900`
- Helpers puros (testados em `people.spec.ts`):
  - `calculateAgeInYears(birthDate: string, referenceDate: string): number` — cálculo exato de idade sem drift de timezone
  - `isBirthDateNotInFuture(birthDate: string, referenceDate: string): boolean`
  - `normalizePersonNameForMatch(name: string): string` — remove acentos (NFD), converte para minúsculas e colapsa espaços
  - `isLikelySamePersonName(nameA: string, nameB: string): boolean` — compara nome completo normalizado ou primeiro + último token (quando ambos possuem ≥ 2 tokens)
- Adições retrocompatíveis em `PersonDto`, `MyPersonProfileDto` e `PersonSummary`: `birthDate: string | null`, `affiliation: PersonAffiliation`
- Novos DTOs/Schemas: `GuardianLinkPersonSummaryDto`, `PersonGuardianDto`, `PersonGuardiansResponseDto`, `MyDependentGuardianDto`, `MyDependentDto`, `MyDependentsResponseDto`, `CreateMyDependentSchema`, `UpdateMyDependentSchema`, `CreatePersonGuardianSchema`, `UpdatePersonGuardianSchema`

### Fachada Exportada para Módulos Dependentes (`PeopleService`)

Além dos métodos estáveis da V1 (`findSummaryByIdInChurch`, `findSummariesByIdsInChurch`, `listActiveSummariesInChurch` — agora com filtro opcional `affiliation?` sem quebrar chamadores atuais — e `resolvePersonForUser`), `PeopleService` exporta para `kids-checkin` e futuros módulos:

```typescript
// Métodos públicos estáveis adicionais em PeopleService:
// - createPersonForModule(churchId: string, input: CreatePersonInput): Promise<PersonSummary>
// - updatePersonBasicForModule(churchId: string, personId: string, input: UpdatePersonBasicInput): Promise<PersonSummary>
// - listGuardiansForDependentsInChurch(churchId: string, dependentPersonIds: string[]): Promise<PersonGuardianSummary[]>
// - listDependentsForGuardianInChurch(churchId: string, guardianPersonId: string): Promise<PersonGuardianSummary[]>
// - linkGuardianInChurch(churchId: string, dependentPersonId: string, input: CreatePersonGuardianInput): Promise<PersonGuardianDto>
// - unlinkGuardianInChurch(churchId: string, dependentPersonId: string, linkId: string): Promise<void>
```

Módulos dependentes consomem exclusivamente essa fachada — nunca acessam `public.people` ou `public.person_guardians` pulando validações de `churchId` nem expõem `notes` internos.

---

## Frontend UX (`apps/web`)

Textos em `pt-BR`, mobile-first (390px+) mantendo o padrão visual do Comuniva:

1. **Meu Perfil (`/profile` — todos os papéis):**
   - Campo opcional **Data de nascimento** no formulário do próprio perfil.
   - Quando a conta possui `Person` vinculada ativa, exibe logo abaixo a seção **Meus Filhos e Dependentes**:
     - Lista cada dependente com nome, apelido, idade calculada, data de nascimento, parentesco e indicação discreta de outros responsáveis vinculados (ex.: _"Também vinculado a: Maria"_).
     - Botão **Adicionar filho(a)** abre `dependent-form-sheet.tsx` (Nome completo, Apelido, Data de nascimento obrigatória, Gênero, Parentesco).
     - Ao receber `409` com `POSSIBLE_DUPLICATE_DEPENDENT`, exibe alerta âmbar claro dentro do formulário orientando a pedir à equipe do infantil para vincular sua conta como 2º responsável, acompanhado da opção explícita **É outra criança, cadastrar mesmo assim** (reenviando com `confirmNotDuplicate: true`).
     - Botão **Editar** permite atualizar dados básicos do dependente.
2. **Diretório de Pessoas (`/people` — `ADMIN` e `LEADER`):**
   - Filtro **Vínculo** com opções **Da igreja** (padrão na UI), **Visitantes** e **Todos**.
   - Cartões exibem badge discreta **Visitante** (quando `VISITOR`) e idade calculada (quando `birthDate` estiver preenchida).
   - `person-form-sheet.tsx` inclui campos **Data de nascimento** e **Vínculo com a igreja** (`Da igreja` / `Visitante`).
   - Ação **Família / Responsáveis** em cada pessoa abre `person-guardians-sheet.tsx`, listando responsáveis e dependentes e permitindo vincular qualquer pessoa ativa da igreja como responsável (ex.: 2º cônjuge), editar parentesco/`isPrimary`/`canPickup`/observações ou desvincular.

---

## Code Style

Herda integralmente o padrão de [SPEC-people.md](./SPEC-people.md) e [SPEC-identity.md](./SPEC-identity.md): TypeScript estrito sem `any`, Zod nas fronteiras, rotas estáticas antes de `:id`, enums `UPPER_SNAKE_CASE`, textos de UI/erro em `pt-BR` e identificadores técnicos em inglês.

```typescript
// Exemplo de referência: rotas /me/dependents declaradas antes de :id
@Get('me/dependents')
async listMyDependents(@CurrentUser() actor: AuthenticatedContext): Promise<MyDependentsResponseDto> {
  return this.peopleService.listMyDependents(actor);
}

@Post('me/dependents')
@HttpCode(HttpStatus.CREATED)
async createMyDependent(
  @CurrentUser() actor: AuthenticatedContext,
  @Body(new ZodValidationPipe(CreateMyDependentSchema)) input: CreateMyDependentInput,
): Promise<MyDependentDto> {
  return this.peopleService.createMyDependent(actor, input);
}
```

---

## Testing Strategy

- **`@comuniva/shared` (`packages/shared/src/people.spec.ts`, Vitest):** validação de `BirthDateSchema` (datas inválidas e `< 1900`), `calculateAgeInYears` (antes/no dia/após aniversário e ano bissexto), `isBirthDateNotInFuture`, `normalizePersonNameForMatch`, `isLikelySamePersonName`, `CreateMyDependentSchema`, `UpdateMyDependentSchema`, `CreatePersonGuardianSchema`, `ListPeopleQuerySchema` (`affiliation`).
- **Backend Unitários (`apps/api/src/modules/people/*.spec.ts`, Jest — cobertura ≥ 80%):** CRUD com `birthDate` (incluindo rejeição de data futura `422`) e `affiliation`, promoção `VISITOR → CHURCH`, `/me/dependents` (sem perfil, perfil inativo, criação transacional, detecção de duplicidade `ALREADY_LINKED_DEPENDENT` e `POSSIBLE_DUPLICATE_DEPENDENT` sem vazar dados, criação com `confirmNotDuplicate: true`, edição permitida vs. dependente de outro responsável `404`), gestão de `person_guardians` (`422` auto-vínculo, `409` duplicado, `404` outra igreja, atualização e remoção) e métodos de fachada.
- **Backend E2E (`apps/api/test/people-family.e2e-spec.ts`, Jest + Supertest):** fluxo completo pai cadastra filho em `/profile` → mãe tenta cadastrar mesmo filho e recebe alerta sem vazamento de dados → líder vincula mãe como 2ª responsável em `/people/:id/guardians` → mãe passa a enxergar e editar o mesmo filho em `/profile` com `coGuardians` visível e sem `notes`; filtro `?affiliation=VISITOR` + promoção para `CHURCH`; isolamento estrito `churchA` vs `churchB`.
- **Frontend (`apps/web/src/features/people/*.spec.tsx`, Vitest + RTL):** `/profile` com listagem/cadastro/edição de filhos e fluxo de alerta anti-duplicidade; `/people` com filtro `Da igreja` / `Visitantes` / `Todos`, edição de `birthDate`/`affiliation` e `person-guardians-sheet.tsx`.

---

## Boundaries (Delta sobre `SPEC-people.md`)

Herda todos os limites de [SPEC-people.md](./SPEC-people.md#boundaries) e acrescenta:

- **Always:**
  - Habilitar `ENABLE ROW LEVEL SECURITY` em `public.person_guardians` sem políticas permissivas para `anon`/`authenticated`.
  - Garantir `churchId` explícito em toda consulta/gravação de `person_guardians` e validar que dependente e responsável pertencem à mesma igreja.
  - Nunca vazar nome, ID ou responsáveis de outra família na resposta de `POSSIBLE_DUPLICATE_DEPENDENT`.
  - Manter todos os testes existentes da V1 (`identity`, `people`, `worship-team`, `worship-scheduling`, `worship-repertoire`) passando sem regressão.
- **Ask first:**
  - Alterar o comportamento padrão de `GET /api/v1/people` (API) ou quebrar assinaturas públicas de `PeopleService` consumidas por `worship-team`.
- **Never:**
  - Adicionar campos específicos do Ministério Infantil (alergias, cuidados médicos, salas, códigos de check-in) em `public.people` ou `public.person_guardians`.
  - Permitir que `MEMBER` liste outras famílias, veja `notes` internos ou desative/exclua `Person` via `/people/me/dependents`.
  - Criar `CHECK` constraint no PostgreSQL usando `CURRENT_DATE` (não-imutável).

---

## Success Criteria

- [x] Migration aditiva `add_people_family_delta` adiciona `birth_date` e `affiliation` (`DEFAULT 'CHURCH'`) em `public.people`, cria `public.person_guardians` com índices, `CHECK` constraints e `ALTER TABLE "public"."person_guardians" ENABLE ROW LEVEL SECURITY;`, aplicada sem erros no Supabase e sem modificar migrations anteriores.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` e todas as suítes de teste (`@comuniva/shared`, `@comuniva/api` unit + `test:cov` ≥ 80% em `people` + `test:e2e`, `@comuniva/web`) passam com saída `0` e zero testes pulados.
- [x] `ADMIN` e `LEADER` cadastram/editam `birthDate` e `affiliation`, filtram `Da igreja` / `Visitantes` / `Todos` em `/people` e gerenciam vínculos de responsáveis/dependentes (incluindo 2º responsável) via `/api/v1/people/:id/guardians`.
- [x] Usuários autenticados com cadastro ativo em `/profile` gerenciam seus filhos via `/api/v1/people/me/dependents` com proteção de privacidade no alerta `POSSIBLE_DUPLICATE_DEPENDENT` e confirmação explícita `confirmNotDuplicate: true`.
- [x] Isolamento multi-igreja (`churchA` vs `churchB`) verificado em E2E para todas as novas rotas e vínculos familiares.
- [x] Todos os 5 módulos da V1 seguem funcionando sem regressão.

---

## Out of Scope (Deferred)

- **Alergias, cuidados médicos, salas, equipe do infantil, check-in/check-out e avisos no Holyrics:** pertencem aos próximos módulos `kids-checkin` e `holyrics-bridge`.
- **Fluxo self-service de convite entre cônjuges / aprovação de vínculo entre contas:** na V2 o 2º responsável é vinculado pela liderança ou pela equipe do infantil.
- **Mesclagem automática de pessoas duplicadas:** postergada para `members-full` (V3+).
- **Endereço, estado civil, batismo, células, discipulado e financeiro:** postergados para `members-full` (V3+).

---

## Open Questions

Nenhuma no momento — todas as premissas de `people-family` foram confirmadas em 2026-12-19.
