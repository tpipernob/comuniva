export interface DefaultKidsRoomPreset {
  name: string;
  slug: string;
  minAgeYears: number;
  maxAgeYears: number;
  displayOrder: number;
}

export const DEFAULT_KIDS_ROOMS: DefaultKidsRoomPreset[] = [
  { name: 'Berçário', slug: 'bercario', minAgeYears: 0, maxAgeYears: 2, displayOrder: 10 },
  { name: 'Jardim', slug: 'jardim', minAgeYears: 3, maxAgeYears: 5, displayOrder: 20 },
  { name: 'Primários', slug: 'primarios', minAgeYears: 6, maxAgeYears: 8, displayOrder: 30 },
  { name: 'Juniores', slug: 'juniores', minAgeYears: 9, maxAgeYears: 11, displayOrder: 40 },
];
