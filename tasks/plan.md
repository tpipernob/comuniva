# Implementation Plan: Personalizações Pessoais de Cifra e Modo Palco (`worship-chord-editor`)

Source spec: [spec/SPEC-worship-chord-stage-customizations.md](../spec/SPEC-worship-chord-stage-customizations.md) (aprovada em 2026-12-26)  
Base spec: [spec/SPEC-worship-chord-editor.md](../spec/SPEC-worship-chord-editor.md)  
Task checklist: [tasks/todo.md](./todo.md)

## Overview

Implementar na branch `feat/worship-chord-stage-customizations` as **personalizações pessoais de cifra e Modo Palco** para o módulo `worship-chord-editor`: cada músico pode ocultar/mostrar seções e linhas específicas, destacar com 4 cores de alto contraste (`amber`, `emerald`, `sky`, `rose`), adicionar anotações/lembretes por seção (até 160 caracteres) e reordenar seções via botões Subir/Descer. As personalizações são persistidas por `(churchId, songId, userId)` no PostgreSQL/Supabase com RLS — acompanhando a música entre cultos e dispositivos sem alterar a cifra oficial da igreja (`worship_song_charts`) — e incluem alternador **"Minha versão / Original"**, aviso discreto de cifra atualizada (`isOutdated`) e opção de inclusão na exportação PDF, com **0 novas dependências NPM**.

## Architecture Decisions

1. **Ancoragem estrutural invariante a transposição (`@comuniva/shared`):** `buildSectionedChart(doc)` e `applyChartCustomization(doc, config)` usam `sectionKey` (`${normalizeAnchorText(label) || '__intro__'}#${occurrence}`) e `lineKey` baseado no texto da letra sem acordes (ou `__inst__`, `__comment__`, `__tab__` + ocorrência). Mudanças de tom ou capotraste preservam as marcações; novas seções adicionadas depois na cifra da igreja são anexadas ao final; órfãos são contabilizados em `orphanedSectionKeys` e `orphanedLineCount`.
2. **Persistência pessoal isolada e segura (`worship_song_chart_customizations`):** 1 registro por `(churchId, songId, userId)` com `baseChartVersion` (comparado contra `chart.version` para derivar `isOutdated`), `config JsonB` validado por Zod com limites (`max 100` seções, `max 100` linhas/seção, `max 160` chars/anotação), `CHECK` constraints e `ENABLE ROW LEVEL SECURITY` sem políticas permissivas para `anon`/`authenticated`. `userId` é sempre derivado de `actor.userId`.
3. **Integração retrocompatível sem round-trips extras:** `GET /songs/:songId` retorna `customization` do usuário autenticado; `GET /services/:serviceId` carrega as personalizações de todas as músicas do culto em **1 única query** `findMany` e anexa por item. `PUT` faz upsert gravando `baseChartVersion = chart.version`; `DELETE` é idempotente (`204 No Content`).
4. **UX segura no palco com 0 novas dependências:** botão **Personalizar** desligado por padrão (pausa auto-scroll ao ativar; encerra ao trocar de música no Modo Palco). Reordenação via botões Subir/Descer acessíveis por toque e teclado (sem lib de drag-and-drop). Paleta de 4 cores (`amber`, `emerald`, `sky`, `rose`) com contraste adaptado para modo claro, Modo Palco escuro e impressão PDF.
5. **Orçamento de performance (`PERF.md`):** 0 novas dependências NPM; todo código permanece em rotas `React.lazy` e `@comuniva/shared` multi-entry, mantendo bundle inicial `≤ 200.00 kB gzip`.

## Task List

### Phase 1: Fundação Compartilhada & Banco de Dados

- [x] **Task 1:** Motor de ancoragem/aplicação e schemas Zod de personalização (`@comuniva/shared`)
- [x] **Task 2:** Modelo Prisma `WorshipSongChartCustomization` e migration SQL com RLS e `CHECK` constraints (`apps/api/prisma`)

### Checkpoint 1: Fundação

- [x] `pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared typecheck && pnpm --filter @comuniva/shared lint` passam
- [x] `pnpm --filter @comuniva/api prisma:generate` conclui sem erros e migration SQL revisada (RLS + `CHECK` constraints)

### Phase 2: Backend API (`apps/api`)

- [x] **Task 3:** Endpoints `PUT`/`DELETE /songs/:songId/customization` e projeção aditiva em `GET /songs/:songId` e `GET /services/:serviceId` + testes unitários
- [x] **Task 4:** Testes E2E de isolamento por usuário, multi-igreja, `isOutdated` e carregamento em lote no culto (`worship-chord-editor.e2e-spec.ts`)

### Checkpoint 2: Backend

- [x] `pnpm --filter @comuniva/api test && pnpm --filter @comuniva/api test:e2e && pnpm --filter @comuniva/api typecheck && pnpm --filter @comuniva/api lint` passam

### Phase 3: Frontend — Visualização, Modo Palco & PDF (`apps/web`)

- [x] **Task 5:** Cliente API, hooks TanStack Query, estilos de destaque e modo **Personalizar** no `ChartViewer`
- [x] **Task 6:** Integração em `SongChartPage`, `ServiceChartsPage`, `StageModeView` (alternador **Minha versão / Original**, aviso `isOutdated`, pausa de auto-scroll) e testes RTL
- [x] **Task 7:** Exportação PDF personalizada (`pdf-exporter.ts` + toggle "Incluir minhas personalizações no PDF" + testes unitários)

### Checkpoint 3: Frontend & Performance

- [x] `pnpm --filter @comuniva/web test && pnpm --filter @comuniva/web typecheck && pnpm --filter @comuniva/web lint` passam
- [x] `pnpm --filter @comuniva/web build && pnpm perf:budget` confirmam bundle inicial `≤ 200.00 kB gzip`

### Phase 4: Verificação Final Integrada & Fechamento

- [x] **Task 8:** Verificação completa do monorepo e atualização das specs (`SPEC-worship-chord-stage-customizations.md` e fold em `SPEC-worship-chord-editor.md`)

### Checkpoint 4: Pronto para entrega

- [x] Todos os critérios de sucesso de `SPEC-worship-chord-stage-customizations.md` atendidos
- [ ] Pronto para revisão humana e merge/PR na branch `feat/worship-chord-stage-customizations`

## Risks and Mitigations

| Risk                                                                           | Impact | Mitigation                                                                                                                                                |
| ------------------------------------------------------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colisão ou deriva de `sectionKey`/`lineKey` quando a cifra da igreja é editada | Med    | Normalização sem acento/caixa, chaves independentes de acordes/tom, anexação de novas seções e aviso `isOutdated` (Revisar/Manter assim/Restaurar padrão) |
| Vazamento de personalizações entre usuários da mesma igreja                    | High   | `userId` sempre extraído de `actor.userId`, índice único `(churchId, songId, userId)` e testes E2E dedicados (músico A vs músico B)                       |
| Toques acidentais no Modo Palco durante o culto                                | Med    | Botão **Personalizar** desligado por padrão, auto-scroll pausado ao ativar e zero controles interativos sobre o corpo fora do modo                        |
| Contraste ruim das 4 cores no tema escuro, claro ou PDF                        | Med    | Paleta dedicada por contexto (translúcida + borda lateral forte no palco escuro; suave + borda nítida no claro e no PDF)                                  |
| Regressão no orçamento de bundle (`200.00 kB gzip`)                            | High   | 0 novas dependências NPM, rotas lazy, validação com `pnpm perf:budget`                                                                                    |

## Open Questions

- Nenhuma — todas as decisões foram fechadas na Delta Spec aprovada ([SPEC-worship-chord-stage-customizations.md](../spec/SPEC-worship-chord-stage-customizations.md)).
