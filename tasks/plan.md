# Implementation Plan: Worship Repertoire, Song Catalog & Minister Key Memory (`worship-repertoire`) — V1

Source spec: [spec/SPEC-worship-repertoire.md](../spec/SPEC-worship-repertoire.md) (approved 2026-12-17)  
Capability Map: [spec/capability-map.md](../spec/capability-map.md)

## Overview

Implementar o módulo **`worship-repertoire`** sobre `identity`, `people`, `worship-team` e `worship-scheduling`, entregando a última fatia da V1 do Ministério de Louvor: catálogo de canções da igreja (com título, artista, **primeira frase `openingLine`**, tom padrão, tons frequentes, links externos de cifra/referência, letra completa, observações, tags temáticas com 6 presets idempotentes e exclusão lógica), repertório por culto montado ao longo do mês pelo ministro escalado do culto ou pelo líder (respeitando visibilidade `COLLECTING` vs `PUBLISHED`), memória automática do tom preferido por `(songId, ministerTeamMemberId)` com pré-sugestão determinística, alerta não-bloqueante de repetição recente na janela fixa de **30 dias**, cópia em 1 clique formatada para WhatsApp (sem letra completa), RLS obrigatório nas 5 novas tabelas PostgreSQL/Supabase e interface web mobile-first em `pt-BR` (`/worship/repertoire`).

## Architecture Decisions

- **Unidirectional boundary (`identity → people → worship-team → worship-scheduling → worship-repertoire`):** `WorshipRepertoireModule` importa `WorshipTeamModule` e `WorshipSchedulingModule`, consumindo exclusivamente `WorshipTeamService.resolveActorAccess` e `WorshipSchedulingService` (`findServiceForRepertoire`, `listServicesForRepertoire`, `isMemberAssignedAsMinister`).
- **Hybrid worship authorization & catalog split (`LEADER` vs `MINISTER` vs `MEMBER`):** Controlador omite `@Roles(...)` para não barrar `WorshipTeamRole.LEADER` ou `MINISTER` com `ChurchRole.MEMBER` global. Líderes (`canManageWorshipTeam`) possuem gestão total do catálogo, tags e qualquer culto; ministros ativos (`WorshipTeamRole.MINISTER`) criam e editam canções ativas e criam novas tags, mas não arquivam/reativam músicas nem renomeiam/excluem/carregam presets de tags (`403`), e editam o repertório apenas dos cultos publicados onde estão escalados como `MINISTER`; membros ativos apenas consultam.
- **Visibility aligned with `WorshipScheduleStatus` (`COLLECTING` vs `PUBLISHED`):** Cultos cuja escala ainda está `COLLECTING` ficam ocultos para não-gerentes na listagem e retornam `403` na consulta direta, assim como são excluídos do cálculo de repetição recente para não vazar rascunhos de escala. Quando `PUBLISHED`, toda a equipe do louvor acompanha o repertório em tempo real.
- **Automatic minister key memory & deterministic suggestion:** Ao adicionar ou atualizar item de repertório com `musicalKey` e `ministerTeamMemberId` definidos (auto-preenchido quando há 1 ministro escalado), executa `upsert` em `worship_song_minister_keys` dentro da mesma `prisma.$transaction`. A pré-sugestão pura `suggestKeyForSongAndMinister` segue `MINISTER_MEMORY → SONG_DEFAULT → FREQUENT_KEY → NONE` sobre os 34 tons válidos em `MUSICAL_KEYS`.
- **Non-blocking 30-day repetition alert (`evaluateRecentSongRepetitions`):** Helper puro em TypeScript comparando datas `YYYY-MM-DD` via `Date.UTC` (sem drift de fuso/horário de verão) na janela `|daysDiff| <= 30` dias (excluindo o próprio culto), classificando `PAST`, `SAME_DAY` e `UPCOMING`.
- **WhatsApp formatter in `@comuniva/shared` & zero extra calls on `HomePage`:** `formatRepertoireForWhatsApp` é puro e testado em `@comuniva/shared` (nunca cola a letra inteira). Links e cards para `/worship/repertoire` em `AppShell` e `HomePage` são estáticos para não alterar chamadas na montagem de `/`.
- **Postgres invariants & mandatory RLS:** Todas as 5 novas tabelas têm `church_id`, índices nas FKs/padrões de busca, `CHECK` constraints de tom (`^[A-G](#|b)?m?$`), URL `http(s)` e `position >= 1`, e `ENABLE ROW LEVEL SECURITY` sem políticas permissivas para `anon` ou `authenticated`.

## Dependency Graph

```text
Task 1 (@comuniva/shared: musical keys, schemas Zod, suggestKey, formatRepertoireForWhatsApp & tests)
 ├──► Task 2 (Prisma 5 tables + CHECKs + RLS migration on Supabase) ──► [Checkpoint 1]
 │     └──► Task 3 (Pure helpers: 30-day repetition evaluator + tag presets & tests)
 │           └──► Task 4 (WorshipRepertoireService: tags, songs, service repertoire, key memory & coverage ≥ 80%)
 │                 └──► Task 5 (WorshipRepertoireController, Module, AppModule wiring & unit tests)
 │                       └──► Task 6 (Supertest E2E: RBAC, COLLECTING/PUBLISHED, key memory, 30d alert, multi-church) ──► [Checkpoint 2]
 │
 └──► Task 7 (Web API client, hooks, pt-BR helpers + AppShell/HomePage navigation) [paralelo após Task 1]
       └──► Task 8 (Web sheets: song-editor, song-lyrics, tags-manager, repertoire-item)
             └──► Task 9 (WorshipRepertoirePage + App.tsx route)
                   └──► Task 10 (Web RTL tests worship-repertoire-page.spec.tsx + full monorepo verification) ──► [Checkpoint 3]
```

## Task List

### Phase 1: Shared Contracts & Database Foundation
- [x] Task 1: Add `@comuniva/shared` contracts, musical key catalog, `suggestKeyForSongAndMinister`, `formatRepertoireForWhatsApp`, and Vitest tests
- [x] Task 2: Add Prisma `worship-repertoire` models, `CHECK` constraints, and RLS SQL migration (deploy to Supabase)

### Checkpoint: Foundation (After Tasks 1–2)
- [x] `@comuniva/shared` tests & build pass; Prisma client generated; `add_worship_repertoire_module` RLS migration applied on Supabase; `pnpm lint && pnpm typecheck` pass.

### Phase 2: Pure Domain Logic & Backend API (`apps/api`)
- [x] Task 3: Implement pure 30-day repetition helpers (`worship-repertoire.helpers.ts`), 6 default tag presets (`worship-repertoire.presets.ts`), and Jest unit tests
- [x] Task 4: Implement `WorshipRepertoireService` (tags, songs with `openingLine`, service repertoire, automatic minister key memory, `COLLECTING`/`PUBLISHED` visibility, RBAC) and Jest unit tests (≥ 80% coverage)
- [x] Task 5: Implement `WorshipRepertoireController` (15 REST routes), `WorshipRepertoireModule`, `AppModule` wiring, and controller unit tests
- [x] Task 6: Write Supertest E2E test suite (`apps/api/test/worship-repertoire.e2e-spec.ts`)

### Checkpoint: Backend API (After Tasks 3–6)
- [x] Unit tests (≥ 80% coverage on `worship-repertoire`), Supertest E2E, `build`, `lint`, and `typecheck` pass across `apps/api`.

### Phase 3: Mobile-First Web UI (`apps/web`) & Full Verification
- [x] Task 7: Add `worship-repertoire` API client, TanStack Query hooks, `pt-BR` helpers, and `AppShell`/`HomePage` entry points
- [x] Task 8: Implement modal sheets (`song-editor-sheet`, `song-lyrics-sheet`, `tags-manager-sheet`, `repertoire-item-sheet`)
- [x] Task 9: Implement `WorshipRepertoirePage` (`/worship/repertoire`) and register route in `App.tsx`
- [x] Task 10: Write RTL test suite (`worship-repertoire-page.spec.tsx`) and run full monorepo verification

### Checkpoint: Complete (After Tasks 7–10)
- [x] All Success Criteria in `spec/SPEC-worship-repertoire.md` verified (`pnpm build`, `pnpm lint`, `pnpm typecheck`, `prettier --check` on touched files, `pnpm test`, `pnpm --filter @comuniva/api test:cov`, `pnpm --filter @comuniva/api test:e2e`).

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Vazamento de cultos em `COLLECTING` via lista de cultos ou ocorrências de repetição recente | High | Filtrar `scheduleStatus === COLLECTING` tanto em `listServices` / `getServiceRepertoireDetail` quanto na query de histórico de repetição quando `!canManage`, validando em unit e E2E. |
| Ministro (`WorshipTeamRole.MINISTER`) conseguir arquivar música ou excluir/renomear tag | High | Checar explicitamente `input.isActive !== undefined` e edição de música inativa para bloquear com `403` se `!canManage`, além de exigir `canManage` em `seed-defaults`, `PATCH /tags/:id` e `DELETE /tags/:id`. |
| Desincronização de `position` ou conflito único ao reordenar/remover itens do repertório | Med | Executar `reorderRepertoireItems` (validando permutação exata dos IDs) e `removeRepertoireItem` (renumerando `1..N`) dentro de `prisma.$transaction`. |
| Links malformados ou inseguros (`javascript:`/`data:`) em `chordChartUrl`/`referenceUrl` | High | Validar `^https?://` via Zod em `@comuniva/shared`, `CHECK` no PostgreSQL e renderizar links apenas com `target="_blank" rel="noopener noreferrer"`. |
| Regressão de `auth-flow.spec.tsx` por chamadas extras na montagem de `HomePage` | Med | Manter card estático em `HomePage` e link estático em `AppShell` sem novas queries na montagem de `/`. |

## Open Questions

None — todas as decisões de produto e arquitetura foram aprovadas em [spec/SPEC-worship-repertoire.md](../spec/SPEC-worship-repertoire.md).
