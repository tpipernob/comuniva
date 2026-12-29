# Todo: Atalhos de Chegada, QR Codes e Faixa Rápida do Check-in (`kids-checkin-shortcuts`)

Plano técnico: [tasks/plan.md](./plan.md) · Spec aprovada: [spec/SPEC-kids-checkin-shortcuts.md](../spec/SPEC-kids-checkin-shortcuts.md)

---

## Phase 1: Fundação Compartilhada & Login

### Task 1: Helpers puros de atalho de check-in (`@comuniva/shared`)

- [x] Implementar `resolveKidsCheckinShortcutRoom`, `buildKidsCheckinShortcutPath`, `formatKidsCheckinShortcutWhatsAppMessage` em `packages/shared/src/kids-checkin.ts`
- [x] Adicionar testes Vitest em `packages/shared/src/kids-checkin.spec.ts`
- [x] Verificar: `pnpm --filter @comuniva/shared test && pnpm --filter @comuniva/shared build && pnpm --filter @comuniva/shared typecheck`

### Task 2: Preservação de destino no fluxo de login (`apps/web/src/features/auth`)

- [x] Adicionar helpers `savePostAuthRedirect`, `peekPostAuthRedirect`, `consumePostAuthRedirect`, `clearPostAuthRedirect` em `auth-helpers.ts`
- [x] Atualizar `protected-route.tsx`, `login-page.tsx` (aviso contextual de check-in + consumo de destino), `auth-callback-page.tsx` (redirect preservado) e `auth-context.tsx` (limpar no `signOut`)
- [x] Cobrir todos os cenários em `auth-flow.spec.tsx` e `login-page.spec.tsx`
- [x] Verificar: `pnpm --filter @comuniva/web test -- auth`

---

## Phase 2: Fluxo de Chegada (`/checkin` → `/kids`)

### Task 3: Rota inteligente `KidsCheckinShortcutPage` (`/checkin` e `/checkin/:roomRef`)

- [x] Criar `apps/web/src/features/kids/kids-checkin-shortcut-page.tsx` e registrar `/checkin` e `/checkin/:roomRef` em `apps/web/src/App.tsx`
- [x] Cobrir perfis (`canOperateKids`, `MEDIA`, pai/mãe, sem vínculo), sala por `slug`/`id`, sala inexistente e pré-seleção pela escala do dia em `kids-checkin-shortcut-page.spec.tsx`
- [x] Verificar: `pnpm --filter @comuniva/web test -- kids-checkin-shortcut-page`

### Task 4: Continuidade de chegada em `KidsPage`

- [x] Ler intenção de chegada (`location.state` / `?room=&action=checkin`), aplicar filtro de sala, exibir aviso se sala não encontrada, abrir `QuickCheckinSheet` (`batch` vs `registered`) 1x e limpar URL/state
- [x] Quando não houver culto aberto, exibir card de chegada em destaque com CTA para abrir culto de hoje (com confirmação) ou avulso e abrir o check-in automaticamente após abertura
- [x] Cobrir em `kids-page.spec.tsx`
- [x] Verificar: `pnpm --filter @comuniva/web test -- kids-page`

---

## Phase 3: Home, PWA & QR Codes / Placas

### Task 5: Faixa de 1 toque na Home (`HomeKidsArrivalBanner`) e Atalho PWA

- [x] Criar `apps/web/src/features/home/home-kids-arrival-banner.tsx` e integrar em `home-page.tsx` (visível em _Minha agenda_ e _Visão liderança_, inclusive para quem tem Louvor, zero queries para não-operadores)
- [x] Adicionar `shortcuts` em `apps/web/public/site.webmanifest`
- [x] Cobrir em `home-page.spec.tsx`
- [x] Verificar: `pnpm --filter @comuniva/web test -- home-page`

### Task 6: Motor QR puro em TypeScript e Exportador de Placas PNG/Impressão

- [x] Criar `apps/web/src/features/kids/qr-code-matrix.ts` (ISO/IEC 18004 Byte Mode, ECC M, versões 1–10) + `qr-code-matrix.spec.ts`
- [x] Criar `apps/web/src/features/kids/checkin-plaque-exporter.ts` (Canvas 2D placa A5 + impressão de todas as placas) + `checkin-plaque-exporter.spec.ts`
- [x] Verificar: `pnpm --filter @comuniva/web test -- qr-code-matrix checkin-plaque-exporter`

### Task 7: Modal lazy-loaded "QR Codes e Links" em `/kids` e `/kids/team`

- [x] Criar `apps/web/src/features/kids/kids-checkin-shortcuts-modal.tsx` + `kids-checkin-shortcuts-modal.spec.tsx`
- [x] Integrar botão **"QR Codes e Links"** em `kids-page.tsx` (`canOperateKids`) e na aba **Salas** de `kids-team-page.tsx` (`canManageKids`)
- [x] Atualizar `kids-page.spec.tsx` e `kids-team-page.spec.tsx`
- [x] Verificar: `pnpm --filter @comuniva/web test -- kids-checkin-shortcuts-modal kids-team-page kids-page`

---

## Checkpoint Final

### Task 8: Verificação completa e fechamento

- [x] Executar `pnpm build && pnpm lint && pnpm typecheck && pnpm format:check && pnpm test && pnpm perf:budget`
- [x] Marcar critérios de sucesso em `spec/SPEC-kids-checkin-shortcuts.md` (`Status: implemented`) e `BL-017` → `Concluído` em `docs/backlog.md`
