# Comuniva — Declaração de Intenção (v1: Ministério de Louvor)

Data: 2026-12-17  
Status: Confirmada

## Declaração de Intenção (v1)

- **Resultado:** Aplicação web responsiva apoiada por API REST modular focada no ministério de louvor da sua igreja — com cadastro mínimo da equipe, envio mensal de restrições/preferências pelos membros, geração automática + edição livre da escala mensal pelo líder (instrumentos e vocais masculinos/femininos), e gestão de repertório musical (letra, link externo de cifra, tons frequentes, link de referência e tags temáticas) preenchido ao longo do mês por quem vai ministrar cada culto.
- **Usuários:** O líder do ministério de louvor, os ministros de louvor escalados para cada culto e os demais membros da equipe de louvor da igreja local.
- **Por que agora:** Eliminar o desgaste mensal de montar manualmente a escala do louvor conciliando disponibilidades e preferências espalhadas, resolvendo a dor mais urgente da igreja antes de expandir para outros módulos.
- **Sucesso:** Rodar um mês real completo na igreja sem planilha nem caos no WhatsApp — equipe cadastrando restrições/preferências pelo celular, líder gerando e ajustando a escala inicial (com clareza sobre conflitos ou posições descobertas), e cada ministro montando o repertório e os tons do seu culto ao longo do mês para consulta antes do ensaio.
- **Restrições:** Desenvolvimento solo, acesso web responsivo no celular, backend em API REST e base modular preparados para futuros aplicativos móveis, novos módulos e futura expansão para outras igrejas evangélicas no Brasil.
- **Fora de escopo (v1):** Gestão completa de membros (além da base mínima necessária para o louvor), módulo de ministério infantil e integração com Holyrics, outros ministérios além do louvor, editor/transpositor próprio de cifras, apps nativos iOS/Android e recursos de SaaS multi-igreja/cobrança.

## Visão futura (fora da v1)

Itens mapeados na descoberta inicial para módulos ou versões posteriores, mantendo a arquitetura modular preparada para recebê-los sem reescrever a base:

- **Gestão completa de membros:** Cadastro amplo da membresia da igreja como fundação compartilhada entre módulos.
- **Ministério infantil + integração com Holyrics:** Check-in de crianças no culto (cadastradas e visitantes) e envio de avisos (ex.: criança chorando) para o telão gerenciado pelo Holyrics em computador Windows na igreja.
- **Outros ministérios:** Expansão da geração de escalas para além do louvor.
- **Editor/transpositor próprio de cifras:** Evolução opcional caso links externos (ex.: Google Docs) deixem de atender no futuro.
- **Aplicativos móveis nativos:** Consumo da mesma API REST em apps iOS/Android.
- **Expansão multi-igreja (SaaS):** Atendimento a outras igrejas evangélicas no Brasil.
