# Todo: Personalizações Pessoais de Cifra e Modo Palco (`worship-chord-editor`)

Plano técnico: [tasks/plan.md](./plan.md) · Spec aprovada: [spec/SPEC-worship-chord-stage-customizations.md](../spec/SPEC-worship-chord-stage-customizations.md)

---

## Phase 1: Fundação Compartilhada & Banco de Dados

### Task 1: Motor de ancoragem/aplicação e schemas Zod de personalização (`@comuniva/shared`)

**Description:** Estender `packages/shared/src/worship-chord-engine.ts` com `buildSectionedChart(doc)` e `applyChartCustomization(doc, config)` (chaves estáveis `sectionKey` e `lineKey` invariantes a transposição e capotraste, ordenação com anexação de novas seções e contagem de órfãos) e estender `packages/shared/src/worship-chord-editor.ts` com os schemas Zod e DTOs de personalização (incluindo campo aditivo `customization` nas respostas de música e culto). Cobrir todos os cenários com testes unitários Vitest.

**Acceptance criteria:**

- [x] `buildSectionedChart(doc)` gera `sectionKey` (`${normalizeAnchorText(label) || '__intro__'}#${occurrence}`) e `lineKey` (texto da letra sem acordes, `__inst__`, `__comment__`, `__tab__` + ocorrência) de forma determinística e invariante a transposição/capotraste.
- [x] `applyChartCustomization(doc, config)` aplica `sectionOrder` (anexando novas seções ao final), ocultamento de seções e linhas, cores (`amber`, `emerald`, `sky`, `rose`), anotações e reporta `orphanedSectionKeys` / `orphanedLineCount`.
- [x] Schemas Zod validam limites: `note <= 160` caracteres, `max 100` seções em `sectionOrder`/`sections`, `max 100` linhas por seção.
- [x] `WorshipSongChartDetailResponseSchema` e `WorshipServiceChartItemDtoSchema` incluem `customization` opcional/aditivo com `.default(null)`.

**Verification:**

- [x] Tests pass: `pnpm --filter @comuniva/shared test`
- [x] Build succeeds: `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared typecheck`
- [x] Lint clean: `pnpm --filter @comuniva/shared lint`

**Dependencies:** None

**Files likely touched:**

- `packages/shared/src/worship-chord-engine.ts`
- `packages/shared/src/worship-chord-engine.spec.ts`
- `packages/shared/src/worship-chord-editor.ts`
- `packages/shared/src/worship-chord-editor.spec.ts`

**Estimated scope:** Medium (4 files)

---

### Task 2: Modelo Prisma `WorshipSongChartCustomization` e migration SQL com RLS

**Description:** Adicionar o modelo `WorshipSongChartCustomization` (`worship_song_chart_customizations`) e relações inversas (`Church`, `WorshipSong`, `User`) em `apps/api/prisma/schema.prisma`. Criar a migration SQL aditiva com `UNIQUE(church_id, song_id, user_id)`, índices, FKs (`ON DELETE RESTRICT` em `church_id`, `ON DELETE CASCADE` em `song_id` e `user_id`), `CHECK` constraints (`base_chart_version >= 1`, `jsonb_typeof("config") = 'object'`) e `ENABLE ROW LEVEL SECURITY` sem políticas permissivas para `anon`/`authenticated`.

**Acceptance criteria:**

- [x] Modelo `WorshipSongChartCustomization` criado com `@@unique([churchId, songId, userId])` e índices adequados.
- [x] Migration SQL inclui `CHECK` constraints e `ENABLE ROW LEVEL SECURITY` em `public.worship_song_chart_customizations`.
- [x] `prisma:generate` conclui sem erros.

**Verification:**

- [x] Generate succeeds: `pnpm --filter @comuniva/api prisma:generate`
- [x] Manual check: revisar SQL da migration para confirmar RLS, FKs e `CHECK` constraints.

**Dependencies:** Task 1

**Files likely touched:**

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/<timestamp>_add_worship_song_chart_customizations/migration.sql`

**Estimated scope:** Small (2 files)

---

### Checkpoint 1: Fundação

- [x] `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared typecheck && pnpm --filter @comuniva/shared lint` passam
- [x] `pnpm --filter @comuniva/api prisma:generate` conclui sem erros
- [x] Migration SQL revisada com RLS e `CHECK` constraints

---

## Phase 2: Backend API (`apps/api`)

### Task 3: Endpoints `PUT`/`DELETE /songs/:songId/customization` e projeção aditiva

**Description:** Implementar no `WorshipChordEditorService` e `WorshipChordEditorController` os endpoints `PUT /api/v1/worship-charts/songs/:songId/customization` (`200 OK`, upsert gravando `baseChartVersion = chart.version`) e `DELETE /api/v1/worship-charts/songs/:songId/customization` (`204 No Content`, idempotente). Atualizar `getSongChart` e `getServiceCharts` (1 única query `findMany` em lote) para retornar `customization` do `actor.userId` com `isOutdated = baseChartVersion < chart.version`. Cobrir com testes unitários de serviço e controller.

**Acceptance criteria:**

- [x] `userId` é sempre extraído de `actor.userId` e `churchId` está presente em todas as queries/gravações.
- [x] `PUT` retorna `404` se a música ou cifra não existir na igreja; `403` para quem não é membro ativo do louvor.
- [x] `DELETE` é idempotente e retorna `204 No Content` mesmo se não houver personalização salva.
- [x] `getServiceCharts` carrega todas as personalizações do culto em **1 única query** e calcula `isOutdated` corretamente.
- [x] Nenhuma rota altera `worship_song_charts`.

**Verification:**

- [x] Tests pass: `pnpm --filter @comuniva/api test -- worship-chord-editor`
- [x] Build & typecheck: `pnpm --filter @comuniva/api build && pnpm --filter @comuniva/api typecheck`
- [x] Lint clean: `pnpm --filter @comuniva/api lint`

**Dependencies:** Task 1, Task 2

**Files likely touched:**

- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.service.ts`
- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.controller.ts`
- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.service.spec.ts`
- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.controller.spec.ts`

**Estimated scope:** Medium (4 files)

---

### Task 4: Testes E2E das personalizações de cifra e Modo Palco

**Description:** Estender `apps/api/test/worship-chord-editor.e2e-spec.ts` (incluindo suporte em memória a `worshipSongChartCustomization`) para validar criação/atualização/remoção, isolamento estrito entre usuários da mesma igreja (músico A vs músico B), isolamento multi-igreja (`404`), bloqueio fora do louvor (`403`), cálculo de `isOutdated` após nova versão da cifra oficial e retorno em lote em `GET /services/:serviceId`.

**Acceptance criteria:**

- [x] Músico A não visualiza nem modifica a personalização do músico B na mesma igreja.
- [x] `PUT` após edição da cifra oficial atualiza `baseChartVersion` e zera `isOutdated` para `false`.
- [x] `DELETE` idempotente remove apenas o registro do usuário autenticado.
- [x] `GET /services/:serviceId` retorna as personalizações corretas do músico logado por item.

**Verification:**

- [x] E2E passes: `pnpm --filter @comuniva/api test:e2e -- worship-chord-editor`

**Dependencies:** Task 3

**Files likely touched:**

- `apps/api/test/worship-chord-editor.e2e-spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint 2: Backend

- [x] `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:e2e && pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint` passam

---

## Phase 3: Frontend — Visualização, Modo Palco & PDF (`apps/web`)

### Task 5: Cliente API, hooks, estilos de destaque e modo **Personalizar** no `ChartViewer`

**Description:** Adicionar `upsertSongChartCustomization` e `deleteSongChartCustomization` em `worship-chord-editor-api.ts` e os respectivos hooks TanStack Query em `worship-chord-editor-hooks.ts` (com invalidação segmentada). Criar `chart-customization-styles.ts` com a paleta de 4 cores (`amber`, `emerald`, `sky`, `rose`) de alto contraste para claro, palco escuro e PDF. Evoluir `chart-viewer.tsx` para suportar `customizationConfig`, `isCustomizing`, ocultamento completo fora do modo Personalizar, exibição esmaecida com botão **Mostrar** dentro do modo, controles **Subir/Descer**, cor de destaque, anotação por seção, ações por linha e barra **Salvar / Cancelar / Restaurar padrão**.

**Acceptance criteria:**

- [x] Hooks atualizam/invalidam o cache de música e cultos corretamente após `PUT` e `DELETE`.
- [x] Fora do modo **Personalizar**, seções e linhas ocultas somem completamente e nenhum controle de edição é renderizado sobre a cifra.
- [x] Dentro do modo **Personalizar**, trechos ocultos aparecem esmaecidos com **Mostrar**, e todas as 5 ações (ocultar seção, cor, anotação, reordenar Subir/Descer, ocultar/destacar linha) funcionam via toque e teclado.
- [x] Cores `amber`, `emerald`, `sky` e `rose` têm contraste legível tanto em modo claro quanto no tema escuro do Modo Palco.

**Verification:**

- [x] Typecheck & lint: `pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 1, Task 3

**Files likely touched:**

- `apps/web/src/features/worship-chord-editor/worship-chord-editor-api.ts`
- `apps/web/src/features/worship-chord-editor/worship-chord-editor-hooks.ts`
- `apps/web/src/features/worship-chord-editor/chart-customization-styles.ts`
- `apps/web/src/features/worship-chord-editor/chart-viewer.tsx`

**Estimated scope:** Medium (4 files)

---

### Task 6: Integração em `SongChartPage`, `ServiceChartsPage`, `StageModeView` e testes RTL

**Description:** Integrar o modo **Personalizar** (desligado por padrão), o alternador **"Minha versão / Original"** e o aviso discreto de cifra atualizada (`isOutdated === true`, com ações **Revisar**, **Manter assim** e **Restaurar padrão**) em `song-chart-page.tsx`, `service-charts-page.tsx` e `stage-mode-view.tsx`. No `StageModeView`, pausar auto-scroll automaticamente ao ativar **Personalizar** e sair do modo ao trocar de música. Cobrir os principais fluxos com testes RTL.

**Acceptance criteria:**

- [x] Botão **Personalizar** começa desligado por padrão em todas as telas.
- [x] No `StageModeView`, entrar em **Personalizar** pausa o auto-scroll e trocar de música desativa o modo.
- [x] Alternador **"Minha versão / Original"** aparece quando há personalização ativa e alterna corretamente a exibição.
- [x] Aviso discreto para `isOutdated` exibe **Revisar**, **Manter assim** (`PUT`) e **Restaurar padrão** (`DELETE`).
- [x] Testes RTL validam visibilidade oculta fora/dentro do modo, alternador, aviso `isOutdated` e comportamento de auto-scroll no Modo Palco.

**Verification:**

- [x] Tests pass: `pnpm --filter @comuniva/web test -- song-chart-page service-charts-page`
- [x] Typecheck clean: `pnpm --filter @comuniva/web typecheck`

**Dependencies:** Task 5

**Files likely touched:**

- `apps/web/src/features/worship-chord-editor/song-chart-page.tsx`
- `apps/web/src/features/worship-chord-editor/service-charts-page.tsx`
- `apps/web/src/features/worship-chord-editor/stage-mode-view.tsx`
- `apps/web/src/features/worship-chord-editor/song-chart-page.spec.tsx`
- `apps/web/src/features/worship-chord-editor/service-charts-page.spec.tsx`

**Estimated scope:** Medium (5 files)

---

### Task 7: Exportação PDF personalizada com opção de inclusão

**Description:** Estender `pdf-exporter.ts` para aceitar `customizationConfig` opcional em `exportSongChartPdf` e por item em `exportServiceChartsPdf`, aplicando ordenação, ocultamento de seções e linhas, cores de destaque (bordas/fundos suaves adequados à impressão) e anotações de seção quando habilitado. Adicionar a opção **"Incluir minhas personalizações no PDF"** em `song-chart-page.tsx` e `service-charts-page.tsx` e cobrir com testes unitários em `pdf-exporter.spec.ts`.

**Acceptance criteria:**

- [x] `pdf-exporter.ts` mantém `await import('jspdf')` dinâmico (0 impacto no bundle inicial).
- [x] Quando `includeCustomizations` está ativo, seções/linhas ocultas não são impressas, a ordem personalizada é respeitada e destaques/anotações aparecem no PDF.
- [x] Quando desativado, o PDF imprime fielmente a cifra original da igreja.
- [x] Checkbox/toggle **"Incluir minhas personalizações no PDF"** disponível quando houver personalização ativa na música ou em itens do culto.

**Verification:**

- [x] Tests pass: `pnpm --filter @comuniva/web test -- pdf-exporter`
- [x] Bundle budget: `pnpm --filter @comuniva/web build && pnpm perf:budget`

**Dependencies:** Task 5, Task 6

**Files likely touched:**

- `apps/web/src/features/worship-chord-editor/pdf-exporter.ts`
- `apps/web/src/features/worship-chord-editor/pdf-exporter.spec.ts`
- `apps/web/src/features/worship-chord-editor/song-chart-page.tsx`
- `apps/web/src/features/worship-chord-editor/service-charts-page.tsx`

**Estimated scope:** Medium (4 files)

---

### Checkpoint 3: Frontend & Performance

- [x] `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint` passam
- [x] `pnpm --filter @comuniva/web build && pnpm perf:budget` confirmam bundle inicial `≤ 200.00 kB gzip`

---

## Phase 4: Verificação Final Integrada & Fechamento

### Task 8: Verificação completa do monorepo e atualização das specs

**Description:** Executar toda a suíte de qualidade (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`, `pnpm perf:budget` e `prettier --check`), marcar os critérios de sucesso em `spec/SPEC-worship-chord-stage-customizations.md` (`Status: implemented`) e consolidar a mudança em `spec/SPEC-worship-chord-editor.md`.

**Acceptance criteria:**

- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm perf:budget` passam com código `0`.
- [x] Prettier limpo nos arquivos modificados/criados.
- [x] `SPEC-worship-chord-stage-customizations.md` marcado como `implemented` e resumo consolidado em `SPEC-worship-chord-editor.md`.

**Verification:**

- [x] `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e && pnpm perf:budget`

**Dependencies:** Task 1–7

**Files likely touched:**

- `spec/SPEC-worship-chord-stage-customizations.md`
- `spec/SPEC-worship-chord-editor.md`
- `tasks/plan.md`
- `tasks/todo.md`

**Estimated scope:** Small (documentação e validação)

---

### Checkpoint 4: Pronto para entrega

- [x] Todos os critérios de sucesso atendidos
- [x] Bundle inicial dentro do budget (`≤ 200.00 kB gzip`)
- [x] Pronto para revisão humana e commit/PR na branch `feat/worship-chord-stage-customizations`
