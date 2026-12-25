# Spec: Holyrics Local Bridge & Projector Integration (`holyrics-bridge`) — V2

- **Module id:** `holyrics-bridge`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `kids-checkin` ([SPEC-kids-checkin.md](./SPEC-kids-checkin.md))
- **Status:** approved (2026-12-19)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)
- **Declaração de Intenção:** [comuniva-v2-kids-holyrics.md](../docs/intent/comuniva-v2-kids-holyrics.md)

---

## Objective

Conectar automaticamente os avisos de chamada de pais do módulo [`kids-checkin`](./SPEC-kids-checkin.md) ao **Holyrics** instalado no computador Windows da igreja **com custo zero** (sem Holyrics Plano Avançado e sem abrir portas no roteador da igreja), combinando:

1. **Pareamento seguro de pontes por igreja (`holyrics_bridges`)** gerenciado exclusivamente por `ADMIN`, com token opaco exibido uma única vez e armazenado no banco apenas como hash SHA-256.
2. **Protocolo outbound HTTPS leve** (`agent/poll` + `agent/alerts/:id/ack`) autenticado por `BridgeTokenGuard` (`X-Bridge-Token`), que mantém o status de saúde da ponte visível no Comuniva e evita _cold start_ da API em nuvem (Cloud Run / Render) durante o culto.
3. **Micro-agente local para Windows (`apps/holyrics-bridge`)** em TypeScript/Node.js 22+ LTS (zero dependências pesadas, `fetch` nativo) com adapter configurável para a **API Local gratuita do Holyrics** (`http://127.0.0.1:<porta>/api/<endpoint>?token=<token>`), deduplicação em memória, backoff exponencial e fallback garantido pela **Central de Avisos** web (`/kids/alerts`) caso a ponte ou o Holyrics fiquem indisponíveis.
4. **Validação antes do culto:** indicador de status em tempo real (**Online**, **Holyrics inacessível**, **Offline**) e botão **Enviar aviso de teste** sem precisar abrir sessão nem cadastrar criança.

### Histórias de Usuário & Critérios de Aceitação

1. **Cadastro, rotação e revogação de pontes (`ADMIN` global):**
   - Como `ADMIN` da igreja, quero cadastrar uma ponte (ex.: _"PC Projeção — Auditório Principal"_), copiar o token gerado (`cmv_brg_...`) exibido **uma única vez**, rotacionar o token caso necessário ou revogar/desativar uma ponte imediatamente.
   - O banco de dados nunca armazena o token em texto puro — apenas o `tokenHash` (SHA-256) e um `tokenPrefix` mascarado para identificação visual.
   - Usuários `LEADER`, `VOLUNTEER`, `MEDIA` ou `MEMBER` recebem `403 FORBIDDEN` nas rotas de gestão de pontes.

2. **Entrega automática de avisos ao Holyrics (micro-agente Windows `apps/holyrics-bridge`):**
   - Com a ponte rodando no PC Windows da projeção e a API Local do Holyrics habilitada, a ponte consulta `POST /api/v1/holyrics-bridge/agent/poll` em intervalo curto configurável (padrão `4s`) reportando se o Holyrics local está alcançável.
   - Para cada aviso `PENDING` retornado (seja `KIDS_ALERT` real ou `TEST_ALERT`), a ponte envia uma requisição HTTP `POST` para a API Local do Holyrics (`127.0.0.1:<porta>`) com timeout curto (`3s`).
   - Somente após resposta `2xx` do Holyrics local, a ponte envia `POST /api/v1/holyrics-bridge/agent/alerts/:alertId/ack`, que marca o aviso real como `DISPLAYED` (`displayedBySource = 'HOLYRICS_BRIDGE'`) via fachada de `KidsCheckinService` (ou marca o `TEST_ALERT` como `DISPLAYED`).
   - Se o Holyrics estiver fechado ou inacessível, a ponte **não** confirma (`ack`), reporta `holyricsStatus = 'UNREACHABLE'` + resumo do erro no heartbeat seguinte e deixa o aviso `PENDING` visível na **Central de Avisos** web (`/kids/alerts`) para ação manual do operador.
   - Um cache em memória com TTL na ponte impede exibir duas vezes o mesmo `alertId` caso ocorra falha momentânea de rede após o envio bem-sucedido ao Holyrics e antes do `ack`.

3. **Monitoramento de saúde e teste antes do culto (`ADMIN`, equipe do infantil e `MEDIA`):**
   - No topo da **Central de Avisos** (`/kids/alerts`) e na aba **Configuração → Integração Holyrics**, a equipe vê claramente se a integração está **Online** (visto nos últimos 30s com Holyrics `CONNECTED`), **Holyrics inacessível** (ponte ativa, mas Holyrics local não responde) ou **Offline** (ponte desligada ou sem contato há > 30s).
   - `ADMIN` ou `KidsTeamRole.LEADER` podem acionar **Enviar aviso de teste** para uma ponte ativa; o teste expira automaticamente em **2 minutos** caso a ponte esteja desligada (nunca disparando dias depois durante outro culto).

4. **Isolamento multi-igreja:**
   - Um token de ponte resolve estritamente o `churchId` da ponte dona daquele `tokenHash`. A ponte nunca recebe nem consegue confirmar avisos de outra igreja (`404 NOT_FOUND`).

---

## Tech Stack

- **Backend (`apps/api`):** herda integralmente NestJS 11 + Prisma + PostgreSQL/Supabase + Zod + `node:crypto` (SHA-256 + `timingSafeEqual`), sem novas dependências de runtime.
- **Micro-agente local (`apps/holyrics-bridge`):** novo workspace TypeScript no monorepo (`@comuniva/holyrics-bridge`), Node.js 22+ LTS com `fetch` nativo (sem Axios nem bibliotecas pesadas), consumindo `@comuniva/shared` + `tsup` (ou `tsc`) + `vitest` para testes unitários/integração com servidor HTTP mockado.
- **Frontend (`apps/web`):** herda React 19 + TanStack Query + shadcn/ui, adicionando seção de gestão de pontes na aba Configuração de `/kids` e banner de status em `/kids/alerts`.

---

## Commands

```bash
# Build, lint, formatação e checagem de tipos (incluindo apps/holyrics-bridge)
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
pnpm --filter @comuniva/holyrics-bridge test

# Banco de dados (Prisma)
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:dev --name add_holyrics_bridge_module
pnpm --filter @comuniva/api prisma:migrate:deploy

# Execução local da ponte (desenvolvimento / dry-run)
pnpm --filter @comuniva/holyrics-bridge start
```

---

## Project Structure

```text
comuniva/
├── packages/shared/src/
│   ├── index.ts                                       # Reexporta ./holyrics-bridge
│   ├── holyrics-bridge.ts                             # Enums, helpers puros (computeBridgeConnectionState), schemas Zod e DTOs
│   └── holyrics-bridge.spec.ts                        # Testes unitários dos contratos e helper de estado de conexão
├── apps/api/
│   ├── prisma/
│   │   ├── schema.prisma                              # + enums HolyricsTargetStatus, HolyricsTestAlertStatus + models HolyricsBridge, HolyricsBridgeTestAlert
│   │   └── migrations/
│   │       └── <ts>_add_holyrics_bridge_module/
│   │           └── migration.sql                      # 2 tabelas, CHECKs, índices FK e ENABLE ROW LEVEL SECURITY em ambas
│   ├── src/
│   │   ├── app.module.ts                              # Registra HolyricsBridgeModule
│   │   └── modules/holyrics-bridge/
│   │       ├── holyrics-bridge.module.ts              # Importa KidsCheckinModule
│   │       ├── bridge-token.guard.ts                  # Valida header X-Bridge-Token via SHA-256 e anexa request.bridge
│   │       ├── bridge-context.decorator.ts            # Decorator @CurrentBridge()
│   │       ├── holyrics-bridge.controller.ts          # Rotas admin (/holyrics-bridge/*) e agente (@Public + @UseGuards(BridgeTokenGuard))
│   │       ├── holyrics-bridge.controller.spec.ts
│   │       ├── holyrics-bridge.service.ts             # CRUD pontes, geração/rotação segura de token, test-alert, poll e ack via fachada KidsCheckinService
│   │       └── holyrics-bridge.service.spec.ts        # Cobertura ≥ 80%
│   └── test/
│       └── holyrics-bridge.e2e-spec.ts                # Supertest E2E: pareamento, token revogado/rotacionado, poll + ack integrando kids-checkin, expiração de teste e multi-igreja
├── apps/holyrics-bridge/                              # NOVO pacote leve para PC Windows
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── .env.example                                   # Variáveis da ponte (COMUNIVA_API_URL, COMUNIVA_BRIDGE_TOKEN, HOLYRICS_*)
│   ├── README.md                                      # Guia passo a passo em pt-BR (Holyrics API Local + Windows)
│   ├── scripts/
│   │   └── start-bridge.bat                           # Atalho de inicialização no Windows
│   └── src/
│       ├── config.ts                                  # Carregamento e validação Zod da configuração local
│       ├── holyrics-client.ts                         # Adapter HTTP configurável para API Local do Holyrics (+ dry-run)
│       ├── comuniva-client.ts                         # Cliente HTTP outbound para agent/poll e agent/alerts/:id/ack
│       ├── bridge-runner.ts                           # Loop com backoff exponencial, cache anti-duplicação TTL e shutdown gracioso
│       ├── index.ts                                   # Entrypoint CLI
│       ├── holyrics-client.spec.ts                    # Testes unitários do adapter Holyrics
│       └── bridge-runner.spec.ts                      # Testes de fluxo poll → Holyrics → ack, falha Holyrics (sem ack), deduplicação e backoff
├── apps/web/src/features/kids/
│   ├── holyrics-bridge-api.ts                         # Chamadas tipadas para /api/v1/holyrics-bridge/*
│   ├── holyrics-bridge-hooks.ts                       # Hooks TanStack Query (status, gestão e test-alert)
│   ├── holyrics-bridge-section.tsx                    # Seção Integração Holyrics (aba Configuração em /kids — ADMIN) + modal token exibido 1 vez
│   ├── holyrics-status-banner.tsx                     # Banner compacto de status da ponte no topo de /kids/alerts
│   └── holyrics-bridge-section.spec.tsx               # Testes RTL de cadastro, exibição única de token, rotação, revogação e teste
└── spec/
    └── SPEC-holyrics-bridge.md
```

---

## Data Model & Database Security

### Modelos Prisma (`apps/api/prisma/schema.prisma`)

```prisma
enum HolyricsTargetStatus {
  UNKNOWN
  CONNECTED
  UNREACHABLE

  @@map("holyrics_target_status")
}

enum HolyricsTestAlertStatus {
  PENDING
  DISPLAYED
  EXPIRED

  @@map("holyrics_test_alert_status")
}

model HolyricsBridge {
  id                 String               @id @default(uuid()) @db.Uuid
  churchId           String               @map("church_id") @db.Uuid
  name               String               @db.VarChar(80)
  tokenPrefix        String               @map("token_prefix") @db.VarChar(20)
  tokenHash          String               @unique @map("token_hash") @db.VarChar(64)
  isActive           Boolean              @default(true) @map("is_active")
  lastSeenAt         DateTime?            @map("last_seen_at") @db.Timestamptz(6)
  lastHolyricsStatus HolyricsTargetStatus @default(UNKNOWN) @map("last_holyrics_status")
  lastErrorMessage   String?              @map("last_error_message") @db.VarChar(240)
  agentVersion       String?              @map("agent_version") @db.VarChar(32)
  createdByUserId    String?              @map("created_by_user_id") @db.Uuid
  createdAt          DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt          DateTime             @updatedAt @map("updated_at") @db.Timestamptz(6)

  church        Church                    @relation(fields: [churchId], references: [id], onDelete: Restrict)
  createdByUser User?                     @relation("HolyricsBridgeCreatedByUser", fields: [createdByUserId], references: [id], onDelete: SetNull)
  testAlerts    HolyricsBridgeTestAlert[]

  @@index([churchId, isActive, name])
  @@index([createdByUserId])
  @@map("holyrics_bridges")
}

model HolyricsBridgeTestAlert {
  id                String                  @id @default(uuid()) @db.Uuid
  churchId          String                  @map("church_id") @db.Uuid
  bridgeId          String                  @map("bridge_id") @db.Uuid
  displayMessage    String                  @map("display_message") @db.VarChar(240)
  durationSeconds   Int                     @default(15) @map("duration_seconds")
  status            HolyricsTestAlertStatus @default(PENDING)
  requestedByUserId String?                 @map("requested_by_user_id") @db.Uuid
  displayedAt       DateTime?               @map("displayed_at") @db.Timestamptz(6)
  expiresAt         DateTime                @map("expires_at") @db.Timestamptz(6)
  createdAt         DateTime                @default(now()) @map("created_at") @db.Timestamptz(6)

  church          Church         @relation(fields: [churchId], references: [id], onDelete: Restrict)
  bridge          HolyricsBridge @relation(fields: [bridgeId], references: [id], onDelete: Cascade)
  requestedByUser User?          @relation("HolyricsTestAlertRequestedByUser", fields: [requestedByUserId], references: [id], onDelete: SetNull)

  @@index([churchId, bridgeId, status, expiresAt])
  @@index([bridgeId])
  @@index([requestedByUserId])
  @@map("holyrics_bridge_test_alerts")
}
```

### Regras de Banco, Tokens e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório:** a migration SQL habilita `ALTER TABLE "public"."holyrics_bridges" ENABLE ROW LEVEL SECURITY;` e `ALTER TABLE "public"."holyrics_bridge_test_alerts" ENABLE ROW LEVEL SECURITY;` sem políticas permissivas para `anon` ou `authenticated`.
2. **`CHECK` constraints:**
   - `holyrics_bridge_test_alerts`: `CHECK ("duration_seconds" BETWEEN 5 AND 120)` e `CHECK ("expires_at" > "created_at")`.
3. **Armazenamento seguro de token:**
   - Token gerado via `crypto.randomBytes(24).toString('base64url')` com prefixo `cmv_brg_`.
   - Apenas `SHA-256(plainToken)` (64 hex chars) é gravado em `token_hash`; `token_prefix` guarda apenas os primeiros 14 caracteres para exibição segura na UI.
   - `BridgeTokenGuard` rejeita com `401 UNAUTHORIZED` tokens ausentes, malformados, desconhecidos ou pertencentes a pontes com `isActive = false`, nunca logando o token em texto puro.

---

## API Contracts & Module Boundaries

### Endpoints REST (`/api/v1/holyrics-bridge`)

Rotas estáticas (`/status`, `/agent/poll`, `/agent/alerts/:alertId/ack`) declaradas antes de `/:id`.

| Método  | Rota                                                | Autenticação / Acesso                                | Status | Descrição                                                                                                                                                                                                                                       |
| ------- | --------------------------------------------------- | ---------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/holyrics-bridge/status`                    | JWT (`canOperateKids` \| `canViewAlerts` \| `ADMIN`) | `200`  | Resumo de saúde das pontes ativas da igreja para exibir banner em `/kids/alerts` e `/kids`.                                                                                                                                                     |
| `GET`   | `/api/v1/holyrics-bridge`                           | JWT (`ADMIN`)                                        | `200`  | Lista todas as pontes da igreja com estado computado, `tokenPrefix`, `lastSeenAt`, `lastHolyricsStatus`, `lastErrorMessage`, `agentVersion`.                                                                                                    |
| `POST`  | `/api/v1/holyrics-bridge`                           | JWT (`ADMIN`)                                        | `201`  | Cria ponte e retorna `{ bridge, plainToken }` (única exibição do token).                                                                                                                                                                        |
| `PATCH` | `/api/v1/holyrics-bridge/:id`                       | JWT (`ADMIN`)                                        | `200`  | Atualiza `name` e/ou `isActive` (revogação/reativação).                                                                                                                                                                                         |
| `POST`  | `/api/v1/holyrics-bridge/:id/rotate-token`          | JWT (`ADMIN`)                                        | `200`  | Gera novo `plainToken` e invalida imediatamente o anterior.                                                                                                                                                                                     |
| `POST`  | `/api/v1/holyrics-bridge/:id/test-alert`            | JWT (`canManageKids` \| `ADMIN`)                     | `201`  | Enfileira aviso de teste com validade de 2 minutos para a ponte ativa `:id` (`409` se inativa).                                                                                                                                                 |
| `POST`  | `/api/v1/holyrics-bridge/agent/poll`                | `@Public()` + `BridgeTokenGuard` (`X-Bridge-Token`)  | `200`  | Registra heartbeat (`holyricsStatus`, `agentVersion`, `lastErrorMessage`) e retorna `{ serverTime, pollIntervalMs, alerts }` (avisos `KIDS_ALERT` via fachada `KidsCheckinService.listPendingAlertsForBridge` + `TEST_ALERT` válidos da ponte). |
| `POST`  | `/api/v1/holyrics-bridge/agent/alerts/:alertId/ack` | `@Public()` + `BridgeTokenGuard` (`X-Bridge-Token`)  | `200`  | Confirma projeção no Holyrics (`kind: 'KIDS_ALERT' \| 'TEST_ALERT'`), marcando `DISPLAYED` de forma idempotente via fachada `KidsCheckinService.markAlertDisplayedByBridge` ou atualizando `HolyricsBridgeTestAlert`.                           |

### Adapter Configurável do Holyrics (`apps/holyrics-bridge/src/holyrics-client.ts`)

Baseado na documentação oficial da **API Local do Holyrics** (`Arquivo → Configurações → Servidor de API → API server - Local`, requisições HTTP `POST` com `?token=<HOLYRICS_API_TOKEN>` e `Content-Type: application/json`):

- URL padrão: `POST ${HOLYRICS_BASE_URL}/api/${HOLYRICS_ALERT_ENDPOINT}?token=${HOLYRICS_API_TOKEN}`
- `HOLYRICS_ALERT_ENDPOINT` e `HOLYRICS_PAYLOAD_MODE` configuráveis por variáveis de ambiente para acomodar diferenças entre versões do Holyrics ou escolha da igreja entre faixa de aviso na projeção principal e painel de comunicação.
- `DRY_RUN=true` permite testar o fluxo completo (Comuniva → ponte → log local → `ack`) em desenvolvimento sem precisar do Holyrics instalado.
- **Pré-requisito de validação em produção:** antes da primeira ativação na igreja, confirmar o nome exato do endpoint/JSON de alerta na versão instalada do Holyrics (`github.com/holyrics/API-Server`) e executar **Enviar aviso de teste** para validar a aparição real no telão.

---

## Frontend UX (`apps/web`)

1. **Aba Configuração → Integração Holyrics (`/kids`, exclusivo `ADMIN`):**
   - Lista pontes com badge de estado (**Online**, **Holyrics inacessível**, **Offline**, **Revogada**), último contato, versão do agente e último erro (se houver).
   - Modal ao criar/rotacionar ponte exibe `plainToken` **uma única vez** com botão **Copiar token**, trecho pronto de `.env` e alerta explícito de que o token não poderá ser visualizado novamente.
   - Botões **Enviar aviso de teste**, **Rotacionar token** e **Desativar / Reativar**.
2. **Banner de status no topo de `/kids/alerts`:**
   - Exibe estado consolidado da integração Holyrics (ex.: _"Telão Holyrics: Conectado"_ ou _"Telão Holyrics: Offline — use esta tela manualmente"_), atualizando junto ao polling da Central de Avisos.

---

## Code Style

Segue integralmente o padrão do monorepo (`strict: true`, sem `any`, Zod nas fronteiras, rotas estáticas antes de dinâmicas, textos de UI/erro em `pt-BR`).

```typescript
// Exemplo de referência: rotas do agente autenticadas exclusivamente por BridgeTokenGuard
@Public()
@UseGuards(BridgeTokenGuard)
@Post('agent/poll')
@HttpCode(HttpStatus.OK)
async poll(
  @CurrentBridge() bridge: AuthenticatedBridgeContext,
  @Body(new ZodValidationPipe(BridgePollInputSchema)) input: BridgePollInput,
): Promise<BridgePollResponseDto> {
  return this.holyricsBridgeService.poll(bridge, input);
}
```

---

## Testing Strategy

- **`@comuniva/shared` (`packages/shared/src/holyrics-bridge.spec.ts`, Vitest):** validação de todos os schemas Zod e de `computeBridgeConnectionState` (`ONLINE`, `HOLYRICS_UNREACHABLE`, `OFFLINE` > 30s, `REVOKED`, `CONNECTING`).
- **Backend Unitários (`apps/api/src/modules/holyrics-bridge/*.spec.ts`, Jest — cobertura ≥ 80%):** geração/hash de token (garantindo que nunca grava texto puro), `BridgeTokenGuard` (token válido, ausente, inválido, revogado), rotação invalidando token anterior, `poll` mesclando `KIDS_ALERT` + `TEST_ALERT` não expirados, `ack` idempotente chamando `KidsCheckinService.markAlertDisplayedByBridge`, e RBAC (`ADMIN` vs `LEADER`/`VOLUNTEER`/`MEDIA`/`MEMBER`).
- **Backend E2E (`apps/api/test/holyrics-bridge.e2e-spec.ts`, Jest + Supertest):** fluxo ponta a ponta (admin cria ponte → recebe `plainToken` → voluntária dispara aviso em `kids-checkin` → ponte chama `agent/poll` com `X-Bridge-Token` → recebe aviso → chama `agent/ack` → alerta muda para `DISPLAYED` com `displayedBySource: 'HOLYRICS_BRIDGE'` → admin rotaciona token e token antigo retorna `401`) + isolamento `churchA` vs `churchB`.
- **Agente Local (`apps/holyrics-bridge/src/*.spec.ts`, Vitest):** servidor HTTP mockado simulando Comuniva e Holyrics local — valida entrega bem-sucedida + `ack`, falha do Holyrics local (NÃO chama `ack` e reporta `UNREACHABLE`), deduplicação em memória quando `ack` falha temporariamente, backoff exponencial e modo `DRY_RUN`.
- **Frontend (`apps/web/src/features/kids/holyrics-bridge-section.spec.tsx`, Vitest + RTL):** criação de ponte com exibição única de token, aviso de teste, rotação/revogação e banner de status em `/kids/alerts`.

---

## Boundaries

- **Always:**
  - Armazenar exclusivamente `SHA-256(token)` em `holyrics_bridges.token_hash`; nunca logar nem retornar `plainToken` após criação/rotação.
  - Habilitar `ENABLE ROW LEVEL SECURITY` em `holyrics_bridges` e `holyrics_bridge_test_alerts`.
  - Consumir alertas reais exclusivamente pela fachada de `KidsCheckinService`.
  - Manter `apps/holyrics-bridge` com zero dependências pesadas (Node 22+ `fetch` nativo) e garantir que falhas na ponte nunca bloqueiem a Central de Avisos web.
- **Ask first:**
  - Introduzir WebSockets/SSE persistentes ou binários nativos empacotados (ex.: Electron/pkg) fora da stack Node.js 22+ definida aqui.
- **Never:**
  - Exigir abertura de porta no roteador da igreja ou assinatura paga do Holyrics Plano Avançado.
  - Expor `tokenHash` ou `plainToken` em `GET /api/v1/holyrics-bridge` ou `GET /api/v1/holyrics-bridge/status`.
  - Criar dependência reversa de `kids-checkin` para `holyrics-bridge`.

---

## Success Criteria

- [x] Migration `add_holyrics_bridge_module` cria `holyrics_bridges` e `holyrics_bridge_test_alerts` com índices, `CHECK` constraints e `ENABLE ROW LEVEL SECURITY`, aplicada sem erros no Supabase.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` e todas as suítes (`@comuniva/shared`, `@comuniva/api` unit + `test:cov` ≥ 80% + `test:e2e`, `@comuniva/web`, `@comuniva/holyrics-bridge`) passam com saída `0` e zero testes pulados.
- [x] `ADMIN` cria, rotaciona e revoga pontes com exibição única do token; apenas o hash SHA-256 é persistido.
- [x] `apps/holyrics-bridge` executa `poll → Holyrics local → ack` com deduplicação, backoff e `DRY_RUN`, atualizando o status em `/kids/alerts` e marcando avisos reais como `DISPLAYED` (`HOLYRICS_BRIDGE`).
- [x] Botão **Enviar aviso de teste** valida a comunicação ponta a ponta com expiração automática de 2 minutos.
- [x] Isolamento multi-igreja verificado em E2E e guia `apps/holyrics-bridge/README.md` + `scripts/start-bridge.bat` prontos para instalação no PC Windows da igreja.

---

## Out of Scope (Deferred)

- **Instalador Windows `.msi`/serviço nativo assinado ou app Electron com bandeja do sistema:** na V2 o script `.bat` (opcionalmente agendado no Windows Task Scheduler) + Node 22+ entrega custo zero e manutenção simples; empacotamento `.exe`/serviço pode entrar como melhoria futura se necessário.
- **Integração com Holyrics Plano Avançado (API online na nuvem) ou outros softwares de projeção (ProPresenter, EasyWorship):** viabilizados no futuro apenas trocando/adicionando adapters sem alterar `kids-checkin`.
- **Fechamento automático remoto de alerta no telão (`CloseAlert`) ao fazer check-out:** o alerta já usa duração configurável (`durationSeconds`); limpeza remota antecipada pode entrar como incremento opcional após validação em uso real.

---

## Open Questions

- **Validação de campo/endpoint exato na versão instalada do Holyrics da igreja:** confirmar antes da ativação em produção (via documentação oficial `github.com/holyrics/API-Server` ou teste direto no PC da igreja) o nome exato do endpoint de alerta (`HOLYRICS_ALERT_ENDPOINT`) e chaves JSON esperadas; o adapter configurável já isola essa variação sem impactar o restante da arquitetura.
