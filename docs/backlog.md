# Backlog de Solicitações de Alteração

Documento central para registrar pedidos de usuários, melhorias e ajustes identificados durante o uso do Comuniva para priorização e execução futura.

> Grandes módulos ou expansões estruturais (ex.: `members-full`, `kids-holyrics`, `mobile-app`) continuam acompanhados em [spec/capability-map.md](../spec/capability-map.md).

## Como usar

- Cada solicitação recebe um ID sequencial no formato `BL-XXX` (`BL-001`, `BL-002`, ...).
- **Tipos:** `Melhoria`, `Ajuste`, `Correção`, `Nova funcionalidade`.
- **Prioridades:** `A definir`, `Baixa`, `Média`, `Alta`, `Crítica`.
- **Status:** `Novo`, `Triado`, `Planejado`, `Em andamento`, `Concluído`, `Descartado`.

## Resumo

| ID                                                                                                | Data       | Módulo               | Tipo     | Título                                                                         | Prioridade | Status    |
| ------------------------------------------------------------------------------------------------- | ---------- | -------------------- | -------- | ------------------------------------------------------------------------------ | ---------- | --------- |
| [BL-001](#bl-001--adicionar-mais-de-uma-música-por-vez-ao-repertório-do-culto)                    | 2026-12-18 | `worship-repertoire` | Melhoria | Adicionar mais de uma música por vez ao repertório do culto                    | A definir  | Concluído |
| [BL-002](#bl-002--exibir-apenas-crianças-na-lista-de-check-in-do-infantil)                        | 2026-12-21 | `kids-checkin`       | Correção | Exibir apenas crianças na lista de check-in do infantil                        | A definir  | Concluído |
| [BL-003](#bl-003--permitir-excluir-ou-editar-check-in-feito-erroneamente)                         | 2026-12-21 | `kids-checkin`       | Melhoria | Permitir excluir ou editar check-in feito erroneamente                         | A definir  | Concluído |
| [BL-004](#bl-004--permitir-escolher-o-único-culto-disponível-nas-restrições-da-escala-do-louvor)  | 2026-12-26 | `worship-scheduling` | Melhoria | Permitir escolher o único culto disponível nas restrições da escala do louvor  | A definir  | Novo      |
| [BL-005](#bl-005--melhorar-a-gestão-de-configuração-de-vagas-da-escala-mensal-do-louvor)          | 2026-12-26 | `worship-scheduling` | Melhoria | Melhorar a gestão de configuração de vagas da escala mensal do louvor          | A definir  | Novo      |
| [BL-006](#bl-006--permitir-selecionar-mais-de-um-dia-de-uma-vez-como-restrição-de-comparecimento) | 2026-12-26 | `worship-scheduling` | Melhoria | Permitir selecionar mais de um dia de uma vez como restrição de comparecimento | A definir  | Novo      |
| [BL-007](#bl-007--melhorar-o-nome-tag-das-músicas)                                                | 2026-12-26 | `worship-repertoire` | Ajuste   | Melhorar o nome Tag das músicas                                                | A definir  | Concluído |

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
- **Status:** Novo
- **Descrição:** Permitir que o membro (ou o líder em nome dele) informe, nas restrições da escala mensal do Ministério de Louvor, o único culto em que estará disponível no mês, em vez de precisar marcar individualmente todos os demais cultos como indisponíveis.

### BL-005 — Melhorar a gestão de configuração de vagas da escala mensal do louvor

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `worship-scheduling`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Novo
- **Descrição:** Aprimorar o fluxo e a usabilidade da gestão de configuração de vagas para o Ministério de Louvor na escala do mês, facilitando o ajuste e a manutenção das vagas padrão e das vagas por culto.

### BL-006 — Permitir selecionar mais de um dia de uma vez como restrição de comparecimento

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `worship-scheduling`
- **Tipo:** Melhoria
- **Prioridade:** A definir
- **Status:** Novo
- **Descrição:** Permitir que o membro (ou o líder em nome dele) selecione múltiplos dias/cultos de uma só vez ao registrar restrições de comparecimento na escala mensal do Ministério de Louvor, evitando precisar cadastrar uma restrição por vez.

### BL-007 — Melhorar o nome Tag das músicas

- **Data:** 2026-12-26
- **Solicitante:** A informar
- **Módulo:** `worship-repertoire`
- **Tipo:** Ajuste
- **Prioridade:** A definir
- **Status:** Concluído
- **Descrição:** Revisar e melhorar o rótulo "Tag" utilizado para classificar as músicas no módulo de repertório do louvor, adotando um termo mais claro e intuitivo para os usuários da igreja. Rótulo atualizado para **"Tema" / "Temas"** em toda a interface, mensagens de validação e descrições/erros da API, mantendo intactos os identificadores internos, rotas e banco de dados.
