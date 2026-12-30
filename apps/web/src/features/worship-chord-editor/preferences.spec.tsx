import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WORSHIP_CHART_PREFERENCES,
  mergeWorshipChartPreferences,
  type UpdateWorshipChartPreferencesInput,
  type WorshipChartPreferences,
} from '@comuniva/shared';
import { useChartPreferences } from './preferences';

const mockApi = vi.hoisted(() => ({
  getChartPreferences: vi.fn(),
  updateChartPreferences: vi.fn(),
}));

vi.mock('./worship-chord-editor-api', () => ({
  worshipChordEditorApi: mockApi,
  createWorshipChordEditorApi: () => mockApi,
}));

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('768') ? width >= 768 : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    writable: true,
    value: mockStorage,
  });
}

describe('useChartPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installMemoryLocalStorage();
    setViewportWidth(1024);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('prefers server preferences when hasStoredPreferences=true and separates compact vs wide layouts', async () => {
    const serverPrefs: WorshipChartPreferences = {
      ...DEFAULT_WORSHIP_CHART_PREFERENCES,
      accidental: 'flat',
      viewMode: 'compact',
      layouts: {
        compact: { fontSize: 19, columns: 1 },
        wide: { fontSize: 14, columns: 2 },
      },
    };
    mockApi.getChartPreferences.mockResolvedValue({
      preferences: serverPrefs,
      hasStoredPreferences: true,
    });

    setViewportWidth(390);
    const { result: mobileResult } = renderHook(() => useChartPreferences(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(mobileResult.current.prefs.fontSize).toBe(19);
    });
    expect(mobileResult.current.viewportProfile).toBe('compact');
    expect(mobileResult.current.prefs.columns).toBe(1);
    expect(mobileResult.current.prefs.accidental).toBe('flat');

    setViewportWidth(1280);
    const { result: wideResult } = renderHook(() => useChartPreferences(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(wideResult.current.prefs.columns).toBe(2);
    });
    expect(wideResult.current.viewportProfile).toBe('wide');
    expect(wideResult.current.prefs.fontSize).toBe(14);
  });

  it('migrates legacy v1 localStorage preferences once when server has no stored preferences', async () => {
    window.localStorage.setItem(
      'comuniva:chart-preferences:v1',
      JSON.stringify({
        fontSize: 18,
        columns: 2,
        pdfColumns: 2,
        showTabs: false,
        accidental: 'flat',
        viewMode: 'lyrics',
        stageDark: false,
        autoScrollSpeed: 7,
      }),
    );

    mockApi.getChartPreferences.mockResolvedValueOnce({
      preferences: DEFAULT_WORSHIP_CHART_PREFERENCES,
      hasStoredPreferences: false,
    });
    mockApi.updateChartPreferences.mockImplementationOnce(
      async (patch: UpdateWorshipChartPreferencesInput) => ({
        preferences: mergeWorshipChartPreferences(DEFAULT_WORSHIP_CHART_PREFERENCES, patch),
        hasStoredPreferences: true,
      }),
    );

    setViewportWidth(390);
    const { result } = renderHook(() => useChartPreferences(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(mockApi.updateChartPreferences).toHaveBeenCalledTimes(1);
    });
    expect(mockApi.updateChartPreferences).toHaveBeenCalledWith({
      pdfColumns: 2,
      showTabs: false,
      accidental: 'flat',
      viewMode: 'lyrics',
      stageDark: false,
      autoScrollSpeed: 7,
      layouts: {
        compact: { fontSize: 18, columns: 2 },
      },
    });
    expect(result.current.prefs.accidental).toBe('flat');
    expect(result.current.prefs.fontSize).toBe(18);
  });

  it('coalesces rapid updates into one debounced PATCH and keeps local state when offline', async () => {
    vi.useFakeTimers();
    mockApi.getChartPreferences.mockResolvedValueOnce({
      preferences: DEFAULT_WORSHIP_CHART_PREFERENCES,
      hasStoredPreferences: true,
    });
    mockApi.updateChartPreferences.mockRejectedValueOnce(new Error('Network offline'));

    setViewportWidth(390);
    const { result } = renderHook(() => useChartPreferences(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      result.current.updatePref('fontSize', 16);
      result.current.updatePref('fontSize', 17);
      result.current.updatePref('accidental', 'flat');
    });

    expect(result.current.prefs.fontSize).toBe(17);
    expect(result.current.prefs.accidental).toBe('flat');
    expect(mockApi.updateChartPreferences).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(550);
      await Promise.resolve();
    });

    expect(mockApi.updateChartPreferences).toHaveBeenCalledTimes(1);
    expect(mockApi.updateChartPreferences).toHaveBeenCalledWith({
      accidental: 'flat',
      layouts: {
        compact: { fontSize: 17 },
      },
    });
    // Keeps optimistic value locally even after network failure
    expect(result.current.prefs.fontSize).toBe(17);
    expect(result.current.prefs.accidental).toBe('flat');
  });
});
