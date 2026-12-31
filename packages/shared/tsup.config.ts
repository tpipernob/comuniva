import { defineConfig } from 'tsup';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/brand.ts',
    'src/errors.ts',
    'src/identity.ts',
    'src/pagination.ts',
    'src/people.ts',
    'src/worship-team.ts',
    'src/worship-scheduling.ts',
    'src/worship-repertoire.ts',
    'src/worship-chord-editor.ts',
    'src/worship-chord-engine.ts',
    'src/worship-tablature-engine.ts',
    'src/kids-checkin.ts',
    'src/kids-scheduling.ts',
    'src/holyrics-bridge.ts',
    'src/members-overview.ts',
  ],
  bundle: false,
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  sourcemap: true,
});
