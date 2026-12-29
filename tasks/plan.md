# Implementation Plan: Atalhos de Chegada, QR Codes e Faixa Rápida do Check-in (`kids-checkin-shortcuts`)

Source spec: [spec/SPEC-kids-checkin-shortcuts.md](../spec/SPEC-kids-checkin-shortcuts.md) (aprovada em 2026-12-29)  
Base spec: [spec/SPEC-kids-checkin.md](../spec/SPEC-kids-checkin.md)  
Task checklist: [tasks/todo.md](./todo.md)

## Overview

Implementar a **BL-017** para reduzir o caminho da chegada do voluntário do Ministério Infantil (celular pessoal com login individual) até o início do check-in/chamada para 0–1 toque: preservação de destino em todos os métodos de login, rotas curtas `/checkin` e `/checkin/:roomRef`, abertura automática do formulário adequado (ou continuação pós-abertura do culto), faixa de 1 toque na Home, atalho PWA e modal lazy-loaded **"QR Codes e Links"** com placas PNG imprimíveis (Canvas 2D, encoder QR puro em TypeScript, zero novas dependências NPM e zero migrations).

## Architecture Decisions

1. **Zero alterações de banco/API e zero novas dependências NPM:** reutiliza integralmente os endpoints existentes de `identity`, `kids-checkin` e `kids-scheduling`. O encoder QR (ISO/IEC 18004 Byte Mode, ECC M, versões 1–10) e o exportador PNG (Canvas 2D) ficam em módulos lazy-loaded sob demanda (`0 kB` no bundle inicial, mantendo `≤ 200.00 kB gzip`).
2. **Preservação segura de destino pós-login:** persistência em `sessionStorage` (`comuniva:post-auth-redirect`) + leitura de `?next=` em `/auth/callback`, sempre passando por `sanitizeRedirectPath` para bloquear _open redirect_, com limpeza imediata ao consumir ou no `signOut`.
3. **Estabilidade de QR Codes impressos:** placas impressas codificam `/checkin/<room.id>` no QR Code (imune a renomeações da sala) enquanto exibem e copiam o link humano curto `/checkin/<room.slug>`; a rota `/checkin/:roomRef` aceita ambos (`id` ou `slug`).
4. **Resolução determinística em `@comuniva/shared`:** helper puro `resolveKidsCheckinShortcutRoom` concentra a lógica de resolução por parâmetro vs. sala única escalada hoje, evitando divergência entre `/checkin` e a faixa na Home.
5. **Isolamento de queries para não-operadores:** nem `HomePage` nem `KidsCheckinShortcutPage` disparam queries operacionais de salas/sessões/escala para usuários sem `canOperateKids`.

## Task List

### Phase 1: Fundação Compartilhada & Login

- [x] **Task 1:** Helpers puros de atalho de check-in em `@comuniva/shared` + testes Vitest
- [x] **Task 2:** Preservação de destino pós-login (`auth-helpers`, `protected-route`, `login-page`, `auth-callback-page`, `auth-context`) + testes RTL

### Checkpoint 1: Fundação & Auth

- [x] `@comuniva/shared` build/test/typecheck/lint passam
- [x] Testes de auth (`auth-flow.spec.tsx`, `login-page.spec.tsx`) passam

### Phase 2: Fluxo de Chegada (`/checkin` → `/kids`)

- [x] **Task 3:** Rota inteligente `KidsCheckinShortcutPage` (`/checkin`, `/checkin/:roomRef`) em `App.tsx` + testes RTL
- [x] **Task 4:** Continuidade de chegada em `KidsPage` (filtro de sala, auto-open `batch`/`registered`, card de chegada antecipada pós-abertura, limpeza de estado) + testes RTL

### Checkpoint 2: Chegada & Check-in

- [x] Testes de `kids-checkin-shortcut-page.spec.tsx` e `kids-page.spec.tsx` passam

### Phase 3: Home, PWA & QR Codes / Placas

- [x] **Task 5:** Faixa de 1 toque `HomeKidsArrivalBanner` na `HomePage` + atalho PWA em `site.webmanifest` + testes RTL
- [x] **Task 6:** Motor QR puro em TypeScript (`qr-code-matrix.ts`) + renderizador de placa PNG e impressão (`checkin-plaque-exporter.ts`) + testes Vitest
- [x] **Task 7:** Modal lazy-loaded `KidsCheckinShortcutsModal` integrado em `KidsPage` (`canOperateKids`) e `KidsTeamPage` aba Salas (`canManageKids`) + testes RTL

### Checkpoint 3: Verificação Final & Fechamento

- [x] **Task 8:** `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm test`, `pnpm perf:budget`, atualizar `SPEC-kids-checkin-shortcuts.md` → `implemented` e `BL-017` → `Concluído`

## Risks and Mitigations

| Risk                                                             | Impact | Mitigation                                                                                                                                                                                               |
| ---------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| QR Code gerado manualmente inválido ou ilegível                  | High   | Implementar ISO/IEC 18004 completo (GF(256) Reed-Solomon, 8 máscaras com penalidade padrão, format/version info, quiet zone ≥ 4) e validar com testes unitários rigorosos de matriz e vetores conhecidos |
| Reabertura indesejada do modal de check-in ao recarregar `/kids` | Med    | Consumir intenção via `ref` uma única vez e limpar `location.state`/query imediatamente com `navigate(..., { replace: true, state: null })`                                                              |
| Regressão no orçamento de bundle (`200.00 kB gzip`)              | Med    | Lazy-load do modal de QR Codes, encoder QR, exportador PNG e `KidsCheckinShortcutPage`; validar com `pnpm perf:budget`                                                                                   |
| Open redirect via `?next=` ou `sessionStorage` adulterado        | High   | Sanitização estrita via `sanitizeRedirectPath` em todas as leituras/escritas                                                                                                                             |

## Open Questions

- Nenhuma — todas as decisões foram fechadas na spec aprovada.
