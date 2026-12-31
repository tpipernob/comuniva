# Spec: Criador e Editor de Cifras Próprio (`worship-chord-editor`) — V1

- **Module id:** `worship-chord-editor`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md)), `worship-team` ([SPEC-worship-team.md](./SPEC-worship-team.md)), `worship-scheduling` ([SPEC-worship-scheduling.md](./SPEC-worship-scheduling.md)), `worship-repertoire` ([SPEC-worship-repertoire.md](./SPEC-worship-repertoire.md))
- **Status:** implemented (2026-12-26)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Entregar o **criador, editor, visualizador multimodo, importador (Cifra Club e outros canais) e exportador de PDF de cifras próprio** do Comuniva (`worship-chord-editor`), integrado diretamente ao catálogo de canções e ao repertório dos cultos (`worship-repertoire`).

O módulo permite que a equipe de louvor crie e mantenha a **cifra principal de cada música da igreja** no formato canônico **ChordPro**, garantindo transposição precisa com suporte nativo à **notação brasileira** (`7M`, `7+`, `4`, `9`, `m7(b5)`, `°`, `dim`, `aug`, baixos `/F#`), edição híbrida familiar ("acordes acima da letra" ↔ ChordPro), múltiplas formas de leitura em tela cheia (incluindo **Modo Palco / Tablet** com auto-scroll), importação assistida de canais como o Cifra Club e download direto de PDF em 1 clique — tanto para uma música individual quanto para o **caderno completo do culto** já nos tons certos do repertório.

### Histórias de Usuário & Critérios de Aceitação

1. **Uma cifra principal por música integrada ao catálogo:**
   - Cada `WorshipSong` possui **no máximo 1 cifra principal** (`worship_song_charts`, relação `1:1` com `worship_songs`).
   - O campo `chordChartUrl` já existente em `WorshipSong` permanece opcional como link externo/referência (e é sugerido automaticamente como URL inicial ao importar cifra).
   - Metadados próprios da cifra:
     - **Conteúdo canônico** (`contentChordPro`, texto em formato ChordPro);
     - **Tom original da cifra** (`originalKey`, opcional, validado no catálogo `MUSICAL_KEYS`);
     - **BPM** (`bpm`, inteiro opcional entre `30` e `300`);
     - **Compasso** (`timeSignature`, opcional, formato `N/N`, ex.: `4/4`, `6/8`, `3/4`);
     - **Capotraste padrão** (`capo`, inteiro `0..12`, padrão `0`);
     - **URL de origem** (`sourceUrl`, `http`/`https` opcional, ex.: página do Cifra Club);
     - **Controle de versão** (`version`, inteiro `>= 1`, para trava otimista).
   - **Sincronização assistida com `WorshipSong`:** ao salvar a cifra, se `song.lyrics` ou `song.defaultKey` estiverem vazios, a interface oferece sincronização pré-marcada (preenchimento automático assistido). Se já estiverem preenchidos e diferirem dos valores extraídos da cifra, a UI solicita confirmação explícita antes de sobrescrever (flags `syncLyrics` e `syncDefaultKey` enviadas no `PUT`).

2. **Permissões colaborativas (RBAC):**
   - Qualquer **membro ativo do louvor** (`WorshipTeamRole.LEADER`, `WorshipTeamRole.MINISTER` ou `WorshipTeamRole.MEMBER`, verificado via `WorshipTeamService.resolveActorAccess`) pode visualizar, transpor, exportar PDF e **criar, editar e restaurar cifras** (com autoria registrada em `updatedByUserId` e `editedByUserId`).
   - Usuários fora da equipe de louvor (`!access.canViewWorshipTeam`) recebem `403 FORBIDDEN` em todas as rotas de `/api/v1/worship-charts/*`.
   - O acesso às cifras agrupadas de um culto (`/api/v1/worship-charts/services/:serviceId`) respeita a regra de visibilidade de `worship-scheduling` / `worship-repertoire`: cultos em escala `COLLECTING` ficam restritos a gerentes (`canManageWorshipTeam`), retornando `403 FORBIDDEN` para não-gerentes.

3. **Motor de cifras próprio (`@comuniva/shared`, 100% MIT):**
   - Formato canônico **ChordPro** salvo no banco, sem uso de dependências copyleft (`GPL`/`AGPL`).
   - **Parser / AST / Serializer bidirecional** puro e determinístico em TypeScript:
     - `ChordPro` ↔ **`Acordes acima da letra` (formato Cifra Club)**;
     - `ChordPro` → **`Mapa Compacto de Acordes`** (apenas rótulos de seções e progressões de acordes, sem letra);
     - `ChordPro` → **`Somente Letra`** (texto limpo, sem acordes nem tablaturas).
   - Núcleo de reconhecimento e transposição baseado em **`chord-symbol` (MIT)** com adaptador nativo para **notação brasileira**: `7M`, `7+`, `4`, `9`, `m7(b5)`, `°`, `dim`, `aug` e acordes com baixo invertido (ex.: `D/F#`, `C/G`), preservando qualidade, extensões e inversão ao transpor.
   - Controle explícito de preferência enarmônica (**sustenidos `#`** ou **bemóis `b`**) e cálculo de **Capotraste (`capo`)**, exibindo tanto o tom real (soando) quanto o tom de digitação no braço do instrumento.
   - **Tablaturas (`E|---`, `B|---`, etc.):** preservadas em blocos `{start_of_tab}...{end_of_tab}`, com toggle para exibir/ocultar na leitura e no PDF e ação rápida **"Remover tablaturas"** no editor.

4. **Editor híbrido com preview ao vivo:**
   - Alternância fluida entre dois modos de edição sobre o mesmo conteúdo:
     - **Acordes acima da letra (estilo Cifra Club):** formato familiar para edição manual rápida;
     - **ChordPro (`[G]letra`):** edição precisa onde o acorde permanece ancorado à sílaba.
   - Barra de ferramentas rápida: inserir seções (`[Intro]`, `[Verso]`, `[Pré-Refrão]`, `[Refrão]`, `[Ponte]`, `[Solo]`, `[Final]`), transpor tom base (`-1`/`+1` semitom), alternar `#`/`b`, e remover tablaturas.
   - Preview ao vivo atualizado instantaneamente a partir do motor puro em `@comuniva/shared`.

5. **Importação híbrida para obter a primeira versão da cifra:**
   - **Por URL no backend (`POST /api/v1/worship-charts/import-url`):**
     - Busca HTML público com extrator dedicado para **Cifra Club** (título, artista, tom, capo e bloco de cifra) + fallback genérico baseado em tag `<pre>`.
     - Devolve um **rascunho editável** (`title`, `artist`, `originalKey`, `capo`, `contentChordPro`, `sourceUrl`, `warnings[]`) — nunca sobrescreve automaticamente a cifra salva sem revisão e confirmação do usuário.
     - Reaproveita `song.chordChartUrl` como sugestão pré-preenchida no modal quando disponível.
     - **Proteção SSRF estrita:** aceita apenas `http`/`https`, resolve DNS e bloqueia IPs loopback (`127.0.0.0/8`, `::1`), privados RFC1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local (`169.254.0.0/16`, `fe80::/10`), IPv6 privados/únicos locais (`fc00::/7`) e endpoints de metadata em nuvem; segue no máximo **3 redirects** (revalidando DNS e IP em cada salto); timeout de **8 segundos**; limite máximo de corpo de **1 MB**; header `User-Agent` claro.
     - Em caso de bloqueio, timeout ou desafio WAF/CAPTCHA do site de origem, retorna erro/aviso amigável orientando o uso imediato do **Colar Inteligente**.
   - **Colar Inteligente no cliente (`onPaste`):**
     - Lê `text/html` do clipboard (detectando tags `<b>`/`<pre>` copiadas diretamente do Cifra Club para separação de acordes com altíssima precisão, evitando confundir palavras como `"A"` e `"E"` com acordes).
     - Fallback heurístico automático para `text/plain` (Google Docs, Ultimate Guitar, WhatsApp, bloco de notas).
   - **Upload de arquivo local:** `.cho`, `.pro` e `.txt`.

6. **Histórico leve de revisões & trava otimista (concorrência):**
   - Cada salvamento bem-sucedido incrementa `version` (`version + 1`).
   - Em atualizações de uma cifra já existente, `expectedVersion` é obrigatório; se divergir da `version` atual no banco, o backend retorna `409 CONFLICT` contendo metadados da versão mais recente (`currentVersion`, `updatedAt`, `updatedByName`) para evitar sobrescrita silenciosa.
   - Tabela `worship_song_chart_revisions` mantém as **últimas 10 revisões** por cifra (poda automática na mesma `$transaction` do salvamento), registrando snapshot de `contentChordPro` e metadados, autor (`editedByUserId`) e data.
   - Restauração de revisão anterior em 1 clique (`POST .../restore`), criando uma **nova `version`** e preservando integralmente o histórico.

7. **4 modos de visualização (V1) & navegação em tela cheia:**
   - Rotas dedicadas lazy-loaded (`React.lazy`):
     - `/worship/repertoire/songs/:songId/chart` — visualização, edição, importação, histórico de revisões e exportação PDF de uma música;
     - `/worship/repertoire/services/:serviceId/charts` — leitura contínua do repertório do culto (todas as músicas com cifra já **transpostas automaticamente** para o `musicalKey` definido em cada item do culto), **Modo Palco** e download do PDF do caderno do culto.
   - 4 modos de visualização disponíveis na V1:
     1. **Cifra completa configurável:** 1 ou 2 colunas, tamanho de fonte ajustável, transposição em tempo real (`-1`/`+1` ou seletor de tom), preferência `#`/`b`, simulação de Capo e toggle exibir/ocultar tablaturas;
     2. **Compacto / Mapa de Acordes:** exibe seções e progressões de acordes sem letra (ideal para instrumentalistas);
     3. **Somente Letra:** consulta limpa para vocais e backings;
     4. **Modo Palco / Tablet:** tela cheia, alto contraste / tema escuro, fonte ampliada, **auto-scroll** com controle de velocidade e navegação anterior/próxima entre músicas do culto (botões, swipe ou teclado).
   - **Preferências pessoais de leitura** (tamanho da fonte, 1/2 colunas, tema palco, exibir tablaturas, preferência `#`/`b`) persistidas localmente em `localStorage` por dispositivo.

8. **Exportação PDF em 1 clique (lazy-loaded):**
   - Biblioteca MIT **`jspdf`** carregada exclusivamente via dynamic `import('jspdf')` ao acionar o download — adicionando **0 kB** ao bundle inicial (mantendo o orçamento de `≤ 200.00 kB gzip` registrado em [PERF.md](../PERF.md)).
   - **PDF de música individual:** respeita tom transposto, Capo, modo de visualização (`full`, `compact`, `lyrics`), layout (`1` ou `2` colunas) e toggle de tablaturas.
   - **PDF do caderno completo do culto:** capa/índice com nome do culto, data, horário, ministros escalados e lista de músicas com seus respectivos tons, seguido de cada música iniciando em nova página na ordem e no tom do repertório.

---

## Tech Stack

Herda integralmente a stack do Comuniva (`NestJS 11`, `Prisma 6`, `React 19`, `Vite 6`, `Tailwind CSS v4`, `Zod`, `TanStack Query v5`, `lucide-react`), com **3 novas dependências exclusivamente MIT**:

- **`chord-symbol` (MIT)** em `packages/shared`: reconhecimento, análise, transposição e formatação de acordes musicais (com adaptador de notação brasileira).
- **`cheerio` (MIT)** em `apps/api`: parsing HTML seguro e leve no importador por URL (sem browser headless).
- **`jspdf` (MIT)** em `apps/web`: geração client-side e download direto de `.pdf`, **carregada exclusivamente sob demanda via `import('jspdf')`**.

> **Restrição explícita de licença:** é proibido adicionar bibliotecas copyleft (`GPL`/`AGPL`), como `ChordSheetJS` ou `@chordproject/*`.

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
pnpm --filter @comuniva/api test:cov
pnpm --filter @comuniva/api test:e2e
pnpm --filter @comuniva/web test

# Banco de dados (Prisma)
pnpm --filter @comuniva/api prisma:generate
pnpm --filter @comuniva/api prisma:migrate:deploy

# Formatação
pnpm exec prettier --check .

# Desenvolvimento local
pnpm dev
```

---

## Project Structure

Adições e integrações previstas para o módulo `worship-chord-editor`:

```text
comuniva/
├── packages/
│   └── shared/
│       └── src/
│           ├── index.ts                                  # Reexporta ./worship-chord-editor e ./worship-chord-engine
│           ├── worship-chord-editor.ts                   # Schemas Zod, DTOs, constantes de limite (BPM/capo/revisões)
│           ├── worship-chord-engine.ts                   # Parser/AST/Serializer ChordPro ↔ Cifra Club, adaptador BR + chord-symbol, projeções e transposição
│           ├── worship-chord-editor.spec.ts              # Testes dos schemas Zod e contratos
│           ├── worship-chord-engine.spec.ts              # Testes unitários do motor (notação BR, transposição, #/b, capo, tabs, compacto, letra)
│           └── worship-repertoire.ts                     # Atualização aditiva: hasChordChart e chartOriginalKey nos DTOs
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma                             # Modelos WorshipSongChart e WorshipSongChartRevision + relações inversas
│   │   │   └── migrations/
│   │   │       └── <ts>_add_worship_chord_editor_module/
│   │   │           └── migration.sql                     # Tabelas, CHECKs, índices, FKs e ENABLE ROW LEVEL SECURITY
│   │   ├── src/
│   │   │   ├── app.module.ts                             # Registra WorshipChordEditorModule
│   │   │   └── modules/
│   │   │       ├── worship-repertoire/
│   │   │       │   └── worship-repertoire.service.ts     # Select leve 1:1 da relação chordChart para expor hasChordChart / chartOriginalKey
│   │   │       └── worship-chord-editor/
│   │   │           ├── worship-chord-editor.module.ts    # Importa WorshipTeamModule e WorshipSchedulingModule
│   │   │           ├── worship-chord-editor.controller.ts
│   │   │           ├── worship-chord-editor.controller.spec.ts
│   │   │           ├── worship-chord-editor.service.ts   # CRUD 1:1, trava otimista, poda 10 revisões, sync assistida, bundle de culto
│   │   │           ├── worship-chord-editor.service.spec.ts
│   │   │           ├── url-importer.service.ts           # Extrator HTML (Cifra Club + fallback <pre>) com cheerio
│   │   │           ├── url-importer.service.spec.ts
│   │   │           ├── ssrf-guard.ts                     # Validação DNS/IP, bloqueio RFC1918/loopback/metadata, max redirects/bytes/timeout
│   │   │           └── ssrf-guard.spec.ts
│   │   └── test/
│   │       └── worship-chord-editor.e2e-spec.ts          # E2E Supertest (RBAC, trava otimista, 10 revisões, culto COLLECTING, SSRF, isolamento)
│   └── web/
│       └── src/
│           ├── App.tsx                                   # Rotas lazy: /worship/repertoire/songs/:songId/chart e /worship/repertoire/services/:serviceId/charts
│           └── features/
│               ├── worship-repertoire/
│               │   └── worship-repertoire-page.tsx       # Botões de atalho "Ver cifra" / "Criar cifra" e "Caderno de cifras do culto"
│               └── worship-chord-editor/
│                   ├── worship-chord-editor-api.ts       # Chamadas tipadas via ApiClient + schemas @comuniva/shared
│                   ├── worship-chord-editor-hooks.ts     # Hooks TanStack Query + invalidações segmentadas
│                   ├── preferences.ts                    # Preferências pessoais de leitura no localStorage
│                   ├── clipboard-importer.ts             # Parser onPaste (HTML <b>/<pre> do Cifra Club + fallback text/plain)
│                   ├── clipboard-importer.spec.ts
│                   ├── pdf-exporter.ts                   # Exportador PDF (1 música e caderno do culto) com import('jspdf') dinâmico
│                   ├── song-chart-page.tsx               # Página full-screen da música (/worship/repertoire/songs/:songId/chart)
│                   ├── service-charts-page.tsx           # Página full-screen do repertório do culto (/worship/repertoire/services/:serviceId/charts)
│                   ├── chart-viewer.tsx                  # Visualizador (full 1/2 col, compact, lyrics, transposição, #/b, capo, tabs)
│                   ├── chart-editor.tsx                  # Editor híbrido (Cifra Club ↔ ChordPro) + toolbar + preview ao vivo
│                   ├── chart-import-modal.tsx            # Modal de importação (URL, Colar Inteligente, upload .cho/.pro/.txt)
│                   ├── chart-revisions-sheet.tsx         # Sheet de histórico das últimas 10 revisões + restaurar 1 clique
│                   ├── stage-mode-view.tsx               # Modo Palco (tema escuro, alto contraste, auto-scroll, swipe/teclado)
│                   ├── song-chart-page.spec.tsx          # Testes RTL da página da cifra, editor, importação e revisões
│                   └── service-charts-page.spec.tsx      # Testes RTL da leitura contínua do culto e Modo Palco
└── spec/
    ├── capability-map.md
    └── SPEC-worship-chord-editor.md
```

---

## Data Model & Database Security

### Modelos Prisma (`worship-chord-editor`)

Adições previstas em `apps/api/prisma/schema.prisma`:

```prisma
model WorshipSongChart {
  id              String   @id @default(uuid()) @db.Uuid
  churchId        String   @map("church_id") @db.Uuid
  songId          String   @unique @map("song_id") @db.Uuid
  contentChordPro String   @map("content_chord_pro") @db.Text
  originalKey     String?  @map("original_key") @db.VarChar(6)
  bpm             Int?
  timeSignature   String?  @map("time_signature") @db.VarChar(10)
  capo            Int      @default(0)
  sourceUrl       String?  @map("source_url") @db.Text
  version         Int      @default(1)
  updatedByUserId String?  @map("updated_by_user_id") @db.Uuid
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt       DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church        Church                     @relation(fields: [churchId], references: [id], onDelete: Restrict)
  song          WorshipSong                @relation(fields: [songId], references: [id], onDelete: Cascade)
  updatedByUser User?                      @relation("ChartUpdatedByUser", fields: [updatedByUserId], references: [id], onDelete: SetNull)
  revisions     WorshipSongChartRevision[]

  @@index([churchId])
  @@index([updatedByUserId])
  @@map("worship_song_charts")
}

model WorshipSongChartRevision {
  id              String   @id @default(uuid()) @db.Uuid
  churchId        String   @map("church_id") @db.Uuid
  chartId         String   @map("chart_id") @db.Uuid
  version         Int
  contentChordPro String   @map("content_chord_pro") @db.Text
  originalKey     String?  @map("original_key") @db.VarChar(6)
  bpm             Int?
  timeSignature   String?  @map("time_signature") @db.VarChar(10)
  capo            Int      @default(0)
  sourceUrl       String?  @map("source_url") @db.Text
  editedByUserId  String?  @map("edited_by_user_id") @db.Uuid
  changeSummary   String?  @map("change_summary") @db.VarChar(160)
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  church       Church           @relation(fields: [churchId], references: [id], onDelete: Restrict)
  chart        WorshipSongChart @relation(fields: [chartId], references: [id], onDelete: Cascade)
  editedByUser User?            @relation("ChartRevisionEditedByUser", fields: [editedByUserId], references: [id], onDelete: SetNull)

  @@unique([chartId, version])
  @@index([churchId, chartId])
  @@index([chartId, version(sort: Desc)])
  @@index([editedByUserId])
  @@map("worship_song_chart_revisions")
}
```

Relações inversas adicionadas sem alterar colunas ou dados existentes:

- Em `Church`: `worshipSongCharts WorshipSongChart[]`, `worshipSongChartRevisions WorshipSongChartRevision[]`
- Em `WorshipSong`: `chordChart WorshipSongChart?`
- Em `User`: `updatedWorshipSongCharts WorshipSongChart[] @relation("ChartUpdatedByUser")`, `editedWorshipSongChartRevisions WorshipSongChartRevision[] @relation("ChartRevisionEditedByUser")`

### Regras de Banco, Invariantes e Segurança (PostgreSQL / Supabase)

1. **RLS obrigatório nas 2 tabelas novas:**

   ```sql
   ALTER TABLE "public"."worship_song_charts" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "public"."worship_song_chart_revisions" ENABLE ROW LEVEL SECURITY;
   ```

   sem políticas permissivas para `anon` ou `authenticated`.

2. **Constraints `CHECK` de integridade estrutural na migration SQL:**
   - `worship_song_charts`:
     - `CHECK ("original_key" IS NULL OR "original_key" ~ '^[A-G](#|b)?m?$')`
     - `CHECK ("bpm" IS NULL OR ("bpm" >= 30 AND "bpm" <= 300))`
     - `CHECK ("capo" >= 0 AND "capo" <= 12)`
     - `CHECK ("time_signature" IS NULL OR "time_signature" ~ '^[0-9]{1,2}/[0-9]{1,2}$')`
     - `CHECK ("source_url" IS NULL OR "source_url" ~* '^https?://')`
     - `CHECK ("version" >= 1)`
   - `worship_song_chart_revisions`:
     - Mesmas `CHECK` constraints de `original_key`, `bpm`, `capo`, `time_signature`, `source_url` e `version >= 1`.

3. **Integridade referencial:** `ON DELETE RESTRICT` em `church_id`; `ON DELETE CASCADE` em `song_id` → `worship_song_charts` e `chart_id` → `worship_song_chart_revisions`; `ON DELETE SET NULL` em `updated_by_user_id` e `edited_by_user_id`.

---

## API Contracts & Module Boundaries

### Regras de Fronteira entre Módulos

- `WorshipChordEditorModule` importa `WorshipTeamModule` e `WorshipSchedulingModule` (dependências unidirecionais, **sem ciclos**).
- `WorshipRepertoireModule` **não** importa `WorshipChordEditorModule`. Para exibir os indicadores `hasChordChart: boolean` e `chartOriginalKey: string | null` nas listagens do catálogo e do repertório do culto, `WorshipRepertoireService` apenas projeta um `select: { id: true, originalKey: true }` na relação Prisma `1:1` `chordChart` já existente em `WorshipSong`.

### Endpoints REST (`/api/v1/worship-charts`)

Todas as rotas exigem autenticação via `JwtAuthGuard` global e acesso ativo à equipe de louvor (`WorshipTeamService.resolveActorAccess`).

| Método | Rota                                                                 | Acesso                                              | Status   | Descrição                                                                                                                                                                                                                                                                                                                        |
| ------ | -------------------------------------------------------------------- | --------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/worship-charts/songs/:songId`                               | `canViewWorshipTeam`                                | `200 OK` | Retorna o contexto da música (`song` resumido, `lyrics`, `defaultKey`, `chordChartUrl`) e a cifra principal (`chart` ou `null` caso ainda não exista). `404` se fora da igreja.                                                                                                                                                  |
| `PUT`  | `/api/v1/worship-charts/songs/:songId`                               | `canViewWorshipTeam` (`LEADER`/`MINISTER`/`MEMBER`) | `200 OK` | Cria ou atualiza a cifra (`contentChordPro`, `originalKey?`, `bpm?`, `timeSignature?`, `capo?`, `sourceUrl?`, `expectedVersion?`, `changeSummary?`, `syncLyrics?`, `syncDefaultKey?`). Grava revisão e poda excedentes mantendo as **10 mais recentes** em `$transaction`. Retorna `409 CONFLICT` se `expectedVersion` divergir. |
| `GET`  | `/api/v1/worship-charts/songs/:songId/revisions`                     | `canViewWorshipTeam`                                | `200 OK` | Lista até as 10 revisões mais recentes da cifra (`version DESC`) com autor (`editedByName`) e data.                                                                                                                                                                                                                              |
| `POST` | `/api/v1/worship-charts/songs/:songId/revisions/:revisionId/restore` | `canViewWorshipTeam` (`LEADER`/`MINISTER`/`MEMBER`) | `200 OK` | Restaura o conteúdo e metadados da revisão indicada como uma **nova `version`** (com `expectedVersion` opcional/validado e poda mantendo as 10 mais recentes).                                                                                                                                                                   |
| `GET`  | `/api/v1/worship-charts/services/:serviceId`                         | `canViewWorshipTeam` (`canManage` se `COLLECTING`)  | `200 OK` | Retorna em **1 único round-trip HTTP** os metadados do culto, ministros, itens ordenados por `position` e suas respectivas cifras (`chart` ou `null`), para leitura contínua, Modo Palco e PDF do caderno do culto.                                                                                                              |
| `POST` | `/api/v1/worship-charts/import-url`                                  | `canViewWorshipTeam` (`LEADER`/`MINISTER`/`MEMBER`) | `200 OK` | Busca HTML público com proteção SSRF (apenas `http`/`https`, sem IPs privados/metadata, max 3 redirects, timeout 8s, max 1 MB), extrai cifra (Cifra Club + fallback `<pre>`) e devolve rascunho editável em ChordPro + avisos. Nunca persiste automaticamente.                                                                   |

### Contratos Compartilhados (`packages/shared/src/worship-chord-editor.ts`)

- **Constantes:**
  - `MAX_CHART_REVISIONS = 10`
  - `CHART_BPM_MIN = 30`, `CHART_BPM_MAX = 300`
  - `CHART_CAPO_MIN = 0`, `CHART_CAPO_MAX = 12`
  - `CHART_MAX_CONTENT_LENGTH = 50_000`
- **Schemas Zod:**
  - `UpsertWorshipSongChartSchema` (`contentChordPro`, `originalKey?`, `bpm?`, `timeSignature?`, `capo?`, `sourceUrl?`, `expectedVersion?`, `changeSummary?`, `syncLyrics?`, `syncDefaultKey?`)
  - `RestoreWorshipSongChartRevisionSchema` (`expectedVersion?`)
  - `ImportChordChartUrlSchema` (`url` validada como `http`/`https`)
  - `ChartSongIdParamSchema`, `ChartRevisionParamsSchema`, `ChartServiceIdParamSchema`
- **DTOs:**
  - `WorshipSongChartDto`: `{ id, churchId, songId, contentChordPro, originalKey, bpm, timeSignature, capo, sourceUrl, version, updatedByUserId, updatedByName, createdAt, updatedAt }`
  - `WorshipSongChartDetailResponseDto`: `{ song: { id, title, artist, defaultKey, frequentKeys, chordChartUrl, referenceUrl, lyrics, hasLyrics }, chart: WorshipSongChartDto | null }`
  - `WorshipSongChartRevisionDto`: `{ id, chartId, version, contentChordPro, originalKey, bpm, timeSignature, capo, sourceUrl, editedByUserId, editedByName, changeSummary, createdAt }`
  - `WorshipServiceChartsResponseDto`: `{ serviceId, title, serviceDate, startTime, scheduleStatus, ministers, items: Array<{ itemId, songId, position, title, artist, musicalKey, notes, chart: WorshipSongChartDto | null }> }`
  - `ImportChordChartUrlResponseDto`: `{ sourceUrl, provider: 'cifraclub' | 'generic', title: string | null, artist: string | null, originalKey: string | null, capo: number, contentChordPro: string, warnings: string[] }`
- **Atualização aditiva em `packages/shared/src/worship-repertoire.ts`:**
  - Adiciona `hasChordChart: boolean` e `chartOriginalKey: string | null` em `WorshipSongDto` e `WorshipServiceRepertoireItemDto`.

---

## Frontend UX (`apps/web`)

Todos os textos visíveis em `pt-BR`, mobile-first (`390px+`), seguindo os tokens visuais de `apps/web/src/index.css`:

1. **Atalhos em `WorshipRepertoirePage`:**
   - Nos cards do **Catálogo de Músicas**: botão **"Ver cifra"** (quando `hasChordChart`) ou **"Criar cifra"**, navegando para `/worship/repertoire/songs/:songId/chart`.
   - No cabeçalho do culto em **Repertório dos Cultos**: botão **"Cifras do culto / Modo Palco"**, navegando para `/worship/repertoire/services/:serviceId/charts`.
   - Nos itens do repertório do culto: link direto para a cifra já passando `?key=<musicalKey>` para abrir no tom exato daquele culto.

2. **Página da Cifra da Música (`/worship/repertoire/songs/:songId/chart`):**
   - Cabeçalho com voltar, título/artista, badges de tom original/exibido, BPM, compasso, Capo e botões: **Editar**, **Importar**, **Histórico**, **Baixar PDF** e **Modo Palco**.
   - Se a música ainda não possui cifra, exibe empty state amigável com botões **Criar do zero**, **Importar do Cifra Club / URL** e **Colar cifra**.
   - **Visualizador (`ChartViewer`):** seletor de modo (`Cifra completa`, `Compacto`, `Somente letra`), controles de tom (`-1`/`+1`, seletor direto, `#`/`b`, Capo), colunas (`1`/`2`), tamanho da fonte (`A-`/`A+`) e toggle de tablaturas — salvos em `localStorage`.
   - **Editor (`ChartEditor`):** alternador **Acordes acima da letra ↔ ChordPro**, toolbar de seções/transposição/remover tablaturas, campos de metadados (`originalKey`, `bpm`, `timeSignature`, `capo`, `sourceUrl`), preview ao vivo lado a lado (desktop) ou em abas Editar/Preview (mobile), diálogo de sincronização assistida de `lyrics`/`defaultKey` ao salvar e tratamento visual claro de conflito `409` (outra pessoa salvou antes).
   - **Modal de Importação (`ChartImportModal`):** 3 abas — **Por URL** (pré-preenche `song.chordChartUrl` se existir, com fallback amigável se o site bloquear), **Colar Inteligente** (captura `text/html` e `text/plain`), e **Arquivo** (`.cho`, `.pro`, `.txt`). Sempre carrega como rascunho no editor antes de salvar.
   - **Histórico (`ChartRevisionsSheet`):** lista até 10 revisões com versão, autor, data/hora, preview rápido e botão **Restaurar esta versão**.

3. **Página de Cifras do Culto (`/worship/repertoire/services/:serviceId/charts`):**
   - Cabeçalho com dados do culto, índice clicável de músicas (cada uma já no seu `musicalKey` do culto), botão **Baixar PDF do culto** (caderno completo) e botão **Entrar no Modo Palco**.
   - **Modo Palco (`StageModeView`):** tela cheia, fundo escuro/alto contraste, fonte grande, **auto-scroll** (Play/Pause + slider de velocidade), navegação Anterior/Próxima (botões, swipe horizontal e setas do teclado) e indicador de progresso (`2 / 5`).

---

## Code Style

Segue integralmente as convenções do Comuniva:

- TypeScript estrito (`strict: true`, proibido `any`).
- Validação Zod na fronteira (`ZodValidationPipe` em `@Body`, `@Query`, `@Param`).
- Operações compostas (`upsertChart` com revisão + poda + sync assistida, `restoreRevision`) executadas em `prisma.$transaction`.
- Motor de cifras (`worship-chord-engine.ts`) 100% puro, sem I/O ou dependências de DOM/Node.
- Textos de UI e erros em `pt-BR`; identificadores técnicos, rotas e colunas em inglês.

```typescript
// Exemplo de referência: AST puro e transposição com notação brasileira em @comuniva/shared
export type ChartPreference = {
  accidental: 'sharp' | 'flat';
  semitones: number;
  capo: number;
};

export interface ChordToken {
  chord: string;
  lyrics: string;
}

export type ChartLine =
  | { type: 'section'; label: string }
  | { type: 'comment'; text: string }
  | { type: 'tab'; lines: string[] }
  | { type: 'empty' }
  | { type: 'lyric'; tokens: ChordToken[] };

export function computeEffectiveSemitones(
  originalKey: string | null,
  targetKey: string | null,
  capo: number,
): number {
  const keyShift = originalKey && targetKey ? getSemitoneDistance(originalKey, targetKey) : 0;
  return keyShift - capo;
}
```

---

## Testing Strategy

- **Motor e Schemas (`packages/shared/src/worship-chord-engine.spec.ts` e `worship-chord-editor.spec.ts`, Vitest):**
  - Round-trip `ChordPro ↔ Acordes acima da letra` preservando alinhamento de acordes e seções.
  - Reconhecimento e transposição de **notação brasileira** (`C7M`, `G7+`, `A4`, `Dm7(b5)`, `F#°`, `D/F#`, `Em7(9)`), preferência `#`/`b` e cálculo de Capo.
  - Preservação de blocos `{start_of_tab}...{end_of_tab}`, projeção **Compacto / Mapa de Acordes** e extração limpa de **Somente Letra**.
  - Validação Zod de `bpm` (`30..300`), `capo` (`0..12`), `timeSignature`, `sourceUrl` e `expectedVersion`.
- **Segurança SSRF & Importador URL (`apps/api/src/modules/worship-chord-editor/ssrf-guard.spec.ts` e `url-importer.service.spec.ts`, Jest):**
  - Bloqueio de `file://`, `localhost`, `127.0.0.1`, `10.0.0.1`, `169.254.169.254` (metadata), `::1`, `fc00::1` e redirect malicioso para IP privado.
  - Extração de HTML realista no estilo Cifra Club (`<pre>` com `<b>` para acordes, título, artista, tom e capo) + fallback `<pre>` genérico.
  - Tratamento de timeout, corpo acima de 1 MB e resposta 403/WAF retornando mensagem amigável para uso do Colar Inteligente.
- **Serviço e Controller (`apps/api/src/modules/worship-chord-editor/*.spec.ts`, Jest):**
  - Criação e atualização `1:1` com `version` incremental.
  - Trava otimista retornando `409 CONFLICT` quando `expectedVersion` diverge.
  - Poda automática mantendo exatamente as **10 revisões mais recentes** na mesma transação.
  - Restauração de revisão criando nova `version`.
  - Sincronização assistida de `lyrics` e `defaultKey` (somente quando flags enviadas).
- **Integração / E2E (`apps/api/test/worship-chord-editor.e2e-spec.ts`, Jest + Supertest):**
  - RBAC completo: `LEADER`, `MINISTER` e `MEMBER` ativos criam/editam/restauram cifras; usuário fora do louvor recebe `403`.
  - Culto em `COLLECTING` bloqueado para não-gerentes (`403`) e liberado após `PUBLISHED`.
  - Fluxo de concorrência (`409`), histórico com poda de 10 revisões, restauração e isolamento multi-igreja (`404`).
- **Frontend (`apps/web/src/features/worship-chord-editor/*.spec.tsx`, Vitest + RTL):**
  - Parser de clipboard HTML (`<b>`/`<pre>`) evitando falsos positivos com `"A"` e `"E"` na letra.
  - Editor híbrido alternando modos e atualizando preview ao vivo.
  - Sincronização assistida ao salvar (preenchimento automático quando vazio vs. confirmação quando preenchido).
  - Página de cifras do culto transpondo automaticamente para o `musicalKey` do item e navegação no Modo Palco.
- **Performance & Bundle Budget:**
  - `pnpm --filter @comuniva/web build && pnpm perf:budget` confirmando que o bundle inicial continua `≤ 200.00 kB gzip` (com `jspdf` isolado em chunk assíncrono via `import('jspdf')`).

---

## Boundaries

- **Always:**
  - Incluir `churchId` explícito em todas as consultas e gravações de `worship_song_charts` e `worship_song_chart_revisions`.
  - Habilitar `ENABLE ROW LEVEL SECURITY` nas 2 novas tabelas sem políticas permissivas para `anon`/`authenticated`.
  - Manter todas as novas dependências estritamente sob licença permissiva (**MIT**).
  - Carregar `jspdf` exclusivamente via `import('jspdf')` dinâmico.
  - Validar URLs externas com `ssrf-guard.ts` antes de qualquer requisição outbound no backend.
  - Preservar `chordChartUrl` e nunca sobrescrever `lyrics`/`defaultKey` sem consentimento do usuário.
- **Ask first:**
  - Alterar migrations já aplicadas.
  - Adicionar dependências fora das 3 aprovadas (`chord-symbol`, `cheerio`, `jspdf`).
  - Alterar contratos públicos existentes de `worship-team`, `worship-scheduling` ou `worship-repertoire` além da adição opcional de `hasChordChart` e `chartOriginalKey`.
- **Never:**
  - Adicionar bibliotecas GPL/AGPL (`ChordSheetJS`, `@chordproject/*`).
  - Criar dependência circular entre `worship-repertoire` e `worship-chord-editor`.
  - Fazer persistência automática ao importar por URL sem revisão do usuário no editor.
  - Pular, remover ou enfraquecer testes ou o gate `pnpm perf:budget`.

---

## Success Criteria

- [x] Migration `add_worship_chord_editor_module` cria `worship_song_charts` e `worship_song_chart_revisions` com `CHECK` constraints, índices e `ENABLE ROW LEVEL SECURITY` _(arquivo pronto; executar `prisma:migrate:deploy` no banco de destino)_.
- [x] Motor em `@comuniva/shared` usa exclusivamente `chord-symbol` (MIT), faz round-trip `ChordPro ↔ Cifra Club`, transpõe corretamente acordes brasileiros (`7M`, `7+`, `4`, `m7(b5)`, `°`, baixos), calcula Capo e gera projeções `compact` e `lyrics`.
- [x] Qualquer membro ativo do louvor (`LEADER`, `MINISTER`, `MEMBER`) cria, edita, importa, restaura revisões e exporta PDF; fora do louvor recebe `403`; culto `COLLECTING` restrito a gerentes; isolamento multi-igreja retorna `404`.
- [x] Trava otimista (`version`/`expectedVersion`) impede sobrescrita silenciosa (`409`) e histórico mantém automaticamente as últimas 10 revisões com restauração em 1 clique.
- [x] Importação híbrida funciona por URL (com proteção SSRF testada e fallback amigável), Colar Inteligente (HTML `<b>`/`<pre>` e texto puro) e upload `.cho`/`.pro`/`.txt`.
- [x] 4 modos de visualização (Cifra completa 1/2 col, Compacto, Somente letra e Modo Palco com auto-scroll e navegação) funcionam em mobile (`390px+`) e desktop, com preferências em `localStorage`.
- [x] Exportação PDF (1 música e caderno completo do culto) gera download direto via `import('jspdf')` dinâmico sem quebrar o budget de `200.00 kB gzip` (`pnpm perf:budget`).
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm --filter @comuniva/api test:e2e` passam com código de saída `0`.

---

## Out of Scope (Deferred — V2)

- **Graus / Nashville Numbers (`1 - 5 - 6m - 4` / `I - V - vi - IV`):** postergado para V2 após estabilizar o motor ChordPro e a leitura em palco.
- **Diagramas SVG de acordes (violão/guitarra e teclado):** postergado para V2 (poderá usar `svguitar` + `chords-db`, ambos MIT).
- **Múltiplos arranjos/versões por música:** V1 mantém 1 cifra principal por música para simplicidade operacional.
- **Sincronização de preferências de leitura na nuvem por usuário:** V1 persiste preferências localmente em `localStorage`.
- **Integração com projeção / telão Holyrics:** tratada separadamente no módulo de projeção.

---

## Resolved Decisions

Registradas na sessão de alinhamento (`/grill-me` em 2026-12-26):

1. **Modelo de cifra:** 1 cifra principal por música (`worship_song_charts` 1:1 com `worship_songs`).
2. **Permissões de edição:** qualquer membro ativo do louvor (`LEADER`, `MINISTER` e `MEMBER`) pode criar, editar e restaurar cifras.
3. **Licenciamento:** evitar GPL/AGPL; motor próprio leve em `@comuniva/shared` (formato canônico ChordPro) + `chord-symbol` (MIT).
4. **Experiência de edição:** modo híbrido alternável (`Acordes acima da letra` ↔ `ChordPro`) com toolbar e preview ao vivo.
5. **Importação (Cifra Club e outros):** abordagem híbrida — URL via backend (com proteção SSRF e fallback) + Colar Inteligente (`text/html` e `text/plain`) + upload `.cho`/`.pro`/`.txt`.
6. **Modos de visualização V1:** Cifra completa configurável (1/2 col, fonte, transposição, `#`/`b`, Capo, tabs), Compacto/Mapa de acordes, Somente letra e Modo Palco/Tablet (tela cheia, tema escuro, auto-scroll, navegação). Graus/Nashville e Diagramas SVG ficam para V2.
7. **Exportação PDF:** download direto de `.pdf` em 1 clique com `jspdf` (MIT, lazy-loaded), tanto para 1 música quanto para o caderno completo do culto.
8. **Integração com `WorshipSong`:** manter `chordChartUrl` opcional, adicionar `originalKey`, `bpm`, `timeSignature`, `capo`, `sourceUrl` na cifra e oferecer sincronização assistida de `lyrics`/`defaultKey` (auto se vazio, confirmação se preenchido).
9. **Navegação e preferências:** páginas dedicadas full-screen (`/worship/repertoire/songs/:songId/chart` e `/worship/repertoire/services/:serviceId/charts`) com preferências de leitura em `localStorage`.
10. **Segurança de edição colaborativa:** histórico leve das últimas 10 revisões com restauração em 1 clique + trava otimista (`version`/`expectedVersion`).

---

## Delta Evoluções (Implemented)

- **Personalizações Pessoais de Cifra e Modo Palco (2026-12-26):** ver [SPEC-worship-chord-stage-customizations.md](./SPEC-worship-chord-stage-customizations.md) — tabela `worship_song_chart_customizations` (RLS, isolada por `churchId + songId + userId`), endpoints `PUT`/`DELETE /api/v1/worship-charts/songs/:songId/customization`, ancoragem resiliente invariante a transposição em `@comuniva/shared`, modo **Personalizar** protegido no `ChartViewer`/`StageModeView`, alternador **Minha versão / Original**, aviso de cifra atualizada (`isOutdated`) e opção de inclusão na exportação PDF.
- **Unificação de Cifras, Letras e Referências (2026-12-26):** ver [SPEC-worship-chart-unification.md](./SPEC-worship-chart-unification.md) — remoção definitiva de `chord_chart_url` e `lyrics` em `worship_songs`, letra 100% derivada da cifra (`worship_song_charts`), `referenceUrl` editável no Catálogo e no `ChartEditor` (exibida em todos os pontos), links internos do Comuniva no **Copiar p/ WhatsApp** e botão **Salvar e criar cifra** no cadastro de nova música.
- **Criador, Editor e Visualizador de Tablaturas (2026-12-31):** ver [SPEC-worship-tablatures.md](./SPEC-worship-tablatures.md) — tabela própria `worship_song_tablatures` (RLS, 0–20 tablaturas por música), motor puro em `@comuniva/shared` (5 instrumentos de corda, afinações comuns, transposição preservando *shape* com `±12` automático + `-8ª/+8ª` + toggle `Aplicar Capo`, parser/serializer ASCII estilo Cifra Club), endpoints CRUD/reorder em `/api/v1/worship-charts/songs/:songId/tablatures`, aba dedicada **`Tablaturas`** com editor híbrido (grade visual + colar/ASCII) na página da cifra, Caderno do Culto, Modo Palco e Exportação PDF.
