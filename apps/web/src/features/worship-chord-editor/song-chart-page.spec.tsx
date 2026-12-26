import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SongChartPage } from './song-chart-page';

const mockApi = vi.hoisted(() => ({
  getSongChart: vi.fn(),
  upsertSongChart: vi.fn(),
  listSongChartRevisions: vi.fn(),
  restoreSongChartRevision: vi.fn(),
  getServiceCharts: vi.fn(),
  importFromUrl: vi.fn(),
}));

vi.mock('./worship-chord-editor-api', () => ({
  worshipChordEditorApi: mockApi,
  createWorshipChordEditorApi: () => mockApi,
}));

function renderPage(initialEntry = '/worship/repertoire/songs/song-1/chart') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/worship/repertoire/songs/:songId/chart" element={<SongChartPage />} />
          <Route path="/worship/repertoire" element={<div>Repertório</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('SongChartPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage?.clear();
  });

  it('shows empty state with creation/import options when song has no chart yet', async () => {
    mockApi.getSongChart.mockResolvedValueOnce({
      song: {
        id: 'song-1',
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        defaultKey: 'G',
        frequentKeys: ['G'],
        chordChartUrl: 'https://www.cifraclub.com.br/casa-worship/a-casa-e-sua/',
        referenceUrl: null,
        lyrics: null,
        hasLyrics: false,
      },
      chart: null,
    });

    renderPage();

    expect(
      await screen.findByText('Esta música ainda não tem uma cifra própria'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar do zero' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importar por URL/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir link externo atual/i })).toHaveAttribute(
      'href',
      'https://www.cifraclub.com.br/casa-worship/a-casa-e-sua/',
    );
  });

  it('renders existing chart, switches view modes, transposes and edits in hybrid mode', async () => {
    const user = userEvent.setup();
    mockApi.getSongChart.mockResolvedValue({
      song: {
        id: 'song-1',
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        defaultKey: 'G',
        frequentKeys: ['G'],
        chordChartUrl: null,
        referenceUrl: null,
        lyrics: 'Essa casa é sua casa',
        hasLyrics: true,
      },
      chart: {
        id: 'chart-1',
        churchId: 'church-1',
        songId: 'song-1',
        contentChordPro: '[Refrão]\n[G]Essa casa é [D/F#]sua casa',
        originalKey: 'G',
        bpm: 72,
        timeSignature: '4/4',
        capo: 0,
        sourceUrl: null,
        version: 1,
        updatedByUserId: 'user-1',
        updatedByName: 'Membro',
        createdAt: '2026-12-26T12:00:00.000Z',
        updatedAt: '2026-12-26T12:00:00.000Z',
      },
    });

    renderPage('/worship/repertoire/songs/song-1/chart?key=A');

    expect(await screen.findByText('A Casa É Sua')).toBeInTheDocument();
    // Auto-transposed from G to A via ?key=A
    expect(screen.getByText(/A\s+E\/G#/)).toBeInTheDocument();

    // Switch to Compact mode
    await user.click(screen.getByRole('button', { name: 'Compacta' }));
    expect(screen.getByText('A E/G#')).toBeInTheDocument();

    // Open editor and switch to ChordPro mode
    await user.click(screen.getByRole('button', { name: 'Editar' }));
    await user.click(screen.getByRole('button', { name: 'ChordPro' }));
    expect(screen.getByLabelText('Conteúdo da cifra')).toHaveValue(
      '[Refrão]\n[G]Essa casa é [D/F#]sua casa',
    );

    mockApi.upsertSongChart.mockResolvedValueOnce({
      song: {
        id: 'song-1',
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        defaultKey: 'G',
        frequentKeys: ['G'],
        chordChartUrl: null,
        referenceUrl: null,
        lyrics: 'Essa casa é sua casa',
        hasLyrics: true,
      },
      chart: {
        id: 'chart-1',
        churchId: 'church-1',
        songId: 'song-1',
        contentChordPro: '[Refrão]\n[G]Essa casa é [D/F#]sua casa',
        originalKey: 'G',
        bpm: 72,
        timeSignature: '4/4',
        capo: 0,
        sourceUrl: null,
        version: 2,
        updatedByUserId: 'user-1',
        updatedByName: 'Membro',
        createdAt: '2026-12-26T12:00:00.000Z',
        updatedAt: '2026-12-26T12:05:00.000Z',
      },
    });

    await user.click(screen.getByRole('button', { name: 'Salvar cifra' }));
    await waitFor(() => {
      expect(mockApi.upsertSongChart).toHaveBeenCalledTimes(1);
    });
  });
});
