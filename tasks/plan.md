# Implementation Plan: Criador, Editor e Visualizador de Tablaturas (`worship-chord-editor`)

Source spec: [spec/SPEC-worship-tablatures.md](../spec/SPEC-worship-tablatures.md) (aprovada em 2026-12-31)  
Base spec: [spec/SPEC-worship-chord-editor.md](../spec/SPEC-worship-chord-editor.md)  
Task checklist: [tasks/todo.md](./todo.md)

## Overview

Implementar tablaturas estruturadas e transponíveis integradas ao módulo `worship-chord-editor`, com tabela própria (`worship_song_tablatures`, RLS), motor puro em `@comuniva/shared` (5 instrumentos de corda, afinações comuns, transposição preservando _shape_ com ajuste automático `±12` + controle manual `-8ª/+8ª` + toggle `Aplicar Capo`, e parser/serializer ASCII estilo Cifra Club), endpoints REST CRUD/reorder em `apps/api`, aba separada **`Tablaturas`** em `ChartViewer`/`SongChartPage` com **editor híbrido** (grade visual interativa + colar/converter ASCII), e suporte completo no **Caderno do Culto**, **Modo Palco** e **Exportação PDF** — mantendo **0 novas dependências NPM** e `pnpm perf:budget ≤ 200.00 kB gzip`.

## Architecture Decisions

1. **Entidade independente (`worship_song_tablatures`) ligada a `WorshipSong`:** desacopla completamente o ciclo de vida das tablaturas de `worship_song_charts` — criar/editar/reordenar/excluir tablaturas nunca altera `contentChordPro`, nunca incrementa `chart.version` e nunca dispara conflitos `409` com quem edita a cifra.
2. **Formato canônico JSONB (`TablatureContentV1`):** sequência ordenada de `TabColumn` (`step` com mapa esparso por corda `{ fret, muted, technique }` + `annotation?` opcional, ou `bar`), permitindo edição direta na grade, transposição exata sem perda de técnicas, quebra responsiva por compasso em telas estreitas (`390px+`) e round-trip ASCII.
3. **Transposição centrada no _shape_:** reutiliza `getSemitoneDistance` e `transposeChordSymbol` de `worship-chord-engine.ts`; mantém o desenho nas mesmas cordas, aplica `±12` automático quando alguma casa sair de `0..24` (com controle manual `-8ª/+8ª` por card) e ignora `capo` por padrão (opt-in via toggle `Aplicar Capo`).
4. **Sem quebra nas preferências persistidas:** `user.preferences.worshipCharts.viewMode` continua persistindo `'full' | 'compact' | 'lyrics'` para não prender o músico numa aba vazia ao trocar de música; a aba **`Tablaturas`** atua na navegação da tela (com suporte a `?tab=tabs` na página da música e alternador rápido no Modo Palco).
5. **Carregamento em 1 único round-trip:** `GET /songs/:songId` e `GET /services/:serviceId` retornam `tablatures[]` de forma aditiva (carregamento em lote por `songId IN (...)` no culto), zero queries extras no cliente.
6. **Orçamento de bundle protegido:** `TablatureEditorModal` pode ser lazy-loaded ou mantido leve sem dependências externas, e `jspdf` continua 100% dinâmico (`import('jspdf')`), garantindo `≤ 200.00 kB gzip`.

## Task List

### Phase 1: Fundação Compartilhada (`@comuniva/shared`)

- [x] **Task 1:** Motor puro de tablaturas (`worship-tablature-engine.ts`) — catálogo de instrumentos/afinações, AST `TablatureContentV1`, transposição (_shape_ + `±12` auto + `-8ª/+8ª` + Capo) e parser/serializer ASCII + testes Vitest
- [x] **Task 2:** Schemas Zod, constantes e DTOs de tablaturas em `worship-chord-editor.ts` (+ campos aditivos `tablatures[]` nos DTOs de música e culto) + testes Vitest

### Checkpoint 1: Fundação Compartilhada

- [x] `@comuniva/shared` build, test, typecheck e lint passam sem erros

### Phase 2: Banco de Dados & API REST (`@comuniva/api`)

- [x] **Task 3:** Enums + modelo Prisma `WorshipSongTablature` + migration SQL (`add_worship_song_tablatures` com `CHECK` constraints, índices, FKs e `ENABLE ROW LEVEL SECURITY`) + `prisma:generate`
- [x] **Task 4:** Endpoints CRUD/reorder e carregamento em lote em `WorshipChordEditorService` / `WorshipChordEditorController` + testes unitários Jest e E2E Supertest

### Checkpoint 2: Backend & Banco

- [x] `@comuniva/api` build, unit tests, E2E tests e typecheck passam

### Phase 3: Aba `Tablaturas` & Editor Híbrido (`@comuniva/web`)

- [x] **Task 5:** API client/hooks TanStack Query + componente `TablatureViewer` (filtro por instrumento, toggle `Aplicar Capo`, cards com `-8ª/+8ª`, copiar ASCII, ações Subir/Descer/Editar/Excluir)
- [x] **Task 6:** Editor híbrido `TablatureEditorModal` (grade visual interativa teclado/toque + técnicas + colar/converter ASCII + preview transposto) + testes RTL (`tablature-viewer.spec.tsx`)
- [x] **Task 7:** Integração da aba **`Tablaturas`** em `ChartViewer` e `SongChartPage` (`Completa | Compacta | Letra | Tablaturas (N)`, `?tab=tabs`, atualização em tempo real com tom/capo) + testes RTL

### Checkpoint 3: Fluxo Individual Completo

- [x] Testes de `tablature-viewer`, `song-chart-page` e build web passam

### Phase 4: Caderno do Culto, Modo Palco, PDF & Fechamento

- [x] **Task 8:** Integração no **Caderno do Culto** (`ServiceChartsPage`) e alternador rápido **`Cifra ↔ Tablaturas`** no **Modo Palco** (`StageModeView`) + testes RTL
- [x] **Task 9:** Exportação PDF de tablaturas (`PdfExportPopover` + `pdf-exporter.ts`: exportação direta da aba + checkbox opcional `"Incluir tablaturas no PDF"` na música e no caderno do culto) + testes Vitest
- [x] **Task 10:** Verificação completa (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm exec prettier --check .`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`, `pnpm perf:budget`) e atualização do status da spec (`implemented`)

## Risks and Mitigations

| Risk                                                                                                                        | Impact | Mitigation                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parser ASCII falhar em formatos variados do Cifra Club (espaços irregulares, múltiplos blocos, técnicas encadeadas `5h7p5`) | High   | Parser por varredura colunar multi-sistema com detecção de grupos de cordas, suporte a 2 dígitos + técnicas encadeadas e testes cobrindo tablaturas reais do Cifra Club/UG                                                        |
| Grade visual difícil de editar em celular (`390px`)                                                                         | High   | Células com alvo de toque confortável (`>= 32px`), barra fixa de teclas rápidas (`0-9`, `10+`, `x`, técnicas, limpar, avançar) quando célula selecionada + scroll horizontal suave com rótulos das cordas fixos (`sticky left-0`) |
| Alteração de instrumento em `PATCH` deixar índices de corda órfãos no `content` (ex.: `GUITAR_6` → `BASS_4`)                | Med    | Validar combinação final `(instrument, tuning, content)` no service e, no editor UI, truncar/avisar explicitamente ao trocar de instrumento com menos cordas                                                                      |
| Regressão no orçamento de bundle (`200.00 kB gzip`)                                                                         | Med    | Zero novas dependências NPM, lazy-load de `TablatureEditorModal` e `jspdf` mantido sob demanda; validar com `pnpm perf:budget`                                                                                                    |

## Open Questions

- Nenhuma — todas as decisões estão fechadas em [spec/SPEC-worship-tablatures.md](../spec/SPEC-worship-tablatures.md).
