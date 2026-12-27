# Comuniva

Plataforma modular de gestão para igrejas locais, com a **V1** entregue para o **Ministério de Louvor** (organização de voluntários, coleta mensal de disponibilidades, escalas inteligentes e repertório) e a **V2** entregue para o **Ministério Infantil e Integração Local com Holyrics** (salas, check-in/check-out, visão de pais, Central de Avisos e ponte Windows).

Construída como um monorepo TypeScript com API REST desacoplada (**NestJS**), aplicação web responsiva _mobile-first_ (**React**) e micro-agente local para Windows (`apps/holyrics-bridge`), a arquitetura foi projetada para evoluir para novos ministérios e clientes móveis.

---

## Principais Funcionalidades

### Gestão de Pessoas e Acessos

- Autenticação via **Google OAuth**, **Microsoft (Hotmail / Outlook)** ou **Magic Link / código OTP** por e-mail (6 a 10 dígitos), com vinculação automática de contas pré-cadastradas.
- Controle de acesso por papel (`ADMIN`, `LEADER`, `MEMBER`) com isolamento de dados por igreja (`church_id`).
- Cadastro de membros com perfil próprio, gênero, data de nascimento (`birthDate`) e classificação de vínculo (**Da igreja** vs. **Visitante**), servindo como base compartilhada para os módulos.
- Vínculos familiares criança ↔ responsáveis (`person_guardians`, incluindo suporte a 2º responsável) e autogestão de filhos/dependentes pelos pais em `/profile` com alerta suave anti-duplicidade.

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

### Ministério Infantil (`kids-checkin`)

- Salas configuráveis por igreja e faixa etária (com presets sugeridos e sugestão automática pela idade no culto).
- Equipe e papéis híbridos do infantil (`LEADER`, `VOLUNTEER`, `MEDIA`), garantindo que operadores de mídia acessem apenas a **Central de Avisos** sem ver alergias ou dados sensíveis das famílias.
- Perfil de alergias, cuidados médicos e necessidades especiais integrado ao cadastro híbrido (pais atualizam os próprios filhos em `/profile`; observações internas ficam restritas à equipe).
- Check-in e check-out rápidos _mobile-first_ com código sequencial único por culto (`#01`, `#02`, ...), compartilhamento gratuito em 1 clique via `wa.me`/cópia (sem impressora) e busca filtrada apenas para crianças.
- Check-in expresso de visitantes sem exigir login dos pais, edição de check-in de visitante e cancelamento de check-ins lançados por engano.
- Acompanhamento de check-in pelos pais/responsáveis em `/kids`, troca de sala durante o culto e histórico resumido de presença por culto e sala.
- Política de privacidade do telão configurável por `ADMIN` (`CODE_ONLY` vs. `CODE_AND_FIRST_NAME`) e **Central de Avisos** web (`/kids/alerts`) com polling leve e fallback visual.

### Integração Local com Holyrics (`holyrics-bridge`)

- Pareamento seguro de pontes por igreja exclusivo de `ADMIN`, exibindo o token opaco (`cmv_brg_...`) uma única vez e persistindo apenas seu hash SHA-256.
- Protocolo outbound HTTPS (`agent/poll` e `agent/alerts/:alertId/ack`) sem abrir portas no roteador e sem exigir o Holyrics Plano Avançado.
- Micro-agente local leve para Windows (`apps/holyrics-bridge`, Node.js 22+ LTS, `fetch` nativo, backoff exponencial, cache anti-duplicação em memória e modo `DRY_RUN`).
- Indicador de status de conexão em tempo real (**Online**, **Holyrics inacessível**, **Offline**) em `/kids/alerts` e botão **Enviar aviso de teste** com expiração automática de 2 minutos.

---

## Fluxo de Uso

### Mensal — Ministério de Louvor

1. **Estruturação da equipe:** cadastro de pessoas, funções, prioridades e combinações simultâneas.
2. **Coleta de disponibilidades:** voluntários (ou o líder) registram indisponibilidades e preferências no calendário do mês pelo celular.
3. **Geração e publicação da escala:** o motor sugere opções (A/B/C), o líder ajusta se necessário, publica e compartilha no WhatsApp.
4. **Repertório do culto:** o ministro escalado escolhe as músicas com sugestão automática de tom e alerta de repetição, compartilhando o repertório com a equipe.

### Dominical — Ministério Infantil e Holyrics

1. **Abertura da sessão e check-in:** a equipe abre o culto em `/kids`, realiza check-in de crianças cadastradas ou visitantes e envia o código de retirada via WhatsApp (`wa.me`) ou cópia.
2. **Acompanhamento nas salas e pelos pais:** voluntárias visualizam crianças presentes, alergias e responsáveis autorizados; pais com conta acompanham o check-in dos seus filhos em `/kids`.
3. **Avisos no telão:** ao acionar **Chamar pais**, o aviso respeita a regra de privacidade da igreja e segue para o Holyrics via ponte local Windows (ou permanece na **Central de Avisos** web `/kids/alerts` como fallback).
4. **Retirada e encerramento:** check-out com registro de quem retirou a criança e fechamento da sessão com histórico por sala.

---

## Arquitetura e Módulos

A organização modular segue o [Mapa de Capacidades](spec/capability-map.md), com dependências unidirecionais:

```text
V1: identity → people → worship-team → worship-scheduling → worship-repertoire
V2: people → people-family (delta) → kids-checkin → holyrics-bridge
```

| Módulo               | Responsabilidade                                                                                                                               | Status    | Especificação                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------- |
| `identity`           | Fundação do monorepo, contexto da igreja (`church_id`), autenticação Google OAuth + Magic Link/OTP, validação JWT desacoplada e papéis globais | Concluído | [SPEC-identity.md](spec/SPEC-identity.md)                     |
| `people`             | Cadastro de pessoas/membros, gênero, perfil próprio e vínculo com conta de usuário                                                             | Concluído | [SPEC-people.md](spec/SPEC-people.md)                         |
| `worship-team`       | Funções do ministério, habilidades multi-função, combinações simultâneas e papéis internos                                                     | Concluído | [SPEC-worship-team.md](spec/SPEC-worship-team.md)             |
| `worship-scheduling` | Vagas padrão, cultos em lote/avulsos, restrições e preferências, motor de geração A/B/C, publicação e cópia WhatsApp                           | Concluído | [SPEC-worship-scheduling.md](spec/SPEC-worship-scheduling.md) |
| `worship-repertoire` | Catálogo de canções, tags, repertório por culto, memória de tom por ministro, alerta de repetição e cópia WhatsApp                             | Concluído | [SPEC-worship-repertoire.md](spec/SPEC-worship-repertoire.md) |
| `people-family`      | Delta em `people`: `birthDate`, vínculo `CHURCH`/`VISITOR`, responsáveis/dependentes (`person_guardians`) e autogestão em `/profile`           | Concluído | [SPEC-people-family.md](spec/SPEC-people-family.md)           |
| `kids-checkin`       | Salas por faixa etária, equipe híbrida, cuidados/alergias, check-in/out, visitantes, visão de pais, histórico e Central de Avisos              | Concluído | [SPEC-kids-checkin.md](spec/SPEC-kids-checkin.md)             |
| `holyrics-bridge`    | Pareamento seguro por token SHA-256, protocolo outbound HTTPS, status/teste e micro-agente local Windows para a API Local do Holyrics          | Concluído | [SPEC-holyrics-bridge.md](spec/SPEC-holyrics-bridge.md)       |

### Arquitetura e Segurança

- Fronteiras modulares unidirecionais com contratos compartilhados em `packages/shared`.
- Validação de JWT via JWKS (`jose`) isolada atrás da porta [`AUTH_TOKEN_VERIFIER`](apps/api/src/modules/identity/ports/auth-token-verifier.port.ts), mantendo o domínio desacoplado do provedor de autenticação.
- Autenticação de dispositivos da ponte local isolada em `BridgeTokenGuard` (token opaco armazenado apenas como hash SHA-256 e comparado via `crypto.timingSafeEqual`).
- Autorização resolvida sempre no PostgreSQL (`church_memberships`), sem depender de metadados mutáveis de token (`user_metadata`).
- Row Level Security (RLS) habilitado em todas as tabelas do schema `public`.
- Baseline de performance, otimizações de queries e budget de bundle do frontend documentados em [`PERF.md`](PERF.md).

---

## Stack Tecnológica

- **Monorepo:** Node.js 22+ LTS, TypeScript 5 (`strict: true`), `pnpm` workspaces
- **Backend (`apps/api`):** NestJS 11, Prisma ORM, PostgreSQL, Zod, Swagger/OpenAPI, `helmet`, `jose` (JWKS)
- **Frontend (`apps/web`):** React 19, Vite, Tailwind CSS v4, shadcn/ui, React Router, TanStack Query, `@supabase/supabase-js`
- **Ponte Local Windows (`apps/holyrics-bridge`):** `@comuniva/holyrics-bridge` — Node.js 22+ LTS, TypeScript, `fetch` nativo, `tsup`, Vitest
- **Contratos (`packages/shared`):** Schemas Zod, DTOs, `APIError`, `ErrorCode` e `PaginatedResponse<T>`
- **Testes:** Jest + Supertest (`apps/api`), Vitest + React Testing Library (`apps/web`, `packages/shared`, `apps/holyrics-bridge`)
- **Infraestrutura:** Docker multi-estágio (Cloud Run `Dockerfile` na raiz, `apps/api/Dockerfile`, `apps/web` com Nginx SPA) e `docker-compose.yml`

---

## Estrutura do Repositório

```text
comuniva/
├── apps/
│   ├── api/                 # API REST NestJS (/api/v1), Prisma e Swagger (/api/docs)
│   ├── web/                 # App React mobile-first (Vite + Tailwind v4 + Nginx SPA)
│   └── holyrics-bridge/     # Micro-agente local Windows para API Local do Holyrics
├── packages/
│   └── shared/              # Schemas Zod, tipos DTO e contratos compartilhados
├── scripts/                 # Guards e utilitários (ex.: check-web-bundle-budget.mjs)
├── spec/                    # Mapa de capacidades e especificações dos módulos
├── docs/                    # Documentação de produto e backlog
├── tasks/                   # Planos de implementação e checklists
├── Dockerfile               # Build multi-estágio raiz para Google Cloud Run (API)
├── docker-compose.yml       # Orquestração API + Web + PostgreSQL opcional (local-db)
├── render.yaml              # Alternativa de deploy da API no Render
├── vercel.json              # Configuração de deploy estático do frontend na Vercel
├── PERF.md                  # Baseline de performance, ledger de otimizações e guards
└── .env.example             # Template de variáveis de ambiente
```

---

## API REST

| Rota base                      | Acesso principal                                       | Responsabilidade                                                                                         |
| ------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/health`           | Público                                                | Verifica saúde da API e conectividade com o PostgreSQL (`200` ou `503`)                                  |
| `/api/v1/auth/*`               | Autenticado                                            | Resolução de sessão (`/auth/me`), vínculo de e-mail pré-cadastrado e contexto `{ user, church, role }`   |
| `/api/v1/churches/*`           | Autenticado / `ADMIN`, `LEADER`                        | Consulta e atualização de dados da igreja atual (`name`, `timezone`)                                     |
| `/api/v1/people/*`             | Autenticado / `ADMIN`, `LEADER`                        | Perfil próprio (`/people/me`), dependentes (`/me/dependents`), responsáveis, `birthDate` e `affiliation` |
| `/api/v1/worship-team/*`       | Autenticado / `ADMIN`, `LEADER`                        | Funções do ministério, membros da equipe, habilidades e combinações simultâneas                          |
| `/api/v1/worship-scheduling/*` | Autenticado / `ADMIN`, `LEADER`                        | Vagas padrão, escalas mensais, cultos, restrições, solver A/B/C e publicação                             |
| `/api/v1/worship-repertoire/*` | Autenticado / `ADMIN`, `LEADER`                        | Catálogo de canções, tags, repertório por culto, memória de tom e alerta de repetição                    |
| `/api/v1/kids/*`               | Autenticado / Equipe Infantil / `ADMIN`, `LEADER`      | Salas, equipe, cuidados/alergias, check-in/out, visão de pais, histórico, avisos e privacidade do telão  |
| `/api/v1/holyrics-bridge/*`    | `ADMIN` / Equipe Infantil (`MEDIA`) / `X-Bridge-Token` | Gestão de pontes, status de conexão, aviso de teste e endpoints do micro-agente (`poll` / `ack`)         |

A documentação interativa Swagger fica disponível em `/api/docs` quando `ENABLE_SWAGGER=true` (em `NODE_ENV=production`, o padrão é `false`).

---

## Executando Localmente

### Pré-requisitos

- **Node.js 22+ LTS**
- **pnpm 10+** (`npm install -g pnpm@10.6.5`)
- **PostgreSQL 15+** e projeto **Supabase** para autenticação (Google OAuth / Microsoft (Hotmail/Outlook) / Magic Link)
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
   - **Azure (Microsoft / Hotmail / Outlook):** registre um app no Microsoft Entra ID (_Personal Microsoft accounts only_ ou _Multitenant + personal accounts_), configure a Redirect URI `https://<SEU-PROJECT-REF>.supabase.co/auth/v1/callback`, gere um `Client Secret` (copie o **Value**, atenção à expiração máxima de 24 meses), habilite o provedor **Azure** no Supabase com `Client ID` e `Client Secret` e defina a **Azure Tenant URL** como `https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad` (tenant ID fixo da Microsoft para contas pessoais, necessário para bater com o `iss` do ID token no Supabase Auth) ou `https://login.microsoftonline.com/common` (pessoais + organizacionais).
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

| Comando                                             | Descrição                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `pnpm dev`                                          | Sobe `apps/api` e `apps/web` em paralelo                                                   |
| `pnpm build`                                        | Compila `@comuniva/shared`, `@comuniva/api`, `@comuniva/web` e `@comuniva/holyrics-bridge` |
| `pnpm lint`                                         | Executa ESLint em todo o monorepo                                                          |
| `pnpm typecheck`                                    | Executa `tsc --noEmit` em todos os pacotes                                                 |
| `pnpm test`                                         | Executa testes unitários (Vitest e Jest)                                                   |
| `pnpm format:check`                                 | Verifica a formatação do código com Prettier                                               |
| `pnpm perf:budget`                                  | Valida o budget de bundle inicial do frontend (`scripts/check-web-bundle-budget.mjs`)      |
| `pnpm --filter @comuniva/holyrics-bridge test`      | Executa os testes Vitest do micro-agente local Windows                                     |
| `pnpm --filter @comuniva/holyrics-bridge start`     | Executa a ponte local Holyrics em desenvolvimento                                          |
| `pnpm --filter @comuniva/api test:e2e`              | Executa a suíte E2E Supertest da API                                                       |
| `pnpm --filter @comuniva/api test:cov`              | Gera relatório de cobertura da API                                                         |
| `pnpm --filter @comuniva/api prisma:migrate:deploy` | Aplica migrations pendentes no banco                                                       |
| `pnpm --filter @comuniva/api prisma:seed`           | Executa o seed idempotente da igreja e administrador                                       |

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

- **API principal (`Google Cloud Run` — `southamerica-east1`):** empacotada via [`Dockerfile`](Dockerfile) na raiz (build multi-estágio com contexto raiz para deploy contínuo via GitHub, porta padrão `8080`, `HEALTHCHECK` em `/api/v1/health` e suporte a `RUN_MIGRATIONS_ON_START=true` via [`apps/api/docker-entrypoint.sh`](apps/api/docker-entrypoint.sh)), mantendo baixa latência junto ao banco na região `sa-east-1` (São Paulo).
- **Alternativa de deploy da API (Render / containers):** [`apps/api/Dockerfile`](apps/api/Dockerfile) e [`render.yaml`](render.yaml) seguem disponíveis como alternativa pronta para execução em provedores de containers ou infraestrutura própria.
- **Frontend (`apps/web`):** build estático SPA servido via hospedagem estática ([`vercel.json`](vercel.json)) ou Nginx ([`apps/web/Dockerfile`](apps/web/Dockerfile) / [`apps/web/nginx.conf`](apps/web/nginx.conf)).
- **Ponte local Holyrics (`apps/holyrics-bridge`):** consulte [`apps/holyrics-bridge/README.md`](apps/holyrics-bridge/README.md) para instalação e configuração passo a passo no computador Windows da projeção.
- **Checklist de produção:**
  - Definir `NODE_ENV=production` e `ENABLE_SWAGGER=false`.
  - Configurar `CORS_ORIGINS` com a origem exata do frontend (sem barra final).
  - Cadastrar a URL pública de callback (`/auth/callback`) no provedor de autenticação.
  - Validar `GET /api/v1/health` retornando `200 OK` com `"status":"ok"` e `"database":"up"`.
