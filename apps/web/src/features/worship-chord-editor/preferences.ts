import {
  DEFAULT_WORSHIP_CHART_PREFERENCES,
  mergeWorshipChartPreferences,
  normalizeWorshipChartPreferences,
  type AccidentalPreference,
  type ChartViewportProfile,
  type ChordChartViewMode,
  type UpdateWorshipChartPreferencesInput,
  type WorshipChartPreferences,
} from '@comuniva/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useUpdateWorshipChartPreferencesMutation,
  useWorshipChartPreferencesQuery,
} from './worship-chord-editor-hooks';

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

const LEGACY_V1_STORAGE_KEY = 'comuniva:chart-preferences:v1';
const STORAGE_KEY_V2 = 'comuniva:chart-preferences:v2';
const WIDE_VIEWPORT_MEDIA_QUERY = '(min-width: 768px)';
const SYNC_DEBOUNCE_MS = 500;

export const DEFAULT_CHART_PREFERENCES: ChartReadingPreferences = {
  fontSize: DEFAULT_WORSHIP_CHART_PREFERENCES.layouts.compact.fontSize,
  columns: DEFAULT_WORSHIP_CHART_PREFERENCES.layouts.compact.columns,
  pdfColumns: DEFAULT_WORSHIP_CHART_PREFERENCES.pdfColumns,
  showTabs: DEFAULT_WORSHIP_CHART_PREFERENCES.showTabs,
  accidental: DEFAULT_WORSHIP_CHART_PREFERENCES.accidental,
  viewMode: DEFAULT_WORSHIP_CHART_PREFERENCES.viewMode,
  stageDark: DEFAULT_WORSHIP_CHART_PREFERENCES.stageDark,
  autoScrollSpeed: DEFAULT_WORSHIP_CHART_PREFERENCES.autoScrollSpeed,
};

export function detectViewportProfile(width?: number): ChartViewportProfile {
  const resolvedWidth =
    typeof width === 'number'
      ? width
      : typeof window !== 'undefined' && typeof window.innerWidth === 'number'
        ? window.innerWidth
        : 1024;
  return resolvedWidth < 768 ? 'compact' : 'wide';
}

function sanitizeLegacyFlatPrefs(raw: unknown): ChartReadingPreferences | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const parsed = raw as Partial<ChartReadingPreferences>;
  return {
    fontSize:
      typeof parsed.fontSize === 'number' && parsed.fontSize >= 12 && parsed.fontSize <= 28
        ? Math.round(parsed.fontSize)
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
        ? Math.round(parsed.autoScrollSpeed)
        : DEFAULT_CHART_PREFERENCES.autoScrollSpeed,
  };
}

function cloneDefaultStoredPreferences(): WorshipChartPreferences {
  return {
    ...DEFAULT_WORSHIP_CHART_PREFERENCES,
    layouts: {
      compact: { ...DEFAULT_WORSHIP_CHART_PREFERENCES.layouts.compact },
      wide: { ...DEFAULT_WORSHIP_CHART_PREFERENCES.layouts.wide },
    },
  };
}

function isSameAsDefaultFlat(prefs: ChartReadingPreferences): boolean {
  return (
    prefs.fontSize === DEFAULT_CHART_PREFERENCES.fontSize &&
    prefs.columns === DEFAULT_CHART_PREFERENCES.columns &&
    prefs.pdfColumns === DEFAULT_CHART_PREFERENCES.pdfColumns &&
    prefs.showTabs === DEFAULT_CHART_PREFERENCES.showTabs &&
    prefs.accidental === DEFAULT_CHART_PREFERENCES.accidental &&
    prefs.viewMode === DEFAULT_CHART_PREFERENCES.viewMode &&
    prefs.stageDark === DEFAULT_CHART_PREFERENCES.stageDark &&
    prefs.autoScrollSpeed === DEFAULT_CHART_PREFERENCES.autoScrollSpeed
  );
}

export function readLegacyV1ChartPreferences(): ChartReadingPreferences | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_V1_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeLegacyFlatPrefs(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function resolveReadingPreferences(
  stored: WorshipChartPreferences,
  viewport: ChartViewportProfile,
): ChartReadingPreferences {
  const layout = stored.layouts[viewport];
  return {
    fontSize: layout.fontSize,
    columns: layout.columns,
    pdfColumns: stored.pdfColumns,
    showTabs: stored.showTabs,
    accidental: stored.accidental,
    viewMode: stored.viewMode,
    stageDark: stored.stageDark,
    autoScrollSpeed: stored.autoScrollSpeed,
  };
}

export function buildPreferencePatch<K extends keyof ChartReadingPreferences>(
  key: K,
  value: ChartReadingPreferences[K],
  viewport: ChartViewportProfile,
): UpdateWorshipChartPreferencesInput {
  if (key === 'fontSize' || key === 'columns') {
    return {
      layouts: {
        [viewport]: { [key]: value },
      },
    };
  }
  return { [key]: value } as UpdateWorshipChartPreferencesInput;
}

function mergePreferencePatches(
  base: UpdateWorshipChartPreferencesInput | null,
  next: UpdateWorshipChartPreferencesInput,
): UpdateWorshipChartPreferencesInput {
  if (!base) {
    return {
      ...next,
      ...(next.layouts
        ? {
            layouts: {
              ...(next.layouts.compact ? { compact: { ...next.layouts.compact } } : {}),
              ...(next.layouts.wide ? { wide: { ...next.layouts.wide } } : {}),
            },
          }
        : {}),
    };
  }

  const mergedLayouts =
    base.layouts || next.layouts
      ? {
          ...(base.layouts?.compact || next.layouts?.compact
            ? {
                compact: {
                  ...base.layouts?.compact,
                  ...next.layouts?.compact,
                },
              }
            : {}),
          ...(base.layouts?.wide || next.layouts?.wide
            ? {
                wide: {
                  ...base.layouts?.wide,
                  ...next.layouts?.wide,
                },
              }
            : {}),
        }
      : undefined;

  return {
    ...base,
    ...next,
    ...(mergedLayouts ? { layouts: mergedLayouts } : {}),
  };
}

export function loadStoredChartPreferencesCache(
  viewport: ChartViewportProfile = detectViewportProfile(),
): WorshipChartPreferences {
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      const normalized = normalizeWorshipChartPreferences(JSON.parse(rawV2));
      if (normalized.hasStoredPreferences) {
        return normalized.preferences;
      }
    }
  } catch {
    // Fall back to V1 / defaults below.
  }

  const legacy = readLegacyV1ChartPreferences();
  if (legacy) {
    return mergeWorshipChartPreferences(cloneDefaultStoredPreferences(), {
      pdfColumns: legacy.pdfColumns,
      showTabs: legacy.showTabs,
      accidental: legacy.accidental,
      viewMode: legacy.viewMode,
      stageDark: legacy.stageDark,
      autoScrollSpeed: legacy.autoScrollSpeed,
      layouts: {
        [viewport]: {
          fontSize: legacy.fontSize,
          columns: legacy.columns,
        },
      },
    });
  }

  return cloneDefaultStoredPreferences();
}

export function saveStoredChartPreferencesCache(prefs: WorshipChartPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota/privacy errors gracefully.
  }
}

export function loadChartPreferences(
  viewport: ChartViewportProfile = detectViewportProfile(),
): ChartReadingPreferences {
  return resolveReadingPreferences(loadStoredChartPreferencesCache(viewport), viewport);
}

export function saveChartPreferences(
  prefs: ChartReadingPreferences,
  viewport: ChartViewportProfile = detectViewportProfile(),
): void {
  const current = loadStoredChartPreferencesCache(viewport);
  const next = mergeWorshipChartPreferences(current, {
    pdfColumns: prefs.pdfColumns,
    showTabs: prefs.showTabs,
    accidental: prefs.accidental,
    viewMode: prefs.viewMode,
    stageDark: prefs.stageDark,
    autoScrollSpeed: prefs.autoScrollSpeed,
    layouts: {
      [viewport]: {
        fontSize: prefs.fontSize,
        columns: prefs.columns,
      },
    },
  });
  saveStoredChartPreferencesCache(next);
}

export function useChartPreferences() {
  const [viewportProfile, setViewportProfile] = useState<ChartViewportProfile>(() =>
    detectViewportProfile(),
  );
  const [storedPrefs, setStoredPrefs] = useState<WorshipChartPreferences>(() =>
    loadStoredChartPreferencesCache(detectViewportProfile()),
  );

  const preferencesQuery = useWorshipChartPreferencesQuery();
  const updateMutation = useUpdateWorshipChartPreferencesMutation();
  const mutateAsyncRef = useRef(updateMutation.mutateAsync);
  mutateAsyncRef.current = updateMutation.mutateAsync;

  const pendingPatchRef = useRef<UpdateWorshipChartPreferencesInput | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const migratedLegacyRef = useRef(false);

  const flushPendingPatch = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const patch = pendingPatchRef.current;
    if (!patch) {
      return;
    }
    pendingPatchRef.current = null;

    void mutateAsyncRef
      .current(patch)
      .then((response) => {
        if (pendingPatchRef.current) {
          const merged = mergeWorshipChartPreferences(
            response.preferences,
            pendingPatchRef.current,
          );
          setStoredPrefs(merged);
          saveStoredChartPreferencesCache(merged);
          return;
        }
        setStoredPrefs(response.preferences);
        saveStoredChartPreferencesCache(response.preferences);
      })
      .catch(() => {
        // Keep optimistic local cache intact when offline or request fails.
      });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia(WIDE_VIEWPORT_MEDIA_QUERY);
    const updateProfile = () => {
      setViewportProfile(media.matches ? 'wide' : 'compact');
    };
    updateProfile();

    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', updateProfile);
      return () => media.removeEventListener('change', updateProfile);
    }
    media.addListener(updateProfile);
    return () => media.removeListener(updateProfile);
  }, []);

  useEffect(() => {
    const serverData = preferencesQuery.data;
    if (!serverData) {
      return;
    }

    if (serverData.hasStoredPreferences) {
      const next = pendingPatchRef.current
        ? mergeWorshipChartPreferences(serverData.preferences, pendingPatchRef.current)
        : serverData.preferences;
      setStoredPrefs(next);
      saveStoredChartPreferencesCache(next);
      return;
    }

    if (migratedLegacyRef.current) {
      return;
    }
    migratedLegacyRef.current = true;

    const legacy = readLegacyV1ChartPreferences();
    if (!legacy || isSameAsDefaultFlat(legacy)) {
      return;
    }

    const migrationPatch: UpdateWorshipChartPreferencesInput = {
      pdfColumns: legacy.pdfColumns,
      showTabs: legacy.showTabs,
      accidental: legacy.accidental,
      viewMode: legacy.viewMode,
      stageDark: legacy.stageDark,
      autoScrollSpeed: legacy.autoScrollSpeed,
      layouts: {
        [viewportProfile]: {
          fontSize: legacy.fontSize,
          columns: legacy.columns,
        },
      },
    };

    void mutateAsyncRef
      .current(migrationPatch)
      .then((response) => {
        const next = pendingPatchRef.current
          ? mergeWorshipChartPreferences(response.preferences, pendingPatchRef.current)
          : response.preferences;
        setStoredPrefs(next);
        saveStoredChartPreferencesCache(next);
      })
      .catch(() => {
        // Retry on a future mount if offline during first migration.
        migratedLegacyRef.current = false;
      });
  }, [preferencesQuery.data, viewportProfile]);

  useEffect(() => {
    return () => {
      flushPendingPatch();
    };
  }, [flushPendingPatch]);

  const updatePref = useCallback(
    <K extends keyof ChartReadingPreferences>(key: K, value: ChartReadingPreferences[K]) => {
      const patch = buildPreferencePatch(key, value, viewportProfile);
      setStoredPrefs((prev) => {
        const next = mergeWorshipChartPreferences(prev, patch);
        saveStoredChartPreferencesCache(next);
        return next;
      });

      pendingPatchRef.current = mergePreferencePatches(pendingPatchRef.current, patch);
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        flushPendingPatch();
      }, SYNC_DEBOUNCE_MS);
    },
    [flushPendingPatch, viewportProfile],
  );

  const prefs = useMemo(
    () => resolveReadingPreferences(storedPrefs, viewportProfile),
    [storedPrefs, viewportProfile],
  );

  return {
    prefs,
    viewportProfile,
    updatePref,
    isLoadingPreferences: preferencesQuery.isLoading,
    isSyncingPreferences: updateMutation.isPending,
  };
}
