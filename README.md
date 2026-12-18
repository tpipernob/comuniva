# Comuniva

Plataforma modular de gestão para igrejas locais, com foco na **V1** no **Ministério de Louvor** — construída em monorepo TypeScript para iniciar com custo zero usando **Supabase** (PostgreSQL + Auth) e migrar sem retrabalho para uma **VPS própria** via Docker.

---

## Roadmap de Módulos (V1)

A ordem de construção segue o [Mapa de Capacidades](spec/capability-map.md), com dependências unidirecionais:

```text
identity → people → worship-team → worship-scheduling → worship-repertoire
```

| Módulo | Responsabilidade | Status | Especificação |
|---|---|---|---|
| `identity` | Fundação do monorepo, contexto da igreja (`church_id`), login Google OAuth + Magic Link/OTP (6–10 dígitos), validação JWT desacoplada e papéis (`ADMIN`, `LEADER`, `MEMBER`) | Concluído | [SPEC-identity.md](spec/SPEC-identity.md) |
| `people` | Cadastro mínimo de pessoas/membros da igreja, gênero vocal (`M`/`F`) e vínculo com conta de usuário (`/profile`, `/people`) | Concluído | [SPEC-people.md](spec/SPEC-people.md) |
| `worship-team` | Funções do louvor, habilidades multi-função (`PRIMARY`/`SECONDARY`), combinações simultâneas e papéis no ministério (`/worship/team`, `/me`) | Concluído | [SPEC-worship-team.md](spec/SPEC-worship-team.md) |
| `worship-scheduling` | Vagas padrão com abatimento de `MINISTER`, cultos em lote/avulso, restrições `HARD`/`SOFT`, solver determinístico A/B/C, publicação e cópia WhatsApp (`/worship/schedules`) | Concluído | [SPEC-worship-scheduling.md](spec/SPEC-worship-scheduling.md) |
| `worship-repertoire` | Catálogo de canções (`openingLine`/cifra/referência/letra), tags, repertório por culto, memória de tom por ministro, alerta de repetição 30 dias e cópia WhatsApp (`/worship/repertoire`) | Concluído | [SPEC-worship-repertoire.md](spec/SPEC-worship-repertoire.md) |

---

## Stack Tecnológica

- **Monorepo:** Node.js 22+ LTS, TypeScript 5 (`strict: true`), `pnpm` workspaces
- **Backend (`apps/api`):** NestJS 11, Prisma ORM, PostgreSQL (Supabase / Docker), Zod, Swagger/OpenAPI, `helmet`, `jose` (JWKS)
- **Frontend (`apps/web`):** React 19, Vite, Tailwind CSS v4, shadcn/ui, React Router, TanStack Query, `@supabase/supabase-js`
- **Contratos (`packages/shared`):** Schemas Zod, DTOs, `APIError`, `ErrorCode` e `PaginatedResponse<T>`
- **Testes:** Jest + Supertest (`apps/api`), Vitest + React Testing Library (`apps/web`, `packages/shared`)
- **Infraestrutura:** Docker multi-estágio (`apps/api`, `apps/web` com Nginx SPA) e `docker-compose.yml`

---

## Estrutura do Monorepo

```text
comuniva/
├── apps/
│   ├── api/                 # API REST NestJS (/api/v1), Prisma e Swagger (/api/docs)
│   └── web/                 # App React mobile-first (Vite + Tailwind v4 + Nginx SPA)
├── packages/
│   └── shared/              # Schemas Zod, tipos DTO e contratos compartilhados
├── spec/                    # Mapa de capacidades e especificações dos módulos
├── tasks/                   # Planos de implementação e checklists de tarefas
├── docker-compose.yml       # Orquestração API + Web + PostgreSQL opcional (local-db)
└── .env.example             # Template de variáveis de ambiente
```

---

## Endpoints Disponíveis (V1)

| Módulo / Base | Acesso principal | Responsabilidade |
|---|---|---|
| `GET /api/v1/health` | Público | Verifica saúde da API e conectividade com o PostgreSQL (`200` ou `503`) |
| `/api/v1/auth/*` (`identity`) | Autenticado | `GET /auth/me` resolve sessão, vincula e-mail pré-cadastrado ou autocadastra como `MEMBER`, retornando `{ user, church, role }` |
| `/api/v1/churches/*` (`identity`) | Autenticado / `ADMIN`, `LEADER` | Consulta e atualização de dados da igreja atual (`name`, `timezone`) |
| `/api/v1/people/*` (`people`) | Autenticado / `ADMIN`, `LEADER` | Perfil próprio (`/people/me`), listagem, cadastro, edição, vínculo com usuário e gênero vocal |
| `/api/v1/worship-team/*` (`worship-team`) | Autenticado / `ADMIN`, `LEADER` | Funções do ministério, membros da equipe, habilidades (`PRIMARY`/`SECONDARY`) e combinações simultâneas |
| `/api/v1/worship-scheduling/*` (`worship-scheduling`) | Autenticado / `ADMIN`, `LEADER` | Vagas padrão, escalas mensais, cultos em lote/avulso, restrições `HARD`/`SOFT`, solver A/B/C e publicação |
| `/api/v1/worship-repertoire/*` (`worship-repertoire`) | Autenticado / `ADMIN`, `LEADER` | Catálogo de canções, tags, repertório por culto, memória automática de tom por ministro e alerta de repetição |

Documentação interativa disponível em `/api/docs` quando `ENABLE_SWAGGER=true` (em `NODE_ENV=production`, o padrão seguro é `false`).

---

## Pré-requisitos

- **Node.js 22+ LTS**
- **pnpm 10+** (`npm install -g pnpm@10.6.5`)
- **Projeto Supabase** (plano gratuito para PostgreSQL + Auth) ou PostgreSQL 15+ local
- **Docker + Docker Compose** (opcional para rodar containers localmente ou na VPS)

---

## Setup Local

### 1. Instalar dependências

```bash
pnpm install
```

### 2. Configurar variáveis de ambiente

Use [`.env.example`](.env.example) como referência e crie:

- `apps/api/.env` (variáveis da API e do Prisma — seção `API` de `.env.example`)
- `apps/web/.env` (variáveis públicas `VITE_*` — seção `Web` de `.env.example`)
- *(Opcional para `docker compose`)* `.env` na raiz combinando todas as variáveis de `.env.example`

> **Segurança:** nunca commite arquivos `.env`, nem exponha `SUPABASE_SERVICE_ROLE_KEY` ou `sb_secret_*` em `apps/web` ou `packages/shared`. A API valida JWTs exclusivamente via `SUPABASE_JWKS_URL` pública.

### 3. Configurar o Supabase Auth

No painel do Supabase:

1. **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173` (em produção, a URL do seu frontend)
   - **Redirect URLs:** adicione `http://localhost:5173/auth/callback` (e a URL de callback de produção)
2. **Authentication → Sign In / Providers**:
   - **Google:** ative o provider e informe o `Client ID` e `Client Secret` gerados no Google Cloud Console (com a Redirect URI apontando para `https://<SEU-PROJECT-REF>.supabase.co/auth/v1/callback`).
   - **Email:** mantenha habilitado para **Magic Link / OTP** (a tela de login aceita códigos numéricos de **6 a 10 dígitos** enviados por e-mail).
3. **Custom SMTP (recomendado para produção e testes frequentes de Magic Link/OTP):**
   - O servidor SMTP padrão do plano gratuito do Supabase limita os envios a **2 e-mails por hora** (retornando HTTP `429`) e bloqueia a edição dos templates de e-mail.
   - Para liberar templates em `pt-BR` (incluindo o código numérico `{{ .Token }}`) e aumentar o limite de envios, configure um SMTP gratuito como **Brevo** ou **Resend** em **Authentication → SMTP Settings** (ou **Project Settings → Authentication**) e personalize os templates **Magic Link** e **Confirm signup** com `{{ .ConfirmationURL }}` e `{{ .Token }}`.

### 4. Aplicar migrations e seed inicial

```bash
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:deploy
pnpm --filter @comuniva/api prisma:seed
```

O comando `prisma:seed` cria de forma idempotente a igreja padrão (`DEFAULT_CHURCH_NAME` / `DEFAULT_CHURCH_SLUG`) e o usuário administrador inicial (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_NAME`).

### 5. Subir API e Web em desenvolvimento

```bash
pnpm dev
```

- Web: `http://localhost:5173`
- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/api/docs`

---

## Comandos Úteis

| Comando | Descrição |
|---|---|
| `pnpm dev` | Sobe `apps/api` e `apps/web` em paralelo |
| `pnpm build` | Compila `@comuniva/shared`, `@comuniva/api` e `@comuniva/web` |
| `pnpm lint` | Executa ESLint em todo o monorepo |
| `pnpm typecheck` | Executa `tsc --noEmit` em todos os pacotes |
| `pnpm test` | Executa testes unitários (Vitest e Jest) |
| `pnpm --filter @comuniva/api test:e2e` | Executa a suíte E2E Supertest da API |
| `pnpm --filter @comuniva/api test:cov` | Gera relatório de cobertura da API |
| `pnpm --filter @comuniva/api prisma:migrate:deploy` | Aplica migrations pendentes no banco |
| `pnpm --filter @comuniva/api prisma:seed` | Executa o seed idempotente da igreja e admin |

---

## Segurança e Cuidados no Plano Gratuito do Supabase

- **RLS obrigatório:** toda migration em `public` habilita `ALTER TABLE public.<tabela> ENABLE ROW LEVEL SECURITY;` sem políticas permissivas para `anon` ou `authenticated`, bloqueando leitura/escrita direta via PostgREST/Data API.
- **Autorização desacoplada de `user_metadata`:** papéis (`ADMIN`, `LEADER`, `MEMBER`) e `churchId` são sempre resolvidos no PostgreSQL via `church_memberships`.
- **Pausa automática por inatividade (Free Tier):** projetos gratuitos do Supabase entram em pausa após **7 dias sem atividade**. Caso aconteça, abra o painel do projeto e clique em **Restore project** (leva poucos minutos; os dados e o schema são preservados).

---

## Empacotamento Docker (Local ou VPS)

O repositório inclui Dockerfiles multi-estágio para [`apps/api/Dockerfile`](apps/api/Dockerfile) e [`apps/web/Dockerfile`](apps/web/Dockerfile) (servido via Nginx com fallback SPA em [`apps/web/nginx.conf`](apps/web/nginx.conf)) e um [`docker-compose.yml`](docker-compose.yml) na raiz.

### Subir API + Web apontando para um banco externo (ex.: Supabase)

Com um arquivo `.env` preenchido na raiz:

```bash
docker compose up --build -d
```

- Web: `http://localhost:8080` (ajustável via `WEB_PORT`)
- API: `http://localhost:3000/api/v1` (ajustável via `PORT`)

### Subir com PostgreSQL local em container (`local-db`)

Para testar ou rodar com PostgreSQL containerizado via profile `local-db`:

```bash
docker compose --profile local-db up --build -d
```

E, para aplicar migrations e seed contra o banco do container:

```bash
pnpm --filter @comuniva/api prisma:migrate:deploy
pnpm --filter @comuniva/api prisma:seed
```

---

## Runbook: Migração do Supabase para VPS Própria (`pg_dump` / `pg_restore`)

Quando quiser sair do plano gratuito do Supabase para uma VPS própria com PostgreSQL 15+ e Docker:

### 1. Exportar os dados e schema `public` do Supabase

Use a **`DIRECT_URL`** (conexão direta na porta `5432`, **não** a URL do pooler `6543`) para exportar somente o schema `public`:

```bash
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --schema=public \
  --dbname="$SUPABASE_DIRECT_URL" \
  --file=comuniva_public.dump
```

> Exportar apenas `--schema=public` evita trazer schemas internos gerenciados pelo Supabase (`auth`, `storage`, etc.).

### 2. Provisionar o PostgreSQL na VPS e restaurar o dump

Suba o PostgreSQL (gerenciado na VPS ou via `docker compose --profile local-db up -d postgres`) e restaure o arquivo:

```bash
pg_restore \
  --no-owner \
  --no-privileges \
  --clean \
  --if-exists \
  --dbname="$VPS_DATABASE_URL" \
  comuniva_public.dump
```

### 3. Atualizar variáveis de ambiente na VPS

No `.env` da VPS:

- Aponte `DATABASE_URL` e `DIRECT_URL` para o PostgreSQL da VPS.
- Aponte `CORS_ORIGINS` e `VITE_API_URL` para os domínios de produção (HTTPS via proxy reverso como Caddy, Nginx ou Traefik).
- Enquanto continuar usando o Supabase apenas como provedor OAuth/Magic Link, mantenha `SUPABASE_URL`, `SUPABASE_JWKS_URL` e `VITE_SUPABASE_*`.
- *(Troca futura de provedor Auth)*: caso substitua o Supabase Auth por um servidor OIDC próprio (Keycloak, Authentik, BetterAuth), basta implementar um novo adapter para a porta [`AUTH_TOKEN_VERIFIER`](apps/api/src/modules/identity/ports/auth-token-verifier.port.ts) sem alterar `IdentityService`, guards ou módulos dependentes.

### 4. Validar a migração na VPS

```bash
# Confirmar histórico de migrations do Prisma alinhado
pnpm --filter @comuniva/api prisma migrate status

# Subir API e Web em produção
docker compose up --build -d

# Verificar saúde da API e conectividade com o novo PostgreSQL
curl -fsS http://127.0.0.1:3000/api/v1/health
```

A resposta esperada é `200 OK` com `"status":"ok"` e `"database":"up"`.

---

## Deploy em Produção (Custo Zero: Vercel + Render + Supabase)

A arquitetura inicial gratuita usa **Vercel** (frontend `apps/web`), **Render Free** (API `apps/api` via Docker) e **Supabase** (PostgreSQL + Auth).

### 1. API no Render (`render.yaml`)

1. Crie um Blueprint ou Web Service Docker no Render conectado ao repositório, usando [`render.yaml`](render.yaml) (`dockerfilePath: ./apps/api/Dockerfile`, `dockerContext: .`, `healthCheckPath: /api/v1/health`).
2. Configure as variáveis de ambiente no painel do Render:
   - `NODE_ENV=production`
   - `ENABLE_SWAGGER=false`
   - `RUN_MIGRATIONS_ON_START=true` *(executa `prisma migrate deploy` via [`apps/api/docker-entrypoint.sh`](apps/api/docker-entrypoint.sh) antes de iniciar a API)*
   - `DATABASE_URL`: URL do **Transaction Pooler** IPv4 do Supabase (`aws-0-sa-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true`)
   - `DIRECT_URL`: URL do **Session Pooler** IPv4 do Supabase (`aws-0-sa-east-1.pooler.supabase.com:5432/postgres`) — evita falhas de conectividade IPv6 durante migrations em containers Docker
   - `SUPABASE_URL` e `SUPABASE_JWKS_URL` do projeto Supabase
   - `CORS_ORIGINS`: URL exata do frontend na Vercel (ex.: `https://comuniva.vercel.app`, sem barra no final)
   - `DEFAULT_CHURCH_NAME`, `DEFAULT_CHURCH_SLUG`, `DEFAULT_CHURCH_TIMEZONE`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`

> **Observação do plano gratuito do Render:** serviços `free` entram em hibernação após ~15 minutos sem requisições. O primeiro acesso após um período ocioso pode levar ~30–50 segundos para responder.

### 2. Frontend na Vercel (`vercel.json`)

1. Importe o repositório na Vercel com **Root Directory** na raiz (`.`); [`vercel.json`](vercel.json) configura build do monorepo (`@comuniva/shared` + `@comuniva/web`), headers de segurança e fallback SPA para `/auth/callback` e demais rotas.
2. Defina as variáveis de ambiente públicas:
   - `VITE_API_URL`: `https://<seu-servico>.onrender.com/api/v1`
   - `VITE_SUPABASE_URL`: `https://<project-ref>.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: chave pública `sb_publishable_...` (nunca `service_role` ou `sb_secret_*`)
3. Após obter a URL final `https://<seu-app>.vercel.app`, confirme que `CORS_ORIGINS` no Render contém exatamente essa origem.

### 3. Supabase Auth em Produção

Em **Authentication → URL Configuration**:
- **Site URL:** `https://<seu-app>.vercel.app`
- **Redirect URLs:** `https://<seu-app>.vercel.app/auth/callback` *(mantenha `http://localhost:5173/auth/callback` se quiser continuar testando localmente)*

### 4. Smoke Test Pós-Deploy & Rollback

1. Validar `GET https://<seu-servico>.onrender.com/api/v1/health` retornando HTTP `200` com `"status":"ok"` e `"database":"up"`.
2. Abrir `https://<seu-app>.vercel.app`, realizar login real (Google OAuth ou Magic Link/OTP) e verificar 0 erros no console/rede ao navegar pelos 5 módulos em desktop e mobile (~390px).
3. **Rollback rápido:**
   - **Frontend (Vercel):** promover o deployment anterior no painel (**Deployments → Instant Rollback**).
   - **API (Render):** reverter o commit em `main` (`git revert <sha> && git push`) ou acionar **Manual Deploy** de um commit anterior no painel do Render. Caso uma migration tenha alterado o schema, restaurar backup ou aplicar migration corretiva antes de voltar a versão.
