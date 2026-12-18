# Capability Map: Comuniva — V1 (Ministério de Louvor)

Status: Approved (2026-12-17)  
Referências: [Declaração de Intenção](../docs/intent/comuniva-v1-louvor.md) · [One-Pager Refinado](../docs/ideas/comuniva-v1-louvor.md)

## Módulos da V1

| Module id | Responsabilidade | Depende de | Especificação |
|---|---|---|---|
| `identity` | Base do monorepo (`NestJS + Prisma + React/Vite + Docker/VPS`), contexto da igreja (`church_id`), autenticação Google OAuth (Gmail) + Magic Link/OTP (Supabase Auth), validação JWT desacoplada e papéis globais | — | [SPEC-identity.md](./SPEC-identity.md) |
| `people` | Cadastro mínimo de pessoas/membros da igreja (dados básicos, gênero vocal, vínculo opcional com conta de usuário), funcionando como base compartilhada para futuros módulos | `identity` | [SPEC-people.md](./SPEC-people.md) |
| `worship-team` | Ministério de louvor: instrumentos/funções, habilidades multi-função com prioridade (principal/reserva), papéis no ministério (`LEADER`, `MINISTER`, `MEMBER`) e combinações simultâneas permitidas no mesmo culto | `people` | [SPEC-worship-team.md](./SPEC-worship-team.md) |
| `worship-scheduling` | Cultos do mês, prazo visual, restrições/preferências (obrigatórias vs. preferências escolhidas por membro ou líder; líder pode cadastrar por membros), configuração de vagas (instrumentos + vocais M/F), solver determinístico explicável (opções A/B/C + conflitos), edição livre e cópia para WhatsApp | `worship-team` | [SPEC-worship-scheduling.md](./SPEC-worship-scheduling.md) |
| `worship-repertoire` | Catálogo de canções (letra, link externo de cifra, tom padrão, tons frequentes, referência, tags temáticas), repertório por culto montado ao longo do mês pelo ministro/líder, memória automática do tom preferido por ministro, alerta de repetição recente e cópia para WhatsApp | `worship-scheduling` | [SPEC-worship-repertoire.md](./SPEC-worship-repertoire.md) |

## Ordem de Construção

```text
identity → people → worship-team → worship-scheduling → worship-repertoire
```

## Regras de Fronteira

- **Dependências unidirecionais (sem ciclos):** Um módulo só pode depender de módulos listados antes dele na ordem de construção.
- **Contratos na fronteira do provedor:** O contrato público (endpoints REST, schemas Zod, eventos/serviços exportados no NestJS e interfaces em `packages/shared`) pertence à spec do módulo que provê a capacidade.
- **Um módulo por ciclo:** Cada módulo segue `Specify → Plan → Tasks → Implement` na ordem do mapa antes de passar ao seguinte.

## Capacidades Postergadas (Backlog V2+)

- `members-full` — Gestão completa de membros (células, discipulado, financeiro, relatórios gerais).
- `kids-holyrics` — Check-in do ministério infantil (cadastrados + visitantes) e envio de avisos em tempo real para o telão Holyrics em Windows.
- `other-ministries` — Generalização do motor de escalas para outros ministérios além do louvor.
- `chord-editor` — Editor/transpositor próprio de cifras caso links externos deixem de atender.
- `mobile-app` — Aplicativos nativos iOS/Android em `apps/mobile` consumindo `/api/v1`.
- `multi-tenant-saas` — Onboarding de múltiplas igrejas, seletor de igreja na UI e cobrança.
