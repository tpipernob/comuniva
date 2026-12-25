# Implementation Plan: Members 360º Overview, Ministry Filters & Export (`members-overview`) — V3

Source spec: [spec/SPEC-members-overview.md](../spec/SPEC-members-overview.md) (approved 2026-12-25)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)

## Overview

Entregar a camada transversal de **leitura 360º, indicadores operacionais, filtro por ministério e exportação simples (CSV + WhatsApp)** sobre `people` + `people-members`, sem novas tabelas/migrations e respeitando dependências estritamente unidirecionais (`members-overview → people, worship-team, kids-checkin`):

1. **Contratos compartilhados e helpers puros (`@comuniva/shared`):** schemas/DTOs de visão geral, filtros por ministério, resumo, exportação e ficha 360º, além de `sanitizeCsvCell`, `buildMembersCsv`, `formatBirthdaysForWhatsApp` e `formatMembersListForWhatsApp`.
2. **Fachadas read-only e módulo `members-overview` (`apps/api`):** adicionar `listActiveMinistryMembershipsInChurch(churchId, personIds?)` em `WorshipTeamService` e `KidsCheckinService`; criar `MembersOverviewModule` com rotas estáticas (`/summary`, `/people`, `/export`) antes de `/:personId`, cobertura unitária ≥ 80% e E2E.
3. **Integração na UI em `/people` (`apps/web`):** barra de resumo no topo, filtro por ministério, badges nos cartões, ficha 360º somente leitura com atalhos **Editar** / **Família**, e botões **Exportar CSV** / **Copiar WhatsApp**.

## Resolved Decisions

1. **Navegação:** tudo integrado em `/people` (cards de resumo no topo + filtro por ministério + ficha 360º + botões Exportar CSV / Copiar WhatsApp), sem criar item separado no menu lateral.
2. **CSV:** separador `;`, UTF-8 com BOM (`\uFEFF`) e sanitização contra CSV formula injection (OWASP: prefixar `'` em células iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r`).
3. **Colunas do CSV:** `Nome completo, Apelido, Situação, Vínculo, Telefone, E-mail, Nascimento, Estado civil, Batizado, Data batismo, Entrada, Família, Ministérios, Cidade, UF` (omitindo `notes` internos).

## Task List

- [x] **Step 1: Aprovar spec e atualizar docs de planejamento**
  - Files: `spec/SPEC-members-overview.md`, `tasks/plan.md`, `tasks/todo.md`
  - Acceptance: spec marcada `approved (2026-12-25)` com `Resolved Decisions`; plano e todo atualizados.

- [x] **Step 2: Contratos compartilhados e helpers puros (`packages/shared`)**
  - Files: `packages/shared/src/members-overview.ts`, `packages/shared/src/members-overview.spec.ts`, `packages/shared/src/index.ts`
  - Acceptance: schemas, DTOs, `sanitizeCsvCell`, `buildMembersCsv`, `formatBirthdaysForWhatsApp`, `formatMembersListForWhatsApp` testados e buildando.
  - Verify: `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared test`

- [x] **Step 3: Fachadas read-only e módulo backend `members-overview` (`apps/api`)**
  - Files: `worship-team.service.ts`, `kids-checkin.service.ts`, `members-overview/*`, `app.module.ts`, `test/members-overview.e2e-spec.ts`
  - Acceptance: zero migrations novas, dependência unidirecional, rotas estáticas antes de `/:personId`, RBAC `ADMIN|LEADER`, cobertura ≥ 80% e E2E verde.
  - Verify: `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:cov && pnpm --filter @comuniva/api test:e2e`

- [x] **Step 4: Integração frontend em `/people` (`apps/web`)**
  - Files: `members-overview-api.ts`, `members-overview-hooks.ts`, `people-hooks.ts`, `members-summary-bar.tsx`, `member-detail-360-sheet.tsx`, `people-page.tsx`, `people-page.spec.tsx`
  - Acceptance: barra de resumo, filtro por ministério, badges, ficha 360º, Exportar CSV e Copiar WhatsApp funcionando e testados.
  - Verify: `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web build && pnpm perf:budget`

- [x] **Step 5: Verificação final integrada e commit escopado**
  - Acceptance: `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm perf:budget`, `pnpm test`, `test:cov` e `test:e2e` verdes; checklists `[x]` atualizados; commit sem arquivos locais não rastreados e sem push.
