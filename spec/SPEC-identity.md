# Spec: Identity & Platform Foundation (`identity`) — V1

- **Module id:** `identity`
- **Depends on:** —
- **Status:** approved (2026-12-17)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Estabelecer a fundação técnica e de identidade do **Comuniva V1**: um monorepo TypeScript (`apps/api`, `apps/web`, `packages/shared`) pronto para rodar gratuitamente na fase inicial e migrar via Docker para uma VPS própria sem retrabalho, expondo uma API REST versionada (`/api/v1`) com Swagger/OpenAPI, persistência PostgreSQL via Prisma ORM isolada por `church_id` e autenticação desacoplada via **Google OAuth (Gmail)** e **Magic Link/OTP por e-mail** (Supabase Auth).

### Histórias de Usuário & Critérios de Aceitação

1. **Bootstrap inicial da igreja e do primeiro administrador:**
   - Como desenvolvedor/líder implantando o sistema para a igreja local, quero executar um comando de seed idempotente (guiado por variáveis de ambiente) para criar a igreja inicial (`Church`) e o primeiro usuário `ADMIN` (`User` + `ChurchMembership`), podendo reexecutá-lo sem duplicar registros.
2. **Acesso pelo celular via Google (Gmail) ou Magic Link/OTP:**
   - Como membro ou líder da equipe de louvor, quero acessar a tela de login responsiva pelo navegador do celular e entrar com minha conta **Google (Gmail)** ou via **link mágico/código por e-mail**, sendo autenticado de forma segura sem precisar lembrar outra senha.
3. **Resolução de sessão, igreja e papel na API REST:**
   - Como cliente (`apps/web` hoje ou `apps/mobile` no futuro), ao enviar `Authorization: Bearer <jwt>` para `GET /api/v1/auth/me`, quero receber os dados do usuário autenticado, da igreja atual e do seu papel (`ADMIN`, `LEADER`, `MEMBER`) derivados exclusivamente do banco de dados (`church_memberships`), nunca de `user_metadata` editável do JWT.
4. **Vínculo automático ou autocadastro seguro no primeiro login:**
   - Como líder que pré-cadastrou o e-mail de um membro, quando esse membro fizer o primeiro login via Google ou Magic Link/OTP com o mesmo e-mail verificado, quero que a API vincule automaticamente o `authUserId` (`sub`) ao registro existente em `users` e preserve seu papel já atribuído.
   - Como membro da igreja que ainda não foi pré-cadastrado, quando eu fizer o primeiro login com e-mail verificado, quero que a API realize **autocadastro idempotente** criando `User` + `ChurchMembership` com papel `MEMBER` na igreja local (`DEFAULT_CHURCH_SLUG`), sem conceder acesso automático a nenhum ministério até que um líder me adicione (ex.: `worship-team` ou futuros ministérios como `kids`).
   - Requisições concorrentes no primeiro login devem ser tratadas de forma idempotente (respeitando constraints únicas) para nunca falharem com erro `500`.
   - Usuários desativados (`isActive = false`) recebem `403 USER_INACTIVE` e tokens com e-mail não verificado recebem `403 EMAIL_NOT_VERIFIED`.
5. **Verificação de saúde e documentação de contrato:**
   - Como operador da aplicação (em plataforma gratuita ou VPS), quero consultar `GET /api/v1/health` para confirmar se a API e o PostgreSQL estão saudáveis e consultar `/api/docs` (quando habilitado por ambiente) para inspecionar os contratos OpenAPI.

---

## Tech Stack

- **Runtime & Gerenciador:** Node.js 22+ LTS, TypeScript 5.x (`strict: true`), `pnpm` workspaces
- **Backend (`apps/api`):** NestJS 11, `@nestjs/config`, `@nestjs/swagger`, Prisma ORM (`@prisma/client`, `prisma`), PostgreSQL (conexão direta a um projeto gratuito do **Supabase** desde o desenvolvimento local usando `DATABASE_URL` com pooler e `DIRECT_URL` para migrations; portável para qualquer Postgres 15+ na VPS via `pg_dump`/`pg_restore`), `zod`, `jose` (validação JWKS/JWT desacoplada), `helmet`
- **Frontend (`apps/web`):** React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, React Router, TanStack Query, `@supabase/supabase-js`
- **Contratos Compartilhados (`packages/shared`):** Schemas Zod, tipos DTO, `APIError`, `PaginatedResponse<T>`, códigos de erro
- **Testes & Qualidade:** Jest + Supertest (`apps/api`), Vitest + React Testing Library (`apps/web`, `packages/shared`), ESLint, Prettier
- **Empacotamento & Portabilidade VPS:** `Dockerfile` multi-estágio (`apps/api` e `apps/web`), `docker-compose.yml` (API + Web, com serviço Postgres opcional sob profile para CI/VPS) e configuração 100% via variáveis de ambiente validadas com Zod no boot

---

## Commands

```bash
# Instalação de dependências na raiz do monorepo
pnpm install

# Desenvolvimento local (API + Web em paralelo)
pnpm dev

# Build completo de todos os pacotes e apps
pnpm build

# Lint e checagem de tipos em todo o monorepo
pnpm lint
pnpm typecheck

# Testes unitários e de integração
pnpm test
pnpm --filter @comuniva/api test
pnpm --filter @comuniva/api test:cov
pnpm --filter @comuniva/api test:e2e
pnpm --filter @comuniva/web test
pnpm --filter @comuniva/shared test

# Banco de dados (Prisma)
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:dev --name <migration_name>
pnpm --filter @comuniva/api prisma:migrate:deploy
pnpm --filter @comuniva/api prisma:seed

# Empacotamento Docker (local / VPS)
docker compose up --build -d
docker compose down
```

---

## Project Structure

```text
comuniva/
├── apps/
│   ├── api/
│   │   ├── Dockerfile
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── seed.ts
│   │   │   └── migrations/
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── config/
│   │   │   │   └── env.schema.ts
│   │   │   ├── common/
│   │   │   │   ├── database/            # PrismaModule, PrismaService
│   │   │   │   ├── decorators/          # @Public, @Roles, @CurrentUser, @ChurchId
│   │   │   │   ├── errors/              # AppException, GlobalExceptionFilter
│   │   │   │   ├── guards/              # JwtAuthGuard, RolesGuard
│   │   │   │   └── pipes/               # ZodValidationPipe
│   │   │   └── modules/
│   │   │       └── identity/
│   │   │           ├── identity.module.ts
│   │   │           ├── auth.controller.ts
│   │   │           ├── churches.controller.ts
│   │   │           ├── identity.service.ts
│   │   │           ├── ports/
│   │   │           │   └── auth-token-verifier.port.ts
│   │   │           └── adapters/
│   │   │               └── supabase-jwks-verifier.adapter.ts
│   │   └── test/
│   │       └── identity.e2e-spec.ts
│   └── web/
│       ├── Dockerfile
│       ├── index.html
│       └── src/
│           ├── main.tsx
│           ├── App.tsx
│           ├── lib/
│           │   ├── api-client.ts
│           │   ├── env.ts
│           │   └── supabase.ts
│           ├── features/
│           │   └── auth/
│           │       ├── auth-context.tsx
│           │       ├── login-page.tsx
│           │       ├── auth-callback-page.tsx
│           │       └── protected-route.tsx
│           └── components/
│               └── ui/                  # Componentes shadcn/ui
├── packages/
│   └── shared/
│       └── src/
│           ├── index.ts
│           ├── errors.ts                # APIError, ErrorCode
│           ├── pagination.ts            # PaginatedResponse, PaginationQuerySchema
│           └── identity.ts              # Role, AuthSessionDto, ChurchDto, schemas Zod
├── docker-compose.yml
├── .env.example
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

---

## Data Model & Database Security

### Modelos Prisma (`identity`)

```prisma
enum ChurchRole {
  ADMIN
  LEADER
  MEMBER
}

model Church {
  id          String             @id @default(uuid()) @db.Uuid
  name        String             @db.VarChar(120)
  slug        String             @unique @db.VarChar(80)
  timezone    String             @default("America/Sao_Paulo") @db.VarChar(64)
  createdAt   DateTime           @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt   DateTime           @updatedAt @map("updated_at") @db.Timestamptz(6)
  memberships ChurchMembership[]

  @@map("churches")
}

model User {
  id          String             @id @default(uuid()) @db.Uuid
  authUserId  String?            @unique @map("auth_user_id") @db.VarChar(128)
  email       String             @unique @db.VarChar(255)
  name        String             @db.VarChar(120)
  avatarUrl   String?            @map("avatar_url") @db.Text
  isActive    Boolean            @default(true) @map("is_active")
  createdAt   DateTime           @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt   DateTime           @updatedAt @map("updated_at") @db.Timestamptz(6)
  memberships ChurchMembership[]

  @@map("users")
}

model ChurchMembership {
  id        String     @id @default(uuid()) @db.Uuid
  churchId  String     @map("church_id") @db.Uuid
  userId    String     @map("user_id") @db.Uuid
  role      ChurchRole @default(MEMBER)
  createdAt DateTime   @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime   @updatedAt @map("updated_at") @db.Timestamptz(6)

  church Church @relation(fields: [churchId], references: [id], onDelete: Restrict)
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([churchId, userId])
  @@index([churchId])
  @@index([userId])
  @@map("church_memberships")
}
```

### Ambiente de Banco & Segurança Obrigatória no Supabase / PostgreSQL

0. **Conexão Prisma com Supabase (dev + produção inicial) e portabilidade VPS:** Configurar `datasource db` com `url = env("DATABASE_URL")` (conexão pooled em produção/Supabase) e `directUrl = env("DIRECT_URL")` (conexão direta/session para `prisma migrate` e `prisma db push`). Em uma futura migração para VPS própria, basta exportar o schema `public` com `pg_dump`, restaurar no Postgres da VPS com `pg_restore` e apontar as duas variáveis para o novo banco — sem alterações de código.

1. **RLS habilitado em toda tabela do schema `public`:** Toda migration SQL que cria tabela em `public` deve incluir explicitamente `ALTER TABLE public.<tabela> ENABLE ROW LEVEL SECURITY;` sem políticas permissivas para `anon` ou `authenticated`. Como o acesso de dados acontece exclusivamente pela API NestJS via conexão de banco do servidor, o PostgREST/Data API do Supabase fica fechado por padrão contra leitura ou escrita direta.
2. **Autorização desacoplada de `user_metadata`:** Papéis (`ADMIN`, `LEADER`, `MEMBER`) e `churchId` são sempre resolvidos no Postgres via `church_memberships`, nunca lidos de `raw_user_meta_data` / `user_metadata` do JWT.
3. **E-mail normalizado:** Todo e-mail salvo ou comparado passa por `trim().toLowerCase()`.
4. **Exposição mínima no cliente:** `apps/web` usa apenas a chave pública (`VITE_SUPABASE_PUBLISHABLE_KEY` / `anon`). A `service_role` / secret key nunca entra em variáveis do frontend nem é necessária para validar tokens quando se usa JWKS.

---

## API Contracts & Module Boundaries

### Convenções Globais (`/api/v1`)

- Prefixo global de versão: `/api/v1`.
- Swagger UI em `/api/docs` (controlado por `ENABLE_SWAGGER=true|false`).
- Formato único de erro (`APIError`) em todas as respostas `4xx`/`5xx`:

```typescript
export interface APIError {
  error: {
    code: string; // ex.: "UNAUTHORIZED", "FORBIDDEN", "VALIDATION_ERROR", "USER_INACTIVE", "EMAIL_NOT_VERIFIED"
    message: string; // Mensagem clara em pt-BR ou legível para o cliente
    details?: unknown; // Opcional (ex.: erros por campo do Zod)
  };
}
```

- Mapeamento padrão de status HTTP:
  - `400` (`BAD_REQUEST`): JSON malformado ou parâmetro inválido
  - `401` (`UNAUTHORIZED`): Token ausente, expirado ou assinatura inválida
  - `403` (`FORBIDDEN` / `USER_INACTIVE` / `EMAIL_NOT_VERIFIED`): Autenticado, porém sem permissão, usuário inativo ou e-mail não verificado
  - `404` (`NOT_FOUND`): Recurso inexistente no escopo do `churchId` atual
  - `409` (`CONFLICT`): Conflito de unicidade ou estado
  - `422` (`VALIDATION_ERROR`): Falha semântica de validação Zod
  - `500` (`INTERNAL_ERROR`): Erro interno inesperado (sem vazar stack trace)
- Contrato padrão de paginação em `packages/shared`:

```typescript
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}
```

### Endpoints REST (`identity`)

| Método  | Rota                       | Acesso                | Descrição                                                                                                                           |
| ------- | -------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/health`           | Público (`@Public()`) | Verifica saúde da API e conectividade com o banco (`200 OK` ou `503 SERVICE_UNAVAILABLE`)                                           |
| `GET`   | `/api/v1/auth/me`          | Autenticado           | Resolve, vincula (se pré-cadastrado) ou autocadastra como `MEMBER` por `sub`/e-mail verificado, retornando `{ user, church, role }` |
| `GET`   | `/api/v1/churches/current` | Autenticado           | Retorna dados básicos da igreja atual (`id`, `name`, `slug`, `timezone`)                                                            |
| `PATCH` | `/api/v1/churches/current` | `ADMIN`, `LEADER`     | Atualiza nome ou fuso horário (`timezone`) da igreja atual                                                                          |

### Interfaces Exportadas para Módulos Dependentes

Os módulos `people`, `worship-team`, `worship-scheduling` e `worship-repertoire` consomem exclusivamente esta superfície pública do módulo `identity`:

- **`AUTH_TOKEN_VERIFIER` (`AuthTokenVerifier`):** Porta que recebe um token JWT bruto e retorna `{ subject: string; email: string; emailVerified: boolean; name?: string; avatarUrl?: string }`. Na V1 usa `SupabaseJwksVerifierAdapter` (via `jose` + `SUPABASE_JWKS_URL`); na migração futura para outro provedor OIDC/VPS basta trocar o adapter.
- **Guards globais / reutilizáveis:** `JwtAuthGuard` (registrado globalmente via `APP_GUARD`, liberando apenas rotas com `@Public()`) e `RolesGuard` (avalia `@Roles(...)` contra `ChurchMembership.role`).
- **Decorators de contexto:** `@Public()`, `@Roles(...roles)`, `@CurrentUser()` (`AuthenticatedUser`), `@ChurchId()` (`string`).
- **`PrismaModule` / `PrismaService`:** Acesso tipado ao banco pelos módulos de domínio.

---

## Code Style

- TypeScript estrito (`strict: true`, proibido `any` implícito ou explícito sem justificativa).
- Endpoints REST no plural sem verbos; payloads e query params em `camelCase`; enums em `UPPER_SNAKE_CASE`; booleanos com prefixo `is`/`has`/`can`.
- Validação exclusivamente nas fronteiras (pipes Zod nos controllers e validação das env vars na inicialização); código interno confia nos tipos validados.
- Textos exibidos ao usuário na UI em `pt-BR`; identificadores técnicos, rotas e colunas no banco em inglês.

```typescript
// Exemplo de referência: controller NestJS com @CurrentUser() e validação Zod na fronteira
@ApiTags('churches')
@ApiBearerAuth()
@Controller('churches')
export class ChurchesController {
  constructor(private readonly identityService: IdentityService) {}

  @Get('current')
  async getCurrent(@CurrentUser() actor: AuthenticatedContext): Promise<ChurchDto> {
    return this.identityService.getCurrentChurch(actor.churchId);
  }

  @Patch('current')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  async updateCurrent(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(UpdateChurchSchema)) input: UpdateChurchInput,
  ): Promise<ChurchDto> {
    return this.identityService.updateCurrentChurch(actor.churchId, input);
  }
}
```

---

## Testing Strategy

- **Unitários (`apps/api/src/**/*.spec.ts`, Jest):**
  - `IdentityService`, `JwtAuthGuard`, `RolesGuard`, `ZodValidationPipe` e `GlobalExceptionFilter` testados isoladamente com mocks/stubs de `PrismaService` e `AuthTokenVerifier`.
  - Cobertura obrigatória ≥ 80% nos serviços/guards de `identity` e 100% nos casos de borda de autenticação: token ausente, malformado, expirado, assinatura inválida, e-mail não verificado (`403 EMAIL_NOT_VERIFIED`), autocadastro idempotente como `MEMBER` no primeiro login (incluindo chamadas concorrentes), vínculo automático preservando papel de e-mail pré-cadastrado, usuário inativo (`403 USER_INACTIVE`), papel insuficiente (`403 FORBIDDEN`) e isolamento por `churchId`.
- **Integração / E2E (`apps/api/test/identity.e2e-spec.ts`, Jest + Supertest):**
  - Sobe a aplicação NestJS com `AuthTokenVerifier` substituído por stub determinístico (sem depender de rede externa para o Supabase em CI), validando `/api/v1/health`, `/api/v1/auth/me` (autocadastro como `MEMBER`, vínculo de e-mail pré-cadastrado e concorrência no primeiro login) e `/api/v1/churches/current`.
- **Frontend & Shared (`apps/web`, `packages/shared`, Vitest + Testing Library):**
  - Validação dos schemas Zod compartilhados e testes dos fluxos de tela de login (botão Google OAuth, envio de Magic Link/OTP, tratamento de erro `403 USER_INACTIVE` / `403 EMAIL_NOT_VERIFIED` e redirecionamento pós-login).

---

## Boundaries

- **Always:**
  - Validar todas as entradas de rota e variáveis de ambiente com Zod na fronteira.
  - Garantir `churchId` explícito em todas as consultas de domínio e `ENABLE ROW LEVEL SECURITY` em toda tabela `public`.
  - Manter `AuthTokenVerifier` atrás de porta/interface para portabilidade fora do Supabase Auth.
  - Rodar `pnpm lint`, `pnpm typecheck` e `pnpm test` antes de concluir qualquer tarefa.
- **Ask first:**
  - Alterações em migrations já aplicadas ou mudança no modelo de vínculo usuário-igreja.
  - Adição de novas dependências de runtime fora das listadas em `Tech Stack`.
  - Alteração na estratégia de autenticação ou nas configurações de deploy/CI.
- **Never:**
  - Commitar arquivos `.env`, chaves privadas ou segredos.
  - Colocar `SUPABASE_SERVICE_ROLE_KEY` ou credenciais administrativas em `apps/web` ou `packages/shared`.
  - Usar `user_metadata` do JWT para autorizar qualquer operação.
  - Remover, pular ou afrouxar asserções de testes para passar o build.
  - Implementar cadastro de equipe de louvor (`people`, `worship-team`) ou escalas dentro do módulo `identity`.

---

## Success Criteria

- [x] `pnpm install`, `pnpm build`, `pnpm lint` e `pnpm typecheck` executam com código de saída `0`.
- [x] `pnpm --filter @comuniva/api test`, `pnpm --filter @comuniva/api test:e2e`, `pnpm --filter @comuniva/web test` e `pnpm --filter @comuniva/shared test` passam sem falhas nem testes pulados.
- [x] `GET /api/v1/health` retorna `200` com status de banco `up` e `/api/docs` exibe os endpoints de `identity`.
- [x] `GET /api/v1/auth/me` autentica via JWT válido, realiza autocadastro idempotente como `MEMBER` para novo e-mail verificado (inclusive sob chamadas concorrentes), vincula `authUserId` preservando o papel quando o e-mail já estava pré-cadastrado e retorna `{ user, church, role }`; rejeita token inválido (`401`), e-mail não verificado (`403 EMAIL_NOT_VERIFIED`) e usuário inativo (`403 USER_INACTIVE`) no formato padrão `APIError`.
- [x] `PATCH /api/v1/churches/current` permite `ADMIN` e `LEADER` e bloqueia `MEMBER` com `403`.
- [x] Em `apps/web` (viewport mobile 390px), o usuário consegue iniciar login com **Google (Gmail)** ou **Magic Link/OTP**, concluir o callback e visualizar sua sessão autenticada.
- [ ] `docker compose build` constrói as imagens de `apps/api` e `apps/web` com sucesso usando apenas variáveis de ambiente _(Dockerfiles e `docker-compose.yml` prontos; execução pendente por ausência de Docker neste ambiente local)_.

---

## Out of Scope (Deferred)

- Seletor de múltiplas igrejas na interface, cadastro público de novas igrejas e cobrança/planos (V2+ multi-tenant SaaS).
- Login tradicional com e-mail e senha (Google OAuth + Magic Link/OTP cobrem a V1 sem gestão de senhas).
- Troca do Supabase Auth por provedor OIDC self-hosted (Keycloak/Authentik/BetterAuth) na migração para VPS — a porta `AuthTokenVerifier` já deixa a troca isolada.
- CRUD completo de pessoas/membros (módulo `people`) e regras do ministério de louvor (`worship-*`).

---

## Resolved Decisions

1. **Primeiro login com e-mail não cadastrado na igreja:** Permitir autocadastro automático como `MEMBER` na igreja local (sem acesso a nenhum ministério até um líder vincular a pessoa ao módulo correspondente, como louvor ou futuros ministérios como kids), preservando vínculo automático de papel caso o e-mail já tenha sido pré-cadastrado por um líder.
2. **Banco de dados durante o desenvolvimento local:** Conectar diretamente a um projeto gratuito do **Supabase** (Postgres + Auth) desde o início (com `DATABASE_URL` e `DIRECT_URL` no Prisma), mantendo `Dockerfile` e `docker-compose.yml` prontos para CI e migração futura para VPS própria via `pg_dump` / `pg_restore`.
