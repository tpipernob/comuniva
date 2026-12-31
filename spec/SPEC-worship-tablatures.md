# Spec Delta: Criador, Editor e Visualizador de Tablaturas (`worship-chord-editor`) — V1

- **Status:** implemented (2026-12-31)
- **Base Spec:** [SPEC-worship-chord-editor.md](./SPEC-worship-chord-editor.md)
- **Module id:** `worship-chord-editor`
- **Data:** 2026-12-31

---

## Objective

Adicionar um **criador, editor híbrido e visualizador de tablaturas estruturadas** integrado ao módulo de cifras do Ministério de Louvor (`worship-chord-editor`), permitindo que a equipe cadastre **múltiplas tablaturas por música**, identificadas por **instrumento**, **afinação** e **parte da música** (_Introdução, Solo, Riff, Verso, Pré-Refrão, Refrão, Ponte, Interlúdio, Final_ ou rótulo personalizado).

As tablaturas são exibidas em uma **aba dedicada (`Tablaturas`)** ao lado dos modos já existentes (**`Completa | Compacta | Letra`**) — mantendo a leitura da cifra limpa e sem poluição visual — e **transpõem automaticamente** acompanhando o tom selecionado na cifra (preservando o desenho/_shape_ no braço do instrumento). A gestão (criar, editar, reordenar e excluir) acontece de forma independente direto na aba **`Tablaturas`**, compartilhada com toda a equipe ativa de louvor e disponível na **página da cifra**, no **Caderno do Culto**, no **Modo Palco** e na **exportação PDF**.

---

## Current Behavior

Conforme definido em [SPEC-worship-chord-editor.md](./SPEC-worship-chord-editor.md) (seções 3, 4, 7 e 8) e [SPEC-worship-chart-unification.md](./SPEC-worship-chart-unification.md):

- O visualizador (`ChartViewer`) oferece 3 modos de leitura (`Completa`, `Compacta`, `Letra`), sem uma aba dedicada para tablaturas.
- Blocos `{start_of_tab}...{end_of_tab}` eventualmente importados dentro do texto ChordPro são exibidos apenas como `<pre>` estático misturado à cifra (com um toggle `Mostrar/Ocultar tabs`) e **não sofrem transposição** quando o músico muda o tom da música.
- Não existe tabela própria para tablaturas estruturadas nem editor visual/interativo por instrumento e parte da música.
- O **Caderno do Culto** (`ServiceChartsPage`), o **Modo Palco** (`StageModeView`) e o **exportador PDF** (`pdf-exporter.ts`) não possuem suporte a tablaturas estruturadas por instrumento/parte.

---

## New Behavior

### 1. Múltiplas Tablaturas Estruturadas por Música (Independentes do ChordPro)

- Cada `WorshipSong` pode possuir de **0 até 20 tablaturas** (`MAX_TABLATURES_PER_SONG = 20`) armazenadas na nova tabela `worship_song_tablatures`.
- As tablaturas são **compartilhadas por igreja** com toda a equipe ativa de louvor (`LEADER`, `MINISTER`, `MEMBER`), com o mesmo RBAC e isolamento multi-igreja (`churchId` + RLS) das cifras.
- A criação, edição, reordenação e exclusão acontecem **direto dentro da aba `Tablaturas`** (sem abrir o `ChartEditor`, sem alterar `worship_song_charts.contentChordPro` e sem gerar conflito otimista `409` ou revisões no histórico da cifra).
- Metadados de cada tablatura:
  - **Instrumento (`instrument`):**
    - `GUITAR_6` — **Guitarra (6 cordas)**
    - `ACOUSTIC_GUITAR_6` — **Violão (6 cordas)**
    - `BASS_4` — **Baixo (4 cordas)**
    - `BASS_5` — **Baixo (5 cordas)**
    - `UKULELE_4` — **Ukulele (4 cordas)**
  - **Afinação (`tuning`):** presets comuns validados conforme o instrumento:
    - `STANDARD` — Padrão (`e B G D A E` | `G D A E` | `G D A E B` | `A E C G`)
    - `DROP_D` — Drop D (`e B G D A D` em Guitarra/Violão; `G D A D` em Baixo 4c; não disponível em Baixo 5c e Ukulele 4c)
    - `HALF_STEP_DOWN` — Meio tom abaixo (`eb Bb Gb Db Ab Eb` | `Gb Db Ab Eb` | `Gb Db Ab Eb Bb` | `Ab Eb B Gb`)
    - `FULL_STEP_DOWN` — 1 tom abaixo (`d A F C G D` | `F C G D` | `F C G D A` | `G D Bb F`)
  - **Parte da música (`part` + `partLabel` opcional):**
    - Presets: `INTRO` (_Introdução_), `RIFF` (_Riff_), `VERSE` (_Verso_), `PRE_CHORUS` (_Pré-Refrão_), `CHORUS` (_Refrão_), `BRIDGE` (_Ponte_), `SOLO` (_Solo_), `INTERLUDE` (_Interlúdio_), `OUTRO` (_Final_), `CUSTOM` (_Personalizada_).
    - `partLabel` (opcional, máx. 60 caracteres; **obrigatório** quando `part === 'CUSTOM'`): permite detalhar variações como _"Solo 1"_, _"Intro dedilhado"_, _"Riff do refrão final"_.
  - **Tom de referência (`baseKey`, opcional):** validado em `MUSICAL_KEYS`. Quando omitido (`null`), herda automaticamente o tom original da cifra (`chart.originalKey ?? song.defaultKey`). Permite colar ou escrever uma tablatura em outro tom de origem sem distorcer a transposição.
  - **Observações (`notes`, opcional, máx. 300 caracteres):** dicas rápidas de timbre/execução (ex.: _"Delay pontuado 1/8 · Drive leve · Repetir 2x"_).
  - **Ordem de exibição (`displayOrder`):** inteiros `>= 0`, reordenáveis via botões acessíveis **Subir / Descer** (sem dependência externa de drag-and-drop).
  - **Conteúdo estruturado (`content`, JSONB `TablatureContentV1`):** sequência ordenada de colunas (`step` ou `bar`), com até **256 colunas** (`TABLATURE_MAX_COLUMNS = 256`).

### 2. Motor Puro de Tablaturas (`packages/shared/src/worship-tablature-engine.ts`)

Motor 100% puro, determinístico, sem I/O ou dependências externas (0 novas libs NPM), contendo:

1. **Catálogo de instrumentos e afinações:**
   - Rótulos em `pt-BR`, número de cordas (`4`, `5` ou `6`), rótulos visuais das cordas da mais aguda para a mais grave (ordem padrão de leitura de tablatura), e afinações válidas por instrumento.

2. **Modelo estruturado canônico (`TablatureContentV1`):**
   - Cada coluna é um separador de compasso (`{ type: 'bar' }`) ou um passo tocável (`{ type: 'step', notes: Record<string, TabCell>, annotation?: string | null }`).
   - Cada `TabCell` armazena:
     - `fret: number | null` (`0..24`, ou `null` quando `muted: true`);
     - `muted?: boolean` (nota abafada `x`);
     - `technique?: 'h' | 'p' | '/' | '\\' | 'b' | '~' | null` (hammer-on, pull-off, slide ascendente, slide descendente, bend, vibrato).

3. **Algoritmo de transposição preservando o desenho (_shape_):**
   - `transposeTablature(content, options)`:
     - Calcula `keyShift = getSemitoneDistance(sourceKey, targetKey)` (intervalo `[-5, +6]` já existente em `worship-chord-engine.ts`).
     - Aplica `capo` **somente quando `applyCapo === true`** (`rawDelta = keyShift - (applyCapo ? capo : 0)`). Por padrão, `applyCapo` é `false` (segue o tom real soando).
     - Soma o deslocamento manual de oitava escolhido pelo músico: `requestedDelta = rawDelta + manualOctaveOffset * 12` (onde `manualOctaveOffset ∈ {-1, 0, +1}`).
     - **Ajuste automático de oitava para manter o desenho tocável:**
       - Coleta todas as casas numéricas (`fret !== null && !muted`). Notas abafadas (`x`) permanecem `x` sem deslocamento.
       - Se existir casa resultante `< 0`, desloca a tablatura inteira em `+12` semitons (enquanto `maxFret + delta + 12 <= 24`), registrando `autoOctaveShift: +1`.
       - Se existir casa resultante `> 24`, desloca a tablatura inteira em `-12` semitons (enquanto `minFret + delta - 12 >= 0`), registrando `autoOctaveShift: -1`.
       - Caso extremo (tablatura com amplitude superior a 12 casas onde mesmo após `±12` alguma nota fique fora de `0..24`): preserva o cálculo sem corromper o dado, marca a célula com `outOfRange: true` e retorna `outOfRangeCount > 0` para alerta visual claro na UI.
     - Mantém intactas todas as técnicas (`h`, `p`, `/`, `\`, `b`, `~`), notas abafadas (`x`) e barras de compasso (`|`).
     - Caso um passo possua `annotation` que seja um símbolo de acorde válido (`isChordToken`), transpõe a anotação usando `transposeChordSymbol` e a preferência `#`/`b` ativa; anotações de texto livre (ex.: `"2x"`, `"PM"`) permanecem intactas.

4. **Parser e Serializer ASCII bidirecional (estilo Cifra Club / Ultimate Guitar):**
   - `parseAsciiTablature(rawText, instrument, tuning)`:
     - Suporta tablaturas de 4, 5 ou 6 cordas, inclusive divididas em múltiplos sistemas empilhados (blocos separados por linhas em branco ou rótulos repetidos são concatenados em sequência contínua).
     - Identifica prefixos de cordas (`e|`, `B|`, `G|`, `D|`, `A|`, `E|`, `Eb|`, `Bb|`, `F#|`, etc.), casas de 1 ou 2 dígitos (`0..24`), notas abafadas (`x`/`X`), divisórias de compasso (`|`) e técnicas (`5h7`, `7p5`, `5/7`, `7\5`, `7b9`, `7~`).
     - Preserva alinhamento vertical de notas simultâneas (acordes/bicordes caem no mesmo `step`).
     - Retorna `{ content: TablatureContentV1, detectedStrings: number, warnings: string[] }`, nunca lançando exceção em texto malformado.
   - `serializeTablatureToAscii(content, stringLabels, options?)`:
     - Gera linhas monoespaçadas perfeitamente alinhadas (adaptando largura de coluna para casas de 2 dígitos e técnicas), com suporte a quebra automática por `maxColumnsPerLine` (quebrando preferencialmente em barras de compasso `|`) para leitura limpa em mobile (`390px+`) e PDF.

### 3. Aba Separada `Tablaturas` & Editor Híbrido (`apps/web`)

1. **Aba `Tablaturas` no `ChartViewer`:**
   - A barra de modos exibe **`Completa | Compacta | Letra | Tablaturas`** (com badge discreto de contagem quando houver tablaturas, ex.: `Tablaturas (2)`).
   - A preferência persistida na conta (`user.preferences.worshipChart.viewMode`) continua salvando os modos de leitura de cifra (`full | compact | lyrics`) para que o músico não fique "preso" em uma aba vazia ao abrir outra música sem tablaturas; a seleção de **`Tablaturas`** atua na navegação da tela (com suporte a `?tab=tabs` na URL da música).
   - Quando a aba **`Tablaturas`** está ativa:
     - Os controles de **tom (`-` / seletor / `+`)**, **`#`/`b`**, **Capotraste** e **tamanho da fonte** continuam visíveis e ativos na barra superior, atualizando todas as tablaturas em tempo real.
     - Controles específicos exibidos na aba:
       - **Filtro por instrumento** (pills: _Todos_, _Guitarra_, _Violão_, _Baixo 4c_, etc. — exibido automaticamente quando há tablaturas de mais de 1 instrumento).
       - **Toggle `Aplicar Capo`** (exibido quando `capo > 0`, desligado por padrão, com indicação clara: _"Lendo no tom real"_ vs. _"Relativo ao Capo Nª"_).
       - Botão **`+ Nova tablatura`** (visível na página da música para qualquer membro ativo do louvor).
     - Cada card de tablatura exibe:
       - Cabeçalho com badges de **Instrumento**, **Parte** (e rótulo personalizado), **Afinação** (quando diferente de Padrão) e **Tom exibido** (ex.: `Tom: A` + badge discreto `+1 oitava (auto)` se o ajuste automático entrou em ação).
       - Controles rápidos por card: **`-8ª` / `0` / `+8ª`** (deslocamento manual de oitava na leitura), **Copiar ASCII**, e ações de gestão (**Subir / Descer**, **Editar**, **Excluir** com confirmação).
       - Observação livre (`notes`), quando preenchida.
       - Renderização limpa em blocos quebrados automaticamente em compassos, com destaque visual para casas/técnicas e scroll horizontal suave apenas se necessário em telas muito estreitas.

2. **Editor Híbrido de Tablatura (`TablatureEditorModal` / painel dedicado):**
   - **Metadados no topo:** Instrumento, Afinação (filtrada pelo instrumento), Parte da música, Rótulo/detalhe opcional (obrigatório se `CUSTOM`), Tom base (padrão = tom original da cifra), Observações.
   - **Alternador de entrada:**
     - **Grade Visual Interativa (padrão):**
       - Matriz `cordas × colunas` com rótulos das cordas fixos à esquerda.
       - Clicar/tocar em qualquer célula seleciona-a; digitação direta de números (`0` a `24`, com suporte a 2 dígitos rápidos como `1`+`2` → `12`), tecla `x` para abafada, `Backspace`/`Delete` para limpar, setas do teclado para navegar entre cordas/colunas.
       - Paleta rápida de técnicas na barra da grade (`h`, `p`, `/`, `\`, `b`, `~`, `x`), além de botões **+ Passo**, **+ Compasso (`|`)**, **+ 4 passos**, **Remover coluna** e **Limpar grade**.
       - Funciona por toque em mobile (`390px+`) com mini teclado numérico/técnicas compacto quando uma célula está selecionada.
     - **Colar / Editar ASCII:**
       - Área monoespaçada para colar qualquer tablatura do Cifra Club / Ultimate Guitar / bloco de notas e clicar em **"Converter para a grade"** (exibindo eventuais avisos de parsing, como diferença no número de cordas, antes de aplicar).
   - **Preview de transposição ao vivo:** permite testar rapidamente como a tablatura fica em outros tons antes de salvar.

3. **Integração no Caderno do Culto, Modo Palco e Exportação PDF:**
   - **Caderno do Culto (`ServiceChartsPage`):** carrega as tablaturas de todas as músicas do culto no mesmo round-trip HTTP (`GET /api/v1/worship-charts/services/:serviceId`), já transpostas automaticamente para o `musicalKey` de cada música no culto. A aba **`Tablaturas`** fica disponível por música (somente leitura + filtro por instrumento + `-8ª/+8ª` + toggle `Aplicar Capo`, além de atalho _"Gerenciar na página da música"_).
   - **Modo Palco (`StageModeView`):**
     - Quando a música atual possui ao menos 1 tablatura (ou quando o usuário entra no Modo Palco já estando na aba `Tablaturas`), a barra superior exibe um alternador compacto **`Cifra` | `Tablaturas (N)`** em alto contraste (tema escuro).
     - Na visão de tablaturas no Modo Palco, exibe filtro rápido por instrumento, ajuste `-8ª/+8ª`, fonte ampliada e auto-scroll compatível. Ao trocar de música, se a próxima música não tiver tablaturas, volta suavemente para a visualização de cifra (ou informa claramente caso o músico toque no botão).
   - **Exportação PDF (`pdf-exporter.ts` + `PdfExportPopover`):**
     - **Na página individual da música:**
       - Se o usuário estiver na aba **`Tablaturas`**, o PDF exporta diretamente as tablaturas (no tom/capo/filtro atual).
       - Se o usuário estiver em `Completa` / `Compacta` / `Letra` e a música possuir tablaturas, o `PdfExportPopover` exibe o checkbox opcional **"Incluir tablaturas no PDF"** (desmarcado por padrão para manter a cifra em 1 página quando desejado; quando marcado, anexa a seção de tablaturas formatadas em Courier monoespaçado logo após a cifra).
     - **No Caderno do Culto:** o `PdfExportPopover` exibe o mesmo checkbox opcional **"Incluir tablaturas no PDF"** quando ao menos 1 música do culto possuir tablaturas, renderizando-as no tom exato de cada música do repertório.
     - Mantém `jspdf` estritamente lazy-loaded via `import('jspdf')`.

---

## Tech Stack

Herda integralmente a stack do Comuniva (`NestJS 11`, `Prisma 6`, `PostgreSQL / Supabase`, `React 19`, `Vite 6`, `Tailwind CSS v4`, `Zod`, `TanStack Query v5`, `lucide-react`, `jspdf` lazy-loaded), com **0 novas dependências NPM** (100% compatível com licença MIT e orçamento de bundle `≤ 200.00 kB gzip`).

---

## Commands

```bash
# Build, lint, checagem de tipos e orçamento de bundle no monorepo
pnpm build
pnpm lint
pnpm typecheck
pnpm perf:budget

# Testes (todos e por pacote)
pnpm test
pnpm --filter @comuniva/shared test
pnpm --filter @comuniva/api test
pnpm --filter @comuniva/api test:e2e
pnpm --filter @comuniva/web test

# Banco de dados (Prisma)
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:deploy

# Formatação
pnpm exec prettier --check .
```

---

## Project Structure

Adições e atualizações previstas no módulo `worship-chord-editor`:

```text
comuniva/
├── packages/
│   └── shared/
│       └── src/
│           ├── index.ts                                       # Reexporta ./worship-tablature-engine
│           ├── worship-tablature-engine.ts                    # Catálogo instrumentos/afinações, AST TablatureContentV1, transposição (shape + ±8ª + capo) e parser/serializer ASCII
│           ├── worship-tablature-engine.spec.ts               # Testes unitários do motor de tablaturas
│           ├── worship-chord-editor.ts                        # Schemas Zod, DTOs e constantes de tablaturas + campos aditivos tablatures[] nas respostas existentes
│           └── worship-chord-editor.spec.ts                   # Testes dos schemas Zod de tablaturas
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma                                  # Enums + modelo WorshipSongTablature + relações inversas em Church, WorshipSong e User
│   │   │   └── migrations/
│   │   │       └── <ts>_add_worship_song_tablatures/
│   │   │           └── migration.sql                          # Tabela, enums, CHECKs, índices, FKs e ENABLE ROW LEVEL SECURITY
│   │   ├── src/modules/worship-chord-editor/
│   │   │   ├── worship-chord-editor.controller.ts             # 4 rotas CRUD/reorder de tablaturas
│   │   │   ├── worship-chord-editor.service.ts                # CRUD/reorder + retorno em lote em getSongChart e getServiceCharts
│   │   │   ├── worship-chord-editor.service.spec.ts           # Testes unitários CRUD, limites, validações e batch load
│   │   │   └── worship-chord-editor.controller.spec.ts        # Testes unitários das novas rotas
│   │   └── test/
│   │       └── worship-chord-editor.e2e-spec.ts               # E2E Supertest (CRUD, reorder, RBAC, isolamento multi-igreja, batch em culto)
│   └── web/
│       └── src/features/worship-chord-editor/
│           ├── worship-chord-editor-api.ts                    # Chamadas tipadas CRUD/reorder de tablaturas
│           ├── worship-chord-editor-hooks.ts                  # Mutations TanStack Query com invalidação de song-chart e service-charts
│           ├── tablature-viewer.tsx                           # Aba Tablaturas (filtro instrumento, toggle capo, cards com -8ª/+8ª, copiar ASCII, ações CRUD/reordenar)
│           ├── tablature-editor-modal.tsx                     # Editor híbrido (grade visual interativa + colar/converter ASCII + preview transposto)
│           ├── tablature-viewer.spec.tsx                      # Testes RTL do visualizador e editor híbrido
│           ├── chart-viewer.tsx                               # Integra aba "Tablaturas" na barra de modos (sem poluir Completa/Compacta/Letra)
│           ├── song-chart-page.tsx                            # Conecta tablaturas, CRUD na aba, Modo Palco e PDF
│           ├── service-charts-page.tsx                        # Conecta tablaturas transpostas no Caderno do Culto, Modo Palco e PDF
│           ├── stage-mode-view.tsx                            # Alternador rápido Cifra ↔ Tablaturas no Modo Palco
│           ├── pdf-export-popover.tsx                         # Checkbox opcional "Incluir tablaturas no PDF"
│           └── pdf-exporter.ts                                # Renderização monoespaçada de tablaturas no PDF (individual e caderno do culto)
└── spec/
    └── SPEC-worship-tablatures.md
```

---

## Data Model & Database Security

### Novos Enums e Modelo Prisma (`apps/api/prisma/schema.prisma`)

```prisma
enum WorshipTablatureInstrument {
  GUITAR_6
  ACOUSTIC_GUITAR_6
  BASS_4
  BASS_5
  UKULELE_4

  @@map("worship_tablature_instrument")
}

enum WorshipTablatureTuning {
  STANDARD
  DROP_D
  HALF_STEP_DOWN
  FULL_STEP_DOWN

  @@map("worship_tablature_tuning")
}

enum WorshipTablaturePart {
  INTRO
  RIFF
  VERSE
  PRE_CHORUS
  CHORUS
  BRIDGE
  SOLO
  INTERLUDE
  OUTRO
  CUSTOM

  @@map("worship_tablature_part")
}

model WorshipSongTablature {
  id              String                     @id @default(uuid()) @db.Uuid
  churchId        String                     @map("church_id") @db.Uuid
  songId          String                     @map("song_id") @db.Uuid
  instrument      WorshipTablatureInstrument
  tuning          WorshipTablatureTuning     @default(STANDARD)
  part            WorshipTablaturePart
  partLabel       String?                    @map("part_label") @db.VarChar(60)
  baseKey         String?                    @map("base_key") @db.VarChar(6)
  notes           String?                    @db.VarChar(300)
  displayOrder    Int                        @default(0) @map("display_order")
  content         Json                       @db.JsonB
  createdByUserId String?                    @map("created_by_user_id") @db.Uuid
  updatedByUserId String?                    @map("updated_by_user_id") @db.Uuid
  createdAt       DateTime                   @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt       DateTime                   @updatedAt @map("updated_at") @db.Timestamptz(6)

  church        Church      @relation(fields: [churchId], references: [id], onDelete: Restrict)
  song          WorshipSong @relation(fields: [songId], references: [id], onDelete: Cascade)
  createdByUser User?       @relation("TablatureCreatedByUser", fields: [createdByUserId], references: [id], onDelete: SetNull)
  updatedByUser User?       @relation("TablatureUpdatedByUser", fields: [updatedByUserId], references: [id], onDelete: SetNull)

  @@index([churchId, songId, displayOrder, createdAt])
  @@index([songId])
  @@index([createdByUserId])
  @@index([updatedByUserId])
  @@map("worship_song_tablatures")
}
```

Relações inversas adicionadas sem alterar colunas ou dados existentes:

- Em `Church`: `worshipSongTablatures WorshipSongTablature[]`
- Em `WorshipSong`: `tablatures WorshipSongTablature[]`
- Em `User`: `createdWorshipSongTablatures WorshipSongTablature[] @relation("TablatureCreatedByUser")` e `updatedWorshipSongTablatures WorshipSongTablature[] @relation("TablatureUpdatedByUser")`

### Migration SQL, Invariantes e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório:**
   ```sql
   ALTER TABLE "public"."worship_song_tablatures" ENABLE ROW LEVEL SECURITY;
   ```
   sem políticas permissivas para `anon` ou `authenticated`.
2. **Constraints `CHECK` na migration SQL:**
   - `CHECK ("base_key" IS NULL OR "base_key" ~ '^[A-G](#|b)?m?$')`
   - `CHECK ("display_order" >= 0)`
   - `CHECK ("part" <> 'CUSTOM' OR ("part_label" IS NOT NULL AND length(trim("part_label")) > 0))`
   - `CHECK (jsonb_typeof("content") = 'object')`
   - `CHECK (NOT ("instrument" IN ('BASS_5', 'UKULELE_4') AND "tuning" = 'DROP_D'))`
3. **Integridade referencial:** `ON DELETE RESTRICT` em `church_id`; `ON DELETE CASCADE` em `song_id`; `ON DELETE SET NULL` em `created_by_user_id` e `updated_by_user_id`.
4. **Índices:** índice composto `(church_id, song_id, display_order, created_at)` para consultas ordenadas por música e carregamento em lote por culto, além de índices nas FKs (`song_id`, `created_by_user_id`, `updated_by_user_id`).

---

## API Contracts & Shared Schemas

### Constantes e Schemas Zod (`packages/shared/src/worship-chord-editor.ts`)

- **Constantes:**
  - `MAX_TABLATURES_PER_SONG = 20`
  - `TABLATURE_MAX_COLUMNS = 256`
  - `TABLATURE_MIN_FRET = 0`, `TABLATURE_MAX_FRET = 24`
  - `TABLATURE_MAX_PART_LABEL_LENGTH = 60`
  - `TABLATURE_MAX_NOTES_LENGTH = 300`
  - `TABLATURE_MAX_ANNOTATION_LENGTH = 16`
- **Schemas de entrada e validação:**
  - `WorshipTablatureInstrumentSchema`, `WorshipTablatureTuningSchema`, `WorshipTablaturePartSchema`
  - `TablatureContentV1Schema` (valida `version: 1`, `columns` de `1..256` itens, ao menos 1 coluna `step`, chaves de corda compatíveis com `0..(stringCount - 1)` validadas via `superRefine` junto ao `instrument`, `fret ∈ [0..24]` quando `!muted`, e `tuning` permitido para o `instrument`).
  - `CreateWorshipSongTablatureSchema`: `{ instrument, tuning?, part, partLabel?, baseKey?, notes?, content }`
  - `UpdateWorshipSongTablatureSchema`: `{ instrument?, tuning?, part?, partLabel?, baseKey?, notes?, content? }` (revalidando combinação `instrument + tuning + stringCount` e `part === 'CUSTOM' => partLabel` com os valores finais no service).
  - `ReorderWorshipSongTablaturesSchema`: `{ tablatureIds: z.array(z.string().uuid()).min(1).max(MAX_TABLATURES_PER_SONG) }` (sem IDs duplicados).
  - `ChartTablatureParamsSchema`: `{ songId: uuid, tablatureId: uuid }`.
- **DTO:**
  - `WorshipSongTablatureDtoSchema`: `{ id, churchId, songId, instrument, tuning, part, partLabel, baseKey, notes, displayOrder, content, createdByUserId, updatedByUserId, updatedByName, createdAt, updatedAt }`

### Alterações Aditivas Retrocompatíveis nas Respostas Existentes

- `WorshipSongChartDetailResponseSchema`: adiciona `tablatures: z.array(WorshipSongTablatureDtoSchema).default([])`.
- `WorshipServiceChartItemDtoSchema`: adiciona `tablatures: z.array(WorshipSongTablatureDtoSchema).default([])`, carregadas em **1 única query em lote** (`where: { churchId, songId: { in: songIds } }, orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }]`) dentro do mesmo round-trip HTTP de `GET /api/v1/worship-charts/services/:serviceId`.

### Novos Endpoints REST (`/api/v1/worship-charts`)

Todas as rotas exigem autenticação via `JwtAuthGuard` global e membro ativo da equipe de louvor (`canViewWorshipTeam`).

| Método   | Rota                                                           | Acesso               | Status           | Descrição                                                                                                                                                                                                 |
| -------- | -------------------------------------------------------------- | -------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/v1/worship-charts/songs/:songId/tablatures`              | `canViewWorshipTeam` | `201 Created`    | Cria nova tablatura para a música (calculando `displayOrder = max + 1` em `$transaction`). Retorna `400` se exceder `MAX_TABLATURES_PER_SONG` ou combinação inválida; `404` se música fora da igreja.     |
| `PATCH`  | `/api/v1/worship-charts/songs/:songId/tablatures/:tablatureId` | `canViewWorshipTeam` | `200 OK`         | Atualiza metadados e/ou `content` da tablatura. Registra `updatedByUserId`. Valida invariantes finais (`instrument`/`tuning`/`partLabel`/índices de corda). `404` se fora da igreja ou música divergente. |
| `DELETE` | `/api/v1/worship-charts/songs/:songId/tablatures/:tablatureId` | `canViewWorshipTeam` | `204 No Content` | Remove a tablatura da música. `404` se não existir na igreja/música informada.                                                                                                                            |
| `PUT`    | `/api/v1/worship-charts/songs/:songId/tablatures/reorder`      | `canViewWorshipTeam` | `200 OK`         | Atualiza `displayOrder` (`0..N-1`) das tablaturas da música em `$transaction`, validando que `tablatureIds` corresponde exatamente ao conjunto atual da música. Retorna a lista reordenada (`{ data }`).  |

---

## Code Style

Segue integralmente as convenções do Comuniva (`strict: true`, zero `any`, validação Zod na fronteira, textos de UI/erros em `pt-BR`, identificadores técnicos e colunas em inglês, motor puro em `@comuniva/shared`).

```typescript
// Exemplo de contrato do motor puro em packages/shared/src/worship-tablature-engine.ts
export type TabTechnique = 'h' | 'p' | '/' | '\\' | 'b' | '~';

export interface TabCell {
  fret: number | null;
  muted?: boolean;
  technique?: TabTechnique | null;
}

export type TabColumn =
  { type: 'bar' } | { type: 'step'; notes: Record<string, TabCell>; annotation?: string | null };

export interface TablatureContentV1 {
  version: 1;
  columns: TabColumn[];
}

export interface TransposedTablatureResult {
  content: TablatureContentV1;
  effectiveSemitones: number;
  autoOctaveShift: -1 | 0 | 1;
  outOfRangeCount: number;
  outOfRangeCells: Array<{ columnIndex: number; stringIndex: number; fret: number }>;
}
```

---

## Testing Strategy

- **`@comuniva/shared` (Vitest — `worship-tablature-engine.spec.ts` e `worship-chord-editor.spec.ts`):**
  - Presets de instrumentos (`GUITAR_6`, `ACOUSTIC_GUITAR_6`, `BASS_4`, `BASS_5`, `UKULELE_4`) e validação de afinações permitidas/proibidas (ex.: `DROP_D` rejeitado para `BASS_5` e `UKULELE_4`).
  - Transposição preservando _shape_: subida/descida normal, ajuste automático `+12` quando casa `< 0`, ajuste automático `-12` quando casa `> 24`, controle manual `-8ª / +8ª`, preservação de técnicas (`h`, `p`, `/`, `\`, `b`, `~`) e notas abafadas (`x`), detecção de `outOfRangeCount`, comportamento padrão ignorando Capo vs. `applyCapo: true`, e transposição de `annotation` quando for acorde.
  - Parser ASCII: tabs de 4/5/6 cordas, casas de 2 dígitos (`12`, `14`), técnicas (`5h7`, `7p5`, `5/7`, `7\5`, `7b9`, `7~`), notas simultâneas na mesma coluna, múltiplos sistemas empilhados (estilo Cifra Club), barras de compasso e avisos em entrada parcial/incompatível.
  - Round-trip `parseAsciiTablature` → `serializeTablatureToAscii` com quebra por compasso (`maxColumnsPerLine`).
  - Validação Zod: limite de 256 colunas, `fret` em `0..24`, índices de corda dentro do instrumento, `part === 'CUSTOM'` exigindo `partLabel`.
- **`@comuniva/api` (Jest unit + E2E Supertest — `worship-chord-editor*.spec.ts` e `worship-chord-editor.e2e-spec.ts`):**
  - CRUD completo (`POST`, `PATCH`, `DELETE`) e `PUT .../reorder` em `$transaction`.
  - Limite `MAX_TABLATURES_PER_SONG = 20` retornando `400`.
  - RBAC: `LEADER`, `MINISTER` e `MEMBER` ativos criam/editam/reordenam/excluem; usuário fora do louvor recebe `403`.
  - Isolamento multi-igreja (`404`) e vínculo estrito `songId + tablatureId` (`404`).
  - Edição de tablaturas **não** incrementa `worship_song_charts.version` nem cria revisões.
  - Retorno em lote de `tablatures` em `GET /api/v1/worship-charts/songs/:songId` e `GET /api/v1/worship-charts/services/:serviceId`.
- **`@comuniva/web` (Vitest + RTL — `tablature-viewer.spec.tsx`, `song-chart-page.spec.tsx`, `service-charts-page.spec.tsx`, `pdf-exporter.spec.ts`):**
  - Aba **`Tablaturas`** separada (com badge de contagem), sem poluir `Completa`, `Compacta` ou `Letra`.
  - Atualização em tempo real das casas da tablatura ao alterar o tom da música (`-` / seletor / `+`), controle `-8ª / +8ª`, filtro por instrumento e toggle `Aplicar Capo`.
  - Editor híbrido: edição de célula na grade visual, aplicação de técnicas, inserção de compasso `|`, colar texto ASCII e converter para a grade.
  - Caderno do Culto exibindo tablaturas já no tom do culto e Modo Palco alternando `Cifra ↔ Tablaturas`.
  - Exportação PDF da aba `Tablaturas` e opção `"Incluir tablaturas no PDF"` (individual e caderno do culto).
- **Performance & Bundle Budget:**
  - `pnpm --filter @comuniva/web build && pnpm perf:budget` confirmando `≤ 200.00 kB gzip` (com 0 novas dependências NPM e `jspdf` mantido lazy).

---

## Boundaries

- **Always:**
  - Incluir `churchId` explícito em todas as consultas e gravações de `worship_song_tablatures`.
  - Habilitar `ENABLE ROW LEVEL SECURITY` em `worship_song_tablatures` sem políticas permissivas para `anon`/`authenticated`.
  - Manter **0 novas dependências NPM** (licenciamento 100% MIT) e `pnpm perf:budget ≤ 200.00 kB gzip`.
  - Garantir que todas as rotas funcionem em mobile (`390px+`) e desktop, com textos de UI e mensagens de erro em `pt-BR`.
  - Manter a cifra principal (`Completa`, `Compacta`, `Letra`) intacta e sem poluição visual das tablaturas estruturadas.
- **Ask first:**
  - Alterar colunas existentes de `worship_song_charts` ou `worship_songs`.
  - Adicionar qualquer dependência NPM externa.
  - Modificar ou migrar blocos `{start_of_tab}` já presentes em `contentChordPro` de cifras existentes.
- **Never:**
  - Alterar `worship_song_charts.version` ou disparar conflito `409` ao salvar tablaturas.
  - Corromper silenciosamente casas fora de `0..24` durante a transposição.
  - Quebrar contratos existentes de `GET /worship-charts/songs/:songId`, `GET /worship-charts/services/:serviceId` ou `PATCH /worship-charts/preferences`.
  - Pular, remover ou enfraquecer testes existentes ou o gate `pnpm perf:budget`.

---

## Success Criteria

- [x] Migration cria enums e tabela `worship_song_tablatures` com `CHECK` constraints, índices, FKs e `ENABLE ROW LEVEL SECURITY`.
- [x] Motor puro em `@comuniva/shared` suporta os 5 instrumentos (`Guitarra 6c`, `Violão 6c`, `Baixo 4c`, `Baixo 5c`, `Ukulele 4c`), afinações comuns, transposição preservando _shape_ com ajuste automático `±12` + controle manual `-8ª/+8ª` + toggle `Aplicar Capo`, e parser/serializer ASCII estilo Cifra Club.
- [x] Endpoints REST (`POST`, `PATCH`, `DELETE`, `PUT .../reorder`) funcionam com RBAC do louvor, isolamento multi-igreja (`404`), limite de 20 tablaturas por música, e retorno em lote nas rotas de música e culto (1 único round-trip).
- [x] Nova aba **`Tablaturas`** aparece ao lado de `Completa | Compacta | Letra` (mantendo a cifra limpa), com filtro por instrumento, criação/edição/reordenação/exclusão direto na aba e **editor híbrido** (grade visual interativa + colar/converter ASCII).
- [x] Alterar o tom da cifra atualiza todas as tablaturas em tempo real, seguindo o tom real por padrão e respeitando o toggle opcional **"Aplicar Capo"**.
- [x] Tablaturas funcionam no **Caderno do Culto** (já no tom do culto), no **Modo Palco** (alternador rápido `Cifra ↔ Tablaturas`) e na **Exportação PDF** (exportação da aba e checkbox opcional `"Incluir tablaturas no PDF"`).
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm perf:budget` passam com código de saída `0`.

---

## Out of Scope (Deferred — V2)

- **Player de áudio sintetizado (Web Audio API):** ouvir a tablatura tocando no navegador fica para uma versão futura.
- **Notação rítmica estilo Guitar Pro / partitura:** figuras rítmicas rígidas (semínimas, colcheias, ligaduras de tempo) ficam fora da V1 para manter o editor rápido e acessível no celular.
- **Instrumentos não-trasteados (Teclado / Bateria):** a V1 foca em instrumentos de corda com casas transponíveis.
- **Afinação totalmente livre corda a corda** e instrumentos adicionais (Guitarra 7c, Cavaco, Viola caipira).
- **Migração automática de blocos `{start_of_tab}` legados** presentes em cifras importadas anteriormente do Cifra Club.

---

## Resolved Decisions

Registradas na sessão `/grill-me` (2026-12-31):

1. **Formato de criação/edição:** híbrido — grade visual interativa (clicar corda × coluna para inserir casas `0–24`, técnicas `h`, `p`, `/`, `\`, `b`, `~`, `x` e compassos `|`) + opção de colar/importar tablatura ASCII (estilo Cifra Club) convertendo para a grade.
2. **Instrumentos e afinações:** presets de Guitarra 6c, Violão 6c, Baixo 4c, Baixo 5c e Ukulele 4c + afinações comuns (_Padrão, Drop D, Meio tom abaixo, 1 tom abaixo_).
3. **Transposição no braço:** preservar o desenho (_shape_) nas mesmas cordas com ajuste automático de oitava (`±12`) quando alguma casa cair fora de `0..24`, mais botão manual **`-8ª / +8ª`** por card.
4. **Relação com Capotraste:** seguir o tom real da música por padrão, com toggle opcional **"Aplicar Capo"** quando o músico quiser ler relativo ao capotraste.
5. **Gestão e compartilhamento:** gestão independente direto dentro da aba **`Tablaturas`** (`+ Nova tablatura`, editar, reordenar, excluir), compartilhada com toda a equipe ativa do louvor sem alterar o texto/revisões da cifra principal.
6. **Superfícies:** Página individual da cifra, Caderno do Culto (já no tom do culto), Modo Palco (alternador rápido) e Exportação PDF (exportar da aba + checkbox opcional `"Incluir tablaturas no PDF"`).
7. **Recorte de extras:** inclui técnicas padrão, observações livres por tab e filtro por instrumento; deixa player de áudio sintetizado e migração automática de `{start_of_tab}` legados fora de escopo na V1.
