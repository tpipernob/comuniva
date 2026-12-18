import { slugifyWorshipTagName } from '@comuniva/shared';

export interface WorshipTagPreset {
  name: string;
  slug: string;
}

const PRESET_NAMES = [
  'Celebração',
  'Adoração / Lenta',
  'Santa Ceia',
  'Morte de Cristo',
  'Abertura',
  'Ministração',
] as const;

export const DEFAULT_WORSHIP_TAG_PRESETS: ReadonlyArray<WorshipTagPreset> = PRESET_NAMES.map(
  (name) => ({
    name,
    slug: slugifyWorshipTagName(name),
  }),
);
