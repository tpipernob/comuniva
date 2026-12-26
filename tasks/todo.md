# Todo: Extended Kinship Links (`person_relationships`) — V3 Delta

- [x] Step 1: Criar `spec/SPEC-people-relationships.md` e atualizar `tasks/plan.md` e `tasks/todo.md`
- [x] Step 2: Contratos compartilhados e helpers puros em `packages/shared` (`people.ts`, `members-overview.ts`, `people.spec.ts`)
- [x] Step 3: Prisma schema + migration `20261226070000_add_person_relationships` com RLS e índice único bidirecional
- [x] Step 4: Endpoints self-service (`/me/relationships*`) e admin/leader (`/:id/relationships*`) + `getPersonFamily` + `members-overview` + testes unit/E2E
- [x] Step 5: UI em `my-profile-page.tsx`, `person-family-sheet.tsx`, `member-detail-360-sheet.tsx` + testes RTL
- [x] Step 6: Verificação completa (`build`, `lint`, `typecheck`, `test`, `test:cov`, `test:e2e`, `perf:budget`) e commit escopado
