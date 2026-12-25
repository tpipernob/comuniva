# Comuniva — Declaração de Intenção (v3: Gestão Completa de Membros e Famílias)

Data: 2026-12-25  
Status: Confirmada

## Declaração de Intenção (v3)

- **Resultado:** Evolução aditiva de `people` + `people-family` para a gestão completa de membros e famílias em local único — cobrindo situação na igreja e marcos (visitante / congregado / membro, batismo, data de entrada), dados pessoais (endereço, estado civil, contato de emergência), núcleo familiar completo (cônjuge + pais/filhos + visão agrupada da família), ficha 360º (pessoa + família + ministérios em que serve), resumo/filtros combináveis (incluindo aniversariantes) e exportação simples (CSV + cópia para WhatsApp).
- **Usuários:** Liderança/administração (`ADMIN` e `LEADER`) para gestão da membresia, consultas rápidas e exportações, e os próprios membros (`/profile`) para manter seus dados pessoais e filhos atualizados.
- **Por que agora:** Centralizar e qualificar os dados dos membros, famílias e voluntários (a partir do louvor e do infantil) em uma base sólida e resgatável no momento, preparando o terreno para evoluir o sistema para novos ministérios.
- **Sucesso:** A liderança conseguir consultar qualquer membro ou família completa em segundos pelo celular/desktop (status, contato, endereço, batismo, família e ministérios), gerar listas/aniversariantes/CSV sem planilhas paralelas e os membros conseguirem manter seus próprios dados pessoais atualizados sem retrabalho.
- **Restrições:** Evolução 100% aditiva e retrocompatível sobre `people` + `people-family` (sem quebrar Louvor nem Infantil), custo zero adicional na stack atual (Cloud Run + Supabase + Vercel) e privacidade garantida (membro edita apenas seus dados pessoais em `/profile`; status oficial, data de entrada, observações internas e vínculos entre adultos ficam restritos a `ADMIN`/`LEADER`).
- **Fora de escopo (v3):** Financeiro (módulo futuro independente), gestão de grupos caseiros/células, acompanhamento de discipulado, geração de PDFs/fichas impressas, gráficos complexos, importação em massa de planilhas e upload de foto própria.

## Decisões de Desenho Confirmadas na Descoberta

1. **Foco em base de membresia e famílias (sem células/discipulado/financeiro agora):** A igreja usa grupos caseiros sem dor operacional hoje; financeiro exige domínio/auditoria próprios. O maior valor imediato é consolidar uma ficha única e confiável de membros e famílias como fundação para futuros ministérios.
2. **Quatro pilares sobre `people` + `people-family`:** (a) situação na igreja e marcos (`visitante` / `congregado` / `membro`, estado civil, batismo, data de entrada); (b) endereço e contato de emergência; (c) núcleo familiar completo incluindo cônjuge e visão agrupada da família (inclusive casais sem filhos); (d) ficha 360º reunindo dados pessoais, família e ministérios em que a pessoa serve.
3. **Manutenção híbrida com fronteira clara de privacidade:** O próprio membro preenche/atualiza dados pessoais em `/profile` (endereço, estado civil, contato de emergência e data de batismo), enquanto `ADMIN`/`LEADER` controlam status oficial na igreja, data de entrada, observações internas e vínculos familiares entre adultos em `/people`.
4. **Consultas e relatórios pragmáticos:** Busca rápida + filtros combináveis (situação, batismo, estado civil, aniversariantes do mês, ministério), resumo numérico no topo e exportação simples (CSV + cópia de aniversariantes/listas para WhatsApp), sem gráficos pesados nem PDFs nesta fase.
5. **Preservação de fronteiras unidirecionais:** `people` continua sem depender de módulos de ministério (`worship-*`, `kids-*`); a agregação 360º de ministérios e relatórios transversais fica em uma camada superior dedicada, evitando ciclos arquiteturais.
