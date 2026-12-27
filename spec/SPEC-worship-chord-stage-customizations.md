# Spec Delta: Personalizações Pessoais de Cifra e Modo Palco (`worship-chord-editor`)

- **Status:** implemented (2026-12-26)
- **Base Spec:** [SPEC-worship-chord-editor.md](./SPEC-worship-chord-editor.md)
- **Module id:** `worship-chord-editor`
- **Data:** 2026-12-26

---

## Objective

Permitir que cada músico da equipe de louvor personalize sua própria visualização da cifra (**ocultar seções repetidas**, **destacar seções com cores**, **adicionar anotações/lembretes por seção**, **reordenar seções** e **ocultar/destacar linhas específicas**), com essas personalizações salvas **por música** na conta do usuário no banco de dados (sincronizando celular e tablet) **sem alterar a cifra oficial da igreja** para o restante da banda.

---

## Current Behavior

Conforme definido em [SPEC-worship-chord-editor.md](./SPEC-worship-chord-editor.md) (seções 1, 7 e 8):

- Existe **1 cifra canônica** por música (`worship_song_charts`), compartilhada e renderizada de forma idêntica para todos os músicos em `ChartViewer`, `StageModeView` e `pdf-exporter.ts`.
- Apenas preferências globais de leitura (`viewMode`, `columns`, `fontSize`, `accidental`, `showTabs`, `autoScrollSpeed`) são persistidas localmente em `localStorage` por dispositivo.
- Não há como um músico ocultar uma seção repetida, destacar um trecho, anotar um lembrete ou ajustar a ordem de blocos exclusivamente na sua visão pessoal.

---

## New Behavior

### 1. Escopo e Propriedade

- As personalizações são **pessoais do músico**, persistidas no PostgreSQL/Supabase por `(churchId, songId, userId)`.
- São vinculadas à **música** (acompanham automaticamente qualquer culto ou repertório em que a música aparecer) e **estritamente isoladas por usuário** — nenhum músico visualiza ou edita as personalizações de outro.
- Nenhuma personalização altera `worship_song_charts` nem gera revisões na cifra oficial da igreja.

### 2. Ações de Personalização Suportadas

1. **Ocultar/mostrar seções inteiras** (ex.: esconder `[Refrão]` ou `[Verso 2]` repetidos).
2. **Destacar seções com cores semânticas de alto contraste:**
   - Paleta fixa: `amber` (Amarelo), `emerald` (Verde), `sky` (Azul) e `rose` (Vermelho).
   - Estilos adaptados para **modo claro**, **Modo Palco escuro** e **impressão PDF**.
3. **Anotações/lembretes por seção** (texto curto de até **160 caracteres**, ex.: _"Repetir 2x"_, _"Só voz e teclado"_, _"Entrar bateria"_).
4. **Reordenar seções** apenas na visualização pessoal, via botões **Subir / Descer** acessíveis por toque e teclado (sem biblioteca externa de drag-and-drop).
5. **Ocultar/mostrar e destacar linhas específicas** dentro de uma seção (além da seção inteira), usando a mesma paleta de 4 cores.

### 3. Ancoragem Resiliente Independente de Transposição (`@comuniva/shared`)

O motor puro em `packages/shared/src/worship-chord-engine.ts` ganha duas funções determinísticas e puras:

- **`buildSectionedChart(doc)`:** agrupa as linhas de `ParsedChordChart` em seções com chaves estáveis:
  - **`sectionKey`:** `${normalizeAnchorText(label) || '__intro__'}#${occurrence}` (índice 1-based por rótulo normalizado sem acentos, em minúsculas e com espaços colapsados).
  - **`lineKey` (única dentro da seção):**
    - `lyric` com texto: `${normalizeAnchorText(lyricTextWithoutChords).slice(0, 64)}#${occurrence}`
    - `lyric` somente acordes: `__inst__#${occurrence}`
    - `comment`: `__comment__:${normalizeAnchorText(text).slice(0, 48)}#${occurrence}`
    - `tab`: `__tab__#${occurrence}`
  - Totalmente **invariante a transposição e capotraste**: mudar o tom do culto ou corrigir acordes sem alterar a letra preserva automaticamente as marcações do músico.
- **`applyChartCustomization(doc, config)`:** aplica ordenação, visibilidade, cores e anotações sobre o `ParsedChordChart` já transposto:
  - Seções listadas em `sectionOrder` aparecem primeiro na ordem escolhida pelo músico.
  - Novas seções adicionadas posteriormente na cifra oficial da igreja são anexadas ao final na ordem original.
  - Retorna também `orphanedSectionKeys: string[]` e `orphanedLineCount: number` para transparência quando a cifra base for editada e alguma chave deixar de casar.

### 4. Onde Aparece e Alternador de Visualização

- As personalizações são aplicadas no **Modo Palco** (`StageModeView`), na **leitura normal da cifra** (`SongChartPage` e `ServiceChartsPage`) e na **exportação PDF** (`pdf-exporter.ts`).
- Quando houver personalização ativa na música, a barra de leitura exibe o alternador rápido **"Minha versão / Original"** (abrindo por padrão em **"Minha versão"**).
- Na exportação de PDF (tanto de música individual quanto do **caderno do culto**), há a opção **"Incluir minhas personalizações no PDF"** (checkbox/toggle).

### 5. UX de Edição Segura no Palco

- Botão dedicado **"Personalizar"**, **desligado por padrão** em todas as telas para evitar toques acidentais durante o culto.
- Ao ativar **"Personalizar"** no Modo Palco, o **auto-scroll é pausado automaticamente**; ao trocar de música no Modo Palco, o modo Personalizar é encerrado automaticamente.
- **Fora do modo Personalizar:**
  - Seções e linhas ocultas **somem completamente** da tela.
  - Nenhum controle de edição é exibido sobre o corpo da cifra.
- **Dentro do modo Personalizar:**
  - Seções e linhas ocultas reaparecem esmaecidas/recolhidas com botão **"Mostrar"**.
  - Cada seção exibe controles de reordenação (**Subir / Descer**), seletor de cor de destaque, campo de anotação/lembrete e botão **Ocultar/Mostrar**.
  - Cada linha exibe controles compactos de **Destacar** e **Ocultar/Mostrar**.
  - Barra de ações fixa com **"Salvar"**, **"Cancelar"** e **"Restaurar padrão"**.

### 6. Resiliência a Edições da Cifra Oficial da Igreja

- Cada registro pessoal armazena `baseChartVersion` (a `version` de `WorshipSongChart` no momento em que o músico salvou a personalização).
- Quando `baseChartVersion < chart.version`, as marcações que ainda casam continuam sendo aplicadas normalmente e a interface exibe um **aviso discreto** informando que a cifra original foi atualizada desde a última personalização, com 3 ações rápidas:
  1. **Revisar** — abre o modo **Personalizar** para o músico conferir os trechos.
  2. **Manter assim** — confirma que está tudo certo e atualiza `baseChartVersion` para a versão atual via `PUT`.
  3. **Restaurar padrão** — remove a personalização pessoal via `DELETE`.

---

## Data Model & Database Security

### Novo Modelo Prisma (`apps/api/prisma/schema.prisma`)

```prisma
model WorshipSongChartCustomization {
  id               String   @id @default(uuid()) @db.Uuid
  churchId         String   @map("church_id") @db.Uuid
  songId           String   @map("song_id") @db.Uuid
  userId           String   @map("user_id") @db.Uuid
  baseChartVersion Int      @map("base_chart_version")
  config           Json     @db.JsonB
  createdAt        DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt        DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  church Church      @relation(fields: [churchId], references: [id], onDelete: Restrict)
  song   WorshipSong @relation(fields: [songId], references: [id], onDelete: Cascade)
  user   User        @relation("ChartCustomizationUser", fields: [userId], references: [id], onDelete: Cascade)

  @@unique([churchId, songId, userId])
  @@index([churchId, userId])
  @@index([songId])
  @@index([userId])
  @@map("worship_song_chart_customizations")
}
```

Relações inversas adicionadas sem alterar colunas ou dados existentes:

- Em `Church`: `worshipSongChartCustomizations WorshipSongChartCustomization[]`
- Em `WorshipSong`: `chartCustomizations WorshipSongChartCustomization[]`
- Em `User`: `worshipSongChartCustomizations WorshipSongChartCustomization[] @relation("ChartCustomizationUser")`

### Migration SQL e Segurança (PostgreSQL / Supabase)

- **RLS obrigatório:**
  ```sql
  ALTER TABLE "public"."worship_song_chart_customizations" ENABLE ROW LEVEL SECURITY;
  ```
  sem políticas permissivas para `anon` ou `authenticated`.
- **Constraints `CHECK`:**
  - `CHECK ("base_chart_version" >= 1)`
  - `CHECK (jsonb_typeof("config") = 'object')`
- **Integridade referencial:** `ON DELETE RESTRICT` em `church_id`; `ON DELETE CASCADE` em `song_id` e `user_id`.

---

## API Contracts & Shared Schemas

### Schemas Zod (`packages/shared/src/worship-chord-editor.ts`)

- `ChartHighlightColorSchema = z.enum(['amber', 'emerald', 'sky', 'rose'])`
- `ChartLineCustomizationSchema`: `{ hidden?: boolean; highlight?: ChartHighlightColor | null }`
- `ChartSectionCustomizationSchema`: `{ hidden?: boolean; highlight?: ChartHighlightColor | null; note?: string | null (max 160); lines?: Record<string, ChartLineCustomization> (máx. 100 entradas) }`
- `ChartCustomizationConfigSchema`: `{ sectionOrder: string[] (máx. 100); sections: Record<string, ChartSectionCustomization> (máx. 100 entradas) }`
- `UpsertWorshipSongChartCustomizationSchema`: `{ config: ChartCustomizationConfigSchema }`
- `WorshipSongChartCustomizationDtoSchema`: `{ id, churchId, songId, userId, baseChartVersion, config, isOutdated: boolean, createdAt, updatedAt }`

### Alterações Aditivas Retrocompatíveis nas Respostas Existentes

- `WorshipSongChartDetailResponseSchema`: adiciona `customization: WorshipSongChartCustomizationDtoSchema.nullable().default(null)`.
- `WorshipServiceChartItemDtoSchema`: adiciona `customization: WorshipSongChartCustomizationDtoSchema.nullable().default(null)`, carregada em **lote em 1 única query** dentro do mesmo round-trip HTTP de `GET /api/v1/worship-charts/services/:serviceId`.

### Novos Endpoints REST (`/api/v1/worship-charts`)

| Método   | Rota                                                 | Acesso               | Status           | Descrição                                                                                                                                                                                  |
| -------- | ---------------------------------------------------- | -------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PUT`    | `/api/v1/worship-charts/songs/:songId/customization` | `canViewWorshipTeam` | `200 OK`         | Cria ou atualiza a personalização do usuário autenticado (`actor.userId`) para a música. Grava `baseChartVersion = chart.version`. Retorna `404` se música ou cifra não existir na igreja. |
| `DELETE` | `/api/v1/worship-charts/songs/:songId/customization` | `canViewWorshipTeam` | `204 No Content` | Remove a personalização pessoal de `actor.userId` para a música (idempotente — restaurar padrão).                                                                                          |

---

## Testing Strategy (Delta)

- **`@comuniva/shared` (Vitest):**
  - Ancoragem determinística (`sectionKey` e `lineKey`), incluindo seções/linhas repetidas e blocos sem rótulo (`__intro__`).
  - Invariância de `sectionKey`/`lineKey` sob transposição e cálculo de capotraste.
  - Aplicação de ocultamento de seções e linhas, cores, anotações, reordenação e anexação de novas seções no final.
  - Detecção correta de `orphanedSectionKeys` e `orphanedLineCount`.
  - Validação Zod de limites do payload (máximo de 100 seções, 100 linhas por seção e 160 caracteres por anotação).
- **`@comuniva/api` (Jest unit + E2E Supertest):**
  - `PUT` e `DELETE` da personalização (criação, atualização, idempotência do `DELETE`).
  - Isolamento estrito entre usuários da mesma igreja (músico A nunca visualiza nem altera a personalização do músico B).
  - Isolamento multi-igreja (`404`) e bloqueio fora da equipe de louvor (`403`).
  - Cálculo de `isOutdated: true` quando `chart.version` é incrementada após o salvamento pessoal e retorno a `false` após `"Manter assim"` (`PUT`).
  - Retorno em lote de `customization` em `GET /api/v1/worship-charts/services/:serviceId`.
- **`@comuniva/web` (Vitest + RTL):**
  - Modo **Personalizar** desligado por padrão.
  - Seções e linhas ocultas completamente invisíveis fora do modo Personalizar e exibidas esmaecidas com botão **"Mostrar"** dentro dele.
  - Alternador **"Minha versão / Original"** alternando corretamente a exibição.
  - Aviso discreto quando `isOutdated === true` com ações **Revisar**, **Manter assim** e **Restaurar padrão**.
  - Integração no `StageModeView` (pausa auto-scroll ao entrar em Personalizar; sai ao trocar de música) e opção de incluir personalizações no `pdf-exporter.ts`.
- **Performance & Bundle Budget:**
  - `pnpm --filter @comuniva/web build && pnpm perf:budget` garantindo `≤ 200.00 kB gzip` (0 novas dependências NPM).

---

## Boundaries (Deltas)

- **Always:**
  - Extrair `userId` exclusivamente de `actor.userId` no backend (nunca aceitar `userId` no payload).
  - Incluir `churchId` explícito em todas as consultas e gravações da nova tabela.
  - Habilitar `ENABLE ROW LEVEL SECURITY` em `worship_song_chart_customizations` sem políticas permissivas para `anon`/`authenticated`.
  - Manter **0 novas dependências NPM**.
  - Garantir que nenhuma ação de personalização pessoal modifique `worship_song_charts`.
- **Ask first:**
  - Qualquer alteração estrutural na tabela `worship_song_charts` existente.
  - Adição de novas dependências NPM.
- **Never:**
  - Expor ou permitir edição das personalizações de outro usuário.
  - Exibir botões de ocultamento/reordenação/exclusão ativos fora do modo **Personalizar**.
  - Quebrar o orçamento de `200.00 kB gzip` (`pnpm perf:budget`).

---

## Success Criteria

- [x] Migration cria `worship_song_chart_customizations` com `UNIQUE(church_id, song_id, user_id)`, índices, `CHECK` constraints e `ENABLE ROW LEVEL SECURITY` _(arquivo pronto; executar `prisma:migrate:deploy` no banco de destino)_.
- [x] Músico consegue ocultar/mostrar seções e linhas, destacar com 4 cores (`amber`, `emerald`, `sky`, `rose`), anotar por seção (até 160 chars) e reordenar seções via botões Subir/Descer.
- [x] Personalizações acompanham a música entre cultos e dispositivos (celular/tablet) e permanecem estritamente privadas por usuário — a cifra oficial da igreja (`worship_song_charts`) não sofre nenhuma alteração.
- [x] Marcações sobrevivem a transposição, capotraste e pequenas edições na cifra da igreja; quando `baseChartVersion < chart.version`, aviso discreto oferece **Revisar**, **Manter assim** e **Restaurar padrão**.
- [x] Botão **Personalizar** vem desligado por padrão; fora dele, trechos ocultos somem completamente e não há risco de toque acidental durante o culto.
- [x] Alternador **"Minha versão / Original"** funciona na leitura normal e no Modo Palco, e o PDF (individual e caderno do culto) permite escolher incluir ou não as personalizações.
- [x] Todos os testes existentes e novos (`shared`, `api` unit + E2E, `web`), `pnpm build`, `pnpm lint`, `pnpm typecheck` e `pnpm perf:budget` passam com código de saída `0`.

---

## Out of Scope (Deferred)

- **Desenho livre / rabisco à mão com caneta ou dedo** (canvas/SVG overlay no tablet).
- **Capotraste pessoal por música** salvo na nuvem.
- **Velocidade de auto-scroll personalizada por música** salva na nuvem.
- **Compartilhamento ou templates de personalização** entre membros da banda.
- **Override de personalização por culto específico** (`serviceId`).

---

## Resolved Decisions

Registradas na sessão `/grill-me` (2026-12-26):

1. **Propriedade:** personalizações pessoais do músico, salvas na conta no banco de dados (sincronizando celular e tablet) sem alterar a cifra oficial para o resto da banda.
2. **Escopo:** salvas **por música** (acompanham a música automaticamente em qualquer culto).
3. **Tipos de personalização:** ocultar seções, destacar seções com cores, anotações/lembretes por seção, reordenar seções e destacar/ocultar linhas específicas (sem desenho livre).
4. **Onde aparecem:** Modo Palco, leitura normal (com alternador **"Minha versão / Original"**) e exportação PDF (com opção de incluir ou não).
5. **Edição no palco:** botão dedicado **"Personalizar"** (desligado por padrão para evitar toques acidentais); fora dele, trechos ocultos somem completamente da tela e só reaparecem esmaecidos ao ativar **"Personalizar"**.
6. **Edição posterior da cifra da igreja:** manter automaticamente o que ainda bater com a nova cifra e mostrar um aviso discreto quando `baseChartVersion < chart.version`, com opções de revisar, manter assim ou restaurar padrão.
7. **Foco do escopo:** apenas marcações estruturais/visuais (sem capo ou velocidade de auto-scroll por música nesta etapa).
