# Spec Delta: Church User Access Management & Ministry Governance (`identity-users`)

- **Module id:** `identity-users` _(Delta Spec sobre `identity` — [SPEC-identity.md](./SPEC-identity.md))_
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md))
- **Status:** implemented (2026-12-26)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)

---

## Objective

Evoluir o módulo [`identity`](./SPEC-identity.md) para oferecer gestão unificada de contas de acesso, papéis globais simplificados (`ADMIN`, `MEMBER`), participação/liderança nos ministérios de **Louvor** e **Infantil**, governança de nomeação de líderes, auditoria persistida no PostgreSQL e menu/tela inicial dinâmicos a partir da sessão unificada (`GET /api/v1/auth/me`).

---

## Key Decisions

1. **Papel global simplificado (`ChurchRole`):** apenas `ADMIN` e `MEMBER`. O papel global genérico `LEADER` foi removido e migrado automaticamente para `MEMBER` no banco (`20261226235500_simplify_global_roles_and_ministry_access`), preservando lideranças específicas definidas em `worship_team_members` e `kids_team_members`.
2. **Acesso a `/people`, `/users` e configurações da igreja:** exclusivo para `ADMIN`.
3. **Papéis especializados por ministério (mantidos com destaque visual Liderança vs Participação):**
   - **Louvor (`WorshipTeamRole`):** `LEADER` (Líder), `MINISTER` (Ministro), `MEMBER` (Participante).
   - **Infantil (`KidsTeamRole`):** `LEADER` (Líder), `VOLUNTEER` (Voluntário), `MEDIA` (Mídia / Telão).
4. **Governança de liderança:** somente `ADMIN` pode promover, alterar ou desativar/remover um `LEADER` de Louvor ou Infantil. Líderes de ministério não-Admin gerenciam apenas participantes comuns do próprio ministério.
5. **Gestão unificada + operação:**
   - `/users` (**Acessos**) é o hub do `ADMIN` para gerir papel global, status e ministérios (tanto na edição via `MinistryMembershipSheet` quanto no pré-cadastro em `PreRegisterUserSheet`).
   - Quando um usuário em `/users` ainda não possui cadastro em `people`, o sistema vincula (por e-mail) ou cria automaticamente o registro básico de `Person` na mesma transação.
   - `/people` (**Ficha 360º**) permite ao `ADMIN` editar os mesmos ministérios (`PUT /api/v1/members-overview/:personId/ministries`), inclusive para pessoas sem conta de login ou sem e-mail.
   - `/worship/team` e `/kids` mantêm a gestão operacional das equipes (com troca direta de papel no Infantil).
6. **Auditoria unificada (`/users` → Histórico):** registra `PRE_REGISTERED`, `ROLE_CHANGED`, `DEACTIVATED`, `REACTIVATED`, `PRE_REGISTRATION_CANCELLED`, `MINISTRY_ASSIGNED`, `MINISTRY_ROLE_CHANGED` e `MINISTRY_REMOVED` a partir de `/users`, Ficha 360º, `/worship/team` e `/kids`.
7. **Sessão unificada e menu dinâmico (`AuthSessionDto.access`):**
   - `GET /api/v1/auth/me` retorna `access: { canManagePeople, canManageUsers, worship: { canView, canManage, role }, kids: { canManage, canOperate, canViewAlerts, canEditAlertSettings, hasKidsDependents, role } }`.
   - `ADMIN` vê todos os módulos sempre.
   - `MEMBER` vê sempre **Início** e **Meu Perfil**; **Louvor** apenas se ativo no Louvor; **Infantil** apenas se da equipe (`Check-in` + `Avisos`, ou só `Avisos` para `MEDIA`) ou se possuir dependentes ativos (`Meus filhos`).
   - `HomePage` adapta hero, listas, métricas e atalhos à participação real do usuário (sem disparar `/worship-scheduling/schedules` para quem não tem acesso ao Louvor).

---

## API Contracts

### `GET /api/v1/auth/me`
Retorna `AuthSessionDto` contendo `user`, `church`, `role` (`ADMIN` | `MEMBER`) e `access`.

### `/api/v1/users` (exclusivo `ADMIN`)

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/v1/users` | Lista paginada de contas + `ministries` + `summary` (`ministryLeaders`) com filtros `search`, `role`, `status`, `ministry` |
| `GET` | `/api/v1/users/audit-logs` | Lista paginada de logs de auditoria de acessos e ministérios |
| `POST` | `/api/v1/users` | Pré-cadastra acesso com `role` e `ministries` opcionais |
| `PATCH` | `/api/v1/users/:userId/role` | Altera papel global (`ADMIN` / `MEMBER`) com salvaguardas anti-lockout |
| `PATCH` | `/api/v1/users/:userId/status` | Desativa (rebaixando para `MEMBER`) ou reativa outra conta |
| `PUT` | `/api/v1/users/:userId/ministries` | Define participação/papel em Louvor e Infantil (criando/vinculando `Person` se necessário) |
| `DELETE` | `/api/v1/users/:userId` | Cancela pré-cadastro que ainda não realizou 1º login |

### `/api/v1/members-overview` (exclusivo `ADMIN`)

| Método | Rota | Descrição |
| --- | --- | --- |
| `PUT` | `/api/v1/members-overview/:personId/ministries` | Atualiza participação/papel nos ministérios pela Ficha 360º (retorna `MemberDetail360Dto` atualizado) |

---

## Data Model

- `church_role`: `ADMIN`, `MEMBER`.
- `church_access_audit_action`: inclui `MINISTRY_ASSIGNED`, `MINISTRY_ROLE_CHANGED`, `MINISTRY_REMOVED`.
- `church_access_audit_logs`:
  - `target_email` nullable (suporta auditoria de pessoas sem e-mail).
  - `target_person_id` UUID nullable FK `people(id) ON DELETE SET NULL` (indexado).
  - `ministry` VARCHAR(24) nullable.
  - `previous_ministry_role` / `new_ministry_role` VARCHAR(32) nullable.
- RLS já habilitado em `public.church_access_audit_logs`.

---

## Verification

- `20261226235500_simplify_global_roles_and_ministry_access` aplicada no Supabase Postgres e Prisma Client regenerado.
- `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm --filter @comuniva/api test:e2e` e `pnpm perf:budget`.
