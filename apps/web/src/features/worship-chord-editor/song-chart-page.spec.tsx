import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SongChartPage } from './song-chart-page';

const mockApi = vi.hoisted(() => ({
  getChartPreferences: vi.fn(),
  updateChartPreferences: vi.fn(),
  getSongChart: vi.fn(),
  upsertSongChart: vi.fn(),
  listSongChartRevisions: vi.fn(),
  restoreSongChartRevision: vi.fn(),
  getServiceCharts: vi.fn(),
  importFromUrl: vi.fn(),
  upsertSongChartCustomization: vi.fn(),
  deleteSongChartCustomization: vi.fn(),
  createSongTablature: vi.fn(),
  updateSongTablature: vi.fn(),
  deleteSongTablature: vi.fn(),
  reorderSongTablatures: vi.fn(),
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

  it('shows empty state with creation/import options when song has no chart yet', async () => {
    mockApi.getSongChart.mockResolvedValueOnce({
      song: {
        id: 'song-1',
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        defaultKey: 'G',
        frequentKeys: ['G'],
        referenceUrl: 'https://www.youtube.com/watch?v=casa',
      },
      chart: null,
    });

    renderPage();

    expect(
      await screen.findByText('Esta música ainda não tem uma cifra própria'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar do zero' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importar por URL/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ouvir referência/i })).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=casa',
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
        referenceUrl: 'https://www.youtube.com/watch?v=casa',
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
    expect(screen.getByRole('link', { name: /Ouvir referência/i })).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=casa',
    );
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
    expect(screen.getByLabelText('Link de referência')).toHaveValue(
      'https://www.youtube.com/watch?v=casa',
    );

    mockApi.upsertSongChart.mockResolvedValueOnce({
      song: {
        id: 'song-1',
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        defaultKey: 'G',
        frequentKeys: ['G'],
        referenceUrl: 'https://www.youtube.com/watch?v=casa',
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

  it('hides sections outside Personalizar mode, toggles Original, shows dimmed in Personalizar and saves', async () => {
    const user = userEvent.setup();
    const customization = {
      id: 'cust-1',
      churchId: 'church-1',
      songId: 'song-1',
      userId: 'user-1',
      baseChartVersion: 1,
      isOutdated: true,
      config: {
        sectionOrder: [],
        sections: {
          'refrao#2': { hidden: true },
          'refrao#1': { highlight: 'amber' as const, note: 'Repetir 2x' },
        },
      },
      createdAt: '2026-12-26T12:00:00.000Z',
      updatedAt: '2026-12-26T12:00:00.000Z',
    };

    mockApi.getSongChart.mockResolvedValue({
      song: {
        id: 'song-1',
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        defaultKey: 'G',
        frequentKeys: ['G'],
        referenceUrl: null,
      },
      chart: {
        id: 'chart-1',
        churchId: 'church-1',
        songId: 'song-1',
        contentChordPro: '[Refrão]\n[G]Primeira parte\n[Refrão]\n[D]Trecho repetido',
        originalKey: 'G',
        bpm: 72,
        timeSignature: '4/4',
        capo: 0,
        sourceUrl: null,
        version: 2,
        updatedByUserId: 'user-1',
        updatedByName: 'Membro',
        createdAt: '2026-12-26T12:00:00.000Z',
        updatedAt: '2026-12-26T12:00:00.000Z',
      },
      customization,
    });

    mockApi.upsertSongChartCustomization.mockResolvedValueOnce({
      ...customization,
      baseChartVersion: 2,
      isOutdated: false,
    });
    mockApi.deleteSongChartCustomization.mockResolvedValueOnce(undefined);

    renderPage();

    // Hidden section is completely absent in default "Minha versão"
    expect(await screen.findByText('Repetir 2x')).toBeInTheDocument();
    expect(screen.queryByText('Trecho repetido')).not.toBeInTheDocument();
    expect(screen.getByText(/atualizada desde sua última personalização/i)).toBeInTheDocument();

    // PDF options popover appears with columns and personalizations checkbox
    await user.click(screen.getByRole('button', { name: 'Baixar PDF' }));
    expect(screen.getByRole('dialog', { name: 'Opções de exportação PDF' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 coluna' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '2 colunas' }));
    expect(screen.getByRole('button', { name: '2 colunas' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('checkbox', { name: /Incluir minhas personalizações no PDF/i }),
    ).toBeChecked();
    expect(screen.getByRole('button', { name: 'Gerar PDF' })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Switch to Original reveals hidden section
    await user.click(screen.getByRole('button', { name: 'Original' }));
    expect(screen.getByText('Trecho repetido')).toBeInTheDocument();

    // Switch back to Minha versão and acknowledge outdated banner ("Manter assim")
    await user.click(screen.getByRole('button', { name: 'Minha versão' }));
    await user.click(screen.getByRole('button', { name: 'Manter assim' }));
    await waitFor(() => {
      expect(mockApi.upsertSongChartCustomization).toHaveBeenCalledWith('song-1', {
        config: customization.config,
      });
    });

    // Enter Personalizar mode: hidden section shows dimmed label with "Mostrar"
    await user.click(screen.getByRole('button', { name: 'Personalizar' }));
    expect(screen.getByText('Oculta na sua visualização')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Barra de personalização' })).toBeInTheDocument();

    // Reset via "Restaurar padrão"
    await user.click(screen.getByRole('button', { name: 'Restaurar padrão' }));
    await waitFor(() => {
      expect(mockApi.deleteSongChartCustomization).toHaveBeenCalledWith('song-1');
    });
  });

  it('switches to Tablaturas tab, transposes with the song key, and creates a new tablature', async () => {
    const user = userEvent.setup();
    const existingTab = {
      id: 'tab-1',
      churchId: 'church-1',
      songId: 'song-1',
      instrument: 'GUITAR_6' as const,
      tuning: 'STANDARD' as const,
      part: 'INTRO' as const,
      partLabel: null,
      baseKey: 'G' as const,
      notes: 'Delay 1/8',
      displayOrder: 0,
      content: {
        version: 1 as const,
        columns: [{ type: 'step' as const, notes: { '0': { fret: 3 } } }],
      },
      createdByUserId: 'user-1',
      updatedByUserId: 'user-1',
      updatedByName: 'Membro',
      createdAt: '2026-12-31T10:00:00.000Z',
      updatedAt: '2026-12-31T10:00:00.000Z',
    };

    mockApi.getSongChart.mockResolvedValue({
      song: {
        id: 'song-1',
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        defaultKey: 'G',
        frequentKeys: ['G'],
        referenceUrl: null,
      },
      chart: {
        id: 'chart-1',
        churchId: 'church-1',
        songId: 'song-1',
        contentChordPro: '[Refrão]\n[G]Essa casa é sua casa',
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
      customization: null,
      tablatures: [existingTab],
    });

    mockApi.createSongTablature.mockResolvedValueOnce({
      ...existingTab,
      id: 'tab-2',
      part: 'SOLO',
      displayOrder: 1,
    });

    renderPage('/worship/repertoire/songs/song-1/chart?key=A');

    // Chord view stays clean (no tablature notes shown in Completa mode)
    expect(await screen.findByText(/Essa casa é sua casa/)).toBeInTheDocument();
    expect(screen.queryByText('Delay 1/8')).not.toBeInTheDocument();

    // Open Tablaturas (1) tab
    await user.click(screen.getByRole('button', { name: 'Tablaturas (1)' }));
    expect(screen.getByText('Delay 1/8')).toBeInTheDocument();
    // Transposed G -> A (+2): fret 3 -> 5
    expect(screen.getByText(/e\|-5--\|/)).toBeInTheDocument();

    // Transpose +1 semitone (A -> Bb): fret 5 -> 6
    await user.click(screen.getByRole('button', { name: 'Subir meio tom' }));
    expect(screen.getByText(/e\|-6--\|/)).toBeInTheDocument();

    // Create a new tablature directly inside the tab
    await user.click(screen.getByRole('button', { name: /Nova tablatura/i }));
    expect(await screen.findByRole('dialog', { name: 'Nova tablatura' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Salvar tablatura/i }));

    await waitFor(() => {
      expect(mockApi.createSongTablature).toHaveBeenCalledTimes(1);
    });
  });
});
