# Spec Delta: Church User Access Management (`identity-users`) — Delta em `identity`

- **Module id:** `identity-users` _(Delta Spec sobre `identity` — [SPEC-identity.md](./SPEC-identity.md))_
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md))
- **Status:** implemented (2026-12-26)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Evoluir o módulo [`identity`](./SPEC-identity.md) de forma aditiva e retrocompatível para oferecer gestão completa de contas de acesso e papéis globais da igreja (`ADMIN`, `LEADER`, `MEMBER`) diretamente na aplicação, com pré-cadastro antes do primeiro login, salvaguardas anti-lockout, desativação segura com rebaixamento automático e trilha de auditoria persistida no PostgreSQL.

---

## Current Behavior

Conforme [SPEC-identity.md](./SPEC-identity.md):

- O primeiro `ADMIN` é provisionado via seed (`SEED_ADMIN_EMAIL`) e novos usuários que fazem login via Google OAuth ou Magic Link/OTP são autocadastrados como `MEMBER`.
- O `JwtAuthGuard` + `IdentityService` já vinculam automaticamente contas pré-cadastradas (`authUserId = null`) preservando o papel atribuído e já bloqueiam contas com `users.is_active = false` (`403 USER_INACTIVE`).
- Não existem endpoints nem tela na aplicação para listar contas, pré-cadastrar usuários, alterar papéis globais, desativar/reativar acessos, cancelar pré-cadastros pendentes ou consultar histórico de auditoria.

---

## New Behavior

### Histórias de Usuário & Critérios de Aceitação

1. **Gestão exclusiva por `ADMIN`:**
   - Somente usuários com `ChurchRole.ADMIN` podem acessar os endpoints `/api/v1/users*` e a página `/users` (**Acessos**).
   - Usuários `LEADER` e `MEMBER` recebem `403 FORBIDDEN` na API e veem bloqueio de acesso sem disparar chamadas à API na interface.
2. **Listagem, filtros e resumo de contas (`/api/v1/users`):**
   - Como `ADMIN`, quero visualizar todas as contas com vínculo na igreja atual, filtráveis por busca (nome/e-mail), papel (`ADMIN`, `LEADER`, `MEMBER`) e status (`ACTIVE`, `PENDING_FIRST_LOGIN`, `INACTIVE`), com paginação e resumo numérico (`totalUsers`, `activeAdmins`, `activeLeaders`, `activeMembers`, `pendingFirstLogin`, `inactiveUsers`).
3. **Pré-cadastro antes do 1º login (`POST /api/v1/users`):**
   - Como `ADMIN`, quero pré-cadastrar uma conta informando `email` (normalizado), `name` e `role` (`ADMIN`, `LEADER` ou `MEMBER`).
   - Enquanto `authUserId === null`, a conta é exibida com status **"Aguardando 1º acesso"**; no primeiro login com e-mail verificado, `IdentityService` vincula automaticamente o `authUserId` preservando o papel.
   - E-mails já cadastrados na igreja ou pertencentes a contas desativadas retornam `409 CONFLICT`.
4. **Alteração de papel global (`PATCH /api/v1/users/:userId/role`):**
   - Como `ADMIN`, quero promover ou rebaixar outra conta ativa entre `MEMBER`, `LEADER` e `ADMIN`.
   - Proibido alterar o próprio papel (`403 FORBIDDEN`).
   - Proibido rebaixar o último `ADMIN` ativo da igreja (`409 CONFLICT`), validado atomicamente em `$transaction`.
   - Proibido alterar o papel de uma conta desativada (`409 CONFLICT` — é necessário reativar antes).
   - Mudança para o mesmo papel é idempotente e não gera registro duplicado de auditoria.
5. **Desativação e reativação de conta (`PATCH /api/v1/users/:userId/status`):**
   - Como `ADMIN`, quero desativar (`isActive: false`) ou reativar (`isActive: true`) outra conta.
   - Proibido alterar o status da própria conta (`403 FORBIDDEN`) ou desativar o último `ADMIN` ativo (`409 CONFLICT`).
   - Ao desativar, `users.is_active` passa a `false` **e** `church_memberships.role` é rebaixado automaticamente para `MEMBER` na mesma transação (evitando que uma reativação futura restaure poderes de `ADMIN`/`LEADER` por engano).
   - O cadastro correspondente em `/people` (`people.is_active`, família, histórico) permanece independente.
   - Efeito imediato no próximo request (já garantido por `JwtAuthGuard` + `IdentityService`).
6. **Cancelamento de pré-cadastro pendente (`DELETE /api/v1/users/:userId`):**
   - Enquanto `authUserId === null` (**"Aguardando 1º acesso"**), o `ADMIN` pode cancelar/excluir o pré-cadastro (ex.: erro de digitação no e-mail).
   - Contas que já realizaram o primeiro login (`authUserId !== null`) retornam `409 CONFLICT` e só podem ser desativadas.
   - O log de auditoria preserva `targetName`/`targetEmail` e registra `targetUserId: null`.
7. **Trilha de auditoria (`GET /api/v1/users/audit-logs`):**
   - Toda mutação efetiva (`PRE_REGISTERED`, `ROLE_CHANGED`, `DEACTIVATED`, `REACTIVATED`, `PRE_REGISTRATION_CANCELLED`) é registrada em `public.church_access_audit_logs` com snapshots de ator/alvo, papel anterior e novo papel, exibidos na aba **Histórico** em `/users`.
8. **Navegação e atalho na Ficha 360º:**
   - Página dedicada `/users` (**Acessos**) no grupo **Igreja** do menu lateral e menu mobile, visível apenas para `ADMIN`.
   - Na Ficha 360º (`MemberDetail360Sheet`), o `ADMIN` visualiza o papel global/status na seção **Conta de acesso** e tem atalho **Gerenciar acesso** (`/users?search=<email>`) quando há conta vinculada ou **Liberar acesso** (`/users?action=pre-register&name=...&email=...`) quando há e-mail mas ainda não há conta vinculada.

---

## Data Model & Security

- Enum `ChurchAccessAuditAction` (`church_access_audit_action`):
  - `PRE_REGISTERED`
  - `ROLE_CHANGED`
  - `DEACTIVATED`
  - `REACTIVATED`
  - `PRE_REGISTRATION_CANCELLED`
- Tabela `public.church_access_audit_logs`:
  - `id` (UUID PK), `church_id` (UUID FK `churches` `ON DELETE RESTRICT`), `actor_user_id` (UUID nullable FK `users` `ON DELETE SET NULL`), `actor_name`, `actor_email`, `target_user_id` (UUID nullable FK `users` `ON DELETE SET NULL`), `target_name`, `target_email`, `action`, `previous_role` (nullable `church_role`), `new_role` (nullable `church_role`), `created_at` (`TIMESTAMPTZ(6)`).
  - Índices: `(church_id, created_at DESC)`, `(church_id, target_user_id, created_at DESC)`, `(actor_user_id)`, `(target_user_id)`.
  - RLS obrigatório: `ALTER TABLE "public"."church_access_audit_logs" ENABLE ROW LEVEL SECURITY;`.

---

## API Contracts (`/api/v1/users` — exclusivo `ADMIN`)

| Método   | Rota                           | Descrição                                                                                                |
| -------- | ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/users`                | Lista paginada de contas da igreja + `summary` (filtros: `search`, `role`, `status`, `page`, `pageSize`) |
| `GET`    | `/api/v1/users/audit-logs`     | Lista paginada de logs de auditoria da igreja (filtros: `action`, `targetUserId`, `page`, `pageSize`)    |
| `POST`   | `/api/v1/users`                | Pré-cadastra acesso por e-mail, nome e papel inicial (`201 Created`)                                     |
| `PATCH`  | `/api/v1/users/:userId/role`   | Altera o papel global de outra conta ativa (`ADMIN`, `LEADER`, `MEMBER`)                                 |
| `PATCH`  | `/api/v1/users/:userId/status` | Desativa (rebaixando para `MEMBER`) ou reativa outra conta                                               |
| `DELETE` | `/api/v1/users/:userId`        | Cancela pré-cadastro que ainda não realizou o 1º acesso (`204 No Content`)                               |

### Fachada exportada para `members-overview`

- `UsersAccessService.getUserAccessSummaryInChurch(churchId, userId)` retorna `{ userId, email, role, isActive, hasLoggedIn } | null`, consumido por `MembersOverviewService.getDetail` para preencher `MemberDetail360Dto.accountAccess`.

---

## Testing Strategy

- **Shared (`packages/shared`):** Validação Zod de todos os schemas de usuários/auditoria e retrocompatibilidade de `MemberDetail360Schema.accountAccess`.
- **API Unit & E2E (`apps/api`):**
  - `users-access.service.spec.ts` cobrindo todas as regras, salvaguardas, idempotência, auditoria e fachada read-only.
  - `users.controller.spec.ts` cobrindo delegação de rotas.
  - `identity-users.e2e-spec.ts` cobrindo RBAC (`ADMIN` vs `LEADER`/`MEMBER`/`401`), validação `422`, pré-cadastro + 1º login via `/api/v1/auth/me` preservando papel, e bloqueio imediato `403 USER_INACTIVE` após desativação.
- **Web (`apps/web`):**
  - `users-page.spec.tsx` cobrindo bloqueio para não-`ADMIN`, resumo, filtros, pré-cadastro (incluindo query params), alteração de papel, desativação/reativação, cancelamento de pré-cadastro e aba **Histórico**.
  - `people-page.spec.tsx` cobrindo exibição condicional de **Gerenciar acesso** / **Liberar acesso** na Ficha 360º apenas para `ADMIN`.

---

## Success Criteria

- [x] Migration SQL criada com `ENABLE ROW LEVEL SECURITY`, Prisma Client regenerado e migration `20261226100000_add_church_access_audit_logs` aplicada no banco.
- [x] `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm perf:budget` passam com código `0`.
