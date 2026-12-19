# Comuniva

Plataforma modular de gestão para igrejas locais, com foco na **V1** na operação completa do **Ministério de Louvor** — da organização de voluntários e coleta mensal de disponibilidades à geração equilibrada de escalas e gestão do repertório de cada culto.

Construída como um monorepo TypeScript com API REST desacoplada (**NestJS**) e aplicação web responsiva _mobile-first_ (**React**), a arquitetura foi projetada para evoluir para novos ministérios e clientes móveis.

---

## Principais Funcionalidades

### Gestão de Pessoas e Acessos

- Autenticação via **Google OAuth** ou **Magic Link / código OTP** por e-mail (6 a 10 dígitos), com vinculação automática de contas pré-cadastradas.
- Controle de acesso por papel (`ADMIN`, `LEADER`, `MEMBER`) com isolamento de dados por igreja (`church_id`).
- Cadastro de membros com perfil próprio e gênero vocal, servindo como base compartilhada para futuros módulos.

### Equipe e Funções do Louvor

- Cadastro de funções e instrumentos do ministério.
- Suporte a voluntários multi-função com prioridade (**Principal** ou **Reserva**).
- Papéis internos no ministério (**Líder**, **Ministro**, **Membro**) e regras de combinações simultâneas permitidas no mesmo culto (por exemplo, ministro que também toca violão).

### Escalas Mensais Inteligentes

- Configuração de vagas padrão por culto (instrumentos e vocais masculinos/femininos), com abatimento automático quando o ministro também cobre outra função.
- Criação de cultos em lote ou avulsos e definição de prazo visual para envio de disponibilidades.
- Registro de restrições obrigatórias e preferências (datas indisponíveis, limite mensal de participações e pareamento entre membros), preenchíveis pelo próprio voluntário ou pelo líder em nome da equipe.
- Motor determinístico e explicável que gera até **3 opções de escala (A, B e C)** com diagnóstico claro de conflitos e vagas em aberto.
- Edição manual livre antes da publicação e cópia formatada em 1 clique para compartilhamento no WhatsApp.

### Catálogo de Canções e Repertório por Culto

- Biblioteca de músicas com letra, primeira linha, tom padrão, tons frequentes, link externo para cifra, link de referência e tags temáticas.
- Montagem do repertório de cada culto pelo ministro escalado ou pelo líder.
- **Memória automática de tom por ministro**, sugerindo o tom habitualmente cantado em execuções anteriores.
- **Alerta de repetição recente** para músicas utilizadas nos últimos 30 dias.
- Cópia formatada em 1 clique para o WhatsApp com músicas, tons e links.

---

## Fluxo de Uso Mensal

1. **Estruturação da equipe:** cadastro de pessoas, funções, prioridades e combinações simultâneas.
2. **Coleta de disponibilidades:** voluntários (ou o líder) registram indisponibilidades e preferências no calendário do mês pelo celular.
3. **Geração e publicação da escala:** o motor sugere opções (A/B/C), o líder ajusta se necessário, publica e compartilha no WhatsApp.
4. **Repertório do culto:** o ministro escalado escolhe as músicas com sugestão automática de tom e alerta de repetição, compartilhando o repertório com a equipe.

---

## Arquitetura e Módulos

A organização modular segue o [Mapa de Capacidades](spec/capability-map.md), com dependências unidirecionais:

```text
identity → people → worship-team → worship-scheduling → worship-repertoire
```

| Módulo               | Responsabilidade                                                                                                                               | Status    | Especificação                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------- |
| `identity`           | Fundação do monorepo, contexto da igreja (`church_id`), autenticação Google OAuth + Magic Link/OTP, validação JWT desacoplada e papéis globais | Concluído | [SPEC-identity.md](spec/SPEC-identity.md)                     |
| `people`             | Cadastro de pessoas/membros, gênero vocal, perfil próprio e vínculo com conta de usuário                                                       | Concluído | [SPEC-people.md](spec/SPEC-people.md)                         |
| `worship-team`       | Funções do ministério, habilidades multi-função, combinações simultâneas e papéis internos                                                     | Concluído | [SPEC-worship-team.md](spec/SPEC-worship-team.md)             |
| `worship-scheduling` | Vagas padrão, cultos em lote/avulsos, restrições e preferências, motor de geração A/B/C, publicação e cópia WhatsApp                           | Concluído | [SPEC-worship-scheduling.md](spec/SPEC-worship-scheduling.md) |
| `worship-repertoire` | Catálogo de canções, tags, repertório por culto, memória de tom por ministro, alerta de repetição e cópia WhatsApp                             | Concluído | [SPEC-worship-repertoire.md](spec/SPEC-worship-repertoire.md) |

### Arquitetura e Segurança

- Fronteiras modulares unidirecionais com contratos compartilhados em `packages/shared`.
- Validação de JWT via JWKS (`jose`) isolada atrás da porta [`AUTH_TOKEN_VERIFIER`](apps/api/src/modules/identity/ports/auth-token-verifier.port.ts), mantendo o domínio desacoplado do provedor de autenticação.
- Autorização resolvida sempre no PostgreSQL (`church_memberships`), sem depender de metadados mutáveis de token (`user_metadata`).
- Row Level Security (RLS) habilitado em todas as tabelas do schema `public`.

---

## Stack Tecnológica

- **Monorepo:** Node.js 22+ LTS, TypeScript 5 (`strict: true`), `pnpm` workspaces
- **Backend (`apps/api`):** NestJS 11, Prisma ORM, PostgreSQL, Zod, Swagger/OpenAPI, `helmet`, `jose` (JWKS)
- **Frontend (`apps/web`):** React 19, Vite, Tailwind CSS v4, shadcn/ui, React Router, TanStack Query, `@supabase/supabase-js`
- **Contratos (`packages/shared`):** Schemas Zod, DTOs, `APIError`, `ErrorCode` e `PaginatedResponse<T>`
- **Testes:** Jest + Supertest (`apps/api`), Vitest + React Testing Library (`apps/web`, `packages/shared`)
- **Infraestrutura:** Docker multi-estágio (`apps/api`, `apps/web` com Nginx SPA) e `docker-compose.yml`

---

## Estrutura do Repositório

```text
comuniva/
├── apps/
│   ├── api/                 # API REST NestJS (/api/v1), Prisma e Swagger (/api/docs)
│   └── web/                 # App React mobile-first (Vite + Tailwind v4 + Nginx SPA)
├── packages/
│   └── shared/              # Schemas Zod, tipos DTO e contratos compartilhados
├── spec/                    # Mapa de capacidades e especificações dos módulos
├── docs/                    # Documentação de produto e backlog
├── tasks/                   # Planos de implementação e checklists
├── docker-compose.yml       # Orquestração API + Web + PostgreSQL opcional (local-db)
└── .env.example             # Template de variáveis de ambiente
```

---

## API REST

| Rota base                      | Acesso principal                | Responsabilidade                                                                                       |
| ------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/health`           | Público                         | Verifica saúde da API e conectividade com o PostgreSQL (`200` ou `503`)                                |
| `/api/v1/auth/*`               | Autenticado                     | Resolução de sessão (`/auth/me`), vínculo de e-mail pré-cadastrado e contexto `{ user, church, role }` |
| `/api/v1/churches/*`           | Autenticado / `ADMIN`, `LEADER` | Consulta e atualização de dados da igreja atual (`name`, `timezone`)                                   |
| `/api/v1/people/*`             | Autenticado / `ADMIN`, `LEADER` | Perfil próprio (`/people/me`), cadastro, edição, vínculo com usuário e gênero vocal                    |
| `/api/v1/worship-team/*`       | Autenticado / `ADMIN`, `LEADER` | Funções do ministério, membros da equipe, habilidades e combinações simultâneas                        |
| `/api/v1/worship-scheduling/*` | Autenticado / `ADMIN`, `LEADER` | Vagas padrão, escalas mensais, cultos, restrições, solver A/B/C e publicação                           |
| `/api/v1/worship-repertoire/*` | Autenticado / `ADMIN`, `LEADER` | Catálogo de canções, tags, repertório por culto, memória de tom e alerta de repetição                  |

A documentação interativa Swagger fica disponível em `/api/docs` quando `ENABLE_SWAGGER=true` (em `NODE_ENV=production`, o padrão é `false`).

---

## Executando Localmente

### Pré-requisitos

- **Node.js 22+ LTS**
- **pnpm 10+** (`npm install -g pnpm@10.6.5`)
- **PostgreSQL 15+** e projeto **Supabase** para autenticação (Google OAuth / Magic Link)
- **Docker + Docker Compose** (opcional)

### 1. Instalar dependências

```bash
pnpm install
```

### 2. Configurar variáveis de ambiente

Use [`.env.example`](.env.example) como referência e crie:

- `apps/api/.env` (variáveis da API e do Prisma — seção `API` de `.env.example`)
- `apps/web/.env` (variáveis públicas `VITE_*` — seção `Web` de `.env.example`)
- _(Opcional para Docker Compose)_ `.env` na raiz combinando as variáveis de `.env.example`

> **Segurança:** nunca commite arquivos `.env`, nem exponha chaves secretas (`SUPABASE_SERVICE_ROLE_KEY` ou `sb_secret_*`) em `apps/web` ou `packages/shared`. A API valida JWTs exclusivamente via `SUPABASE_JWKS_URL` pública.

### 3. Configurar o provedor de autenticação (Supabase Auth)

No painel do Supabase:

1. **Authentication → URL Configuration:**
   - **Site URL:** `http://localhost:5173` (em produção, a URL do frontend)
   - **Redirect URLs:** adicione `http://localhost:5173/auth/callback` (e a URL de callback de produção)
2. **Authentication → Sign In / Providers:**
   - **Google:** habilite o provedor e informe `Client ID` e `Client Secret` do Google Cloud Console (Redirect URI: `https://<SEU-PROJECT-REF>.supabase.co/auth/v1/callback`).
   - **Email:** mantenha habilitado para **Magic Link / OTP** (a tela de login aceita códigos numéricos de 6 a 10 dígitos).
3. **SMTP customizado (recomendado em produção):** configure um servidor SMTP próprio em **Authentication → SMTP Settings** para maior entregabilidade e personalização dos templates de e-mail em `pt-BR` com `{{ .ConfirmationURL }}` e `{{ .Token }}`.

### 4. Aplicar migrations e seed inicial

```bash
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:deploy
pnpm --filter @comuniva/api prisma:seed
```

O comando `prisma:seed` é idempotente e cria a igreja padrão (`DEFAULT_CHURCH_NAME` / `DEFAULT_CHURCH_SLUG`) e o administrador inicial (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_NAME`).

### 5. Subir o ambiente de desenvolvimento

```bash
pnpm dev
```

- Web: `http://localhost:5173`
- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/api/docs`

---

## Comandos Úteis

| Comando                                             | Descrição                                                     |
| --------------------------------------------------- | ------------------------------------------------------------- |
| `pnpm dev`                                          | Sobe `apps/api` e `apps/web` em paralelo                      |
| `pnpm build`                                        | Compila `@comuniva/shared`, `@comuniva/api` e `@comuniva/web` |
| `pnpm lint`                                         | Executa ESLint em todo o monorepo                             |
| `pnpm typecheck`                                    | Executa `tsc --noEmit` em todos os pacotes                    |
| `pnpm test`                                         | Executa testes unitários (Vitest e Jest)                      |
| `pnpm format:check`                                 | Verifica a formatação do código com Prettier                  |
| `pnpm --filter @comuniva/api test:e2e`              | Executa a suíte E2E Supertest da API                          |
| `pnpm --filter @comuniva/api test:cov`              | Gera relatório de cobertura da API                            |
| `pnpm --filter @comuniva/api prisma:migrate:deploy` | Aplica migrations pendentes no banco                          |
| `pnpm --filter @comuniva/api prisma:seed`           | Executa o seed idempotente da igreja e administrador          |

---

## Docker e Deploy

### Executando com Docker Compose

O repositório inclui Dockerfiles multi-estágio e um [`docker-compose.yml`](docker-compose.yml) na raiz.

**API + Web apontando para um PostgreSQL externo:**

```bash
docker compose up --build -d
```

- Web: `http://localhost:8080` (configurável via `WEB_PORT`)
- API: `http://localhost:3000/api/v1` (configurável via `PORT`)

**API + Web com PostgreSQL containerizado (`local-db`):**

```bash
docker compose --profile local-db up --build -d
pnpm --filter @comuniva/api prisma:migrate:deploy
pnpm --filter @comuniva/api prisma:seed
```

### Deploy em Produção

- **API (`apps/api`):** empacotada via [`apps/api/Dockerfile`](apps/api/Dockerfile) (com suporte a `RUN_MIGRATIONS_ON_START=true` via [`apps/api/docker-entrypoint.sh`](apps/api/docker-entrypoint.sh)) e configurada em [`render.yaml`](render.yaml), pronta para execução em provedores de containers ou infraestrutura própria.
- **Frontend (`apps/web`):** build estático SPA servido via Nginx ([`apps/web/Dockerfile`](apps/web/Dockerfile) / [`apps/web/nginx.conf`](apps/web/nginx.conf)) ou hospedagem estática via [`vercel.json`](vercel.json).
- **Checklist de produção:**
  - Definir `NODE_ENV=production` e `ENABLE_SWAGGER=false`.
  - Configurar `CORS_ORIGINS` com a origem exata do frontend (sem barra final).
  - Cadastrar a URL pública de callback (`/auth/callback`) no provedor de autenticação.
  - Validar `GET /api/v1/health` retornando `200 OK` com `"status":"ok"` e `"database":"up"`.
