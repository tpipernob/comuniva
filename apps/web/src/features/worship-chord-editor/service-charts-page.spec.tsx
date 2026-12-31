import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceChartsPage } from './service-charts-page';

const mockApi = vi.hoisted(() => ({
  getChartPreferences: vi.fn(),
  updateChartPreferences: vi.fn(),
  getServiceCharts: vi.fn(),
  upsertSongChartCustomization: vi.fn(),
  deleteSongChartCustomization: vi.fn(),
}));

vi.mock('./worship-chord-editor-api', () => ({
  worshipChordEditorApi: mockApi,
  createWorshipChordEditorApi: () => mockApi,
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/worship/repertoire/services/svc-1/charts']}>
        <Routes>
          <Route
            path="/worship/repertoire/services/:serviceId/charts"
            element={<ServiceChartsPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ServiceChartsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage?.clear();
    mockApi.getChartPreferences.mockResolvedValue({
      preferences: {
        pdfColumns: 1,
        showTabs: true,
        accidental: 'sharp',
        viewMode: 'full',
        stageDark: true,
        autoScrollSpeed: 3,
        layouts: {
          compact: { fontSize: 15, columns: 1 },
          wide: { fontSize: 15, columns: 1 },
        },
      },
      hasStoredPreferences: false,
    });
    mockApi.updateChartPreferences.mockImplementation(async (patch) => ({
      preferences: {
        pdfColumns: patch.pdfColumns ?? 1,
        showTabs: patch.showTabs ?? true,
        accidental: patch.accidental ?? 'sharp',
        viewMode: patch.viewMode ?? 'full',
        stageDark: patch.stageDark ?? true,
        autoScrollSpeed: patch.autoScrollSpeed ?? 3,
        layouts: {
          compact: { fontSize: 15, columns: 1, ...patch.layouts?.compact },
          wide: { fontSize: 15, columns: 1, ...patch.layouts?.wide },
        },
      },
      hasStoredPreferences: true,
    }));
  });

  it('auto-transposes songs to service keys and navigates in Stage Mode', async () => {
    const user = userEvent.setup();
    mockApi.getServiceCharts.mockResolvedValueOnce({
      serviceId: 'svc-1',
      title: 'Culto Domingo Noite',
      serviceDate: '2026-12-27',
      startTime: '19:00',
      scheduleStatus: 'PUBLISHED',
      ministers: [{ teamMemberId: 'tm-1', personId: 'p-1', memberName: 'Ana Paula' }],
      items: [
        {
          itemId: 'i-1',
          songId: 's-1',
          position: 1,
          title: 'A Casa É Sua',
          artist: 'Casa Worship',
          musicalKey: 'A',
          notes: 'Começar suave',
          referenceUrl: 'https://www.youtube.com/watch?v=casa',
          chart: {
            id: 'c-1',
            churchId: 'ch-1',
            songId: 's-1',
            contentChordPro: '[G]Essa casa é sua',
            originalKey: 'G',
            bpm: 72,
            timeSignature: '4/4',
            capo: 0,
            sourceUrl: null,
            version: 1,
            updatedByUserId: 'u-1',
            updatedByName: 'Membro',
            createdAt: '2026-12-26T12:00:00.000Z',
            updatedAt: '2026-12-26T12:00:00.000Z',
          },
          tablatures: [
            {
              id: 'tab-1',
              churchId: 'ch-1',
              songId: 's-1',
              instrument: 'GUITAR_6',
              tuning: 'STANDARD',
              part: 'INTRO',
              partLabel: null,
              baseKey: 'G',
              notes: 'Delay pontuado',
              displayOrder: 0,
              content: {
                version: 1,
                columns: [{ type: 'step', notes: { '0': { fret: 3 } } }],
              },
              createdByUserId: 'u-1',
              updatedByUserId: 'u-1',
              updatedByName: 'Membro',
              createdAt: '2026-12-31T10:00:00.000Z',
              updatedAt: '2026-12-31T10:00:00.000Z',
            },
          ],
        },
        {
          itemId: 'i-2',
          songId: 's-2',
          position: 2,
          title: 'Santo Pra Sempre',
          artist: null,
          musicalKey: 'C',
          notes: null,
          chart: {
            id: 'c-2',
            churchId: 'ch-1',
            songId: 's-2',
            contentChordPro: '[C]Santo é o Senhor',
            originalKey: 'C',
            bpm: 70,
            timeSignature: '4/4',
            capo: 0,
            sourceUrl: null,
            version: 1,
            updatedByUserId: 'u-1',
            updatedByName: 'Membro',
            createdAt: '2026-12-26T12:00:00.000Z',
            updatedAt: '2026-12-26T12:00:00.000Z',
          },
          tablatures: [],
        },
      ],
    });

    renderPage();

    expect(await screen.findByText('Culto Domingo Noite')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ouvir referência/i })).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=casa',
    );
    // Auto-transposed chord from G to A for item 1
    expect(screen.getAllByText('A').length).toBeGreaterThan(0);

    // Switch to Tablaturas tab in service booklet: transposed G -> A (+2): fret 3 -> 5
    await user.click(screen.getByRole('button', { name: 'Tablaturas (1)' }));
    expect(screen.getByText(/e\|-5--\|/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Gerenciar tablaturas/i })).toHaveAttribute(
      'href',
      '/worship/repertoire/songs/s-1/chart?tab=tabs&key=A',
    );
    await user.click(screen.getByRole('button', { name: 'Completa' }));

    // Enter Stage Mode
    await user.click(screen.getByRole('button', { name: 'Modo Palco' }));
    const initialStageDialog = screen.getByRole('dialog', { name: 'Modo Palco' });
    expect(initialStageDialog).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    // Toggle to Tablaturas inside Stage Mode
    await user.click(within(initialStageDialog).getByRole('button', { name: 'Tablaturas (1)' }));
    expect(within(initialStageDialog).getByText(/e\|-5--\|/)).toBeInTheDocument();
    await user.click(within(initialStageDialog).getByRole('button', { name: 'Cifra' }));

    // Navigate to next song
    await user.click(screen.getByRole('button', { name: 'Próxima' }));
    const stageDialog = screen.getByRole('dialog', { name: 'Modo Palco' });
    expect(within(stageDialog).getByText('2 / 2')).toBeInTheDocument();
    expect(within(stageDialog).getByText('2. Santo Pra Sempre')).toBeInTheDocument();

    // Enter Personalizar mode pauses auto-scroll, switching back exits Personalizar
    await user.click(
      within(stageDialog).getByRole('button', { name: 'Iniciar rolagem automática' }),
    );
    expect(
      within(stageDialog).getByRole('button', { name: 'Pausar rolagem automática' }),
    ).toBeInTheDocument();

    await user.click(within(stageDialog).getByRole('button', { name: 'Personalizar' }));
    expect(
      within(stageDialog).getByRole('region', { name: 'Barra de personalização' }),
    ).toBeInTheDocument();
    expect(
      within(stageDialog).getByRole('button', { name: 'Iniciar rolagem automática' }),
    ).toBeDisabled();

    await user.click(within(stageDialog).getByRole('button', { name: 'Anterior' }));
    expect(
      within(stageDialog).queryByRole('region', { name: 'Barra de personalização' }),
    ).not.toBeInTheDocument();
  });
});
