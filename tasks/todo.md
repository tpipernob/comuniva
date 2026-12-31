# Todo: Criador, Editor e Visualizador de Tablaturas (`worship-chord-editor`)

Plano técnico: [tasks/plan.md](./plan.md) · Spec aprovada: [spec/SPEC-worship-tablatures.md](../spec/SPEC-worship-tablatures.md)

---

## Phase 1: Fundação Compartilhada (`@comuniva/shared`)

### Task 1: Motor puro de tablaturas (`worship-tablature-engine.ts`)

- [x] Criar `packages/shared/src/worship-tablature-engine.ts` com presets de instrumentos (`GUITAR_6`, `ACOUSTIC_GUITAR_6`, `BASS_4`, `BASS_5`, `UKULELE_4`), afinações permitidas, rótulos `pt-BR`, tipos `TablatureContentV1`, `transposeTablature` (_shape_ + `±12` auto + `-8ª/+8ª` + Capo + transposição de `annotation` acorde), `parseAsciiTablature` (multi-sistema, 2 dígitos, técnicas, `x`, `|`) e `serializeTablatureToAscii` (com quebra por compasso)
- [x] Reexportar em `packages/shared/src/index.ts`
- [x] Cobrir cenários completos em `packages/shared/src/worship-tablature-engine.spec.ts`
- [x] Verificar: `pnpm --filter @comuniva/shared test -- worship-tablature-engine`

### Task 2: Schemas Zod, constantes e DTOs de tablaturas (`@comuniva/shared`)

- [x] Adicionar constantes (`MAX_TABLATURES_PER_SONG = 20`, `TABLATURE_MAX_COLUMNS = 256`, limites de casas/textos), enums/schemas Zod (`CreateWorshipSongTablatureSchema`, `UpdateWorshipSongTablatureSchema`, `ReorderWorshipSongTablaturesSchema`, `WorshipSongTablatureDtoSchema`) e campo aditivo `tablatures` em `WorshipSongChartDetailResponseSchema` e `WorshipServiceChartItemDtoSchema` em `packages/shared/src/worship-chord-editor.ts`
- [x] Cobrir validações e invariantes em `packages/shared/src/worship-chord-editor.spec.ts`
- [x] Verificar: `pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared typecheck`

---

## Phase 2: Banco de Dados & API REST (`@comuniva/api`)

### Task 3: Schema Prisma & Migration SQL com RLS

- [x] Adicionar enums `WorshipTablatureInstrument`, `WorshipTablatureTuning`, `WorshipTablaturePart` e modelo `WorshipSongTablature` (e relações inversas em `Church`, `WorshipSong`, `User`) em `apps/api/prisma/schema.prisma`
- [x] Criar migration SQL em `apps/api/prisma/migrations/<ts>_add_worship_song_tablatures/migration.sql` com `CHECK` constraints, índices, FKs e `ENABLE ROW LEVEL SECURITY`
- [x] Executar `pnpm --filter @comuniva/api prisma:generate`

### Task 4: Serviço, Controller e Testes da API (`worship-chord-editor`)

- [x] Implementar `createSongTablature`, `updateSongTablature`, `deleteSongTablature`, `reorderSongTablatures` e carregamento em lote (`tablatures[]`) em `getSongChart`, `upsertSongChart`, `restoreSongChartRevision` e `getServiceCharts` em `apps/api/src/modules/worship-chord-editor/worship-chord-editor.service.ts`
- [x] Expor rotas `POST/PATCH/DELETE /songs/:songId/tablatures` e `PUT /songs/:songId/tablatures/reorder` em `apps/api/src/modules/worship-chord-editor/worship-chord-editor.controller.ts`
- [x] Cobrir testes unitários em `worship-chord-editor.service.spec.ts` / `worship-chord-editor.controller.spec.ts` e E2E Supertest em `apps/api/test/worship-chord-editor.e2e-spec.ts`
- [x] Verificar: `pnpm --filter @comuniva/api test -- worship-chord-editor && pnpm --filter @comuniva/api test:e2e -- worship-chord-editor && pnpm --filter @comuniva/api build`

---

## Phase 3: Aba `Tablaturas` & Editor Híbrido (`@comuniva/web`)

### Task 5: API client, Hooks TanStack Query e `TablatureViewer`

- [x] Adicionar funções CRUD/reorder em `apps/web/src/features/worship-chord-editor/worship-chord-editor-api.ts` e hooks com invalidação em `worship-chord-editor-hooks.ts`
- [x] Criar `apps/web/src/features/worship-chord-editor/tablature-viewer.tsx` com filtro por instrumento, toggle `Aplicar Capo`, cards com badges (instrumento, parte, afinação, tom exibido, ajuste automático de oitava), controle `-8ª/+8ª`, copiar ASCII, notas livres, ações Subir/Descer/Editar/Excluir e renderização responsiva em blocos por compasso (claro e escuro)

### Task 6: Editor Híbrido `TablatureEditorModal` & Testes RTL

- [x] Criar `apps/web/src/features/worship-chord-editor/tablature-editor-modal.tsx` (lazy-loadable) com metadados (instrumento, afinação filtrada, parte, rótulo personalizado, tom base, observações), grade visual interativa (teclado desktop + keypad mobile compacto para casas `0..24`, `x`, técnicas `h,p,/,\,b,~` e compassos `|`), modo Colar/Converter ASCII com avisos, e preview transposto ao vivo
- [x] Criar `apps/web/src/features/worship-chord-editor/tablature-viewer.spec.tsx` cobrindo visualização, transposição, `-8ª/+8ª`, filtro, Capo e editor híbrido
- [x] Verificar: `pnpm --filter @comuniva/web test -- tablature-viewer`

### Task 7: Integração da Aba `Tablaturas` em `ChartViewer` e `SongChartPage`

- [x] Integrar aba **`Tablaturas`** (com badge de contagem) em `apps/web/src/features/worship-chord-editor/chart-viewer.tsx` (preservando `Completa | Compacta | Letra` limpas)
- [x] Conectar CRUD de tablaturas, `?tab=tabs`, tom/capo/fonte em tempo real e criação mesmo quando a música ainda não tem tablaturas em `apps/web/src/features/worship-chord-editor/song-chart-page.tsx`
- [x] Atualizar testes em `apps/web/src/features/worship-chord-editor/song-chart-page.spec.tsx`
- [x] Verificar: `pnpm --filter @comuniva/web test -- song-chart-page tablature-viewer`

---

## Phase 4: Caderno do Culto, Modo Palco, PDF & Fechamento

### Task 8: Caderno do Culto e Modo Palco

- [x] Conectar tablaturas transpostas por música no `apps/web/src/features/worship-chord-editor/service-charts-page.tsx` (aba `Tablaturas` somente leitura com filtro, `-8ª/+8ª`, `Aplicar Capo` e atalho para gerenciar)
- [x] Adicionar alternador rápido **`Cifra ↔ Tablaturas (N)`** em alto contraste no `apps/web/src/features/worship-chord-editor/stage-mode-view.tsx` (respeitando troca de música e auto-scroll)
- [x] Atualizar testes em `apps/web/src/features/worship-chord-editor/service-charts-page.spec.tsx`
- [x] Verificar: `pnpm --filter @comuniva/web test -- service-charts-page`

### Task 9: Exportação PDF de Tablaturas

- [x] Adicionar checkbox opcional `"Incluir tablaturas no PDF"` em `apps/web/src/features/worship-chord-editor/pdf-export-popover.tsx`
- [x] Estender `apps/web/src/features/worship-chord-editor/pdf-exporter.ts` para renderizar tablaturas transpostas em Courier monoespaçado (exportação direta quando estiver na aba `Tablaturas` e inclusão opcional na cifra individual e no caderno do culto), conectando em `song-chart-page.tsx` e `service-charts-page.tsx`
- [x] Atualizar `apps/web/src/features/worship-chord-editor/pdf-exporter.spec.ts`
- [x] Verificar: `pnpm --filter @comuniva/web test -- pdf-exporter`

### Task 10: Verificação Final e Fechamento

- [x] Executar `pnpm build && pnpm lint && pnpm typecheck && pnpm exec prettier --check . && pnpm test && pnpm --filter @comuniva/api test:e2e && pnpm perf:budget`
- [x] Atualizar `spec/SPEC-worship-tablatures.md` (`Status: implemented` + checklist marcado) e registrar o delta em `spec/SPEC-worship-chord-editor.md`
