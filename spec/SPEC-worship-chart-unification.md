# Spec Delta: Unificação de Cifras, Letras e Referências (Remoção do Modelo Legado)

- **Status:** implemented (2026-12-26)
- **Base Specs:** [SPEC-worship-repertoire.md](./SPEC-worship-repertoire.md), [SPEC-worship-chord-editor.md](./SPEC-worship-chord-editor.md)
- **Module ids:** `worship-repertoire`, `worship-chord-editor`
- **Data:** 2026-12-26

---

## Objective

Consolidar o editor e visualizador próprio (`worship_song_charts`) como **fonte única de verdade** para cifras e letras das músicas do Ministério de Louvor, após a migração completa das cifras pela equipe.

Esta transição remove definitivamente os campos legados duplicados (`chord_chart_url` e `lyrics` em `worship_songs`), unifica a edição e exibição do link de **Referência** (YouTube / Spotify) entre o Catálogo e o Editor de Cifra, atualiza o compartilhamento via WhatsApp para usar os **links internos do Comuniva** e agiliza o fluxo de criação de novas músicas com o botão **"Salvar e criar cifra"**.

---

## Current Behavior

Hoje o catálogo e o módulo de cifras ainda operam em modo de transição:

- `worship_songs` mantém as colunas legadas `chord_chart_url` (link externo Google Docs / Cifra Club) e `lyrics` (texto separado da cifra).
- `SongEditorSheet` possui campos para link externo de cifra e letra completa.
- `ChartEditor` mantém o checkbox manual `syncLyrics` para copiar a letra de volta para `worship_songs.lyrics`.
- `WorshipRepertoirePage` exibe dois botões de cifra (`Cifra ↗` externo e `Ver cifra` interno) além de filtros e contador temporários de migração (`Com cifra própria` / `Sem cifra própria` / `X de Y`).
- `SongLyricsSheet` lê `song.lyrics` do banco e exibe link externo `Abrir cifra ↗`.
- `SongChartPage` exibe o botão `"Abrir link externo atual"` no estado vazio.
- `SongChartPage` e `ServiceChartsPage` não exibem o botão **"Ouvir referência"** nem permitem editar `referenceUrl` dentro do editor da cifra.
- `formatRepertoireForWhatsApp` ainda inclui o antigo `chordChartUrl` externo.

---

## New Behavior

### 1. Remoção do Sistema Legado (`chord_chart_url` e `lyrics`)

- As colunas `chord_chart_url` e `lyrics` (e a constraint `worship_songs_chord_chart_url_check`) são **removidas definitivamente** de `worship_songs` via migration SQL.
- `chordChartUrl` é removido dos schemas de entrada, DTOs (`WorshipSongDto`, `WorshipServiceRepertoireItemDto`, `WorshipSongChartSongSummary`) e de toda a interface (`SongEditorSheet`, `SongLyricsSheet`, `WorshipRepertoirePage`, `SongChartPage`, `ChartEditor`).
- `lyrics` é removido dos schemas de criação/atualização (`CreateWorshipSongSchema`, `UpdateWorshipSongSchema`) e do formulário `SongEditorSheet`.
- `syncLyrics` é removido de `UpsertWorshipSongChartSchema`, da API e do `ChartEditor`.
- Os filtros e o contador temporários de migração (`Qualquer cifra` / `Com cifra própria` / `Sem cifra própria` / `X de Y com cifra própria`) são removidos da aba **Catálogo de Músicas**, mantendo o botão **`Criar cifra`** nos cards quando alguma música nova ainda não tiver cifra cadastrada.

### 2. Letra 100% Derivada da Cifra (`worship_song_charts`)

- `WorshipRepertoireService` seleciona `chordChart: { select: { id: true, originalKey: true, contentChordPro: true } }` na relação Prisma `1:1` de `WorshipSong` (**sem importar `WorshipChordEditorModule`**, preservando a fronteira unidirecional sem ciclos).
- O campo `lyrics` retornado em `WorshipSongDto` (somente leitura) e `hasLyrics` em `WorshipServiceRepertoireItemDto` passam a ser derivados automaticamente via `extractPlainLyrics(parseChordPro(contentChordPro))` de `@comuniva/shared` (ou `null`/`false` quando não houver cifra).
- O modal rápido **`Ver letra`** (`SongLyricsSheet`) continua acessível nos cards do Repertório e do Catálogo, lendo a letra derivada automaticamente da cifra (com limpeza inteligente por seção: omite seções instrumentais sem letra, remove linhas vazias internas e normaliza espaços múltiplos), exibindo títulos de seção discretos colados acima de cada estrofe, botão **`Copiar letra`** (texto limpo sem colchetes/títulos) e link interno **`Ver cifra`** (`/worship/repertoire/songs/:songId/chart`, ou **`Criar cifra`** quando a música ainda não tiver cifra).

### 3. Referência (YouTube / Spotify) Unificada (`WorshipSong.referenceUrl`)

- Mantida em `worship_songs.reference_url` (campo único, preservando a `CHECK` constraint `worship_songs_reference_url_check`).
- **Edição unificada:** editável tanto no `SongEditorSheet` (Catálogo) quanto no `ChartEditor` (novo campo opcional `referenceUrl` em `UpsertWorshipSongChartSchema`, atualizado em `worship_songs.reference_url` na mesma `$transaction` do `PUT /api/v1/worship-charts/songs/:songId` sempre que `input.referenceUrl !== undefined`).
- **Exibição unificada:** botão **`Ouvir referência`** exibido na **página da cifra** (`SongChartPage`), no **caderno do culto** (`ServiceChartsPage`), no modal **`Ver letra`** (`SongLyricsSheet`) e nos **cards do Repertório e do Catálogo**.

### 4. Copiar p/ WhatsApp com Links Internos do Comuniva

- `formatRepertoireForWhatsApp(detail, appOrigin?)` em `@comuniva/shared`:
  - Quando `appOrigin` (ex.: `window.location.origin`) for informado:
    - No topo da mensagem (logo após ministros/observações do culto), quando houver ao menos 1 item com cifra:
      `Caderno de cifras: ${origin}/worship/repertoire/services/${detail.serviceId}/charts`
    - Em cada música com `item.hasChordChart === true`:
      `   Cifra: ${origin}/worship/repertoire/songs/${item.songId}/chart` (acrescentando `?key=${encodeURIComponent(item.musicalKey)}` quando `item.musicalKey` existir).
  - Mantém `   Referência: ${item.referenceUrl}` e `   Obs.: ${item.notes}`.

### 5. Fluxo Agilizado de "Nova música"

- No `SongEditorSheet` (modo criação), além do botão **`Cadastrar música`** (que salva e fecha no Catálogo), adicionar o botão **`Salvar e criar cifra`**, que cria a música e navega diretamente para `/worship/repertoire/songs/:createdSongId/chart`.

---

## Data Model & Migration Safety (Phase Contract)

- **Prisma (`apps/api/prisma/schema.prisma`):** remover `chordChartUrl` e `lyrics` do modelo `WorshipSong`.
- **Migration SQL (`drop_legacy_worship_song_chart_url_and_lyrics`):**

  ```sql
  ALTER TABLE "public"."worship_songs"
    DROP CONSTRAINT IF EXISTS "worship_songs_chord_chart_url_check",
    DROP COLUMN IF EXISTS "chord_chart_url",
    DROP COLUMN IF EXISTS "lyrics";
  ```

- **Down path (rollback):** caso seja necessário reverter o schema, re-adicionar `"chord_chart_url" TEXT`, `"lyrics" TEXT` e a constraint `worship_songs_chord_url_check` (`CHECK ("chord_chart_url" IS NULL OR "chord_chart_url" ~* '^https?://')`). Nenhuma cifra ou letra se perde porque 100% do acervo já reside em `worship_song_charts`.
- **Ordem de deploy:** API e Web já não leem nem escrevem nas colunas antigas e a migration é executada alinhada com a remoção, uma vez que o backfill/migração das cifras já foi concluído.

---

## API Contracts & Shared Schemas (Deltas)

### `packages/shared/src/worship-repertoire.ts`

- `CreateWorshipSongSchema` e `UpdateWorshipSongSchema`: removem `chordChartUrl` e `lyrics`.
- `WorshipSongDtoSchema`: remove `chordChartUrl`; mantém `lyrics: z.string().nullable()` (derivado em tempo de leitura da cifra).
- `WorshipServiceRepertoireItemDtoSchema`: remove `chordChartUrl`; mantém `hasLyrics: z.boolean()` (derivado da cifra).
- `formatRepertoireForWhatsApp(detail, appOrigin?)`: adiciona suporte opcional a `appOrigin` para links internos do Caderno do Culto e de cada música no tom do culto (`?key=...`).

### `packages/shared/src/worship-chord-editor.ts`

- `UpsertWorshipSongChartSchema`: remove `syncLyrics`; adiciona `referenceUrl` (`optionalNullableHttpUrl`).
- `WorshipSongChartSongSummarySchema`: remove `chordChartUrl`, `lyrics` e `hasLyrics`.
- `WorshipServiceChartItemDtoSchema`: adiciona `referenceUrl: z.string().nullable().default(null)`.

---

## Testing Strategy (Delta)

- **`@comuniva/shared` (Vitest):**
  - Schemas sem `chordChartUrl`/`lyrics` nos inputs e `referenceUrl` validado no upsert de cifra.
  - `formatRepertoireForWhatsApp` gerando link do Caderno do Culto e links diretos por música com `?key=...`, além de `Referência`.
- **`@comuniva/api` (Jest unit + E2E Supertest):**
  - Derivação automática de `lyrics` e `hasLyrics` a partir de `worship_song_charts.contentChordPro`.
  - Atualização de `worship_songs.reference_url` na mesma transação ao salvar cifra (`PUT /worship-charts/songs/:songId`).
  - Retorno de `referenceUrl` em `GET /worship-charts/services/:serviceId`.
  - Testes E2E garantindo criação/edição/consulta sem `chordChartUrl`/`lyrics`/`syncLyrics`.
- **`@comuniva/web` (Vitest + RTL):**
  - Remoção dos campos/botões legados e dos filtros temporários de migração.
  - Fluxo **"Salvar e criar cifra"** no `SongEditorSheet` navegando para `/worship/repertoire/songs/:id/chart`.
  - Modal `SongLyricsSheet` exibindo letra derivada da cifra e link interno **Ver cifra** / **Criar cifra**.
  - Botão **Ouvir referência** em `SongChartPage` e `ServiceChartsPage`, e edição de `referenceUrl` no `ChartEditor`.
- **Performance & Bundle Budget:**
  - `pnpm --filter @comuniva/web build && pnpm perf:budget` confirmando `≤ 200.00 kB gzip`.

---

## Boundaries (Deltas)

- **Always:**
  - Preservar a fronteira unidirecional (sem dependência circular entre `worship-repertoire` e `worship-chord-editor`).
  - Validar `reference_url` como `http://` ou `https://`.
  - Manter `pnpm perf:budget ≤ 200.00 kB gzip` e 0 novas dependências NPM.
- **Ask first:**
  - Remover ou alterar qualquer outra coluna em `worship_songs` ou `worship_song_charts`.
- **Never:**
  - Apagar dados de `worship_song_charts` ou `worship_song_chart_customizations`.
  - Reintroduzir campos duplicados de letra ou link externo de cifra.

---

## Success Criteria

- [x] Migration `drop_legacy_worship_song_chart_url_and_lyrics` remove `chord_chart_url`, `lyrics` e `worship_songs_chord_chart_url_check` de `worship_songs` _(arquivo pronto; executar `prisma:migrate:deploy` no banco de destino)_.
- [x] Zero referências ativas a `chordChartUrl` e `syncLyrics` no código de produção (`packages/shared/src`, `apps/api/src`, `apps/web/src`).
- [x] `lyrics` e `hasLyrics` retornados em `worship-repertoire` são 100% derivados de `worship_song_charts.contentChordPro`.
- [x] Modal **Ver letra** exibe a letra derivada e usa links internos (**Ver cifra** / **Criar cifra**).
- [x] `referenceUrl` é editável tanto no `SongEditorSheet` quanto no `ChartEditor`, e o botão **Ouvir referência** aparece em `SongChartPage`, `ServiceChartsPage`, `SongLyricsSheet` e nos cards do Repertório/Catálogo.
- [x] **Copiar p/ WhatsApp** inclui link do Caderno de Cifras do Culto + link direto de cada música no tom do culto (`?key=...`) + Referência.
- [x] Botão **Salvar e criar cifra** no modal de nova música redireciona direto para a tela de criação/importação da cifra.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm perf:budget` passam com código de saída `0`.

---

## Out of Scope (Deferred)

- **Player embutido de YouTube/Spotify** dentro do Modo Palco (continua abrindo em nova aba).
- **Busca full-text dentro da letra completa da cifra** no banco (busca continua por título, artista e `openingLine`).

---

## Resolved Decisions

Registradas na sessão `/grill-me` (2026-12-26):

1. **Referência (YouTube/Spotify):** editável tanto no cadastro da música quanto no editor da cifra (mesmo campo unificado `referenceUrl`), com botão **Ouvir referência** na página da cifra, no caderno do culto, no modal **Ver letra** e nos cards do repertório/catálogo.
2. **Acesso à letra:** remover o campo `Letra completa` do formulário da música e manter o modal rápido **Ver letra** lendo a letra derivada automaticamente da cifra.
3. **Copiar p/ WhatsApp:** link do Caderno de Cifras do Culto no Comuniva no topo da mensagem + link direto de cada música no tom do culto (`?key=...`), além da Referência (YouTube/Spotify).
4. **Banco de dados:** remover definitivamente as colunas `chord_chart_url` e `lyrics` da tabela `worship_songs` via migration SQL.
5. **Nova música e filtros de migração:** adicionar botão **Salvar e criar cifra** (além de **Cadastrar música**) no modal de nova música, e remover os filtros/contador temporários de migração do Catálogo.
