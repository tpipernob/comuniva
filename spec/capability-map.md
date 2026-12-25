# Capability Map: Comuniva — V1 (Louvor) & V2 (Ministério Infantil + Holyrics)

Status: V1 Concluída (2026-12-17) · V2 Concluída (2026-12-20)  
Referências: [Intenção V1](../docs/intent/comuniva-v1-louvor.md) · [One-Pager V1](../docs/ideas/comuniva-v1-louvor.md) · [Intenção V2](../docs/intent/comuniva-v2-kids-holyrics.md)

## Módulos da V1 (Ministério de Louvor — Concluída)

| Module id            | Responsabilidade                                                                                                                                                                                                                                                                                          | Depende de           | Especificação                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------- |
| `identity`           | Base do monorepo (`NestJS + Prisma + React/Vite + Docker/VPS`), contexto da igreja (`church_id`), autenticação Google OAuth (Gmail) + Magic Link/OTP (Supabase Auth), validação JWT desacoplada e papéis globais                                                                                          | —                    | [SPEC-identity.md](./SPEC-identity.md)                     |
| `people`             | Cadastro mínimo de pessoas/membros da igreja (dados básicos, gênero vocal, vínculo opcional com conta de usuário), funcionando como base compartilhada para futuros módulos                                                                                                                               | `identity`           | [SPEC-people.md](./SPEC-people.md)                         |
| `worship-team`       | Ministério de louvor: instrumentos/funções, habilidades multi-função com prioridade (principal/reserva), papéis no ministério (`LEADER`, `MINISTER`, `MEMBER`) e combinações simultâneas permitidas no mesmo culto                                                                                        | `people`             | [SPEC-worship-team.md](./SPEC-worship-team.md)             |
| `worship-scheduling` | Cultos do mês, prazo visual, restrições/preferências (obrigatórias vs. preferências escolhidas por membro ou líder; líder pode cadastrar por membros), configuração de vagas (instrumentos + vocais M/F), solver determinístico explicável (opções A/B/C + conflitos), edição livre e cópia para WhatsApp | `worship-team`       | [SPEC-worship-scheduling.md](./SPEC-worship-scheduling.md) |
| `worship-repertoire` | Catálogo de canções (letra, link externo de cifra, tom padrão, tons frequentes, referência, tags temáticas), repertório por culto montado ao longo do mês pelo ministro/líder, memória automática do tom preferido por ministro, alerta de repetição recente e cópia para WhatsApp                        | `worship-scheduling` | [SPEC-worship-repertoire.md](./SPEC-worship-repertoire.md) |

## Módulos da V2 (Ministério Infantil + Holyrics — Concluída)

| Module id                             | Responsabilidade                                                                                                                                                                                                                                                                                                                                                                                                                                               | Depende de                | Especificação                                                                         |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------- |
| `people-family` _(delta em `people`)_ | Evolução neutra e compartilhada da fundação `people`: `birthDate`, classificação simples de vínculo com a igreja (pessoa da igreja vs. visitante), vínculos criança ↔ responsáveis (parentesco/autorização de retirada), autogestão de filhos pelos pais em `/profile` (com alerta suave anti-duplicidade) e vinculação de 2º responsável pela liderança/equipes autorizadas _(incorporada em [SPEC-people.md](./SPEC-people.md))_                             | `people`                  | [SPEC-people-family.md](./SPEC-people-family.md) · [SPEC-people.md](./SPEC-people.md) |
| `kids-checkin`                        | Equipe e papéis do infantil (`LEADER`, `VOLUNTEER`), perfil complementar da criança (alergias, cuidados médicos, observações internas), salas configuráveis por igreja e faixa etária, sessões de check-in/check-out por culto (cadastrados + visitantes sem login), código único do culto + envio gratuito via `wa.me`/cópia, histórico básico de presença, política de privacidade configurável por `ADMIN`, fila de avisos e tela web **Central de Avisos** | `people`, `people-family` | [SPEC-kids-checkin.md](./SPEC-kids-checkin.md)                                        |
| `holyrics-bridge`                     | Pareamento seguro por token de dispositivo (`ADMIN`), endpoints de consumo/confirmação de avisos pendentes (outbound HTTPS sem abrir porta no roteador) + heartbeat de status no Comuniva, e micro-agente local leve para Windows (`apps/holyrics-bridge`) integrado à API Local gratuita do Holyrics (`localhost`)                                                                                                                                            | `kids-checkin`            | [SPEC-holyrics-bridge.md](./SPEC-holyrics-bridge.md)                                  |

## Ordem de Construção

```text
V1: identity → people → worship-team → worship-scheduling → worship-repertoire
V2: people → people-family (delta) → kids-checkin → holyrics-bridge
```

## Regras de Fronteira

- **Dependências unidirecionais (sem ciclos):** Um módulo só pode depender de módulos listados antes dele na ordem de construção.
- **Contratos na fronteira do provedor:** O contrato público (endpoints REST, schemas Zod, eventos/serviços exportados no NestJS e interfaces em `packages/shared`) pertence à spec do módulo que provê a capacidade.
- **Um módulo por ciclo:** Cada módulo segue `Specify → Plan → Tasks → Implement` na ordem do mapa antes de passar ao seguinte.
- **Evoluções aditivas por Delta Spec:** Mudanças em módulos já entregues (como `people-family` sobre `people`) usam uma delta spec própria e são incorporadas à spec original após a entrega.

## Capacidades Postergadas (Backlog V3+)

- `members-full` — Gestão completa de membros (células, discipulado, financeiro, relatórios gerais), estendendo `people` + `people-family`.
- `other-ministries` — Generalização do motor de escalas para outros ministérios além do louvor (incluindo escala de voluntários do infantil).
- `chord-editor` — Editor/transpositor próprio de cifras caso links externos deixem de atender.
- `mobile-app` — Aplicativos nativos iOS/Android em `apps/mobile` consumindo `/api/v1`.
- `multi-tenant-saas` — Onboarding de múltiplas igrejas, seletor de igreja na UI e cobrança.
