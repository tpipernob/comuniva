# Spec Delta: Family Self-Service, Invitations & Dependent Link Requests (`people-family-self-service`) — V3

- **Module id:** `people-family-self-service` _(Delta Spec sobre `people` — [SPEC-people.md](./SPEC-people.md), [SPEC-people-family.md](./SPEC-people-family.md), [SPEC-people-members.md](./SPEC-people-members.md) e [SPEC-kids-checkin.md](./SPEC-kids-checkin.md))_
- **Depends on:** `identity`, `people`, `people-family`, `people-members`, `kids-checkin`
- **Status:** implemented (2026-12-28)
- **Backlog:** `BL-014` em [docs/backlog.md](../docs/backlog.md)

---

## Objective

Resolver os pontos de atrito no fluxo de famílias e responsáveis entre pais:

1. Permitir que qualquer membro autenticado com `Person` ativo crie, renomeie e gerencie seu próprio núcleo familiar (**Minha Família**) em `/profile`, com **criação híbrida**: botão explícito **"Criar minha família"** (inclusive para casais sem filhos) + criação automática ao cadastrar o 1º filho ou enviar o 1º convite de cônjuge.
2. Permitir convidar o 2º adulto do lar (`SPOUSE` ou `RESPONSIBLE`) ou `OTHER` por **2 canais**:
   - **Convite in-app** com busca mínima na igreja (≥ 3 letras, apenas `{ id, fullName, displayName }`).
   - **Código / link curto para WhatsApp** de uso único, válido por **7 dias**, revogável antes do uso, com tela de confirmação explícita antes de aceitar (sem 2ª aprovação de quem enviou).
3. **Sincronização automática Família ↔ Infantil (`person_guardians`):** apenas `SPOUSE` e `RESPONSIBLE` compartilham automaticamente `PersonGuardian` (`PARENT`, `isPrimary: true`, `canPickup: true`) com todos os `CHILD` da família (ao aceitar convite ou ao cadastrar novo filho). `OTHER` nunca herda permissão de retirada automática.
4. **Unificação segura de família solo:** ao aceitar convite de família, se o convidado estiver em uma família anterior sem outros adultos (sozinho ou só com filhos), a família anterior é unificada automaticamente na família do convite (com aviso claro antes de aceitar) e removida sem excluir `Person`. Se houver outro adulto na família anterior, o aceite é bloqueado orientando sair antes.
5. **Anti-duplicidade com solicitação de vínculo (`dependent_link_requests`):** no alerta `POSSIBLE_DUPLICATE_DEPENDENT`, o 2º pai pode escolher:
   - **"É o mesmo filho — solicitar vínculo"** (enviado aos responsáveis atuais com conta, ou a `ADMIN` / `KidsTeamRole.LEADER` se nenhum responsável tiver conta — **zero vazamento** de dados da outra família ao solicitante).
   - **Atalho para usar código da família**.
   - **"É outra criança, cadastrar mesmo assim"** (homônimos reais).
6. **Responsáveis externos e regras de saída/revogação:** pai/mãe (`isPrimary`) pode convidar responsável externo (avó/tio/autorizado) para um filho específico sem colocá-lo na `Family`, e pode revogar apenas responsáveis não-`PARENT` (outro `PARENT` só por `ADMIN`). Sair da família remove apenas `family_members`, preservando `person_guardians`.
7. **Visão unificada em `/profile`**, **banner de pendências na tela inicial (`/`)** e **UI de equipe em `/kids` e `/people`** (vincular 2º responsável no Infantil + fila de solicitações pendentes).

---

## Resolved Decisions (from `/grill-me`)

1. **Modelo principal:** membro cria/gerencia sua família em `/profile` e convida/autoriza o 2º adulto com consentimento.
2. **Nascimento da `Family`:** híbrido (botão explícito **"Criar minha família"** + criação automática ao cadastrar o 1º filho ou enviar convite de família).
3. **Canais de convite:** in-app (busca mínima ≥ 3 letras) + código/link curto para WhatsApp (uso único, 7 dias, revogável, confirmação explícita antes de aceitar, sem 2ª aprovação).
4. **Sincronização automática Família ↔ `person_guardians`:** somente `SPOUSE` e `RESPONSIBLE`; `OTHER` não herda retirada.
5. **Alerta de duplicidade:** inclui **"É o mesmo filho — solicitar vínculo"** + atalho para código da família + **"É outra criança, cadastrar mesmo assim"**.
6. **Aprovação de solicitação de vínculo:** vincula como 2º responsável daquela criança, com checkbox opcional **"Também incluir na minha família (mesmo lar)"**. Se nenhum responsável tiver conta, `ADMIN` ou `KidsTeamRole.LEADER` podem aprovar.
7. **Conflito de família no aceite:** família anterior solo (sem outro adulto) é unificada automaticamente com aviso; se houver outro adulto, bloqueia e orienta sair antes.
8. **Escopo de equipe:** UI de vincular 2º responsável + fila de solicitações pendentes em `/kids` (`ADMIN`/`LEADER`) e fila em `/people` (`ADMIN`). Ferramenta de merge de cadastros duplicados fica fora deste escopo.
9. **Sem backfill em massa na migration:** famílias de pais já cadastrados nascem sob demanda ao clicar em "Criar minha família", cadastrar novo filho ou convidar cônjuge (anexando automaticamente filhos ativos já vinculados ao pai que ainda não têm família).
10. **Saída e revogação:** sair da família preserva `person_guardians`; pai `isPrimary` só revoga responsáveis externos (nunca outro `PARENT`).

---

## Data Model & Security (`apps/api/prisma`)

### Enums

- `family_invitation_kind`: `FAMILY_MEMBER`, `EXTERNAL_GUARDIAN`
- `family_invitation_status`: `PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `EXPIRED`
- `dependent_link_request_status`: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`

### Tabelas (ambas com `ENABLE ROW LEVEL SECURITY` e zero políticas permissivas para `anon`/`authenticated`)

- `public.family_invitations`: convites in-app (`invitee_person_id`) ou por código (`code` único, 8 chars) para `FAMILY_MEMBER` ou `EXTERNAL_GUARDIAN`.
  - `CHECK`s imutáveis: `family_invitations_kind_fields_check`, `family_invitations_not_self_check`, `family_invitations_channel_check` (sem `CURRENT_DATE`/`NOW()`).
  - Índices únicos parciais para evitar convites in-app `PENDING` duplicados para o mesmo `(church_id, family_id, invitee_person_id)` ou `(church_id, dependent_person_id, invitee_person_id)`.
- `public.dependent_link_requests`: solicitações de vínculo de filho com `requested_child_name` (para nunca vazar o nome armazenado da criança ao solicitante enquanto pendente).
  - `CHECK` imutável: `dependent_link_requests_not_self_check`.
  - Índice único parcial para `(church_id, dependent_person_id, requester_person_id) WHERE status = 'PENDING'`.

---

## API Endpoints

### Self-service em `/api/v1/people` (rotas estáticas declaradas antes de `:id`)

| Método   | Rota                                             | Descrição                                                                                              |
| -------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `GET`    | `/me/family`                                     | Hub unificado **Minha Família** (núcleo, convites recebidos/enviados, solicitações recebidas/enviadas) |
| `POST`   | `/me/family`                                     | Cria núcleo familiar do ator (anexa filhos ativos sem família)                                         |
| `PATCH`  | `/me/family`                                     | Renomeia a família (`SPOUSE`/`RESPONSIBLE`)                                                            |
| `POST`   | `/me/family/leave`                               | Sai da família sem apagar `person_guardians`                                                           |
| `GET`    | `/me/family/invite-candidates`                   | Busca mínima (≥ 3 chars, máx. 15)                                                                      |
| `POST`   | `/me/family/invitations`                         | Cria convite `FAMILY_MEMBER` ou `EXTERNAL_GUARDIAN` (in-app ou código 7 dias)                          |
| `GET`    | `/me/family/invitations/code/:code`              | Prévia de confirmação explícita antes de aceitar código/link                                           |
| `POST`   | `/me/family/invitations/:invitationId/accept`    | Aceita convite in-app                                                                                  |
| `POST`   | `/me/family/invitations/code/:code/accept`       | Aceita convite por código                                                                              |
| `POST`   | `/me/family/invitations/:invitationId/decline`   | Recusa convite in-app                                                                                  |
| `DELETE` | `/me/family/invitations/:invitationId`           | Cancela convite enviado                                                                                |
| `DELETE` | `/me/dependents/:dependentId/guardians/:linkId`  | Revoga responsável externo (nunca `PARENT`)                                                            |
| `POST`   | `/me/dependent-link-requests`                    | Cria solicitação de vínculo sem vazar dados da outra família                                           |
| `POST`   | `/me/dependent-link-requests/:requestId/approve` | Aprova solicitação (com opção `alsoAddToMyFamily`)                                                     |
| `POST`   | `/me/dependent-link-requests/:requestId/reject`  | Recusa solicitação                                                                                     |
| `DELETE` | `/me/dependent-link-requests/:requestId`         | Cancela solicitação enviada                                                                            |

### Admin em `/api/v1/people` (`@Roles(ChurchRole.ADMIN)`)

- `GET /dependent-link-requests`
- `POST /dependent-link-requests/:requestId/approve`
- `POST /dependent-link-requests/:requestId/reject`

### Equipe do Infantil em `/api/v1/kids` (`ADMIN` ou `KidsTeamRole.LEADER`)

- `GET /guardian-candidates`
- `GET /dependent-link-requests`
- `POST /dependent-link-requests/:requestId/approve`
- `POST /dependent-link-requests/:requestId/reject`
- _(reutiliza `POST /children/:childPersonId/guardians` já existente)_

---

## Out of Scope

- Ferramenta de mesclagem (merge) de pessoas/crianças duplicadas (etapa separada).
- Notificações push/e-mail externas (mantém in-app + link/código compartilhável via WhatsApp).
