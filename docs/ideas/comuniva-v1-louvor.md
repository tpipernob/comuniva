# Comuniva v1 — Ministério de Louvor

Data: 2026-12-17  
Status: Direção refinada e confirmada

## Declaração do Problema

**Como poderíamos** transformar a montagem mensal da escala e do repertório do ministério de louvor em um fluxo rápido, explicável e sem conflitos ocultos para uma equipe pequena (~15 voluntários) — eliminando planilhas e desgaste no WhatsApp — sobre uma arquitetura modular em API REST pronta para crescer para outros módulos, apps móveis e outras igrejas?

## Direção Recomendada

Construir o **Comuniva v1** como um **monorepo TypeScript** com backend **API REST independente em NestJS** (`apps/api`), frontend **web responsivo mobile-first em React + Vite + Tailwind + shadcn/ui** (`apps/web`), contratos/tipos compartilhados (`packages/shared`) e **Supabase** (PostgreSQL com **Prisma ORM** + Auth via **Google OAuth (Gmail)** e **Magic Link/OTP** como alternativa). O projeto começa no plano gratuito para testes reais na igreja, já empacotado com `Dockerfile` / `docker-compose.yml` e configuração 100% via variáveis de ambiente para migrar para uma VPS própria sem retrabalho.

O backend nasce organizado em módulos de domínio desacoplados (`identity`, `people`, `worship-team`, `worship-scheduling`, `worship-repertoire` — prontos para receber `kids/holyrics` no futuro) e com `church_id` desde o dia 1, mantendo zero acoplamento com o frontend para futuros aplicativos móveis (`apps/mobile`).

O coração do produto é um **motor determinístico e explicável de geração de escalas** em TypeScript puro (100% testável sem banco), desenhado para a realidade de igrejas com equipes pequenas: músicos **multi-função** com prioridade (principal/reserva) e regras de combinações simultâneas permitidas, separação explícita entre **restrições obrigatórias (duras)** e **preferências (suaves)** — configuráveis tanto pelo membro quanto pelo líder (que também pode cadastrar restrições em nome dos membros) —, prazo visual sem bloqueio rígido, geração de **2–3 opções de escala (A/B/C)** com diagnóstico claro de conflitos/lacunas e edição livre pelo líder.

Na ponta do uso semanal, o **repertório inteligente** fecha o ciclo: cada canção possui letra, link externo de cifra (ex.: Google Docs), tom padrão, tons frequentes, link de referência e tags temáticas (_"música lenta"_, _"morte de cristo"_, _"santa ceia"_, _"música celebração"_). Ao longo do mês, o ministro escalado (ou o líder) monta as canções do seu culto com **memória automática do tom que costuma cantar** e **alerta de repetição recente**, além de um botão de **1 clique para copiar escala e repertório formatados para o WhatsApp**.

## Premissas-Chave para Validar

- [ ] **Qualidade real do solver com regras da igreja:** O modelo de restrições obrigatórias vs. preferências + multi-função realmente gera escalas que o líder aprova com poucos ajustes — _como testar:_ simular 2 meses passados reais da igreja com as restrições verdadeiras da equipe antes de ir para produção.
- [ ] **Ritmo de desenvolvimento solo com v1 completa + monorepo NestJS:** O escopo completo (solver A/B/C + multi-função + repertório com memória de tom/repetição + 2 deploys) cabe em um ritmo sustentável — _como testar:_ dividir a implementação em fatias verticais entregáveis por módulo e testar cada fatia com dados reais da igreja.
- [ ] **Acesso sem atrito no celular:** Login via Google OAuth (Gmail) e Magic Link/OTP no navegador mobile funciona bem para os ~15 voluntários — _como testar:_ validar o login no celular com 3 pessoas da equipe assim que a autenticação estiver de pé.
- [ ] **Hospedagem gratuita inicial e portabilidade para VPS:** O comportamento de _cold start_ no plano gratuito é aceitável nos testes iniciais e o empacotamento Docker sobe limpo na VPS quando necessário — _como testar:_ testar o build e boot via `docker-compose` localmente e medir o tempo de resposta no provedor gratuito escolhido.

## Escopo do MVP (v1 Completa)

**O que ENTRA:**

- **Fundação modular (`identity` + `people` + `worship-team`):** Contexto de igreja (`church_id`), cadastro mínimo de membros, gênero vocal (masculino/feminino), papéis (líder, ministro, membro), funções/instrumentos com prioridade (principal/reserva) e combinações simultâneas permitidas no mesmo culto.
- **Autenticação flexível:** Login com **Google (Gmail / OAuth)** como opção principal + **e-mail (Magic Link/OTP)** como alternativa via Supabase Auth, com camada fina de validação JWT no NestJS para portabilidade futura.
- **Coleta mensal mobile-first:** Calendário dos cultos do mês com **prazo visual** (sem trava rígida) para cada membro informar restrições e preferências (_não posso no dia X_, _máx. N vezes no mês_, _sempre junto com pessoa Y_), escolhendo se cada regra é **obrigatória (dura)** ou **preferência (suave)**. O **líder também pode cadastrar/editar restrições em nome de qualquer membro**.
- **Configuração mensal + Solver explicável (A/B/C):** Líder escolhe cultos do mês, instrumentos disponíveis e quantidade ideal de vocais (masculinos/femininos); motor gera até 2–3 opções válidas de escala, explica conflitos/vagas descobertas e sugere flexibilizações; líder escolhe e ajusta livremente.
- **Repertório inteligente:** Catálogo de canções (letra, link externo de cifra, tom padrão, tons frequentes, link de referência, tags temáticas); após a escala, o ministro escalado do culto (ou o líder) monta o repertório ao longo do mês com escolha de tom (padrão ou específico), memória automática do tom preferido por ministro e alerta de música tocada recentemente.
- **Integração leve com WhatsApp:** Botão de 1 clique para copiar escala mensal ou repertório do culto já formatado (com músicas, tons e links das cifras/referências).
- **API REST documentada (`/api/v1`):** OpenAPI/Swagger gerado pelo NestJS, pronto para consumo web hoje e mobile amanhã, com `Dockerfile` e `docker-compose.yml` prontos para VPS.

## O que NÃO Vamos Fazer na v1 (e Por Quê)

- **Editor/transpositor próprio de cifras** — links externos (Google Docs, etc.) resolvem a necessidade imediata sem adicionar meses de complexidade de parsing/edição musical.
- **Gestão completa de membros (células, financeiro, dízimos, discipulado)** — entra depois como evolução natural do módulo `people`, sem atrasar o ganho real no louvor.
- **Ministério infantil e integração com Holyrics (PC Windows)** — módulo independente planejado para a próxima fase; a arquitetura modular já deixa o caminho preparado.
- **Outros ministérios além do louvor** — validar primeiro o motor de escalas no ministério mais complexo (instrumentos + vocais M/F + repertório) antes de generalizar.
- **Aplicativos móveis nativos (iOS/Android)** — web responsivo resolve no celular hoje; a API REST NestJS + monorepo já prepara o terreno para `apps/mobile` depois.
- **Telas de multi-igreja, onboarding SaaS e cobrança** — o banco nasce multi-igreja (`church_id`), mas a interface da v1 foca 100% na igreja local.
- **Envio automático via API oficial do WhatsApp (Meta Business)** — exige aprovação, custo por mensagem e manutenção; copiar formatado em 1 clique entrega valor imediato a custo zero.

## Decisões Fechadas

1. **Stack:** Monorepo TypeScript (`apps/api` em NestJS + Prisma + PostgreSQL/Supabase; `apps/web` em React + Vite + Tailwind + shadcn/ui; `packages/shared`).
2. **Autenticação:** Google OAuth (Gmail) + Magic Link/OTP por e-mail via Supabase Auth, com validação JWT desacoplada no NestJS.
3. **Hospedagem:** Início no plano gratuito para validação real, com `Dockerfile` / `docker-compose.yml` e config por env vars prontos para migração para VPS própria.
4. **Severidade das regras:** Tanto o membro quanto o líder escolhem se cada restrição/preferência é obrigatória (dura) ou preferência (suave); o líder pode cadastrar/editar restrições para os membros.
5. **Fechamento do mês:** Prazo apenas visual; o líder gera e edita a escala livremente quando quiser.
