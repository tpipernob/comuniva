# Spec: Members 360º Overview, Ministry Filters & Export (`members-overview`) — V3

- **Module id:** `members-overview`
- **Depends on:** `identity` ([SPEC-identity.md](./SPEC-identity.md)), `people` + `people-members` ([SPEC-people.md](./SPEC-people.md), [SPEC-people-members.md](./SPEC-people-members.md)), `worship-team` ([SPEC-worship-team.md](./SPEC-worship-team.md)), `kids-checkin` ([SPEC-kids-checkin.md](./SPEC-kids-checkin.md))
- **Status:** approved (2026-12-25)
- **Mapa de capacidades:** [capability-map.md](./capability-map.md)
- **Declaração de Intenção:** [comuniva-v3-members.md](../docs/intent/comuniva-v3-members.md)

---

## Objective

Entregar a camada transversal de **leitura 360º, indicadores operacionais, filtro por ministério e exportação simples (CSV + WhatsApp)** sobre a base `people` + `people-members`, respeitando estritamente as dependências unidirecionais (`people` nunca importa `worship-*` ou `kids-*`):

1. **Resumo numérico no topo de `/people` (`ADMIN` e `LEADER`):** cards compactos com `Membros`, `Congregados`, `Visitantes`, `Famílias`, `Aniversariantes do mês` (clicável para filtrar rapidamente o mês atual) e `Servindo em ministérios` (com breakdown Louvor / Infantil).
2. **Listagem enriquecida + filtro por ministério (`GET /api/v1/members-overview/people`):** reutiliza todos os filtros de `people-members` (`search`, `affiliation`, `membershipStatus`, `maritalStatus`, `isBaptized`, `birthMonth`, `hasFamily`, `isActive`, `gender`, `hasUser`) e adiciona `?ministry=WORSHIP|KIDS|ANY|NONE`, enriquecendo cada pessoa da página com `ministries: PersonMinistryMembershipDto[]` em lote (zero N+1 queries).
3. **Ficha 360º do membro (`GET /api/v1/members-overview/:personId`):** em uma única chamada HTTP, exibe painel somente leitura (com atalhos para **Editar** e **Família**) reunindo dados pessoais, situação na igreja e marcos, endereço formatado, contato de emergência, núcleo familiar + responsáveis/dependentes e os ministérios/papéis/habilidades em que a pessoa serve.
4. **Exportação CSV e cópia para WhatsApp (`GET /api/v1/members-overview/export` + helpers puros em `@comuniva/shared`):**
   - Endpoint autenticado (`ADMIN` e `LEADER`) que aplica os filtros vigentes e retorna até `1000` registros enriquecidos (`{ data, totalItems, truncated }`).
   - Helper puro `buildMembersCsv(items)` em `@comuniva/shared`: UTF-8 com BOM (`\uFEFF`), separador `;` (Excel PT-BR) e sanitização contra **CSV formula injection** (OWASP: prefixar `'`, neutralizando células iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r`).
   - Helpers puros `formatBirthdaysForWhatsApp(items, month)` e `formatMembersListForWhatsApp(items, title)` para cópia formatada em 1 clique no WhatsApp.
5. **Segurança, RBAC e zero migrations novas:** exclusivo de `ADMIN` e `LEADER` (`MEMBER` recebe `403 FORBIDDEN`), isolamento estrito por `churchId` (`404 NOT_FOUND`), **nenhuma tabela ou migration nova** e dependência estritamente unidirecional (`MembersOverviewModule` importa `PeopleModule`, `WorshipTeamModule` e `KidsCheckinModule`).

---

## Histórias de Usuário & Critérios de Aceitação

1. **Resumo rápido da igreja em `/people` (`ADMIN` e `LEADER`):**
   - Ao abrir `/people`, vejo cards compactos com os totais ativos: **Membros**, **Congregados**, **Visitantes**, **Famílias**, **Aniversariantes do mês** e **Servindo em ministérios** (com breakdown Louvor / Infantil).
   - Clicar no card **Aniversariantes** aplica o filtro `birthMonth` do mês atual na listagem.
2. **Filtro por ministério (incluindo "sem ministério"):**
   - Em `/people`, posso filtrar pessoas por **Todos**, **Louvor** (`WORSHIP`), **Infantil** (`KIDS`), **Em algum ministério** (`ANY`) ou **Sem ministério** (`NONE`), combinando livremente com os demais filtros (`membershipStatus`, `maritalStatus`, `isBaptized`, `birthMonth`, `hasFamily`, `search`, etc.).
   - Cada cartão exibe badges discretas dos ministérios ativos em que a pessoa serve (ex.: `Louvor · Ministro`, `Infantil · Voluntário`).
3. **Ficha 360º em 1 clique:**
   - Clicar em **Ver ficha** abre um painel somente leitura (`member-detail-360-sheet.tsx`) carregado por uma única chamada `GET /api/v1/members-overview/:personId`, exibindo todos os dados cadastrais, endereço, emergência, núcleo familiar + responsáveis/dependentes e ministérios/papéis/habilidades, com atalhos diretos para **Editar** e **Família**.
4. **Exportação CSV e cópia para WhatsApp:**
   - Com qualquer filtro ativo (ex.: aniversariantes do mês ou membros do Louvor), posso clicar em **Exportar CSV** para baixar a planilha filtrada (com aviso caso `truncated === true` acima de 1000 registros) ou em **Copiar WhatsApp** para copiar a lista ou aniversariantes do mês já formatados.
   - O CSV omite `notes` internos por padrão para segurança ao compartilhar a planilha e neutraliza valores potencialmente perigosos para planilhas (OWASP formula injection).
5. **Isolamento multi-igreja e RBAC:**
   - `MEMBER` recebe `403 FORBIDDEN` em todas as rotas `/api/v1/members-overview/*`.
   - Tentativas de consultar `personId` de outra igreja retornam `404 NOT_FOUND`.

---

## Tech Stack

Herda integralmente a stack do monorepo (`NestJS 11`, `Prisma ORM`, `React 19`, `Vite`, `Tailwind CSS v4`, `shadcn/ui`, `TanStack Query v5`, `Zod`, `Jest + Supertest`, `Vitest + RTL`), **sem novas dependências de runtime** e **sem novas migrations no banco de dados**.

---

## Commands

```bash
# Build, lint, formatação e checagem de tipos
pnpm build
pnpm lint
pnpm typecheck
pnpm format:check
pnpm perf:budget

# Testes
pnpm test
pnpm --filter @comuniva/shared test
pnpm --filter @comuniva/api test
pnpm --filter @comuniva/api test:cov
pnpm --filter @comuniva/api test:e2e
pnpm --filter @comuniva/web test
```

---

## Project Structure

```text
comuniva/
├── packages/shared/src/
│   ├── index.ts                                       # Reexporta ./members-overview
│   ├── members-overview.ts                            # Enums, DTOs, schemas Zod e helpers puros (CSV + WhatsApp)
│   └── members-overview.spec.ts                       # Testes unitários dos schemas, CSV seguro e formatação WhatsApp
├── apps/api/
│   ├── src/
│   │   ├── app.module.ts                              # Registra MembersOverviewModule
│   │   └── modules/
│   │       ├── worship-team/worship-team.service.ts   # + fachada read-only listActiveMinistryMembershipsInChurch
│   │       ├── kids-checkin/kids-checkin.service.ts   # + fachada read-only listActiveMinistryMembershipsInChurch
│   │       └── members-overview/
│   │           ├── members-overview.module.ts         # Importa PeopleModule, WorshipTeamModule e KidsCheckinModule
│   │           ├── members-overview.controller.ts     # Rotas /api/v1/members-overview/*
│   │           ├── members-overview.controller.spec.ts
│   │           ├── members-overview.service.ts        # Agregação em lote sem N+1 + resumo + export + ficha 360º
│   │           └── members-overview.service.spec.ts   # Cobertura ≥ 80%
│   └── test/
│       └── members-overview.e2e-spec.ts               # Supertest E2E: RBAC, filtro por ministério, ficha 360º, export e isolamento
├── apps/web/src/features/people/
│   ├── members-overview-api.ts                        # Chamadas tipadas via ApiClient
│   ├── members-overview-hooks.ts                      # Hooks TanStack Query (summary, people, detail, export)
│   ├── members-summary-bar.tsx                        # Cards compactos de resumo no topo de /people
│   ├── member-detail-360-sheet.tsx                    # Ficha 360º somente leitura com atalhos Editar / Família
│   ├── people-page.tsx                                # Integra summary bar, filtro de ministério, badges, Ver ficha, CSV e WhatsApp
│   └── people-page.spec.tsx                           # + testes RTL de resumo, filtro de ministério, ficha 360º e export
└── spec/
    └── SPEC-members-overview.md
```

---

## API Contracts & Module Boundaries

### Fachadas Read-Only Adicionadas aos Módulos Provedores

Sem alterar contratos existentes nem criar ciclos:

- `WorshipTeamService.listActiveMinistryMembershipsInChurch(churchId: string, personIds?: string[]): Promise<WorshipMinistryMembershipSummary[]>`
  - Retorna `{ personId, role, skills: string[] }` para integrantes ativos na igreja (filtrado por `personIds` quando informado).
- `KidsCheckinService.listActiveMinistryMembershipsInChurch(churchId: string, personIds?: string[]): Promise<KidsMinistryMembershipSummary[]>`
  - Retorna `{ personId, role }` para integrantes ativos da equipe do Infantil na igreja (filtrado por `personIds` quando informado).

### Endpoints REST (`/api/v1/members-overview`)

Todos exigem `JwtAuthGuard` global e `@Roles(ChurchRole.ADMIN, ChurchRole.LEADER)`. As rotas estáticas `/summary`, `/people` e `/export` devem ser declaradas **antes** de `/:personId`.

| Método | Rota                                 | Acesso            | Status Sucesso | Descrição                                                                                                                                                                                              |
| ------ | ------------------------------------ | ----------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/api/v1/members-overview/summary`   | `ADMIN`, `LEADER` | `200 OK`       | Retorna `MembersOverviewSummaryDto` (contagens de `PeopleService.getMembershipCountsForOverview` + `servingTotal`, `servingWorship`, `servingKids`, `referenceMonth`). Aceita `?month=1..12` opcional. |
| `GET`  | `/api/v1/members-overview/people`    | `ADMIN`, `LEADER` | `200 OK`       | Lista paginada (`PaginatedResponse<MemberOverviewItemDto>`) aceitando todos os filtros de `ListPeopleQuerySchema` + `?ministry=WORSHIP\|KIDS\|ANY\|NONE`, com `ministries[]` agregado em lote.         |
| `GET`  | `/api/v1/members-overview/export`    | `ADMIN`, `LEADER` | `200 OK`       | Mesmos filtros de `/people`, retornando `{ data: MemberOverviewItemDto[], totalItems, truncated }` com limite de `1000` registros (sem `notes` internos).                                              |
| `GET`  | `/api/v1/members-overview/:personId` | `ADMIN`, `LEADER` | `200 OK`       | Retorna `MemberDetail360Dto` (`person`, `family`, `guardians`, `dependents`, `ministries`) em uma única chamada HTTP (`404` se inexistente ou de outra igreja).                                        |

### Contratos Compartilhados & Helpers Puros (`packages/shared/src/members-overview.ts`)

- `MinistryFilter`: `'WORSHIP' | 'KIDS' | 'ANY' | 'NONE'` (`MinistryFilterSchema`)
- `MinistryCode`: `'WORSHIP' | 'KIDS'` (`MinistryCodeSchema`)
- `PersonMinistryMembershipDto`: `{ ministry: MinistryCode; role: string; skills: string[] }`
- `MemberOverviewItemDto`: estende `PersonDto` com `ministries: PersonMinistryMembershipDto[]`
- `MembersOverviewSummaryDto`: `{ totalActive, members, attendees, visitors, baptized, familiesWithActiveMembers, birthdaysThisMonth, servingTotal, servingWorship, servingKids, referenceMonth }`
- `MembersExportResponseDto`: `{ data: MemberOverviewItemDto[]; totalItems: number; truncated: boolean }`
- `MemberDetail360Dto`: `{ person: PersonDto; family: FamilyDto | null; guardians: PersonGuardianDto[]; dependents: PersonGuardianDto[]; ministries: PersonMinistryMembershipDto[] }`
- Helpers puros (100% testáveis sem DOM/rede):
  - `sanitizeCsvCell(value: string): string` — neutraliza formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) e aplica escape RFC 4180 para `;`, `"` e quebras de linha.
  - `buildMembersCsv(items: MemberOverviewItemDto[]): string` — gera CSV UTF-8 com BOM (`\uFEFF`) e separador `;`, omitindo `notes`.
  - `formatBirthdaysForWhatsApp(items: MemberOverviewItemDto[], month: number): string`
  - `formatMembersListForWhatsApp(items: MemberOverviewItemDto[], title: string): string`

---

## Frontend UX (`apps/web`)

Textos em `pt-BR`, design mobile-first (390px+) mantendo a linguagem visual Maritime V2, integrado diretamente em **`/people`**:

1. **Barra de resumo (`members-summary-bar.tsx`):** grade responsiva de cards compactos no topo da aba **Pessoas** (`Membros`, `Congregados`, `Visitantes`, `Famílias`, `Aniversariantes do mês` clicável para aplicar filtro de mês atual, e `Servindo` com detalhe `Louvor / Infantil`).
2. **Filtro de ministério e ações rápidas:**
   - Novo filtro **Ministério** (`Todos`, `Louvor`, `Infantil`, `Com ministério`, `Sem ministério`) integrado aos filtros combináveis já existentes.
   - Botões **Exportar CSV** (gera download local via `Blob` + `buildMembersCsv`) e **Copiar WhatsApp** (usa `formatBirthdaysForWhatsApp` quando `birthMonth` está filtrado ou `formatMembersListForWhatsApp` nos demais casos).
   - Badges de ministério exibidas em cada cartão da pessoa.
3. **Ficha 360º (`member-detail-360-sheet.tsx`):**
   - Ação **Ver ficha** em cada cartão abre o modal/drawer somente leitura com: cabeçalho (nome, situação, idade, batismo), contatos/endereço/emergência, núcleo familiar e responsáveis/dependentes, e ministérios/papéis/habilidades.
   - Botões de atalho direto **Editar** (abre `PersonFormSheet`) e **Família** (abre `PersonFamilySheet`).

---

## Code Style

Herda integralmente o padrão de [SPEC-people.md](./SPEC-people.md) e [SPEC-people-members.md](./SPEC-people-members.md): TypeScript estrito sem `any`, Zod nas fronteiras, rotas estáticas antes de `/:personId`, UI/erros em `pt-BR` e identificadores técnicos em inglês.

```typescript
// Exemplo de referência: rotas estáticas antes de /:personId
@ApiTags('members-overview')
@ApiBearerAuth()
@Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
@Controller('members-overview')
export class MembersOverviewController {
  constructor(private readonly overviewService: MembersOverviewService) {}

  @Get('summary')
  async getSummary(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(MembersSummaryQuerySchema)) query: MembersSummaryQuery,
  ): Promise<MembersOverviewSummaryDto> {
    return this.overviewService.getSummary(churchId, query);
  }

  @Get(':personId')
  async getDetail(
    @ChurchId() churchId: string,
    @Param('personId', new ZodValidationPipe(UuidParamSchema)) personId: string,
  ): Promise<MemberDetail360Dto> {
    return this.overviewService.getDetail(churchId, personId);
  }
}
```

---

## Testing Strategy

- **`@comuniva/shared` (`members-overview.spec.ts`, Vitest):** validação de schemas (`MinistryFilterSchema`, `MembersOverviewQuerySchema`, `MembersExportQuerySchema`), `sanitizeCsvCell` (CSV formula injection), `buildMembersCsv` (BOM UTF-8, separador `;`, omissão de `notes`) e formatadores WhatsApp.
- **Backend Unitários (`apps/api/src/modules/members-overview/*.spec.ts`, Jest — cobertura ≥ 80%):** agregação em lote sem N+1, filtros `WORSHIP` / `KIDS` / `ANY` / `NONE` (incluindo short-circuit quando vazio), resumo com contagem deduplicada de `servingTotal` (quem serve no Louvor E no Infantil conta 1 vez em `servingTotal`), exportação com `truncated: true` acima de `1000`, e ficha 360º (`404` quando inexistente).
- **Backend E2E (`apps/api/test/members-overview.e2e-spec.ts`, Jest + Supertest):** RBAC (`MEMBER` recebe `403`), filtros combináveis com ministério, pessoa servindo em ambos os ministérios, ficha 360º, exportação e isolamento estrito `churchA` vs `churchB`.
- **Frontend (`apps/web/src/features/people/people-page.spec.tsx`, Vitest + RTL):** renderização da barra de resumo, clique em **Aniversariantes**, filtro por ministério, abertura da ficha 360º e disparo de exportação CSV / cópia WhatsApp.

---

## Boundaries

- **Always:**
  - Manter dependências unidirecionais (`members-overview → people, worship-team, kids-checkin`).
  - Validar inputs/params com Zod na fronteira e filtrar explicitamente por `churchId` em todas as chamadas.
  - Sanitizar células CSV contra formula injection e omitir `notes` internos no CSV exportado.
  - Respeitar `pnpm perf:budget` (bundle inicial web ≤ 200 kB gzip) e manter zero regressão em V1/V2/`people-members`.
- **Ask first:**
  - Criar novas tabelas ou migrations (esta spec não precisa de nenhuma).
  - Adicionar bibliotecas externas de geração de planilha/PDF.
- **Never:**
  - Criar dependência reversa de `people`, `worship-team` ou `kids-checkin` para `members-overview`.
  - Expor `notes` internos ou dados de outras igrejas.
  - Exigir que `MEMBER` tenha acesso a `/api/v1/members-overview/*`.

---

## Success Criteria

- [x] `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm perf:budget` e todas as suítes (`@comuniva/shared`, `@comuniva/api` unit + `test:cov` ≥ 80% em `members-overview` + `test:e2e`, `@comuniva/web`) passam com saída `0` e zero testes pulados.
- [x] Barra de resumo em `/people` exibe totais reais (com deduplicação correta em `servingTotal`) e card de aniversariantes filtra o mês atual ao clicar.
- [x] Filtro por ministério (`WORSHIP`, `KIDS`, `ANY`, `NONE`) combina com todos os filtros de `people-members` e badges de ministério aparecem nos cartões sem N+1.
- [x] Ficha 360º (`GET /api/v1/members-overview/:personId`) carrega todos os dados pessoais, família e ministérios em 1 chamada HTTP com atalhos para **Editar** e **Família**.
- [x] Exportação CSV (UTF-8 BOM, `;`, sem `notes`, protegida contra formula injection) e cópia WhatsApp funcionam para os filtros vigentes.
- [x] Zero tabelas novas, zero regressões e isolamento multi-igreja verificado em E2E.

---

## Out of Scope (Deferred)

- **Gráficos analíticos complexos, histórico temporal e PDFs/fichas impressas:** fora do escopo da V3.
- **Financeiro, grupos caseiros/células e discipulado:** módulos independentes para V4+.
- **Novos ministérios (`other-ministries`):** quando forem criados, bastará plugar sua fachada read-only em `MembersOverviewService` sem alterar `people` nem a UI base.

---

## Resolved Decisions

1. **Local na navegação:** tudo integrado em **`/people`** (cards de resumo no topo + filtro por ministério + ficha 360º + botões Exportar CSV / Copiar WhatsApp), sem criar um item separado no menu lateral.
2. **Separador e segurança do CSV:** separador `;`, UTF-8 com BOM (`\uFEFF`) e sanitização contra CSV formula injection (OWASP: prefixar `'` em células iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r`).
3. **Colunas da exportação CSV:** `Nome completo, Apelido, Situação, Vínculo, Telefone, E-mail, Nascimento, Estado civil, Batizado, Data batismo, Entrada, Família, Ministérios, Cidade, UF` (omitindo `notes` internos por padrão para segurança ao compartilhar a planilha).
