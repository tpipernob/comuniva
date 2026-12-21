# Implementation Plan: Holyrics Local Bridge & Projector Integration (`holyrics-bridge`) — V2

Source spec: [spec/SPEC-holyrics-bridge.md](../spec/SPEC-holyrics-bridge.md) (approved 2026-12-19)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)  
Branch: `feat/v2-kids-holyrics`

## Overview

Conectar automaticamente os avisos de chamada de pais de `kids-checkin` ao **Holyrics** local no computador Windows da igreja com custo zero (sem Plano Avançado e sem abrir portas no roteador), usando:

1. Pareamento seguro de pontes (`holyrics_bridges`) exclusivo de `ADMIN`, exibindo `plainToken` (`cmv_brg_...`) uma única vez e persistindo apenas `SHA-256(plainToken)`.
2. Protocolo outbound HTTPS leve (`agent/poll` + `agent/alerts/:alertId/ack`) autenticado por `BridgeTokenGuard` (`X-Bridge-Token`), mantendo heartbeat e evitando cold start.
3. Micro-agente local leve para Windows (`apps/holyrics-bridge`, Node.js 22+ LTS, `fetch` nativo, zero dependências pesadas) com adapter configurável para a API Local do Holyrics, cache anti-duplicação em memória, backoff exponencial e `DRY_RUN`.
4. Indicador de saúde em tempo real no topo de `/kids/alerts`, seção de gestão em `/kids` (Configuração → Integração Holyrics) e botão **Enviar aviso de teste** (TTL de 2 minutos).

## Architecture Decisions

- **Unidirectional boundary (`identity → people (+ people-family) → kids-checkin → holyrics-bridge`):** `HolyricsBridgeModule` importa `KidsCheckinModule` e consome alertas reais exclusivamente via fachada de `KidsCheckinService` (`listPendingAlertsForBridge`, `markAlertDisplayedByBridge`, `resolveActorAccess`). Zero dependência reversa.
- **Secure token storage:** Token opaco `cmv_brg_<base64url(24 bytes)>` exibido apenas na criação/rotação. Banco armazena apenas `token_hash` (SHA-256 hex 64 chars) e `token_prefix` (14 chars). `BridgeTokenGuard` compara com `crypto.timingSafeEqual`, rejeita pontes inativas com `401` e nunca loga o token.
- **Idempotent ack:** `KidsCheckinService.markAlertDisplayedByBridge` retorna `true` quando o alerta existe na igreja (mesmo se já marcado `DISPLAYED`/`RESOLVED`), evitando erro em retries de rede.
- **Additive migration & mandatory RLS:** Tabelas `holyrics_bridges` e `holyrics_bridge_test_alerts` com CHECKs (`duration_seconds BETWEEN 5 AND 120`, `expires_at > created_at`), índices de FK/consulta e `ENABLE ROW LEVEL SECURITY` sem políticas permissivas.
- **Configurable Holyrics adapter:** `HOLYRICS_ALERT_ENDPOINT`, `HOLYRICS_PAYLOAD_MODE` (`alert` | `communication`) e `DRY_RUN` isolam diferenças de versão da API Local do Holyrics até a validação presencial no telão da igreja.

## Dependency Graph

```text
Step 1 (tasks/plan.md & tasks/todo.md)
  └──► Step 2 (@comuniva/shared: enums, computeBridgeConnectionState, Zod schemas, DTOs & tests)
         ├──► Step 3 (Prisma schema + additive RLS migration)
         │      └──► Step 4 (apps/api holyrics-bridge module + idempotent ack + unit ≥ 80% + E2E)
         ├──► Step 5 (apps/holyrics-bridge Windows micro-agent + README + start-bridge.bat + Vitest)
         └──► Step 6 (apps/web Holyrics status banner + Config section + RTL tests)
                └──► Step 7 (Full verification, prettier check, update checklists & commit)
```

## Task List

- [x] Step 1: Write `tasks/plan.md` and `tasks/todo.md` for `holyrics-bridge`
- [x] Step 2: Add `@comuniva/shared` `holyrics-bridge.ts`, re-export in `index.ts`, and add `holyrics-bridge.spec.ts`
- [x] Step 3: Add `HolyricsTargetStatus`, `HolyricsTestAlertStatus`, `HolyricsBridge`, `HolyricsBridgeTestAlert` to `schema.prisma` and deploy additive RLS migration `20261220163000_add_holyrics_bridge_module`
- [x] Step 4: Implement `apps/api/src/modules/holyrics-bridge`, make `KidsCheckinService.markAlertDisplayedByBridge` idempotent, wire `AppModule`, and add unit (≥ 80% cov) + `holyrics-bridge.e2e-spec.ts`
- [x] Step 5: Create `apps/holyrics-bridge` (`@comuniva/holyrics-bridge`) with config, Holyrics adapter, Comuniva client, runner (backoff + dedup + DRY_RUN), CLI, `README.md`, `scripts/start-bridge.bat`, and Vitest specs
- [x] Step 6: Add frontend `holyrics-bridge-api.ts`, `holyrics-bridge-hooks.ts`, `holyrics-status-banner.tsx`, `holyrics-bridge-section.tsx`, wire into `/kids/alerts` & `/kids`, and add/update RTL tests
- [x] Step 7: Run full verification (`build`, `lint`, `typecheck`, `prettier --check`, `test`, `test:cov` ≥ 80%, `test:e2e`), update checklists, and commit on `feat/v2-kids-holyrics` (no push)
