import type { AccidentalPreference, ChordChartViewMode } from '@comuniva/shared';

export interface ChartReadingPreferences {
  fontSize: number;
  columns: 1 | 2;
  pdfColumns: 1 | 2;
  showTabs: boolean;
  accidental: AccidentalPreference;
  viewMode: ChordChartViewMode;
  stageDark: boolean;
  autoScrollSpeed: number;
}

const STORAGE_KEY = 'comuniva:chart-preferences:v1';

export const DEFAULT_CHART_PREFERENCES: ChartReadingPreferences = {
  fontSize: 15,
  columns: 1,
  pdfColumns: 1,
  showTabs: true,
  accidental: 'sharp',
  viewMode: 'full',
  stageDark: true,
  autoScrollSpeed: 3,
};

export function loadChartPreferences(): ChartReadingPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CHART_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<ChartReadingPreferences>;
    return {
      fontSize:
        typeof parsed.fontSize === 'number' && parsed.fontSize >= 12 && parsed.fontSize <= 28
          ? parsed.fontSize
          : DEFAULT_CHART_PREFERENCES.fontSize,
      columns: parsed.columns === 2 ? 2 : 1,
      pdfColumns: parsed.pdfColumns === 2 ? 2 : 1,
      showTabs: typeof parsed.showTabs === 'boolean' ? parsed.showTabs : true,
      accidental: parsed.accidental === 'flat' ? 'flat' : 'sharp',
      viewMode:
        parsed.viewMode === 'compact' || parsed.viewMode === 'lyrics' ? parsed.viewMode : 'full',
      stageDark: typeof parsed.stageDark === 'boolean' ? parsed.stageDark : true,
      autoScrollSpeed:
        typeof parsed.autoScrollSpeed === 'number' &&
        parsed.autoScrollSpeed >= 1 &&
        parsed.autoScrollSpeed <= 10
          ? parsed.autoScrollSpeed
          : DEFAULT_CHART_PREFERENCES.autoScrollSpeed,
    };
  } catch {
    return DEFAULT_CHART_PREFERENCES;
  }
}

export function saveChartPreferences(prefs: ChartReadingPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota/privacy errors gracefully.
  }
}
