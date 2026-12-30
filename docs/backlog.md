# Backlog de Solicitações de Alteração

Documento central para registrar pedidos de usuários, melhorias e ajustes identificados durante o uso do Comuniva para priorização e execução futura.

> Grandes módulos ou expansões estruturais (ex.: `members-full`, `kids-holyrics`, `mobile-app`) continuam acompanhados em [spec/capability-map.md](../spec/capability-map.md).

## Como usar

- Cada solicitação recebe um ID sequencial no formato `BL-XXX` (`BL-001`, `BL-002`, ...).
- **Tipos:** `Melhoria`, `Ajuste`, `Correção`, `Nova funcionalidade`.
- **Prioridades:** `A definir`, `Baixa`, `Média`, `Alta`, `Crítica`.
- **Status:** `Novo`, `Triado`, `Planejado`, `Em andamento`, `Concluído`, `Descartado`.

## Resumo

| ID                                                                                                              | Data       | Módulo               | Tipo                | Título                                                                                       | Prioridade | Status       |
| --------------------------------------------------------------------------------------------------------------- | ---------- | -------------------- | ------------------- | -------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [BL-001](#bl-001--adicionar-mais-de-uma-música-por-vez-ao-repertório-do-culto)                                  | 2026-12-18 | `worship-repertoire` | Melhoria            | Adicionar mais de uma música por vez ao repertório do culto                                  | A definir  | Concluído    |
| [BL-002](#bl-002--exibir-apenas-crianças-na-lista-de-check-in-do-infantil)                                      | 2026-12-21 | `kids-checkin`       | Correção            | Exibir apenas crianças na lista de check-in do infantil                                      | A definir  | Concluído    |
| [BL-003](#bl-003--permitir-excluir-ou-editar-check-in-feito-erroneamente)                                       | 2026-12-21 | `kids-checkin`       | Melhoria            | Permitir excluir ou editar check-in feito erroneamente                                       | A definir  | Concluído    |
| [BL-004](#bl-004--permitir-escolher-o-único-culto-disponível-nas-restrições-da-escala-do-louvor)                | 2026-12-26 | `worship-scheduling` | Melhoria            | Permitir escolher o único culto disponível nas restrições da escala do louvor                | A definir  | Concluído    |
| [BL-005](#bl-005--melhorar-a-gestão-de-configuração-de-vagas-da-escala-mensal-do-louvor)                        | 2026-12-26 | `worship-scheduling` | Melhoria            | Melhorar a gestão de configuração de vagas da escala mensal do louvor                        | A definir  | Concluído    |
| [BL-006](#bl-006--permitir-selecionar-mais-de-um-dia-de-uma-vez-como-restrição-de-comparecimento)               | 2026-12-26 | `worship-scheduling` | Melhoria            | Permitir selecionar mais de um dia de uma vez como restrição de comparecimento               | A definir  | Concluído    |
| [BL-007](#bl-007--melhorar-o-nome-tag-das-músicas)                                                              | 2026-12-26 | `worship-repertoire` | Ajuste              | Melhorar o nome Tag das músicas                                                              | A definir  | Concluído    |
| [BL-008](#bl-008--ocultar-agenda-do-louvor-na-tela-inicial-para-quem-não-é-do-louvor)                           | 2026-12-26 | `worship-scheduling` | Correção            | Ocultar agenda do louvor na tela inicial para quem não é do louvor                           | A definir  | Concluído    |
| [BL-009](#bl-009--criar-central-de-eventos-para-visualização-da-agenda-da-igreja)                               | 2026-12-26 | `events`             | Nova funcionalidade | Criar central de eventos para visualização da agenda da igreja                               | A definir  | Novo         |
| [BL-010](#bl-010--criar-ícone-do-aplicativo-e-adicionar-favicon)                                                | 2026-12-26 | `web`                | Melhoria            | Criar ícone do aplicativo e adicionar favicon                                                | A definir  | Concluído    |
| [BL-011](#bl-011--gerar-imagem-png-organizada-da-escala-de-louvor)                                              | 2026-12-27 | `worship-scheduling` | Nova funcionalidade | Gerar imagem (PNG) organizada da escala de louvor                                            | A definir  | Concluído    |
| [BL-012](#bl-012--iniciar-e-finalizar-o-culto-no-kids-de-maneira-automática)                                    | 2026-12-28 | `kids-checkin`       | Melhoria            | Iniciar e finalizar o culto no kids de maneira automática                                    | A definir  | Concluído    |
| [BL-013](#bl-013--sugerir-sala-automaticamente-pela-idade-e-confirmar-divergências-de-faixa-etária-no-check-in) | 2026-12-28 | `kids-checkin`       | Melhoria            | Sugerir sala automaticamente pela idade e confirmar divergências de faixa etária no check-in | A definir  | Concluído    |
| [BL-014](#bl-014--autogestão-de-família-convites-de-cônjugeresponsável-e-solicitação-de-vínculo-de-filhos)      | 2026-12-28 | `people` / `kids`    | Melhoria            | Autogestão de família, convites de cônjuge/responsável e solicitação de vínculo de filhos    | Alta       | Concluído    |
| [BL-015](#bl-015--filtrar-e-buscar-pessoas-por-vaga-com-opção-de-exceção-e-troca-direta-na-edição-da-escala)    | 2026-12-29 | `worship-scheduling` | Melhoria            | Filtrar e buscar pessoas por vaga com opção de exceção e troca direta na edição da escala    | A definir  | Concluído    |
| [BL-016](#bl-016--permitir-fazer-check-in-de-várias-crianças-ao-mesmo-tempo)                                    | 2026-12-29 | `kids-checkin`       | Melhoria            | Permitir fazer check-in de várias crianças ao mesmo tempo                                    | A definir  | Concluído    |
| [BL-017](#bl-017--facilitar-a-chegada-do-voluntário-ao-check-in-com-links-curtos-qr-codes-e-atalho-na-home)     | 2026-12-29 | `kids-checkin`       | Melhoria            | Facilitar a chegada do voluntário ao check-in com links curtos, QR Codes e atalho na Home    | A definir  | Concluído |
| [BL-018](#bl-018--alterar-nome-da-plataforma-de-comuniva-para-comunar-rebrand)                                   | 2026-12-30 | `geral`              | Ajuste              | Alterar nome da plataforma de Comuniva para Comunar (rebrand)                                | Alta       | Em andamento |
| [BL-019](#bl-019--permitir-ao-admin-personalizar-metadados-públicos-prévia-de-link-e-fotos-da-igreja)           | 2026-12-30 | `identity` / `web`   | Nova funcionalidade | Permitir ao ADMIN personalizar metadados públicos, prévia de link e fotos da igreja          | Alta       | Novo         |
| [BL-019](#bl-019--integrar-escalas-louvor-e-infantil-e-eventos-da-igreja-com-o-google-agenda)                   | 2026-12-30 | `events` / `escalas` | Nova funcionalidade | Integrar escalas (Louvor e Infantil) e eventos da igreja com o Google Agenda                 | A definir  | Novo         |

---

## Itens Detalhados

### BL-001 — Adicionar mais de uma música por vez ao repertório do culto

- **Data:** 2026-12-18
- **Solicitante:** A informar
- **Módulo:** `worship-repertoire`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Permitir selecionar e adicionar múltiplas músicas de uma só vez ao montar o repertório de um culto. Hoje, na caixa de seleção de músicas, só é possível selecionar e adicionar uma música por vez.

### BL-002 — Exibir apenas crianças na lista de check-in do infantil

- **Data:** 2026-12-21
- **Solicitante:** A informar
- **Módulo:** `kids-checkin`
- **Tipo:** Correção
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Filtrar a lista exibida durante o check-in do Ministério Infantil para mostrar apenas crianças. Atualmente, a lista está sendo populada também com adultos, o que não faz sentido para o fluxo de check-in infantil.

### BL-003 — Permitir excluir ou editar check-in feito erroneamente

- **Data:** 2026-12-21
- **Solicitante:** A informar
- **Módulo:** `kids-checkin`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Permitir cancelar check-in realizado erroneamente para crianças cadastradas e cancelar ou editar os dados (criança, responsável, alergias, sala e observação) para crianças visitantes.

### BL-004 — Permitir escolher o único culto disponível nas restrições da escala do louvor

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `worship-scheduling`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Permitir que o membro (ou o líder em nome dele) informe, nas restrições da escala mensal do Ministério de Louvor, o único culto em que estará disponível no mês, em vez de precisar marcar individualmente todos os demais cultos como indisponíveis. Resolvido em conjunto com `BL-006` via seleção múltipla de cultos com checkboxes e atalhos **"Selecionar todos"**, **"Inverter seleção"** (basta marcar o único culto disponível e inverter) e **"Limpar"**, desabilitando cultos já cadastrados e persistindo de forma atômica em `POST /api/v1/worship-scheduling/schedules/:id/constraints/batch`.

### BL-005 — Melhorar a gestão de configuração de vagas da escala mensal do louvor

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `worship-scheduling`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Aprimorar o fluxo e a usabilidade da gestão de configuração de vagas para o Ministério de Louvor na escala do mês, facilitando o ajuste e a manutenção das vagas padrão e das vagas por culto. Implementado no frontend com nomenclatura revisada (**"Formação padrão"**, **"Nova escala"**, **"Editar detalhes do mês"**), botão único **"+ Adicionar cultos"** unificando _Culto avulso_ e _Cultos semanais_ (com prévia ao vivo das datas do mês), steppers **`− / +`** agrupados por categoria com total da formação descontando a sobreposição Ministro/Vocal, opção opcional (desmarcada por padrão) de aplicar a Formação padrão aos cultos do mês selecionado ao salvar (removendo o botão solto _"Aplicar vagas padrão"_), atalho **"Restaurar formação padrão"** na edição de um culto, remoção do select técnico _"Vagas iniciais dos cultos"_ em Nova escala e movimentação de **"Copiar mês p/ WhatsApp"** para a aba _Montar Escala_ na visão de gerentes.

### BL-006 — Permitir selecionar mais de um dia de uma vez como restrição de comparecimento

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `worship-scheduling`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Permitir que o membro (ou o líder em nome dele) selecione múltiplos dias/cultos de uma só vez ao registrar restrições de comparecimento na escala mensal do Ministério de Louvor, evitando precisar cadastrar uma restrição por vez. Implementado com lista de checkboxes para `UNAVAILABLE_SERVICE` na criação, atalhos **"Selecionar todos"**, **"Inverter seleção"** e **"Limpar"**, badge **"Já cadastrado"** nos cultos desabilitados e endpoint atômico `POST /api/v1/worship-scheduling/schedules/:id/constraints/batch` (edição individual preservada).

### BL-007 — Melhorar o nome Tag das músicas

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `worship-repertoire`
- **Tipo:** Ajuste
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Revisar e melhorar o rótulo "Tag" utilizado para classificar as músicas no módulo de repertório do louvor, adotando um termo mais claro e intuitivo para os usuários da igreja. Rótulo atualizado para **"Tema" / "Temas"** em toda a interface, mensagens de validação e descrições/erros da API, mantendo intactos os identificadores internos, rotas e banco de dados.

### BL-008 — Ocultar agenda do louvor na tela inicial para quem não é do louvor

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `worship-scheduling`
- **Tipo:** Correção
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** A agenda do Ministério de Louvor está aparecendo na tela inicial para todos os usuários, inclusive para quem não faz parte do ministério de louvor. A exibição deve ser restrita apenas aos usuários vinculados ao ministério de louvor (ou com permissão aplicável). Resolvido durante a atualização da gestão de usuários.

### BL-009 — Criar central de eventos para visualização da agenda da igreja

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `events`
- **Tipo:** Nova funcionalidade
- **Prioridade:** A definir
- **Status:** Novo
- **Descrição:** Criar uma Central de Eventos no aplicativo para cadastrar os próximos eventos da igreja e permitir que as pessoas consultem a agenda geral de forma centralizada. Os eventos cadastrados devem aparecer na tela inicial (primeira página) como um calendário de próximos eventos. Como evolução futura, permitir que os usuários se inscrevam nos eventos.

### BL-010 — Criar ícone do aplicativo e adicionar favicon

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `web`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Criar um ícone próprio para o Comuniva e configurá-lo como favicon (e ícones de atalho/aplicativo) na aplicação web. Implementado com o monograma **Opção A ("C" + Cruz)** em `#16324f`, `#ffffff` e `#c67d3b`: `favicon.svg`, `favicon.ico` (16×16 e 32×32), `apple-touch-icon.png` (180×180), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `site.webmanifest` em modo `standalone`, cartão Open Graph `og-image.png` (1200×630) personalizado para **"Comuniva — Igreja Missionária de Paranavaí"** e componente reutilizável `<BrandMark />` aplicado na barra lateral, topo mobile e tela de login.

### BL-011 — Gerar imagem (PNG) organizada da escala de louvor

- **Data:** 2026-12-27
- **Solicitante:** A informar
- **Módulo:** `worship-scheduling`
- **Tipo:** Nova funcionalidade
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Gerar imagem PNG organizada (alta resolução 2× via HTML5 Canvas 2D, sem novas dependências e carregada sob demanda via `React.lazy`) além do formato de texto para WhatsApp. Suporta **escala completa do mês** (alternando entre **Cards por culto** e **Tabela Funções × Cultos** com quebra automática em blocos balanceados de até 5 colunas) e **card de culto individual**, temas **Claro** e **Escuro** na identidade visual do Comuniva (nome da igreja + monograma + "Escala de Louvor"), opção de **mostrar ou ocultar vagas em aberto** e modal de prévia com botões **Baixar PNG**, **Copiar imagem** e **Compartilhar** (Web Share API quando suportado). Disponível para gerentes (em _Montar Escala_) e para membros (quando a escala está _Publicada_).

### BL-012 — Iniciar e finalizar o culto no kids de maneira automática

- **Data:** 2026-12-28
- **Solicitante:** A informar
- **Módulo:** `kids-checkin`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Permitir que o culto (sessão de check-in) no Ministério Infantil seja iniciado e finalizado automaticamente conforme a programação/horário configurado, reduzindo a necessidade de abertura e encerramento manuais a cada culto.
- **Escopo definido (triagem):**
  - **Grade semanal recorrente:** configurada na aba **Configuração** de `/kids` por `ADMIN` e `LEADER` do Infantil (`canManageKids`), permitindo múltiplos cultos no mesmo dia, ativar/pausar cada regra e sempre calculada no `timezone` da igreja (`America/Sao_Paulo`).
  - **Campos por regra:** título, dia da semana, horário do culto (`startTime`), antecedência de abertura da recepção (ex.: `30 min antes`, com prévia clara na tela) e horário de encerramento previsto (`autoCloseTime`).
  - **Abertura e prevenção de duplicidade:** em **Culto & Salas**, quando não houver culto aberto, exibir o próximo culto programado com botão **Abrir agora** (antecipando a mesma ocorrência sem duplicar no horário programado), mantendo **Abrir culto avulso** com horário opcional de encerramento automático. Trava única por ocorrência `(scheduleId, sessionDate)`: encerrar manualmente antes da hora nunca reabre aquela ocorrência no mesmo dia.
  - **Encerramento automático em 2 estágios:** fecha imediatamente no horário previsto se houver `0` crianças presentes; se houver crianças presentes (`CHECKED_IN`), mantém aberto com aviso visual aguardando retirada e fecha automaticamente logo após o último check-out ou ao atingir o teto máximo de segurança (`+2h` após o encerramento previsto, deslocado junto em caso de prorrogação), cancelando alertas pendentes (`PENDING`/`DISPLAYED`) e preservando o registro real sem fabricar check-out falso.
  - **Histórico limpo:** sessões automáticas encerradas com `0` check-ins no total (ex.: feriado ou culto cancelado) não poluem o Histórico (ocultadas/descartadas da listagem mantendo o bloqueio de reabertura da ocorrência).
  - **Controles manuais durante o culto (`canOperateKids`):** voluntários, líderes e admins podem **Abrir agora**, **Prorrogar +30 min** e **Encerrar manualmente**.
  - **Arquitetura (sem custo extra no Google Cloud Run):** reconciliação automática sob demanda nos endpoints do Infantil e da ponte Holyrics com trava/constraint única no banco, compatível com scale-to-zero e múltiplas instâncias. Ver [spec/SPEC-kids-auto-sessions.md](../spec/SPEC-kids-auto-sessions.md).

### BL-013 — Sugerir sala automaticamente pela idade e confirmar divergências de faixa etária no check-in

- **Data:** 2026-12-28
- **Solicitante:** A informar
- **Módulo:** `kids-checkin`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Evitar que crianças sejam cadastradas ou movidas por engano para salas incompatíveis com a idade (ex.: criança de 4 anos no Berçário). Implementada sugestão automática da sala pela idade nos 4 fluxos (**Visitante expresso**, **Cadastrados**, **Editar visitante** e **Trocar sala durante o culto**), campo **Sala** iniciando vazio quando não há sugestão (sem cair silenciosamente na 1ª sala), **idade aproximada obrigatória** no Visitante expresso, confirmação amigável com botões **"Usar [Sala sugerida]"** e **"Manter/Mover para [Sala] mesmo assim"** em caso de divergência, respeito à **"Sala padrão"** (`defaultRoomId` exposto em `KidsCheckinDto`) sem alerta repetido e selo discreto **"Fora da faixa"** no card da criança presente.

### BL-014 — Autogestão de família, convites de cônjuge/responsável e solicitação de vínculo de filhos

- **Data:** 2026-12-28
- **Solicitante:** A informar
- **Módulo:** `people` / `kids-checkin`
- **Tipo:** Melhoria
- **Prioridade:** Alta
- **Status:** Concluído
- **Descrição:** Unificar a experiência **Minha Família** em `/profile` permitindo que membros criem e gerenciem seu núcleo familiar (criação híbrida: botão explícito + automática ao cadastrar 1º filho ou convidar cônjuge), convidem cônjuge/responsável ou responsável externo via busca in-app ou código/link de 7 dias para WhatsApp, sincronizem automaticamente `SPOUSE`/`RESPONSIBLE` ↔ `CHILD` em `person_guardians`, unifiquem famílias solo com aviso, solicitem vínculo no alerta de duplicidade sem vazamento de dados, e exponham UI de vincular 2º responsável e fila de solicitações pendentes para Líder do Infantil (`/kids`) e Admin (`/people`). Ver [spec/SPEC-people-family-self-service.md](../spec/SPEC-people-family-self-service.md).

### BL-015 — Filtrar e buscar pessoas por vaga com opção de exceção e troca direta na edição da escala

- **Data:** 2026-12-29
- **Solicitante:** A informar
- **Módulo:** `worship-scheduling`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Facilitar a seleção e substituição de pessoas na edição manual da escala do Ministério de Louvor. Substituído o `<select>` nativo por um combobox com busca (sem diferenciar caixa/acentos, pesquisando por nome exibido e nome completo), ordenação alfabética consistente (`pt-BR`) por `displayName ?? fullName` em toda a tela de escalas (corrigindo a ordem anterior baseada em `fullName`), agrupamento em **Titulares** (`PRIMARY`) e **Reservas** (`SECONDARY`) filtrados pela vaga (e por gênero vocal ao clicar em chips de vaga de Vocal com gênero, com botão **"Ver todos os gêneros"**), botão fixo **"Mostrar outras pessoas (exceção)"** preservando o termo buscado, sinais compactos por pessoa (carga mensal, função já ocupada no culto, alertas não-bloqueantes de indisponibilidade/limite e bloqueio de duplicata como `Já nesta função`/`Atual`) e ação direta **"Trocar"** em cada pessoa já escalada via endpoint atômico `PATCH /api/v1/worship-scheduling/schedules/:id/services/:serviceId/assignments/:assignmentId`.

### BL-016 — Permitir fazer check-in de várias crianças ao mesmo tempo

- **Data:** 2026-12-29
- **Solicitante:** A informar
- **Módulo:** `kids-checkin`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Permitir selecionar e realizar o check-in de várias crianças ao mesmo tempo (em lote) no Ministério Infantil. O fluxo individual atual — baseado na entrega da criança pelos pais na recepção e emissão de código de retirada — atende bem às crianças menores, mas não se encaixa tão bem na realidade das crianças maiores, que muitas vezes chegam direto à sala e podem ser registradas em grupo de forma mais ágil.
- **Escopo definido (triagem):**
  - **Modo configurável por sala (`checkinMode`):** `PICKUP_CODE` (**Com código de retirada**, padrão das salas existentes) vs. `ATTENDANCE` (**Chamada — presença em lote**, padrão do preset `Juniores 9–11`, tudo editável por sala). Check-in em lote fica restrito às salas `ATTENDANCE`.
  - **Entrada em lote ("Fazer chamada"):** botão dedicado em **Culto & Salas** ao filtrar uma sala `ATTENDANCE` e aba **"Chamada (em lote)"** em `+ Novo Check-in`, já filtrada pelas crianças da sala (`defaultRoomId`/faixa etária) com busca, checkboxes, **Selecionar todos / Limpar**, **"Mostrar outras crianças"**, confirmação única de divergência etária (`BL-013`) e **"Confirmar presença (N)"** (sem código `#XX` e sem recibo).
  - **Visitante expresso em modo `ATTENDANCE`:** nome e telefone do responsável opcionais (mantidos para preenchimento quando houver) e sem tela de recibo; em salas `PICKUP_CODE`, responsável continua obrigatório.
  - **Saída rápida, troca de sala e encerramento:** card `ATTENDANCE` sem `#XX` e com botão **"Registrar saída"** em 1 clique (opcional). Check-ins `ATTENDANCE` não travam o encerramento automático (`isAwaitingCheckoutClose`) nem manual (`SESSION_HAS_ACTIVE_CHECKINS`), contando apenas `pendingPickupCheckinsCount`, mas permanecem contabilizados no Histórico. Mover de `ATTENDANCE` → `PICKUP_CODE` gera `#XX` na hora e exibe para envio aos pais; mover de `PICKUP_CODE` → `ATTENDANCE` preserva o código histórico.
  - **Telão e visão dos pais:** alertas para check-ins sem código (`pickupCode: null`, compatível com `holyrics-bridge`) usam o **primeiro nome da criança** mesmo em `CODE_ONLY`, sem sobrenome nem motivo interno. Em **Meus filhos**, o card exibe a sala e cuidados sem caixa de código de retirada.
  - **Endpoint atômico:** `POST /api/v1/kids/sessions/:sessionId/checkins/batch` (sem incrementar `nextPickupNumber` e ignorando duplicatas já presentes). Ver [spec/SPEC-kids-batch-checkin.md](../spec/SPEC-kids-batch-checkin.md).

### BL-017 — Facilitar a chegada do voluntário ao check-in com links curtos, QR Codes e atalho na Home

- **Data:** 2026-12-29
- **Solicitante:** A informar
- **Módulo:** `kids-checkin`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Reduzir o atrito na chegada do voluntário do Ministério Infantil ao culto (usando celular pessoal com login individual), levando-o em 0–1 toque diretamente ao início do processo de check-in ou chamada na sala correta.
- **Escopo definido (triagem):**
  - **Preservação de destino no login:** preservar a rota de destino original (`/checkin` ou `/checkin/:sala`) através de todos os fluxos de autenticação (Google OAuth, Microsoft OAuth, Magic Link e OTP), corrigindo o redirecionamento fixo para `/` em `/auth/callback`, com aviso contextual discreto na tela de login.
  - **Links curtos dedicados:** `/checkin` (Recepção geral — pré-selecionando automaticamente a sala do voluntário caso esteja escalado hoje em exatamente 1 sala ativa via `kids-scheduling`) e `/checkin/:sala` (específico por sala, aceitando `slug` amigável e `id` da sala para que QR Codes impressos não quebrem ao renomear a sala).
  - **Abertura automática do check-in/chamada e casos de borda:** com culto aberto, abre automaticamente o formulário adequado (`Fazer chamada` em modo `ATTENDANCE` ou `Novo Check-in` em `PICKUP_CODE`/Recepção) com fechamento em 1 toque para ver a lista da sala; sem culto aberto ainda, destaca o botão **"Abrir [Culto de hoje] e iniciar check-in"** (ou culto avulso) abrindo o check-in logo após confirmar. Redirecionamento inteligente por perfil: `MEDIA` → `/kids/alerts`, pais → **Meus filhos**, membro sem vínculo → card amigável com atalho para `/profile`.
  - **Atalho de 1 toque na Home e PWA:** faixa de destaque no topo da Tela Inicial (visível em _Minha agenda_ e _Visão liderança_, inclusive para quem também é do Louvor) quando há culto Infantil aberto agora ou quando o voluntário está escalado hoje, além de `shortcuts` no `site.webmanifest`.
  - **Modal "QR Codes e Links" (zero novas dependências e sem migration):** acessível a toda a equipe operacional (`canOperateKids`) em `/kids` e à liderança (`canManageKids`) na aba **Salas** de `/kids/team`, com geração lazy-loaded em Canvas 2D de placa PNG pronta para impressão (Recepção geral + cada sala ativa), **Copiar link**, **Enviar no WhatsApp** e **Imprimir todas as placas**. Ver [spec/SPEC-kids-checkin-shortcuts.md](../spec/SPEC-kids-checkin-shortcuts.md).

### BL-018 — Alterar nome da plataforma de Comuniva para Comunar (rebrand)

- **Data:** 2026-12-30
- **Solicitante:** A informar
- **Módulo:** `geral`
- **Tipo:** Ajuste
- **Prioridade:** Alta
- **Status:** Em andamento
- **Descrição:** Substituir o nome da plataforma de **Comuniva** para **Comunar** devido à colidência direta no segmento de software para igrejas: o domínio `www.comuniva.com.br` pertence à **Comuniva Tecnologia Ltda** (CNPJ `68.103.507/0001-04`, ativa desde 20/07/2026), com pedidos de registro de marca no INPI protocolados em 24/08/2026 nas classes **NCL 09** (processo `944941419`) e **NCL 42** (processo `944941320`). Em verificação realizada em 30/12/2026, **`comunar.com.br`** estava disponível no Registro.br e a busca no INPI retornou 0 processos para `comunar` (todas as classes) e 0 processos para o radical `comuna` nas classes NCL 09 e 42.
- **Etapa A — Fundação pré-rebrand (Concluída em 2026-12-30):**
  - Preferências de leitura das cifras persistidas no banco (`users.preferences` JSONB, migration `20261230160000_add_user_preferences`), com layout (`fontSize`/`columns`) separado por perfil de tela (`compact` vs. `wide`), preferências musicais globais, cache local offline (`v2`), migração automática única do `localStorage` `v1` e sync otimista com debounce.
  - Endpoints `GET/PATCH /api/v1/worship-charts/preferences` escopados ao próprio usuário autenticado.
  - Helper `getPublicAppOrigin()` (`VITE_PUBLIC_URL` opcional) centralizando geração de links públicos (convites, repertório WhatsApp, QR Codes e Política de Privacidade) e preparando para app mobile e futura troca de domínio.
  - Constantes centralizadas `APP_BRAND` em `packages/shared/src/brand.ts`.
- **Etapa B — Rebrand visual `Comuniva` → `Comunar` (Concluída em 2026-12-30, sem troca de domínio):**
  - Atualizados `APP_BRAND` (`Comunar`/`comunar`), textos da UI, `index.html`, `site.webmanifest`, novo `og-image.png` (1200×630 genérico), exportações PNG/WhatsApp/QR, Swagger (`Comunar API`), `User-Agent` do importador de cifras, rótulos visíveis e `README.md` da ponte Holyrics (mantendo `COMUNIVA_*` 100% compatível e aceitando `COMUNAR_*` como alias) e revisão completa da Política de Privacidade (todos os módulos, `LEADER`, Google Cloud Run e URL dinâmica). *(Monograma "C" + Cruz criado em `BL-010` segue compatível com **Comunar**).*
- **Etapa C — Domínio e marca (Futura):**
  - Registrar `comunar.com.br`, apontar DNS na virada, atualizar callbacks/branding OAuth (Google/Microsoft/Supabase) e avaliar registro da marca no INPI (classes NCL 09 e 42).

### BL-019 — Permitir ao ADMIN personalizar metadados públicos, prévia de link e fotos da igreja

- **Data:** 2026-12-30
- **Solicitante:** A informar
- **Módulo:** `identity` / `web`
- **Tipo:** Nova funcionalidade
- **Prioridade:** Alta
- **Status:** Novo
- **Descrição:** Permitir que o administrador (`ADMIN`) personalize os metadados públicos, a prévia de compartilhamento de link (WhatsApp/Telegram/redes) e as imagens institucionais da própria igreja (capa 1200×630 para Open Graph e logo quadrado opcional), evitando depender de textos/imagens estáticos da plataforma.
- **Escopo inicial acordado:**
  - **Tela "Configurações da Igreja" (apenas `ADMIN`):** UI consumindo/expandindo `GET/PATCH /api/v1/churches/current` para editar nome da igreja, título público, descrição pública, capa de prévia de link e logo opcional (com prévia visual ao vivo estilo card de WhatsApp).
  - **Upload otimizado em CDN:** redimensionamento automático no navegador (`1200×630` para capa OG e quadrado para logo) com upload para bucket público no **Supabase Storage** (sempre quente, evitando *cold start* para crawlers).
  - **Prévia dinâmica na Vercel:** handler/middleware leve na Vercel para injetar `<meta property="og:*">` dinamicamente para crawlers (WhatsApp, Telegram, Twitter, iMessage), com cache e fallback automático para os metadados padrão do **Comunar**.

### BL-019 — Integrar escalas (Louvor e Infantil) e eventos da igreja com o Google Agenda

- **Data:** 2026-12-30
- **Solicitante:** A informar
- **Módulo:** `events` / `worship-scheduling` / `kids-scheduling`
- **Tipo:** Nova funcionalidade
- **Prioridade:** A definir
- **Status:** Novo
- **Descrição:** Integrar a plataforma com o Google Agenda para manter compromissos da igreja e dos ministérios sincronizados automaticamente no calendário dos usuários e/ou da igreja, cobrindo duas frentes principais:
  - **Escalas (Ministério de Louvor e Ministério Infantil):** permitir que membros e voluntários tenham suas escalas publicadas (cultos, horários, funções/salas e eventuais atualizações) refletidas no Google Agenda.
  - **Central de Eventos / Agenda geral da igreja:** complementar o [BL-009](#bl-009--criar-central-de-eventos-para-visualização-da-agenda-da-igreja), integrando a agenda geral de eventos da igreja ao Google Agenda (ex.: sincronização ou importação/exportação de eventos entre a Central de Eventos e o Google Agenda da igreja).
- **Pontos para triagem futura:** definir o mecanismo de integração (ex.: assinatura via feed iCal/ICS por usuário/igreja, botão "Adicionar ao Google Agenda" e/ou sincronização direta via Google Calendar API com OAuth), direção da sincronização (unidirecional vs. bidirecional) e escopo de permissões/privacidade.
