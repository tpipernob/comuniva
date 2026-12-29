# Spec Delta: Kids Attendance Mode & Batch Check-in (`kids-batch-checkin`)

- **Module id:** `kids-batch-checkin` _(Delta Spec sobre `kids-checkin` — [SPEC-kids-checkin.md](./SPEC-kids-checkin.md))_
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` ([SPEC-people.md](./SPEC-people.md)), `kids-checkin` ([SPEC-kids-checkin.md](./SPEC-kids-checkin.md)), `kids-auto-sessions` ([SPEC-kids-auto-sessions.md](./SPEC-kids-auto-sessions.md))
- **Status:** implemented (2026-12-29)
- **Backlog:** `BL-016` em [docs/backlog.md](../docs/backlog.md)

---

## Objective

Permitir que cada sala do Ministério Infantil opere no modo **Com código de retirada (`PICKUP_CODE`)** ou **Chamada (`ATTENDANCE`)**, habilitando **check-in em lote** ágil para crianças maiores sem exigir entrega pelos pais na recepção, emissão de código de retirada `#XX` ou check-out individual — preservando integralmente o fluxo seguro das crianças menores.

---

## Resolved Decisions (from `/grill-me`)

1. **Modo configurável por sala + lote restrito a `ATTENDANCE`:** cada sala define `checkinMode` (`PICKUP_CODE` vs `ATTENDANCE`). Salas com código continuam individuais (garantindo entrega/envio do código aos pais); salas em modo `ATTENDANCE` usam check-in em lote.
2. **Padrão para salas existentes e presets:** salas já existentes recebem `PICKUP_CODE` na migração (zero surpresa para igrejas em uso). Nos presets sugeridos para igrejas novas (`DEFAULT_KIDS_ROOMS`), **`Juniores (9–11)`** vem como `ATTENDANCE`, enquanto `Berçário (0–2)`, `Jardim (3–5)` e `Primários (6–8)` vêm como `PICKUP_CODE` (tudo editável por sala).
3. **Pontos de entrada e UX da chamada:** botão dedicado **"Fazer chamada"** em **Culto & Salas** quando uma sala `ATTENDANCE` está selecionada no filtro + aba **"Chamada (em lote)"** dentro do modal `+ Novo Check-in`. Abre já filtrada pelas crianças esperadas daquela sala (`defaultRoomId` ou faixa etária) com checkboxes, busca, atalhos **Selecionar todos / Limpar**, opção **"Mostrar outras crianças"**, confirmação única de divergência de faixa etária (`BL-013`) e botão **"Confirmar presença (N)"**.
4. **Sem código `#XX` e sem recibo:** em salas `ATTENDANCE`, não é gerado `pickupNumber`/`pickupCode` (`null`), sem consumir a sequência da sessão nem exibir tela de recibo/WhatsApp na confirmação.
5. **Visitante expresso em sala `ATTENDANCE`:** nome e telefone do responsável passam a ser **opcionais** (mantidos no formulário para preenchimento quando houver, mas permitindo cadastrar o visitante apenas com nome e idade se chegou sozinho ou com amigo) e sem tela de recibo/código. Em salas `PICKUP_CODE`, o responsável permanece obrigatório.
6. **Saída rápida, troca de sala e encerramento do culto:**
   - No card da criança presente em modo `ATTENDANCE`, botão **"Registrar saída"** em **1 clique** (sem abrir modal de escolha de responsável), opcional para caso a criança saia antes do fim do culto.
   - Check-ins `ATTENDANCE` **não travam** o encerramento automático (`isAwaitingCheckoutClose` / `AUTO_ON_TIME` / `AUTO_AFTER_LAST_CHECKOUT`) nem o encerramento manual (`SESSION_HAS_ACTIVE_CHECKINS`), contando apenas `pendingPickupCheckinsCount` (`checkinMode = PICKUP_CODE`), mas seguem contabilizados normalmente no Histórico (`totalCheckinsCount`, `visitorsCount` e `roomBreakdown`).
   - Ao mover uma criança de `ATTENDANCE` → `PICKUP_CODE`, o sistema gera automaticamente um `pickupCode` `#XX` na mesma transação e exibe o código (com ações de WhatsApp/copiar) para repassar aos pais; ao mover de `PICKUP_CODE` → `ATTENDANCE`, preserva o código histórico no registro e atualiza a sala e o modo efetivo.
7. **Avisos no telão e visão dos pais:**
   - Ao clicar **"Chamar pais"** para um check-in sem código (`ATTENDANCE`), a `displayMessage` usa o **primeiro nome da criança** (ex.: `Ministério Infantil (Juniores) — Responsável por Pedro, favor comparecer`), independentemente de `CODE_ONLY`, mantendo `pickupCode: null` (compatível com `holyrics-bridge`) e o link direto de WhatsApp no card.
   - Em **Meus filhos** (`ParentKidsView`), filhos em sala `ATTENDANCE` exibem o card **"Em sala"** com nome da sala, horário de entrada, cuidados e eventuais alertas ativos, **sem** caixa de código de retirada nem instrução de apresentar código.

---

## Current Behavior

Em [SPEC-kids-checkin.md](./SPEC-kids-checkin.md) e [SPEC-kids-auto-sessions.md](./SPEC-kids-auto-sessions.md):

- `KidsRoom` não possui modo de check-in: todas as salas operam igualmente exigindo entrega pelos pais e código sequencial.
- `KidsCheckin.pickupNumber`, `KidsCheckin.pickupCode` e `KidsParentAlert.pickupCode` são obrigatórios (`NOT NULL`), e todo check-in incrementa `KidsCheckinSession.nextPickupNumber`.
- `QuickCheckinSheet` permite apenas check-in individual e sempre exibe a tela `ReceiptView` (código `#XX` + botão WhatsApp) ao confirmar.
- `QuickVisitorCheckinSchema` exige `guardianFullName` em todas as salas.
- `closeSession`, `reconcileChurchSessions` e `maybeAutoCloseAfterLastCheckout` consideram qualquer check-in `CHECKED_IN` como pendência de retirada, travando o encerramento automático/manual mesmo para crianças maiores.
- `CheckoutSheet` sempre exige selecionar um responsável autorizado ou digitar um nome ao registrar a saída.

---

## New Behavior

### 1. Configuração do modo de check-in nas salas (`KidsRoomCheckinMode`) e presets

- Cada sala (`kids_rooms`) possui o campo `checkinMode`:
  - `PICKUP_CODE` (**Com código de retirada**, padrão) — fluxo atual completo para crianças menores.
  - `ATTENDANCE` (**Chamada — presença em lote**) — fluxo ágil sem código e sem retirada obrigatória.
- `DEFAULT_KIDS_ROOMS` (`apps/api/src/modules/kids-checkin/kids-checkin.presets.ts`):
  - `Berçário` (`0–2`): `PICKUP_CODE`
  - `Jardim` (`3–5`): `PICKUP_CODE`
  - `Primários` (`6–8`): `PICKUP_CODE`
  - `Juniores` (`9–11`): `ATTENDANCE`
- Alterar o `checkinMode` de uma sala afeta apenas novos check-ins (e trocas de sala subsequentes); check-ins já existentes preservam seu snapshot `checkinMode` na linha `kids_checkins`.

### 2. Check-in em lote (`POST /api/v1/kids/sessions/:sessionId/checkins/batch`)

- Restrito a `canOperateKids`, exige sessão `OPEN` e sala ativa configurada com `checkinMode = ATTENDANCE` (se a sala for `PICKUP_CODE`, retorna `422 UNPROCESSABLE_ENTITY` / `400 BAD_REQUEST` explicando que salas com código exigem check-in individual).
- Aceita `{ roomId, childPersonIds, checkinNotes? }` com `1..100` UUIDs únicos em `childPersonIds`.
- Valida que todas as crianças existem, pertencem à igreja (`churchId`) e estão ativas.
- Executa em **transação atômica**:
  - Consulta quais `childPersonIds` já possuem registro `CHECKED_IN` nesta sessão.
  - Cria um `KidsCheckin` para cada criança ainda não presente com `checkinMode = ATTENDANCE`, `pickupNumber = null`, `pickupCode = null`, **sem** incrementar `session.nextPickupNumber`.
  - Ignora de forma resiliente crianças que já estavam presentes (ex.: clique duplo ou dois voluntários salvando ao mesmo tempo), retornando `{ created, skippedAlreadyCheckedInIds }`.
  - Se nenhuma criança elegível restar (todas já estavam presentes), retorna `409 CONFLICT` informando que as crianças selecionadas já estão presentes no culto.

### 3. Check-in individual e Visitante Expresso em salas `ATTENDANCE`

- **`createCheckin`:** continua funcionando para ambos os modos. Quando a sala alvo é `ATTENDANCE`, cria o check-in com `checkinMode = ATTENDANCE`, `pickupNumber = null` e `pickupCode = null` (sem consumir `nextPickupNumber`). Quando a sala é `PICKUP_CODE`, mantém a alocação atômica atual de `#XX`.
- **`quickVisitorCheckin`:**
  - Quando a sala alvo é `PICKUP_CODE`: `guardianFullName` continua obrigatório (erro de validação claro se ausente) e cria responsável + vínculo + código `#XX` como hoje.
  - Quando a sala alvo é `ATTENDANCE`: `guardianFullName` e `guardianPhone` são **opcionais**. Se `guardianFullName` for informado, cria o responsável e o vínculo familiar normalmente; se omitido, cadastra apenas a criança (`affiliation: VISITOR` por padrão) + perfil de cuidados opcional + check-in sem responsável vinculado (`droppedOffByPersonId = null`, `droppedOffByName = null`). Em ambos os casos, `pickupNumber = null` e `pickupCode = null`.
- **`updateVisitorCheckin`:** já lida com visitante sem `primaryLink` e cria responsável caso `guardianFullName` passe a ser preenchido na edição.

### 4. Saída rápida (1 clique), troca de sala entre modos e encerramento

- **Saída rápida (`checkoutCheckin`):** `CheckoutKidsCheckinSchema` aceita corpo vazio (`{}`) quando o check-in está em modo `ATTENDANCE`, registrando `status = CHECKED_OUT`, `checkedOutAt = now`, `checkedOutByUserId = actor.userId`, resolvendo alertas ativos e acionando `maybeAutoCloseAfterLastCheckout`.
- **Troca de sala (`changeCheckinRoom`):**
  - `ATTENDANCE` → `PICKUP_CODE` (quando `existing.pickupNumber === null`): aloca atomicamente o próximo `pickupNumber`/`pickupCode` na sessão (dentro da mesma transação via `nextPickupNumber`), atualiza `roomId` e `checkinMode = PICKUP_CODE`. Se o registro já tinha um código histórico (caso raro de ida e volta), reaproveita o código existente.
  - `PICKUP_CODE` → `ATTENDANCE`: atualiza `roomId` e `checkinMode = ATTENDANCE`, **preservando** `pickupNumber` e `pickupCode` históricos no banco caso os pais já os tenham recebido.
  - Mesmo modo: apenas atualiza `roomId`.
- **Encerramento automático e manual:**
  - `pendingPickupCheckinsCount`: contagem de check-ins com `status = CHECKED_IN` e `checkinMode = PICKUP_CODE`.
  - `reconcileChurchSessions` (Estágio 1 — `AUTO_ON_TIME`), `maybeAutoCloseAfterLastCheckout` (`AUTO_AFTER_LAST_CHECKOUT`) e `closeSession` (trava `SESSION_HAS_ACTIVE_CHECKINS`) passam a verificar **`pendingPickupCheckinsCount === 0`** em vez de `activeCheckinsCount === 0`.
  - `isAwaitingCheckoutClose` passa a ser `true` apenas quando `now >= scheduledCloseAt` e `pendingPickupCheckinsCount > 0`.
  - `AUTO_SAFETY_CAP` permanece inalterado (encerra ao atingir o teto sem fabricar check-out falso).
  - O Histórico (`totalCheckinsCount`, `visitorsCount`, `roomBreakdown`) e `validCheckinsCount` (usado em `isHiddenFromHistory` e `canCancelOpening`) continuam contabilizando check-ins de **ambos** os modos.

### 5. Avisos para o telão e visão dos pais

- **`formatKidsAlertDisplayMessage`:** aceita `pickupCode: string | null`.
  - Quando `pickupCode === null` (modo `ATTENDANCE`), sempre gera:
    `${prefix} (${roomName}) — Responsável por ${safeFirstName}, favor comparecer`
    (mesmo que a igreja esteja em `CODE_ONLY`), garantindo que o aviso seja identificável sem expor sobrenome nem motivo interno.
  - Quando `pickupCode !== null`, mantém exatamente a regra atual (`CODE_ONLY` vs `CODE_AND_FIRST_NAME`).
- **`triggerAlert`:** salva `pickupCode: checkin.pickupCode` (que pode ser `null`) em `kids_parent_alerts`. Na mensagem de cooldown (`ALERT_COOLDOWN_ACTIVE`), adapta o texto quando não houver código (ex.: _"Já existe um aviso recente para esta criança..."_).
- **`holyrics-bridge`:** contrato já tipa `pickupCode: z.string().nullable()` — nenhuma quebra.
- **`ParentKidsView` (`/kids` para pais):** para check-ins com `checkinMode = ATTENDANCE` (ou `pickupCode === null`), exibe o card **"Em sala"** com nome, sala, culto, horário de entrada, cuidados e alerta ativo, ocultando a caixa de "Código de retirada" e o texto de instrução de apresentação de código. Em **Retiradas neste culto**, omite `· Código #XX` quando `pickupCode === null`.

---

## Data Model & Database Security (`apps/api/prisma`)

### Novo Enum

```prisma
enum KidsRoomCheckinMode {
  PICKUP_CODE
  ATTENDANCE

  @@map("kids_room_checkin_mode")
}
```

### Alterações aditivas em tabelas existentes

- **`KidsRoom` (`kids_rooms`):**
  ```prisma
  checkinMode KidsRoomCheckinMode @default(PICKUP_CODE) @map("checkin_mode")
  ```
- **`KidsCheckin` (`kids_checkins`):**
  ```prisma
  checkinMode  KidsRoomCheckinMode @default(PICKUP_CODE) @map("checkin_mode")
  pickupNumber Int?                @map("pickup_number")
  pickupCode   String?             @map("pickup_code") @db.VarChar(12)
  ```
- **`KidsParentAlert` (`kids_parent_alerts`):**
  ```prisma
  pickupCode String? @map("pickup_code") @db.VarChar(12)
  ```

### Constraints SQL (Migration aditiva)

```sql
-- Substitui CHECK antigo para permitir NULL em salas modo ATTENDANCE
ALTER TABLE "public"."kids_checkins"
  DROP CONSTRAINT "kids_checkins_pickup_number_check";

ALTER TABLE "public"."kids_checkins"
  ADD CONSTRAINT "kids_checkins_pickup_number_check"
  CHECK ("pickup_number" IS NULL OR "pickup_number" >= 1);

-- Garante consistência entre pickup_number e pickup_code
ALTER TABLE "public"."kids_checkins"
  ADD CONSTRAINT "kids_checkins_pickup_code_consistency_check"
  CHECK (
    ("pickup_number" IS NULL AND "pickup_code" IS NULL)
    OR ("pickup_number" IS NOT NULL AND "pickup_code" IS NOT NULL)
  );

-- Garante que check-ins em modo PICKUP_CODE sempre tenham código
ALTER TABLE "public"."kids_checkins"
  ADD CONSTRAINT "kids_checkins_mode_code_check"
  CHECK (
    "checkin_mode" <> 'PICKUP_CODE'
    OR ("pickup_number" IS NOT NULL AND "pickup_code" IS NOT NULL)
  );
```

- **Unicidade no PostgreSQL:** o índice `kids_checkins_session_id_pickup_number_key` (`UNIQUE (session_id, pickup_number)`) aceita múltiplos `NULL` sem colisão por padrão no PostgreSQL.
- **Anti-duplicidade ativa:** o índice parcial `kids_checkins_active_session_child_uidx` (`UNIQUE (session_id, child_person_id) WHERE status = 'CHECKED_IN'`) continua impedindo check-in duplo ativo em ambos os modos.
- **RLS:** todas as tabelas `kids_*` permanecem com `ENABLE ROW LEVEL SECURITY` ativo sem políticas permissivas para `anon` ou `authenticated`.

---

## API Contracts & Shared Helpers

### Novo endpoint em `/api/v1/kids`

| Método | Rota                                              | Acesso           | Status | Descrição                                                                 |
| ------ | ------------------------------------------------- | ---------------- | ------ | ------------------------------------------------------------------------- |
| `POST` | `/api/v1/kids/sessions/:sessionId/checkins/batch` | `canOperateKids` | `201`  | Check-in em lote para sala ativa em modo `ATTENDANCE` (sem código `#XX`). |

**Schema `BatchCreateKidsCheckinSchema`:**

```ts
{
  roomId: string; // UUID obrigatório (sala ativa em modo ATTENDANCE)
  childPersonIds: string[]; // 1..100 UUIDs únicos
  checkinNotes?: string | null; // até 240 caracteres
}
```

**Resposta `BatchCreateKidsCheckinResponseDto`:**

```ts
{
  created: KidsCheckinDto[];
  skippedAlreadyCheckedInIds: string[];
}
```

### Alterações aditivas e retrocompatíveis em contratos existentes

- `KidsRoomCheckinMode` (`'PICKUP_CODE' | 'ATTENDANCE'`) e `KidsRoomCheckinModeSchema` em `packages/shared/src/kids-checkin.ts`.
- `CreateKidsRoomSchema`, `UpdateKidsRoomSchema` e `KidsRoomDto`: campo `checkinMode` (padrão `PICKUP_CODE`).
- `QuickVisitorCheckinSchema`: `guardianFullName` torna-se opcional no schema (validado como obrigatório no backend e no frontend quando a sala alvo é `PICKUP_CODE`).
- `CheckoutKidsCheckinSchema`: mantém todos os campos opcionais (aceita `{}` para saída rápida em 1 clique em `ATTENDANCE`).
- `KidsCheckinDto`, `MyKidsActiveCheckinDto` e `MyKidsRecentCheckoutDto`:
  - `checkinMode: KidsRoomCheckinMode`
  - `pickupNumber: number | null`
  - `pickupCode: string | null`
- `KidsAlertDto`: `pickupCode: string | null`.
- `KidsSessionSummaryDto`: `pendingPickupCheckinsCount: number` (aditivo, mantendo `activeCheckinsCount` como total presente na sessão).
- `formatKidsAlertDisplayMessage`: `pickupCode: string | null` (quando `null`, sempre formata com primeiro nome sem código).

---

## Frontend UX (`apps/web/src/features/kids`)

Textos em `pt-BR`, mobile-first (390px+):

1. **Configuração de salas (`kids-room-sheet.tsx` e `kids-team-page.tsx`):**
   - Campo **Modo de check-in** com opções claras:
     - **Com código de retirada** (_"Entrega pelos pais, código #XX e retirada obrigatória"_)
     - **Chamada (em lote)** (_"Entrada em grupo sem código e sem retirada obrigatória"_)
   - Badge discreto (`Com código` / `Chamada`) na listagem de salas em `/kids/team?tab=rooms`.
2. **Culto & Salas (`kids-page.tsx`):**
   - Quando uma sala em modo `ATTENDANCE` está selecionada no filtro, exibe o botão **"Fazer chamada"** abrindo o `QuickCheckinSheet` diretamente na aba de lote para essa sala.
   - Cards de crianças presentes em modo `ATTENDANCE`:
     - Sem badge `#XX` (exibe nome, sala, idade, alergias/cuidados e responsáveis com link WhatsApp).
     - Botão **"Registrar saída"** em 1 clique (sem abrir `CheckoutSheet`).
     - Mantém **"Chamar pais"**, **"Cuidados"**, **"Responsáveis"** (líderes), **"Editar visitante"** (visitantes), **"Cancelar check-in"** e troca de sala.
   - Ao trocar sala de `ATTENDANCE` → `PICKUP_CODE`, exibe confirmação/recibo (ou banner com ação) mostrando o código `#XX` recém-gerado + botões **Enviar no WhatsApp** / **Copiar mensagem**.
   - Banner `isAwaitingCheckoutClose` e modal de confirmação de encerramento manual usam `pendingPickupCheckinsCount`.
3. **Modal de Check-in (`quick-checkin-sheet.tsx`):**
   - Aceita `initialMode?: 'batch' | 'registered' | 'visitor'` e `initialRoomId?: string | null`.
   - Nova aba **"Chamada (em lote)"** exibida quando houver ao menos uma sala ativa em modo `ATTENDANCE`:
     - Seletor da sala (apenas salas ativas `ATTENDANCE`).
     - Lista filtrada por padrão pelas crianças da sala (`defaultRoomId === roomId` ou `suggestedRoomId === roomId`), ordenada alfabeticamente (`pt-BR`), com checkbox, idade e selo de alergia/cuidados.
     - Crianças já presentes aparecem com badge **"Já presente"** e checkbox desabilitado.
     - Campo de busca (nome da criança, responsável ou telefone), atalhos **"Selecionar todos"** / **"Limpar"** e toggle **"Mostrar outras crianças"**.
     - Se alguma criança selecionada estiver fora da faixa etária da sala (sem ser `defaultRoomId`), exibe uma confirmação única listando essas crianças (`BL-013`) antes de enviar o lote.
     - Botão primário **"Confirmar presença (N)"** chama o endpoint em lote, fecha o modal e exibe toast de sucesso (sem `ReceiptView`).
   - Aba **Cadastrados**: quando a sala escolhida for `ATTENDANCE`, fecha direto com toast de sucesso (sem `ReceiptView`).
   - Aba **Visitante expresso**: quando a sala escolhida for `ATTENDANCE`, remove obrigatoriedade de **Nome do responsável** / telefone (com label indicando _"(opcional)"_) e fecha direto com toast de sucesso (sem `ReceiptView`).
4. **Avisos (`trigger-alert-sheet.tsx` e `kids-alerts-page.tsx`):**
   - Não renderizar `#null` quando `checkin.pickupCode === null` ou `alert.pickupCode === null`; exibir sala + nome na confirmação interna e apenas `displayMessage` (já sem código) no telão/Central de Avisos.
5. **Visão dos pais (`parent-kids-view.tsx`):**
   - Para check-ins em modo `ATTENDANCE` (`pickupCode === null`), ocultar o bloco de **Código de retirada** e a instrução de apresentar código na retirada; nas retiradas recentes, omitir `· Código #XX`.

---

## Testing Strategy

- **`@comuniva/shared` (`packages/shared/src/kids-checkin.spec.ts`, Vitest):**
  - `BatchCreateKidsCheckinSchema`, `CreateKidsRoomSchema`/`UpdateKidsRoomSchema` com `checkinMode`, `QuickVisitorCheckinSchema` com responsável opcional.
  - `formatKidsAlertDisplayMessage` com `pickupCode: null` (usa primeiro nome mesmo em `CODE_ONLY`, sem sobrenome e sem código).
- **Backend Unitários (`apps/api/src/modules/kids-checkin/*.spec.ts`, Jest — cobertura ≥ 80%):**
  - `seedDefaultRooms` cria `Juniores` como `ATTENDANCE` e as demais como `PICKUP_CODE`.
  - `batchCheckin`: sucesso atômico sem incrementar `nextPickupNumber`, rejeição para sala `PICKUP_CODE`, skip resiliente de crianças já presentes e `409` se todas já estiverem presentes, RBAC (`canOperateKids`).
  - `createCheckin` e `quickVisitorCheckin` em modo `ATTENDANCE` (com e sem responsável) vs `PICKUP_CODE` (responsável obrigatório).
  - `changeCheckinRoom` de `ATTENDANCE` → `PICKUP_CODE` alocando código `#XX` e de `PICKUP_CODE` → `ATTENDANCE` preservando código histórico.
  - `checkoutCheckin` com corpo vazio em `ATTENDANCE`.
  - `closeSession`, `reconcileChurchSessions` e `maybeAutoCloseAfterLastCheckout` considerando apenas `pendingPickupCheckinsCount`.
  - `triggerAlert` em check-in `ATTENDANCE` gerando mensagem com primeiro nome e `pickupCode: null`.
- **Backend E2E (`apps/api/test/kids-checkin.e2e-spec.ts`, Jest + Supertest):**
  - Ciclo completo: sala `ATTENDANCE` → check-in em lote de 2+ crianças + visitante sem responsável → encerramento automático/manual não bloqueado pela sala `ATTENDANCE` → troca para sala `PICKUP_CODE` gerando `#XX` → aviso no telão sem código → isolamento entre igrejas.
- **Frontend (`apps/web/src/features/kids/*.spec.tsx`, Vitest + RTL):**
  - Seletor de modo em `KidsRoomSheet` e badge em `KidsTeamPage`.
  - Botão **"Fazer chamada"** em `KidsPage`, fluxo completo de seleção em lote + confirmação de divergência etária + toast sem recibo.
  - Visitante expresso com responsável opcional em sala `ATTENDANCE` e obrigatório em `PICKUP_CODE`.
  - Card `ATTENDANCE` sem `#XX` com saída em 1 clique.
  - `ParentKidsView` ocultando caixa de código em `ATTENDANCE`.
  - `TriggerAlertSheet` e `KidsAlertsPage` sem `#null`.
  - `pnpm --filter @comuniva/web build && pnpm perf:budget`.

---

## Boundaries

- **Always:**
  - Manter todas as queries e mutações escopadas por `churchId`.
  - Preservar integralmente o fluxo seguro de código, WhatsApp e retirada obrigatória nas salas `PICKUP_CODE`.
  - Não consumir `session.nextPickupNumber` em check-ins `ATTENDANCE` (sem buracos desnecessários na numeração das salas menores).
  - Preservar compatibilidade com `holyrics-bridge` (`pickupCode: null` já suportado).
- **Ask first:**
  - Adicionar novas dependências NPM ou alterar o comportamento padrão de salas já existentes em produção.
- **Never:**
  - Permitir que check-in em modo `PICKUP_CODE` seja salvo sem `pickupNumber`/`pickupCode`.
  - Exibir `#null` ou o sobrenome/motivo interno da criança na `displayMessage` do telão.
  - Permitir check-in em lote para salas `PICKUP_CODE`.

---

## Success Criteria

- [x] Migration aditiva cria enum `kids_room_checkin_mode`, adiciona `checkin_mode` em `kids_rooms` e `kids_checkins` (default `PICKUP_CODE`), torna `pickup_number`/`pickup_code` nullable com `CHECK` constraints de consistência e torna `kids_parent_alerts.pickup_code` nullable.
- [x] Presets `DEFAULT_KIDS_ROOMS` criam `Juniores (9–11)` em `ATTENDANCE` e as demais em `PICKUP_CODE`; UI permite alternar o modo em qualquer sala.
- [x] `POST /api/v1/kids/sessions/:sessionId/checkins/batch` registra múltiplas crianças de uma vez em sala `ATTENDANCE` sem gerar código e pulando duplicatas com segurança.
- [x] Botão **"Fazer chamada"** e aba **"Chamada (em lote)"** filtram pela sala, permitem busca, selecionar todos/limpar, mostrar outras crianças e confirmam divergências de faixa etária em lote.
- [x] Visitante expresso em sala `ATTENDANCE` permite omitir responsável e não exibe tela de recibo.
- [x] Card `ATTENDANCE` não mostra `#XX`, tem botão **"Registrar saída"** em 1 clique, e trocar para `PICKUP_CODE` gera código `#XX` e exibe ao voluntário.
- [x] Encerramento automático e manual consideram apenas `pendingPickupCheckinsCount` (`PICKUP_CODE`), mantendo `ATTENDANCE` contabilizado no Histórico.
- [x] Alertas no telão para check-ins sem código usam o primeiro nome da criança (`pickupCode: null`) e `ParentKidsView` oculta o código para filhos em modo `ATTENDANCE`.
- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm perf:budget` passam com código `0` e migration `20261229190000_add_kids_batch_checkin_mode` aplicada via `prisma:migrate:deploy` no Supabase _(E2E não rodado contra o banco de produção)_.

---

## Out of Scope (Deferred)

- Check-in em lote para salas em modo `PICKUP_CODE` (deliberadamente mantido individual para garantir entrega do código aos pais).
- Botão de "Dar saída em todos da sala" em 1 clique (desnecessário pois salas `ATTENDANCE` não bloqueiam o encerramento do culto).
- Chamada inline permanente dentro da lista de crianças presentes da sala.
- Notificação externa (WhatsApp/push) automática quando uma criança de sala `ATTENDANCE` é marcada como presente.

---

## Open Questions

- Nenhuma pendência de produto — todos os pontos foram fechados no `/grill-me`.
