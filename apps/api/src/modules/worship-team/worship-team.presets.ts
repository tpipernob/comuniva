import { WorshipFunctionCategory } from '@comuniva/shared';

export interface WorshipFunctionPreset {
  name: string;
  slug: string;
  category: WorshipFunctionCategory;
  displayOrder: number;
}

export const DEFAULT_WORSHIP_FUNCTIONS: readonly WorshipFunctionPreset[] = [
  {
    name: 'Ministro de Louvor',
    slug: 'ministro-de-louvor',
    category: WorshipFunctionCategory.MINISTER,
    displayOrder: 10,
  },
  {
    name: 'Vocal',
    slug: 'vocal',
    category: WorshipFunctionCategory.VOCAL,
    displayOrder: 20,
  },
  {
    name: 'Violão',
    slug: 'violao',
    category: WorshipFunctionCategory.INSTRUMENT,
    displayOrder: 30,
  },
  {
    name: 'Guitarra',
    slug: 'guitarra',
    category: WorshipFunctionCategory.INSTRUMENT,
    displayOrder: 40,
  },
  {
    name: 'Teclado',
    slug: 'teclado',
    category: WorshipFunctionCategory.INSTRUMENT,
    displayOrder: 50,
  },
  {
    name: 'Contrabaixo',
    slug: 'contrabaixo',
    category: WorshipFunctionCategory.INSTRUMENT,
    displayOrder: 60,
  },
  {
    name: 'Bateria',
    slug: 'bateria',
    category: WorshipFunctionCategory.INSTRUMENT,
    displayOrder: 70,
  },
  {
    name: 'Mesa de Som',
    slug: 'mesa-de-som',
    category: WorshipFunctionCategory.SUPPORT,
    displayOrder: 80,
  },
];
