# Spec Delta: Kids Check-in Arrival Shortcuts, QR Codes & Home Quick-Launch (`kids-checkin-shortcuts`)

- **Module id:** `kids-checkin-shortcuts` _(Delta Spec sobre `kids-checkin` — [SPEC-kids-checkin.md](./SPEC-kids-checkin.md))_
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `kids-checkin` ([SPEC-kids-checkin.md](./SPEC-kids-checkin.md)), `kids-auto-sessions` ([SPEC-kids-auto-sessions.md](./SPEC-kids-auto-sessions.md)), `kids-batch-checkin` ([SPEC-kids-batch-checkin.md](./SPEC-kids-batch-checkin.md)), `kids-scheduling` ([SPEC-kids-scheduling.md](./SPEC-kids-scheduling.md))
- **Status:** implemented (2026-12-29)
- **Backlog:** `BL-017` em [docs/backlog.md](../docs/backlog.md)

---

## Objective

Facilitar a **"chegada" do voluntário do Ministério Infantil** no culto (usando celular pessoal com login individual), reduzindo o caminho entre abrir o celular ou apontar a câmera na porta/recepção e começar a registrar as crianças de vários toques para **0–1 toque**:

1. **Links curtos dedicados** (`/checkin` e `/checkin/:roomRef`) com resolução inteligente de sala (incluindo pré-seleção automática pela escala do dia em `kids-scheduling`) e abertura imediata do formulário correto (**Novo Check-in** ou **Fazer chamada**).
2. **Preservação confiável de destino no login** através de Google OAuth, Microsoft OAuth, Magic Link e OTP, garantindo que voluntários cuja sessão expirou caiam direto no check-in após autenticar.
3. **Faixa de 1 toque na Tela Inicial (`HomePage`)** durante cultos abertos ou no dia de escala do voluntário (visível em _Minha agenda_ e _Visão liderança_, mesmo para voluntários que também servem no Louvor) + **atalho PWA** em `site.webmanifest`.
4. **Painel "QR Codes e Links"** dentro do Comuniva com placas PNG prontas para impressão (Recepção geral + cada sala ativa), cópia de link, compartilhamento no WhatsApp e impressão em folha única — 100% client-side, lazy-loaded, sem custos extras de infra e sem novas migrations no banco.

---

## Resolved Decisions (from `/grill-me`)

1. **Cenário operacional:** voluntários operam pelo **celular pessoal com login individual** (mantendo RBAC e auditoria); o atrito a resolver é localizar o Comuniva, navegar até o Infantil/sala certa e iniciar o check-in rápido.
2. **Pacote completo de pontos de entrada:** combinar **Link curto + QR Code imprimível** (porta/recepção/WhatsApp), **faixa de 1 toque na Home**, **preservação de destino no login** e **atalho PWA** (`site.webmanifest`).
3. **Escopo dos links e QR Codes:** suportar **1 atalho/QR geral da Recepção (`/checkin`)** e **1 atalho/QR por sala (`/checkin/:roomRef`)**. No geral (`/checkin`), se o voluntário estiver escalado hoje em exatamente 1 sala ativa pela escala do Infantil (`kids-scheduling`), pré-selecionar automaticamente essa sala; caso contrário, manter _Todas as salas_.
4. **Comportamento ao abrir com culto aberto:** filtrar a sala resolvida e **abrir automaticamente o formulário de check-in** — modo **Fazer chamada (`batch`)** para salas `ATTENDANCE` ou **Novo Check-in (`registered`)** para salas `PICKUP_CODE` / Recepção — permitindo fechar em 1 toque para ver a lista da sala, chamar pais ou registrar retirada.
5. **Chegada antecipada (sem culto aberto ainda):** exibir aviso claro _"Nenhum culto aberto ainda"_ com ação em destaque **"Abrir [Culto de hoje] e iniciar check-in"** (mantendo a confirmação segura de `BL-012`) ou **"Abrir culto avulso"** — e, assim que o culto for aberto, abrir automaticamente o formulário de check-in/chamada na sala resolvida.
6. **Redirecionamento inteligente por perfil:** se um não-voluntário escanear o QR ou abrir o link curto:
   - Equipe operacional (`ADMIN`, `LEADER`, `VOLUNTEER`) → fluxo de check-in/chamada.
   - Operador `MEDIA` → redireciona para `/kids/alerts`.
   - Pai/mãe com filhos cadastrados → abre direto em **Meus filhos** (`ParentKidsView`, sala e código de retirada).
   - Membro sem vínculo → exibe card amigável explicativo com atalho para `/profile`.
7. **Gestão e impressão de QR Codes e Links:** modal **"QR Codes e Links"** com placas PNG prontas para impressão na identidade visual do Comuniva (monograma, nome da igreja, Recepção ou sala/faixa etária, QR Code e link curto), além de **Copiar link**, **Enviar no WhatsApp** e **Imprimir todas as placas**.
8. **Faixa na Tela Inicial (Home):** exibida no topo da Home (em _Minha agenda_ e _Visão liderança_, inclusive para quem também é do Louvor) sempre que houver um culto Infantil **aberto agora** ou quando o voluntário estiver **escalado hoje**, já destacando a sala da escala com botão **Iniciar check-in** / **Fazer chamada**.
9. **Permissões do painel "QR Codes e Links":** toda a equipe operacional (`canOperateKids`: `ADMIN`, `LEADER`, `VOLUNTEER`) acessa por atalho em `/kids`, e a liderança (`canManageKids`) também acessa diretamente pela aba **Salas** em `/kids/team`.

---

## Current Behavior

Em [SPEC-identity.md](./SPEC-identity.md), [SPEC-kids-checkin.md](./SPEC-kids-checkin.md), [SPEC-kids-auto-sessions.md](./SPEC-kids-auto-sessions.md), [SPEC-kids-batch-checkin.md](./SPEC-kids-batch-checkin.md) e [SPEC-kids-scheduling.md](./SPEC-kids-scheduling.md):

- `ProtectedRoute` passa `state={{ from }}` para `/login`, mas `signInWithGoogle`, `signInWithMicrosoft` e `sendMagicLinkOrOtp` em `apps/web/src/features/auth/auth-context.tsx` redirecionam para `/auth/callback` sem persistir `from`, e `AuthCallbackPage` sempre executa `<Navigate to="/" replace />` após autenticar.
- `App.tsx` não possui rotas `/checkin` nem `/checkin/:roomRef`.
- `KidsPage` lê apenas `?tab=` da query string; não aceita seleção inicial de sala via URL/state, não possui gatilho de abertura automática do `QuickCheckinSheet` nem continuação automática pós-abertura de sessão.
- `HomePage` exibe o Louvor como card principal para voluntários multi-ministério e não possui faixa de ação imediata no topo para voluntários do Infantil durante o culto ou no dia da escala.
- `apps/web/public/site.webmanifest` não declara `shortcuts`.
- Não existe gerador de QR Code, placas imprimíveis nem painel centralizado de cópia/envio dos links de check-in.

---

## New Behavior

### 1. Preservação de destino através do login (`apps/web/src/features/auth`)

- **Armazenamento seguro de retorno (`auth-helpers.ts`):**
  - Helpers dedicados (`savePostAuthRedirect(path)`, `peekPostAuthRedirect()`, `consumePostAuthRedirect()`, `clearPostAuthRedirect()`) usando `sessionStorage` (chave `comuniva:post-auth-redirect`), sempre validando via `sanitizeRedirectPath` (rejeita URLs externas, `//`, `/login` e `/auth/callback`; ignora `/`).
  - `ProtectedRoute`: quando `status === 'unauthenticated'`, além de passar `state={{ from }}` para `/login`, persiste `from` via `savePostAuthRedirect(from)` se `from !== '/'`.
  - `LoginPage`:
    - Quando `status === 'authenticated'`, consome o destino em ordem de prioridade: `location.state?.from` → `consumePostAuthRedirect()` → `'/'`, sempre sanitizado.
    - Quando o destino pendente iniciar com `/checkin` (ou `/kids`), exibe um banner discreto e acolhedor acima dos botões de login: _"Entre para continuar para o check-in do Ministério Infantil."_
  - `AuthCallbackPage`:
    - Quando `status === 'authenticated'`, navega para `sanitizeRedirectPath(searchParams.get('next') ?? consumePostAuthRedirect())` em vez de `'/'` fixo.
  - `signOut` em `AuthProvider`: chama `clearPostAuthRedirect()` para evitar redirecionamento residual ao trocar de conta no mesmo aparelho.

### 2. Rotas de chegada inteligente (`/checkin` e `/checkin/:roomRef`)

- Novas rotas registradas sob `ProtectedRoute` em `apps/web/src/App.tsx`:
  - `/checkin` → `KidsCheckinShortcutPage` (lazy-loaded)
  - `/checkin/:roomRef` → `KidsCheckinShortcutPage` (lazy-loaded)
- **Resolução determinística em `KidsCheckinShortcutPage`:**
  1. Carrega `useKidsAccessQuery` (ou usa `access` já hidratado de `useAuth()`).
  2. **Roteamento por perfil (antes de disparar queries de operação):**
     - `!canOperateKids && !hasKidsDependents && canViewAlerts` (`MEDIA`) → `<Navigate to="/kids/alerts" replace />`.
     - `!canOperateKids && hasKidsDependents` (pai/mãe) → `<Navigate to="/kids" replace />` (abre `ParentKidsView`).
     - `!canOperateKids && !hasKidsDependents` (membro sem vínculo) → `<Navigate to="/kids" replace />` (card amigável com atalho para `/profile`).
  3. **Para equipe operacional (`canOperateKids`):**
     - Carrega salas (`useKidsRoomsQuery(true)`) e, apenas quando `roomRef` estiver ausente (`/checkin`), carrega `useMyUpcomingKidsScheduleQuery(true)` para detectar a escala do voluntário hoje.
     - **Resolução da sala (helper puro `resolveCheckinShortcutRoom` em `packages/shared/src/kids-checkin.ts`):**
       - Se `roomRef` foi informado: busca em salas **ativas** por `room.id === roomRef` ou `room.slug.toLowerCase() === roomRef.trim().toLowerCase()`.
         - Encontrada → `resolvedRoomId = room.id`, `roomWarning = null`.
         - Não encontrada ou inativa → `resolvedRoomId = null` (_Todas as salas_), `roomWarning = 'A sala do atalho não foi encontrada ou está inativa. Exibindo todas as salas.'`.
       - Se `roomRef` NÃO foi informado (`/checkin`): verifica se a próxima escala do voluntário tem `serviceDate === todayLocalIso` (no `Church.timezone`, padrão `America/Sao_Paulo`) e quantas salas **ativas** constam nela:
         - Exatamente **1** sala ativa → `resolvedRoomId = thatRoom.id`, `autoSelectedFromSchedule = true`.
         - `0` ou `> 1` salas ativas → `resolvedRoomId = null` (_Todas as salas_).
     - Redireciona (`replace`) para `/kids` com `location.state` tipado (`KidsArrivalIntent`, ex.: `{ source: 'checkin-shortcut', roomId: resolvedRoomId, autoOpenCheckin: true, roomWarning, autoSelectedFromSchedule }`) — mantendo também fallback por query string `?room=<id-ou-slug>&action=checkin` para compatibilidade com links internos.

### 3. Continuidade de chegada em `/kids` (`KidsPage`)

- Ao montar/receber a intenção de chegada (`autoOpenCheckin: true`):
  - Aplica `roomFilterId = resolvedRoomId ?? 'all'`.
  - Se houver `roomWarning`, exibe `Alert` (`variant="warning"`) discreto.
  - **Cenário A — Já existe culto aberto (`openSessions.length > 0`):**
    - Assim que `sessionsQuery` e `roomsQuery` concluírem, abre automaticamente o `QuickCheckinSheet` uma única vez (controlado por `ref`/estado consumido para nunca reabrir após fechar ou dar refresh):
      - Se a sala filtrada tiver `checkinMode === KidsRoomCheckinMode.ATTENDANCE` → `{ isOpen: true, initialMode: 'batch', initialRoomId: filteredRoom.id }`.
      - Caso contrário → `{ isOpen: true, initialMode: 'registered', initialRoomId: filteredRoom?.id ?? null }`.
    - Limpa o `location.state` / `?action=checkin` via `navigate(..., { replace: true, state: null })` imediatamente ao consumir a intenção.
    - Fechar o sheet (X / Esc / backdrop) deixa o voluntário diretamente na lista da sala (pronto para chamar pais, trocar sala ou registrar retirada).
  - **Cenário B — Ainda não há culto aberto (`openSessions.length === 0`):**
    - Exibe um **card de chegada em destaque** no topo de **Culto & Salas** (_"Nenhum culto aberto ainda"_ + sala pré-selecionada quando houver):
      - Se `nextScheduledSession?.isToday === true`: botão primário **"Abrir [Título] e iniciar check-in"** (abre o modal de confirmação já existente de `BL-012`) + botão secundário **"Abrir culto avulso"**.
      - Se não houver culto programado para hoje: botão primário **"Abrir culto avulso e iniciar check-in"**.
    - Mantém a flag `openCheckinAfterSessionOpen = true`; assim que `handleOpenScheduledNow` ou `handleOpenSession` concluir com sucesso, abre automaticamente o `QuickCheckinSheet` no modo adequado à sala filtrada e limpa a flag.

### 4. Faixa de 1 toque na Tela Inicial (`HomeKidsArrivalBanner` em `HomePage`)

- Renderizada no topo de `HomePage` (abaixo de `PageHeader` e de `HomeKidsStatusCard`, **acima** das abas `Minha agenda` / `Visão liderança`), exclusivamente quando `canOperateKids === true`.
- **Exibida quando pelo menos uma condição for verdadeira:**
  1. Há culto Infantil aberto agora (`openKidsSession !== null`), **OU**
  2. O voluntário está escalado no Infantil **hoje** (`nextKidsAssignment?.serviceDate === todayLocalIso`).
- **Conteúdo e ações:**
  - Se escalado hoje em exatamente 1 sala ativa:
    - Destaca a sala e a equipe do dia (ex.: _"Sua sala hoje: Juniores · Equipe Azul"_), mais o status do culto (_"Culto aberto · N presente(s)"_ ou _"Culto de hoje ainda não aberto"_).
    - Botão principal: **"Fazer chamada — [Sala]"** (quando sala é `ATTENDANCE`) ou **"Iniciar check-in — [Sala]"** (quando `PICKUP_CODE`), apontando para `/checkin/${room.slug}`.
  - Se há culto aberto agora, mas sem sala única na escala de hoje:
    - Exibe _"Check-in aberto · [Título do culto]"_ e contagem de presentes.
    - Botão principal: **"Iniciar check-in"** apontando para `/checkin`.
  - Botão secundário discreto: **"Ver salas"** apontando para `/kids`.
- **Zero queries extras para não-operadores:** `useKidsRoomsQuery` na Home (se necessário para saber `checkinMode`/`slug` da sala escalada) só é habilitada quando `canOperateKids === true` e a condição do banner estiver ativa (ou reutiliza o `slug`/`checkinMode` já disponível).

### 5. Modal "QR Codes e Links" e Placas Imprimíveis (`KidsCheckinShortcutsModal`)

- **Pontos de entrada:**
  - Botão **"QR Codes e Links"** no cabeçalho de `/kids` (`KidsPage`) visível para `canOperateKids` (`ADMIN`, `LEADER`, `VOLUNTEER`).
  - Botão **"QR Codes e Links"** na aba **Salas** de `/kids/team` (`KidsTeamPage`) visível para `canManageKids`.
- **Carregamento sob demanda (`React.lazy`):** todo o código do modal, do gerador de matriz QR e do exportador de placas PNG em Canvas 2D fica em chunk lazy carregado apenas ao abrir o modal (0 kB de impacto no bundle inicial).
- **Itens listados:**
  1. **Recepção Geral (Todas as salas):**
     - Link exibido/copiado: `${origin}/checkin`
     - Payload codificado no QR Code: `${origin}/checkin`
  2. **Cada sala ativa** (ordenada por `displayOrder`, `minAgeYears`, `name`):
     - Link exibido/copiado: `${origin}/checkin/${room.slug}`
     - Payload codificado no QR Code: `${origin}/checkin/${room.id}` (garante que placas impressas continuem funcionando mesmo que a liderança renomeie a sala depois).
     - Metadados exibidos: nome da sala, faixa etária (`minAgeYears–maxAgeYears anos`) e badge do modo (_Código de retirada_ ou _Chamada_).
- **Ações por item:**
  - **Copiar link** (usa `navigator.clipboard.writeText` com fallback seguro + feedback visual `"Copiado!"`).
  - **Enviar no WhatsApp** (usa `buildWhatsAppShareUrl(null, message)` ou `https://wa.me/?text=...` com mensagem amigável pt-BR contendo igreja, sala/recepção e o link curto).
  - **Baixar placa (PNG)** — renderiza em HTML5 Canvas 2D (alta resolução, proporção A5 retrato, ex. `1240×1754` px) com:
    - Monograma Comuniva (`"C"` + Cruz em `#16324f` / `#c67d3b`) e nome da igreja.
    - Título grande da sala (ou **"Recepção — Check-in Infantil"**), faixa etária e subtítulo do modo.
    - QR Code em preto puro (`#0f172a` / `#000000`) sobre fundo branco com _quiet zone_ de ≥ 4 módulos e correção de erro nível **M** (alta tolerância a impressão/iluminação).
    - Instrução curta: _"Aponte a câmera do celular para iniciar o check-in"_.
    - Link legível curto no rodapé (`comuniva.../checkin/bercario`).
- **Ação global no modal:**
  - **Imprimir todas as placas** — gera visualização otimizada de impressão (2 placas por folha A4 ou 1 por página conforme seleção/layout limpo com `break-inside: avoid`) e aciona impressão do navegador (`window.print()`).
- **Motor de QR Code puro em TypeScript (`qr-code-matrix.ts`):**
  - Implementa geração determinística ISO/IEC 18004 (Byte Mode, Error Correction Level `M`, versões 1–10 — suportando URLs de até 213 bytes UTF-8) com zero dependências NPM externas, coberto por testes unitários dedicados.

### 6. Atalho PWA (`apps/web/public/site.webmanifest`)

- Adiciona propriedade `shortcuts` em `site.webmanifest`:
  ```json
  "shortcuts": [
    {
      "name": "Check-in Infantil",
      "short_name": "Check-in",
      "description": "Abrir direto o check-in do Ministério Infantil",
      "url": "/checkin",
      "icons": [{ "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" }]
    }
  ]
  ```

---

## Tech Stack & Database Impact

- **Sem alterações de banco de dados / sem migrations / sem novos endpoints na API:** toda a funcionalidade reutiliza integralmente os endpoints já existentes de `identity`, `kids-checkin` e `kids-scheduling`.
- **Zero novas dependências NPM:** encoder QR puro em TypeScript + renderização PNG via HTML5 Canvas 2D carregados via `React.lazy`, respeitando o budget de bundle inicial (`≤ 200.00 kB gzip` em [`PERF.md`](../PERF.md)).

---

## Commands

```bash
# Build, lint, formatação e checagem de tipos
pnpm build
pnpm lint
pnpm typecheck
pnpm format:check

# Testes (shared + web + suíte completa)
pnpm --filter @comuniva/shared test
pnpm --filter @comuniva/web test
pnpm test

# Verificação do budget de bundle inicial do frontend
pnpm --filter @comuniva/web build && pnpm perf:budget
```

---

## Project Structure

```text
comuniva/
├── packages/shared/src/
│   ├── kids-checkin.ts                              # Helpers puros: resolveKidsCheckinShortcutRoom, buildKidsCheckinShortcutPath, formatKidsCheckinShortcutWhatsAppMessage
│   └── kids-checkin.spec.ts                         # Testes unitários dos novos helpers puros
├── apps/web/
│   ├── public/
│   │   └── site.webmanifest                         # Adiciona PWA shortcut para /checkin
│   └── src/
│       ├── App.tsx                                  # Registra /checkin e /checkin/:roomRef sob ProtectedRoute
│       └── features/
│           ├── auth/
│           │   ├── auth-helpers.ts                  # Helpers de persistência segura de pós-login (sessionStorage + sanitizeRedirectPath)
│           │   ├── protected-route.tsx              # Persiste destino antes de redirecionar para /login
│           │   ├── login-page.tsx                   # Banner contextual de check-in + consumo do destino salvo
│           │   ├── auth-callback-page.tsx           # Redireciona para o destino preservado após OAuth / Magic Link
│           │   ├── auth-context.tsx                 # Limpa destino pendente no signOut
│           │   └── auth-flow.spec.tsx               # Testes de preservação de /checkin e /checkin/:roomRef no login/callback
│           ├── home/
│           │   ├── home-kids-arrival-banner.tsx     # Faixa de 1 toque para equipe do Infantil no topo da Home
│           │   ├── home-page.tsx                    # Integra HomeKidsArrivalBanner (ambas as perspectivas)
│           │   └── home-page.spec.tsx               # Testes da faixa (culto aberto, escalado hoje, multi-ministério, ocultação para não-operadores)
│           └── kids/
│               ├── kids-checkin-shortcut-page.tsx   # Rota inteligente /checkin e /checkin/:roomRef
│               ├── kids-checkin-shortcut-page.spec.tsx
│               ├── qr-code-matrix.ts                # Encoder ISO/IEC 18004 (Byte Mode, ECC M, versões 1–10) puro em TS
│               ├── qr-code-matrix.spec.ts           # Testes unitários de estrutura QR (finder/timing/format/versões/tamanho)
│               ├── checkin-plaque-exporter.ts       # Renderizador Canvas 2D da placa PNG imprimível + folha de impressão
│               ├── checkin-plaque-exporter.spec.ts
│               ├── kids-checkin-shortcuts-modal.tsx # Modal lazy-loaded "QR Codes e Links" (Recepção + salas)
│               ├── kids-checkin-shortcuts-modal.spec.tsx
│               ├── kids-page.tsx                    # Suporte à intenção de chegada (auto-open check-in/chamada, abertura antecipada + botão QR Codes)
│               ├── kids-page.spec.tsx               # Testes de chegada com culto aberto, sem culto aberto, sala inativa e botão QR Codes
│               ├── kids-team-page.tsx               # Botão "QR Codes e Links" na aba Salas
│               └── kids-team-page.spec.tsx
└── spec/
    └── SPEC-kids-checkin-shortcuts.md
```

---

## Code Style

Segue o padrão estrito do monorepo (`strict: true`, sem `any`, `pt-BR` na UI, identificadores técnicos em inglês, helpers puros em `@comuniva/shared`):

```typescript
// Exemplo de referência em packages/shared/src/kids-checkin.ts
export interface ResolveKidsCheckinShortcutRoomInput {
  roomRef?: string | null;
  activeRooms: ReadonlyArray<{ id: string; slug: string; name: string }>;
  todayScheduledRoomIds?: ReadonlyArray<string>;
}

export interface ResolveKidsCheckinShortcutRoomResult {
  roomId: string | null;
  source: 'param' | 'schedule' | 'all';
  notFound: boolean;
}

export function resolveKidsCheckinShortcutRoom(
  input: ResolveKidsCheckinShortcutRoomInput,
): ResolveKidsCheckinShortcutRoomResult {
  const normalizedRef = input.roomRef?.trim();
  if (normalizedRef) {
    const lowerRef = normalizedRef.toLowerCase();
    const matched = input.activeRooms.find(
      (room) => room.id === normalizedRef || room.slug.toLowerCase() === lowerRef,
    );
    if (matched) {
      return { roomId: matched.id, source: 'param', notFound: false };
    }
    return { roomId: null, source: 'all', notFound: true };
  }

  const activeIds = new Set(input.activeRooms.map((room) => room.id));
  const uniqueActiveScheduled = Array.from(
    new Set((input.todayScheduledRoomIds ?? []).filter((id) => activeIds.has(id))),
  );
  if (uniqueActiveScheduled.length === 1) {
    return { roomId: uniqueActiveScheduled[0]!, source: 'schedule', notFound: false };
  }

  return { roomId: null, source: 'all', notFound: false };
}
```

---

## Testing Strategy

- **`@comuniva/shared` (`packages/shared/src/kids-checkin.spec.ts`, Vitest):**
  - `resolveKidsCheckinShortcutRoom`: match por `slug` (case-insensitive), match por `id`, sala inexistente/inativa (`notFound: true`), `/checkin` sem `roomRef` com 1 sala escalada hoje (`source: 'schedule'`), com 0 ou 2+ salas escaladas hoje (`source: 'all'`).
  - `buildKidsCheckinShortcutPath` e `formatKidsCheckinShortcutWhatsAppMessage`.
- **Auth (`apps/web/src/features/auth/auth-flow.spec.tsx`, Vitest + RTL):**
  - Acesso deslogado a `/checkin` e `/checkin/bercario` salva o destino, exibe mensagem contextual em `/login`, preserva o retorno após `/auth/callback` (Google/Microsoft/Magic Link) e após OTP, sanitiza destinos maliciosos (`//evil.com`, `/login`) e limpa no `signOut`.
- **Atalho de chegada (`kids-checkin-shortcut-page.spec.tsx` e `kids-page.spec.tsx`, Vitest + RTL):**
  - Voluntário com culto aberto em sala `PICKUP_CODE` abre `QuickCheckinSheet` em `registered` com sala pré-selecionada.
  - Voluntário com culto aberto em sala `ATTENDANCE` abre `QuickCheckinSheet` em `batch` (_Fazer chamada_) com sala pré-selecionada.
  - `/checkin` sem sala pré-seleciona sala única da escala do dia; sala inativa/inexistente cai em _Todas as salas_ com alerta discreto.
  - Sem culto aberto: exibe card de chegada com CTA para abrir o culto de hoje (com confirmação) e abre o check-in automaticamente logo após abrir a sessão.
  - Redirecionamento por perfil: `MEDIA` → `/kids/alerts`; pai com filhos → `ParentKidsView`; membro sem vínculo → card amigável com link para `/profile`.
- **Home (`home-page.spec.tsx`, Vitest + RTL):**
  - Faixa de 1 toque aparece quando há culto aberto ou escala hoje (inclusive para quem também tem `canViewWorship` e na aba _Visão liderança_).
  - Mostra ação **"Fazer chamada — [Sala]"** quando escalado em sala `ATTENDANCE` e **"Iniciar check-in — [Sala]"** quando `PICKUP_CODE`.
  - Não aparece nem dispara queries extras para `MEMBER` sem `canOperateKids`.
- **QR Code e Placas (`qr-code-matrix.spec.ts`, `checkin-plaque-exporter.spec.ts`, `kids-checkin-shortcuts-modal.spec.tsx`, Vitest + RTL):**
  - Matriz QR gera dimensões válidas (`21 + 4*(v-1)`), padrões finder nos 3 cantos, timing patterns e aceita URLs curtas e longas (UUID) sem erro.
  - Modal exibe Recepção + todas as salas ativas (omitindo inativas), copia link legível (`/checkin/:slug`), monta link de WhatsApp, gera placa PNG e aciona impressão de todas as placas.
  - Acessível por `VOLUNTEER` em `/kids` e por `canManageKids` na aba **Salas** de `/kids/team`.
- **Performance:** `pnpm --filter @comuniva/web build && pnpm perf:budget` mantendo bundle inicial `≤ 200.00 kB gzip`.

---

## Boundaries

- **Always:**
  - Sanitizar todo caminho de redirecionamento pós-login com `sanitizeRedirectPath` para impedir _open redirect_.
  - Manter o gerador de QR Code, o exportador de placas PNG e o modal carregados via `React.lazy` para não aumentar o bundle inicial.
  - Garantir que usuários sem `canOperateKids` nunca disparem queries administrativas/operacionais do Infantil ao visitar `/checkin`, `/checkin/:roomRef` ou `/`.
  - Preservar integralmente a confirmação explícita antes de abrir um culto antecipadamente (`BL-012`) e todos os fluxos existentes de `kids-checkin`, `kids-auto-sessions`, `kids-batch-checkin` e `kids-scheduling`.
- **Ask first:**
  - Adicionar qualquer dependência NPM externa (ex.: biblioteca de QR Code ou geração de PDF).
  - Alterar contratos de API, adicionar novos endpoints ou criar migrations no banco.
  - Introduzir acesso sem login individual (ex.: modo quiosque/PIN compartilhado).
- **Never:**
  - Expor dados de crianças, alergias ou sessões antes da autenticação e verificação de permissões.
  - Permitir que o redirecionamento pós-login aceite URLs absolutas ou caminhos fora da origem da aplicação.
  - Quebrar o carregamento de `HomePage` com queries extras para membros sem vínculo com o Ministério Infantil.

---

## Success Criteria

- [x] Voluntário deslogado que escaneia QR Code ou abre `/checkin` ou `/checkin/:sala` faz login via Google, Microsoft, Magic Link ou OTP e cai automaticamente no destino original (sem voltar para `/`), com aviso contextual em `/login`.
- [x] Voluntário autenticado (`canOperateKids`) acessando `/checkin/:sala` com culto aberto entra diretamente com a sala filtrada e o formulário aberto (**Fazer chamada** para sala `ATTENDANCE` ou **Novo Check-in** para sala `PICKUP_CODE`), com fechamento em 1 toque e sem reabrir ao recarregar a página.
- [x] `/checkin` sem sala pré-seleciona automaticamente a sala quando o voluntário está escalado hoje em exatamente 1 sala ativa pela escala do Infantil (`kids-scheduling`), ou mantém _Todas as salas_ nos demais casos.
- [x] Chegada antes da abertura do culto exibe destaque para abrir o culto programado de hoje (com confirmação) ou culto avulso e abre automaticamente o check-in/chamada logo após a abertura.
- [x] Perfis fora da equipe operacional recebem redirecionamento limpo (`MEDIA` → `/kids/alerts`, pais → _Meus filhos_, membros sem vínculo → card amigável com atalho para `/profile`), e salas inativas/inexistentes caem em _Todas as salas_ com aviso discreto.
- [x] Faixa de 1 toque na `HomePage` aparece no topo (em _Minha agenda_ e _Visão liderança_, inclusive para quem também é do Louvor) quando há culto aberto ou escala hoje, sem impactar `MEMBER` sem vínculo.
- [x] Modal **"QR Codes e Links"** acessível em `/kids` (`canOperateKids`) e em `/kids/team` aba **Salas** (`canManageKids`) gera QR Codes válidos (com `id` estável no QR e `slug` legível no link), permite **Copiar link**, **Enviar no WhatsApp**, **Baixar placa (PNG)** e **Imprimir todas as placas**.
- [x] `apps/web/public/site.webmanifest` inclui o atalho PWA para `/checkin`.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm test` e `pnpm perf:budget` passam com código `0` e zero testes pulados.

---

## Out of Scope (Deferred)

- **Modo quiosque / dispositivo compartilhado sem login individual (PIN da sala ou token de tablet):** adiado pois o uso atual é em celular pessoal com login individual; exige desenho próprio de auditoria e revogação caso a igreja adote tablets fixos no futuro.
- **Autocheck-in dos próprios pais via QR Code na porta (pré-check-in sem voluntário):** adiado por envolver confirmação física de entrega da criança e política de segurança distinta.
- **Notificações push / lembrete automático de escala com deep link:** depende de infraestrutura de Web Push / mensageria externa (fora do escopo custo-zero atual).
- **Tags NFC físicas nas portas das salas:** funcionam automaticamente com os mesmos links `/checkin/:sala` já entregues aqui, sem necessidade de software extra no Comuniva.

---

## Open Questions

- Nenhuma pendência de produto — todas as decisões foram fechadas no `/grill-me`.
