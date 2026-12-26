# Todo: Criador e Editor de Cifras Próprio (`worship-chord-editor`) — V1

Plano técnico: [tasks/plan.md](./plan.md) · Spec aprovada: [spec/SPEC-worship-chord-editor.md](../spec/SPEC-worship-chord-editor.md)

---

## Phase 1: Fundação Compartilhada & Banco de Dados

### Task 1: Motor de cifras e contratos compartilhados (`@comuniva/shared`)

**Description:** Instalar `chord-symbol` (MIT) em `packages/shared`, criar o motor puro de parsing/AST/serializer/transposição (`worship-chord-engine.ts`) com adaptador nativo para notação brasileira, criar os schemas Zod e DTOs (`worship-chord-editor.ts`), adicionar `hasChordChart`/`chartOriginalKey` aditivamente em `worship-repertoire.ts`, registrar os novos entrypoints em `tsup.config.ts` e reexportá-los em `src/index.ts`.

**Acceptance criteria:**

- [ ] `chord-symbol` (MIT) adicionado em `packages/shared/package.json`; nenhuma dependência GPL/AGPL.
- [ ] Round-trip `ChordPro ↔ Acordes acima da letra` preserva acordes, seções e blocos `{start_of_tab}...{end_of_tab}`.
- [ ] Reconhecimento e transposição funcionam para notação brasileira (`7M`, `7+`, `4`, `9`, `m7(b5)`, `°`, `dim`, `aug`, baixos `/F#`), preferência `#`/`b` e cálculo de Capo.
- [ ] Projeções puras `compact` (mapa de acordes sem letra) e `lyrics` (texto limpo sem acordes/tablaturas) implementadas e testadas.
- [ ] `WorshipSongDto` e `WorshipServiceRepertoireItemDto` expõem `hasChordChart: boolean` e `chartOriginalKey: string | null`.
- [ ] `packages/shared/tsup.config.ts` inclui `src/worship-chord-editor.ts` e `src/worship-chord-engine.ts` preservando `bundle: false`.

**Verification:**

- [ ] Tests pass: `pnpm --filter @comuniva/shared test`
- [ ] Build succeeds: `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared typecheck`
- [ ] Lint clean: `pnpm --filter @comuniva/shared lint`

**Dependencies:** None

**Files likely touched:**

- `packages/shared/package.json`
- `packages/shared/tsup.config.ts`
- `packages/shared/src/index.ts`
- `packages/shared/src/worship-repertoire.ts`
- `packages/shared/src/worship-chord-editor.ts`
- `packages/shared/src/worship-chord-engine.ts`
- `packages/shared/src/worship-chord-editor.spec.ts`
- `packages/shared/src/worship-chord-engine.spec.ts`

**Estimated scope:** Medium (arquivos isolados no mesmo pacote `@comuniva/shared`)

---

### Task 2: Schema Prisma e migration aditiva com RLS e `CHECK` constraints

**Description:** Adicionar os modelos `WorshipSongChart` (`worship_song_charts`) e `WorshipSongChartRevision` (`worship_song_chart_revisions`) e suas relações inversas (`Church`, `WorshipSong`, `User`) em `apps/api/prisma/schema.prisma`. Criar a migration SQL aditiva `add_worship_chord_editor_module` com `CHECK` constraints (`original_key`, `bpm 30..300`, `capo 0..12`, `time_signature`, `source_url`, `version >= 1`), índices e `ENABLE ROW LEVEL SECURITY` nas 2 tabelas sem políticas permissivas para `anon`/`authenticated`.

**Acceptance criteria:**

- [ ] Modelos `WorshipSongChart` (`1:1` via `songId @unique`) e `WorshipSongChartRevision` (`@@unique([chartId, version])`) criados com `churchId` explícito e FKs corretas.
- [ ] Migration SQL contém `CHECK` constraints, índices e `ENABLE ROW LEVEL SECURITY` nas 2 tabelas novas.
- [ ] `prisma generate` gera o cliente sem erros.

**Verification:**

- [ ] Generate succeeds: `pnpm --filter @comuniva/api prisma:generate`
- [ ] Manual check: revisar SQL da migration para confirmar RLS, FKs (`ON DELETE RESTRICT/CASCADE/SET NULL`) e `CHECK` constraints.

**Dependencies:** Task 1

**Files likely touched:**

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/<timestamp>_add_worship_chord_editor_module/migration.sql`

**Estimated scope:** Small (2 files)

---

### Checkpoint 1: Fundação

- [ ] `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared typecheck` passam
- [ ] `pnpm --filter @comuniva/api prisma:generate` conclui sem erros
- [ ] Schema e migration revisados (RLS + `CHECK` constraints)

---

## Phase 2: Backend API (`apps/api`)

### Task 3: Proteção SSRF e importador de URL com `cheerio`

**Description:** Instalar `cheerio` (MIT) em `apps/api`, implementar `ssrf-guard.ts` (validação de protocolo `http`/`https`, resolução DNS bloqueando loopback, RFC1918, link-local, IPv6 privado e metadata, máximo 3 redirects revalidados, timeout 8s e corpo máximo 1 MB) e `url-importer.service.ts` (extrator dedicado para Cifra Club + fallback genérico `<pre>` convertendo via motor de `@comuniva/shared` e retornando rascunho editável com `warnings[]`).

**Acceptance criteria:**

- [ ] `cheerio` (MIT) adicionado em `apps/api/package.json`.
- [ ] `ssrf-guard.ts` bloqueia `file://`, `localhost`, `127.0.0.1`, `10.0.0.1`, `172.16.0.1`, `192.168.1.1`, `169.254.169.254`, `::1`, `fc00::1` e redirects para IPs privados.
- [ ] `url-importer.service.ts` extrai título, artista, tom, capo e cifra de fixture HTML estilo Cifra Club e faz fallback para `<pre>` genérico.
- [ ] Timeout, corpo `> 1 MB` e respostas `403`/WAF retornam erro/aviso amigável em `pt-BR` recomendando o Colar Inteligente.

**Verification:**

- [ ] Tests pass: `pnpm --filter @comuniva/api test -- ssrf-guard url-importer`
- [ ] Typecheck clean: `pnpm --filter @comuniva/api typecheck`

**Dependencies:** Task 1

**Files likely touched:**

- `apps/api/package.json`
- `apps/api/src/modules/worship-chord-editor/ssrf-guard.ts`
- `apps/api/src/modules/worship-chord-editor/ssrf-guard.spec.ts`
- `apps/api/src/modules/worship-chord-editor/url-importer.service.ts`
- `apps/api/src/modules/worship-chord-editor/url-importer.service.spec.ts`

**Estimated scope:** Medium (5 files)

---

### Task 4: Módulo `WorshipChordEditorModule` e projeção em `worship-repertoire`

**Description:** Criar `worship-chord-editor.module.ts`, `worship-chord-editor.service.ts` e `worship-chord-editor.controller.ts` com os 6 endpoints sob `/api/v1/worship-charts` (`GET/PUT /songs/:songId`, `GET /songs/:songId/revisions`, `POST /songs/:songId/revisions/:revisionId/restore`, `GET /services/:serviceId`, `POST /import-url`), registrá-lo em `AppModule` e atualizar levemente `worship-repertoire.service.ts` (apenas `select` na relação Prisma `chordChart`, sem dependência de módulo) para expor `hasChordChart` e `chartOriginalKey`.

**Acceptance criteria:**

- [ ] `LEADER`, `MINISTER` e `MEMBER` ativos do louvor podem visualizar, salvar, importar e restaurar cifras; fora do louvor recebe `403 FORBIDDEN`.
- [ ] `GET /worship-charts/services/:serviceId` retorna metadados do culto + todas as cifras em 1 único round-trip e bloqueia `COLLECTING` para não-gerentes (`403`).
- [ ] Trava otimista: `expectedVersion` divergente retorna `409 CONFLICT` com `currentVersion`, `updatedAt` e `updatedByName`.
- [ ] Salvamento e restauração gravam nova revisão e podam excedentes mantendo exatamente as **10 revisões mais recentes** na mesma `$transaction`.
- [ ] Sincronização assistida atualiza `song.lyrics` / `song.defaultKey` somente quando `syncLyrics` / `syncDefaultKey` forem enviados como `true`.
- [ ] `worship-repertoire` expõe `hasChordChart` e `chartOriginalKey` sem importar `WorshipChordEditorModule`.

**Verification:**

- [ ] Tests pass: `pnpm --filter @comuniva/api test -- worship-chord-editor worship-repertoire`
- [ ] Build & typecheck: `pnpm --filter @comuniva/api build && pnpm --filter @comuniva/api typecheck`

**Dependencies:** Task 1, Task 2, Task 3

**Files likely touched:**

- `apps/api/src/app.module.ts`
- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.module.ts`
- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.service.ts`
- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.controller.ts`
- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.service.spec.ts`
- `apps/api/src/modules/worship-chord-editor/worship-chord-editor.controller.spec.ts`
- `apps/api/src/modules/worship-repertoire/worship-repertoire.service.ts`
- `apps/api/src/modules/worship-repertoire/worship-repertoire.service.spec.ts`

**Estimated scope:** Medium (backend do módulo + projeção mínima em `worship-repertoire`)

---

### Task 5: Testes E2E de `worship-chord-editor`

**Description:** Criar `apps/api/test/worship-chord-editor.e2e-spec.ts` cobrindo toda a matriz de RBAC, concorrência, poda de 10 revisões, restauração, sync assistida, visibilidade `COLLECTING` vs `PUBLISHED`, SSRF e isolamento multi-igreja (`churchA` vs `churchB`). Atualizar `InMemoryPrismaService` se necessário para suportar os 2 novos modelos.

**Acceptance criteria:**

- [ ] RBAC validado para `LEADER`, `MINISTER`, `MEMBER` e usuário fora do louvor (`403`).
- [ ] Fluxo completo: criar → atualizar (até 12x validando poda em 10 revisões) → conflito `409` → restaurar revisão criando nova `version`.
- [ ] Culto em `COLLECTING` retorna `403` para não-gerentes e `200` após `PUBLISHED`.
- [ ] `POST /worship-charts/import-url` rejeita URLs privadas/SSRF.
- [ ] Isolamento multi-igreja retorna `404` sem vazamento.

**Verification:**

- [ ] E2E passes: `pnpm --filter @comuniva/api test:e2e -- worship-chord-editor`

**Dependencies:** Task 4

**Files likely touched:**

- `apps/api/test/worship-chord-editor.e2e-spec.ts`

**Estimated scope:** Small (1 file)

---

### Checkpoint 2: Backend

- [ ] `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:e2e && pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint` passam

---

## Phase 3: Frontend — Visualização, Editor Híbrido & Importação (`apps/web`)

### Task 6: Cliente API, hooks, preferências `localStorage` e Colar Inteligente

**Description:** Implementar a camada de dados (`worship-chord-editor-api.ts` e `worship-chord-editor-hooks.ts`), persistência de preferências pessoais de leitura (`preferences.ts` em `localStorage`) e parser de clipboard (`clipboard-importer.ts`) lendo `text/html` (`<b>`/`<pre>` do Cifra Club) com fallback heurístico para `text/plain` e testes unitários.

**Acceptance criteria:**

- [ ] API client tipado usando schemas `@comuniva/shared` e hooks TanStack Query com invalidações segmentadas.
- [ ] `preferences.ts` salva e carrega fonte, colunas (`1`/`2`), tema palco, exibir tablaturas e preferência `#`/`b` com fallback seguro quando `localStorage` não está disponível.
- [ ] `clipboard-importer.ts` extrai acordes de tags `<b>` em `<pre>` sem confundir artigos `"A"`/`"E"` da letra com acordes e faz fallback limpo para `text/plain`.

**Verification:**

- [ ] Tests pass: `pnpm --filter @comuniva/web test -- clipboard-importer`
- [ ] Typecheck clean: `pnpm --filter @comuniva/web typecheck`

**Dependencies:** Task 1, Task 4

**Files likely touched:**

- `apps/web/src/features/worship-chord-editor/worship-chord-editor-api.ts`
- `apps/web/src/features/worship-chord-editor/worship-chord-editor-hooks.ts`
- `apps/web/src/features/worship-chord-editor/preferences.ts`
- `apps/web/src/features/worship-chord-editor/clipboard-importer.ts`
- `apps/web/src/features/worship-chord-editor/clipboard-importer.spec.ts`

**Estimated scope:** Medium (5 files)

---

### Task 7: Visualizador multimodo (`ChartViewer`), rota lazy e atalhos no Repertório

**Description:** Construir `chart-viewer.tsx` (modos `Cifra completa` 1/2 colunas, `Compacto / Mapa de acordes` e `Somente letra`, controles de tom `-1`/`+1`, seletor direto, `#`/`b`, Capo, fonte `A-`/`A+` e toggle de tablaturas) e `song-chart-page.tsx` (visualização full-screen com empty state). Registrar as rotas lazy em `App.tsx` e adicionar atalhos **"Ver cifra"** / **"Criar cifra"** e **"Cifras do culto / Modo Palco"** em `worship-repertoire-page.tsx`.

**Acceptance criteria:**

- [ ] Rotas `/worship/repertoire/songs/:songId/chart` e `/worship/repertoire/services/:serviceId/charts` configuradas com `React.lazy` em `App.tsx`.
- [ ] `ChartViewer` alterna instantaneamente entre `full` (1/2 col), `compact` e `lyrics`, transpondo acordes brasileiros e respeitando `#`/`b`, Capo e tablaturas.
- [ ] Cards do catálogo em `worship-repertoire-page.tsx` mostram "Ver cifra" ou "Criar cifra"; itens do culto passam `?key=<musicalKey>` ao abrir a cifra.
- [ ] Preferências de leitura aplicadas e persistidas em `localStorage`.

**Verification:**

- [ ] Typecheck & lint: `pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint`

**Dependencies:** Task 6

**Files likely touched:**

- `apps/web/src/App.tsx`
- `apps/web/src/features/worship-repertoire/worship-repertoire-page.tsx`
- `apps/web/src/features/worship-chord-editor/chart-viewer.tsx`
- `apps/web/src/features/worship-chord-editor/song-chart-page.tsx`

**Estimated scope:** Medium (4 files)

---

### Task 8: Editor híbrido, modal de importação, histórico e testes RTL

**Description:** Implementar `chart-editor.tsx` (alternância **Acordes acima da letra ↔ ChordPro**, toolbar de seções/transposição/remover tablaturas, metadados, preview ao vivo, diálogo de sync assistida de `lyrics`/`defaultKey` e aviso claro de conflito `409`), `chart-import-modal.tsx` (URL com pré-preenchimento de `chordChartUrl`, Colar Inteligente, upload `.cho`/`.pro`/`.txt`), `chart-revisions-sheet.tsx` (10 revisões + restaurar em 1 clique), integrá-los em `song-chart-page.tsx` e cobrir os fluxos com testes RTL.

**Acceptance criteria:**

- [ ] Alternância Cifra Club ↔ ChordPro mantém conteúdo sincronizado e atualiza preview ao vivo.
- [ ] Importação (URL, Colar Inteligente, arquivo) sempre carrega como rascunho editável antes de salvar.
- [ ] Sync assistida pré-marca quando `lyrics`/`defaultKey` estão vazios e pede confirmação antes de sobrescrever quando já preenchidos.
- [ ] Conflito `409` exibe mensagem clara com opção de recarregar a versão atual.
- [ ] Histórico lista revisões e permite restaurar qualquer uma em 1 clique.

**Verification:**

- [ ] Tests pass: `pnpm --filter @comuniva/web test -- song-chart-page`
- [ ] Typecheck clean: `pnpm --filter @comuniva/web typecheck`

**Dependencies:** Task 7

**Files likely touched:**

- `apps/web/src/features/worship-chord-editor/chart-editor.tsx`
- `apps/web/src/features/worship-chord-editor/chart-import-modal.tsx`
- `apps/web/src/features/worship-chord-editor/chart-revisions-sheet.tsx`
- `apps/web/src/features/worship-chord-editor/song-chart-page.tsx`
- `apps/web/src/features/worship-chord-editor/song-chart-page.spec.tsx`

**Estimated scope:** Medium (5 files)

---

### Checkpoint 3: Editor & Visualizador de Música

- [ ] `pnpm --filter @comuniva/web test -- worship-chord-editor` passa
- [ ] Criação, edição híbrida, importação, visualização multimodo, sync assistida e restauração de revisões funcionando

---

## Phase 4: Modo Palco, Caderno do Culto & Exportação PDF (`apps/web`)

### Task 9: Página de cifras do culto e Modo Palco (`StageModeView`)

**Description:** Implementar `service-charts-page.tsx` (consumindo `GET /worship-charts/services/:serviceId` em 1 único round-trip, com índice clicável e cada música já transposta automaticamente para seu `musicalKey` do culto) e `stage-mode-view.tsx` (tela cheia, fundo escuro/alto contraste, fonte grande, auto-scroll Play/Pause + slider de velocidade, navegação anterior/próxima via botões, swipe horizontal e setas do teclado, indicador `X / N`). Cobrir com testes RTL.

**Acceptance criteria:**

- [ ] Músicas do culto abrem automaticamente transpostas para o `musicalKey` definido no repertório do culto.
- [ ] Modo Palco oferece auto-scroll com controle de velocidade e navegação por botões, swipe e teclado (`ArrowLeft`/`ArrowRight`/`Escape`).
- [ ] Funciona em viewport mobile (`390px+`) e desktop/tablet.

**Verification:**

- [ ] Tests pass: `pnpm --filter @comuniva/web test -- service-charts-page`
- [ ] Typecheck clean: `pnpm --filter @comuniva/web typecheck`

**Dependencies:** Task 7

**Files likely touched:**

- `apps/web/src/features/worship-chord-editor/stage-mode-view.tsx`
- `apps/web/src/features/worship-chord-editor/service-charts-page.tsx`
- `apps/web/src/features/worship-chord-editor/service-charts-page.spec.tsx`

**Estimated scope:** Medium (3 files)

---

### Task 10: Exportação PDF lazy-loaded (`jspdf` dinâmico)

**Description:** Instalar `jspdf` (MIT) em `apps/web` e criar `pdf-exporter.ts` carregando a biblioteca exclusivamente via dynamic `import('jspdf')` ao acionar o download. Suportar exportação de **1 música** (respeitando tom transposto, Capo, modo `full`/`compact`/`lyrics`, `1`/`2` colunas e toggle de tablaturas) e **caderno completo do culto** (capa/índice com culto, data, horário, ministros e músicas com seus tons + 1 música por início de página). Conectar os botões em `song-chart-page.tsx` e `service-charts-page.tsx`.

**Acceptance criteria:**

- [ ] `jspdf` (MIT) adicionado em `apps/web/package.json` e importado **apenas** via `await import('jspdf')`.
- [ ] Botão "Baixar PDF" funciona em `SongChartPage` (música individual) e `ServiceChartsPage` (caderno completo do culto).
- [ ] Testes unitários verificam geração de PDF sem erros para 1 música e caderno do culto (1 e 2 colunas).
- [ ] `pnpm perf:budget` confirma bundle inicial `≤ 200.00 kB gzip`.

**Verification:**

- [ ] Tests pass: `pnpm --filter @comuniva/web test -- pdf-exporter`
- [ ] Bundle budget: `pnpm --filter @comuniva/web build && pnpm perf:budget`

**Dependencies:** Task 7, Task 9

**Files likely touched:**

- `apps/web/package.json`
- `apps/web/src/features/worship-chord-editor/pdf-exporter.ts`
- `apps/web/src/features/worship-chord-editor/pdf-exporter.spec.ts`
- `apps/web/src/features/worship-chord-editor/song-chart-page.tsx`
- `apps/web/src/features/worship-chord-editor/service-charts-page.tsx`

**Estimated scope:** Medium (5 files)

---

## Phase 5: Verificação Final Integrada

### Task 11: Verificação completa e fechamento da spec

**Description:** Executar toda a suíte de qualidade do monorepo, conferir cobertura do módulo `worship-chord-editor`, orçamento de bundle, formatação Prettier e atualizar os checkboxes de `spec/SPEC-worship-chord-editor.md` após validação completa.

**Acceptance criteria:**

- [ ] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e`, `pnpm perf:budget` e `pnpm exec prettier --check` nos arquivos alterados passam com código `0`.
- [ ] `docs/backlog.md` permanece inalterado (mudança local pré-existente).
- [ ] Status e Success Criteria atualizados em `spec/SPEC-worship-chord-editor.md`.

**Verification:**

- [ ] `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @comuniva/api test:e2e && pnpm perf:budget`

**Dependencies:** Task 1–10

**Files likely touched:**

- `spec/SPEC-worship-chord-editor.md`
- `spec/capability-map.md`
- `tasks/plan.md`
- `tasks/todo.md`

**Estimated scope:** Small (documentação e validação)

---

### Checkpoint 4: Pronto para entrega

- [ ] Todos os critérios de sucesso atendidos
- [ ] Bundle inicial dentro do budget (`≤ 200.00 kB gzip`)
- [ ] Pronto para revisão humana e commit/PR na branch `feat/worship-chord-editor`
