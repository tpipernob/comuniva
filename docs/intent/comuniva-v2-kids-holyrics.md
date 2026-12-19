# Comuniva — Declaração de Intenção (v2: Ministério Infantil + Holyrics)

Data: 2026-12-19  
Status: Confirmada

## Declaração de Intenção (v2)

- **Resultado:** Evolução enxuta da base `people` (`birthDate`, classificação entre pessoa da igreja e visitante, e vínculo criança ↔ responsáveis) + módulo do Ministério Infantil (`kids-checkin` e `holyrics-bridge`) com salas configuráveis por faixa etária, cadastro híbrido (pais com conta gerenciam seus filhos em `/profile` e a equipe do infantil cadastra/edita qualquer família ou visitante na hora, sem exigir login dos pais, podendo vincular um 2º responsável), check-in/check-out no celular/tablet com código único do culto (sem impressora, com envio gratuito em 1 clique via link do WhatsApp `wa.me`), e disparo de avisos das salas direto para o telão do **Holyrics** no Windows com formato de privacidade configurável pelo `ADMIN` (somente código + sala ou código + primeiro nome + sala).
- **Usuários:** Líderes e voluntárias do Ministério Infantil (recepção e salas), operador da mídia/projeção (PC Windows com Holyrics), administradores da igreja e pais/responsáveis com conta no Comuniva.
- **Por que agora:** Resolver as duas maiores dores reais do domingo no infantil — segurança/visibilidade de quem está em cada sala (com responsáveis e alergias/cuidados) e chamar os pais no telão via Holyrics sem correria — enquanto a equipe de louvor valida a V1 em uso real, já preparando a fundação familiar compartilhada para o futuro `members-full`.
- **Sucesso:** Rodar cultos reais de domingo com famílias cadastradas e visitantes fazendo check-in/check-out rápido no celular/tablet, salas visualizando crianças presentes + alergias + responsáveis, e avisos disparados pelas salas aparecendo automaticamente no telão do Holyrics (via ponte local gratuita no PC Windows, com painel web de Central de Avisos como fallback para o operador).
- **Restrições:** Custo zero adicional (sem Holyrics Plano Avançado, sem API oficial paga do WhatsApp, sem impressora térmica de etiquetas), respeitando a arquitetura modular do monorepo (Vercel + Render + Supabase + ponte local leve no Windows) e mantendo salas/idades e política de privacidade configuráveis por igreja para futura expansão.
- **Fora de escopo (v2):** Gestão completa de membros (`members-full`: células, discipulado, financeiro, endereço, batismo), escala de voluntários do infantil (`other-ministries`), impressão térmica de etiquetas, envio automático pago no WhatsApp, currículo/lições das salas e fluxo self-service de convite entre cônjuges (na V2 o 2º responsável é vinculado pela equipe/liderança).

## Decisões de Desenho Confirmadas na Descoberta

1. **Sequenciamento arquitetural:** Iniciar por um delta enxuto em `people` (`people-family`) em vez de `members-full` completo, evitando cadastros duplicados entre pais/crianças sem atrasar a entrega do Ministério Infantil.
2. **Cadastro híbrido sem barreira no domingo:** Pais com conta podem cadastrar e atualizar seus próprios filhos em `/profile` (com alerta suave anti-duplicidade); a equipe do infantil cadastra e edita qualquer família ou visitante sem exigir login dos pais e pode vincular um 2º responsável (ex.: cônjuge) à mesma criança.
3. **Sem impressora e custo zero no WhatsApp:** Geração de código simples por culto com opção gratuita de compartilhamento em 1 clique via `https://wa.me/...` (ou cópia/anotação manual).
4. **Privacidade configurável no telão:** Configuração geral por igreja (editável apenas por `ADMIN`) permitindo escolher entre exibir somente `código + sala` ou `código + primeiro nome + sala` no aviso do Holyrics.
5. **Integração gratuita com Holyrics (sem Plano Avançado):** Ponte local leve rodando no PC Windows do Holyrics (conexão outbound HTTPS ao Comuniva na nuvem → disparo na API Local do Holyrics em `localhost`, sem abrir porta no roteador) somada a uma tela web de **Central de Avisos** como fallback visual/sonoro para o operador da mídia.
