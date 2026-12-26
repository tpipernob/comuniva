# Implementation Plan: Criador e Editor de Cifras Próprio (`worship-chord-editor`) — V1

Source spec: [spec/SPEC-worship-chord-editor.md](../spec/SPEC-worship-chord-editor.md) (approved 2026-12-26)  
Task checklist: [tasks/todo.md](./todo.md)

## Overview

Implementar o módulo completo `worship-chord-editor` na branch `feat/worship-chord-editor`, entregando criação, edição híbrida (Acordes acima da letra ↔ ChordPro), transposição com suporte à notação brasileira, importação híbrida (URL com proteção SSRF + Colar Inteligente HTML/texto + upload `.cho`/`.pro`/`.txt`), 4 modos de leitura (incluindo **Modo Palco / Tablet** com auto-scroll), histórico das últimas 10 revisões com trava otimista (`version`/`expectedVersion`) e exportação direta de PDF em 1 clique (música individual e caderno completo do culto).

## Architecture Decisions

- **Motor próprio em `@comuniva/shared` (100% MIT):** parser/AST/serializer ChordPro ↔ Cifra Club em TypeScript puro apoiado em `chord-symbol` (MIT) para reconhecimento e transposição de acordes com adaptador nativo para notação brasileira (`7M`, `7+`, `4`, `9`, `m7(b5)`, `°`, `dim`, `aug`, baixos `/F#`). Nenhuma dependência GPL/AGPL (`ChordSheetJS`, `@chordproject/*`). Os novos arquivos `src/worship-chord-editor.ts` e `src/worship-chord-engine.ts` devem ser adicionados explicitamente em `packages/shared/tsup.config.ts` para preservar o tree-shaking e não inflar o bundle inicial.
- **Modelo `1:1` + histórico limitado com trava otimista:** `worship_song_charts` (`1:1` com `worship_songs`) armazena `contentChordPro`, metadados (`originalKey`, `bpm`, `timeSignature`, `capo`, `sourceUrl`) e `version`. `worship_song_chart_revisions` guarda automaticamente as **últimas 10 revisões** por cifra (poda na mesma `$transaction`). Atualizações exigem `expectedVersion`, retornando `409 CONFLICT` em caso de concorrência. Ambas as tabelas nascem com `ENABLE ROW LEVEL SECURITY` e `CHECK` constraints no PostgreSQL.
- **Fronteira unidirecional (zero ciclo):** `WorshipChordEditorModule` importa `WorshipTeamModule` e `WorshipSchedulingModule`. `WorshipRepertoireModule` **não** importa `WorshipChordEditorModule` — apenas projeta `select: { id: true, originalKey: true }` na relação Prisma `1:1` `chordChart` de `WorshipSong` para expor `hasChordChart` e `chartOriginalKey`.
- **Importação segura por URL + Colar Inteligente:** no backend (`apps/api`), `url-importer.service.ts` usa `cheerio` (MIT) protegido por `ssrf-guard.ts` (bloqueio DNS/IP privado/loopback/link-local/metadata, máximo 3 redirects revalidados, timeout 8s, corpo máximo 1 MB), sempre devolvendo rascunho editável (nunca persiste automaticamente). No frontend (`apps/web`), `clipboard-importer.ts` prioriza `text/html` (`<b>`/`<pre>` do Cifra Club) com fallback heurístico para `text/plain`.
- **Performance e Budget de Bundle (`≤ 200.00 kB gzip`):** rotas dedicadas `/worship/repertoire/songs/:songId/chart` e `/worship/repertoire/services/:serviceId/charts` carregadas via `React.lazy`. Geração de PDF client-side via `jspdf` (MIT) carregado exclusivamente via dynamic `import('jspdf')`, adicionando **0 kB** ao bundle inicial.

## Task List

### Phase 1: Fundação Compartilhada & Banco de Dados

- [x] **Task 1:** Motor de cifras e contratos compartilhados (`@comuniva/shared` + `chord-symbol` MIT + `tsup.config.ts`)
- [x] **Task 2:** Schema Prisma e migration aditiva com RLS e `CHECK` constraints (`apps/api/prisma`)

### Checkpoint 1: Fundação

- [x] `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared typecheck` passam
- [x] `pnpm --filter @comuniva/api prisma:generate` conclui sem erros e migration SQL está revisada com RLS e `CHECK` constraints

### Phase 2: Backend API (`apps/api`)

- [x] **Task 3:** Proteção SSRF (`ssrf-guard.ts`) e importador de URL (`url-importer.service.ts` + `cheerio` MIT)
- [x] **Task 4:** Módulo `WorshipChordEditorModule` (6 endpoints REST, trava otimista `409`, poda 10 revisões, sync assistida, bundle de culto) + projeção aditiva `hasChordChart`/`chartOriginalKey` em `worship-repertoire`
- [x] **Task 5:** Testes E2E completos (`apps/api/test/worship-chord-editor.e2e-spec.ts`)

### Checkpoint 2: Backend

- [x] `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:e2e && pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint` passam
- [x] RBAC (`LEADER`/`MINISTER`/`MEMBER` vs fora do louvor), `COLLECTING`, trava otimista `409`, poda de 10 revisões, SSRF e isolamento multi-igreja validados

### Phase 3: Frontend — Visualização, Editor Híbrido & Importação (`apps/web`)

- [x] **Task 6:** Cliente API, hooks TanStack Query, preferências `localStorage` e Colar Inteligente (`clipboard-importer.ts` + testes)
- [x] **Task 7:** Visualizador multimodo (`ChartViewer`) e página dedicada da cifra (`SongChartPage`, rota lazy e atalhos em `WorshipRepertoirePage`)
- [x] **Task 8:** Editor híbrido (`ChartEditor`), modal de importação (`ChartImportModal`), histórico (`ChartRevisionsSheet`) e testes RTL (`song-chart-page.spec.tsx`)

### Checkpoint 3: Editor & Visualizador de Música

- [x] Fluxo completo da música (criar, editar em ambos os modos, importar via URL/Colar/Arquivo, visualizar em 3 modos, restaurar revisão, sync assistida) funciona e passa em Vitest/RTL

### Phase 4: Modo Palco, Caderno do Culto & Exportação PDF (`apps/web`)

- [x] **Task 9:** Página de cifras do culto (`ServiceChartsPage`, transposição automática pelo `musicalKey`), Modo Palco (`StageModeView`) e testes RTL (`service-charts-page.spec.tsx`)
- [x] **Task 10:** Exportação PDF lazy-loaded (`pdf-exporter.ts` com `import('jspdf')` dinâmico para 1 música e caderno completo do culto + testes)

### Phase 5: Verificação Final Integrada

- [x] **Task 11:** Verificação completa (`build`, `lint`, `typecheck`, `test`, `test:cov`, `test:e2e`, `prettier --check`, `perf:budget`) e atualização da spec

### Checkpoint 4: Pronto para entrega

- [x] Todos os critérios de sucesso de `SPEC-worship-chord-editor.md` atendidos
- [x] `pnpm perf:budget` PASS (bundle inicial `≤ 200.00 kB gzip`, `jspdf` isolado em chunk assíncrono)
- [ ] Revisão humana concluída antes de merge/PR

## Risks and Mitigations

| Risk                                                                               | Impact | Mitigation                                                                                                                                       |
| ---------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bundle inicial ultrapassar `200.00 kB gzip` (`PERF.md`)                            | High   | `tsup.config.ts` multi-entry (`bundle: false`), rotas `React.lazy`, dynamic `import('jspdf')` e validação com `pnpm perf:budget`                 |
| Bloqueio WAF/CAPTCHA ou mudança de HTML no Cifra Club                              | Med    | Fallback imediato e amigável para o Colar Inteligente (`text/html`/`text/plain`) + testes unitários com fixtures HTML locais                     |
| Vulnerabilidade SSRF na importação por URL                                         | High   | `ssrf-guard.ts` validando protocolo e DNS/IP a cada redirect (máx. 3), bloqueando loopback/RFC1918/link-local/metadata, timeout 8s e máx. 1 MB   |
| Falsos positivos de acordes brasileiros (`A`, `E`, `C7M`, `G7+`, `Dm7(b5)`)        | Med    | Prioridade para tags `<b>` no HTML colado + adaptador BR dedicado sobre `chord-symbol` + suíte Vitest extensa de round-trip e casos de borda     |
| Sobrescrita silenciosa em edição colaborativa por múltiplos membros do louvor      | Med    | Trava otimista obrigatória (`version`/`expectedVersion` → `409 CONFLICT`) + histórico automático das últimas 10 revisões restaurável em 1 clique |
| Dependência circular acidental entre `worship-repertoire` e `worship-chord-editor` | Low    | `worship-repertoire` faz apenas `select` na relação Prisma `chordChart`, sem importar `WorshipChordEditorModule`                                 |

## Open Questions

- Nenhuma questão arquitetural em aberto — todas as 10 decisões de produto e arquitetura foram resolvidas na sessão `/grill-me` e aprovadas em `spec/SPEC-worship-chord-editor.md`.
