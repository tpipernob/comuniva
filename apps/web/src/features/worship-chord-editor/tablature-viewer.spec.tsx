import type { WorshipSongTablatureDto } from '@comuniva/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { TablatureEditorModal } from './tablature-editor-modal';
import { TablatureViewer } from './tablature-viewer';

const SAMPLE_TABS: WorshipSongTablatureDto[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    churchId: '22222222-2222-4222-8222-222222222222',
    songId: '33333333-3333-4333-8333-333333333333',
    instrument: 'GUITAR_6',
    tuning: 'STANDARD',
    part: 'INTRO',
    partLabel: null,
    baseKey: 'G',
    notes: 'Delay pontuado 1/8',
    displayOrder: 0,
    content: {
      version: 1,
      columns: [
        { type: 'step', notes: { '0': { fret: 3 }, '1': { fret: 0 } } },
        { type: 'step', notes: { '0': { fret: 5, technique: 'h' } } },
      ],
    },
    createdByUserId: null,
    updatedByUserId: null,
    updatedByName: 'João Guitarrista',
    createdAt: '2026-12-31T10:00:00.000Z',
    updatedAt: '2026-12-31T10:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111112',
    churchId: '22222222-2222-4222-8222-222222222222',
    songId: '33333333-3333-4333-8333-333333333333',
    instrument: 'BASS_4',
    tuning: 'DROP_D',
    part: 'CUSTOM',
    partLabel: 'Groove Ponte',
    baseKey: 'G',
    notes: null,
    displayOrder: 1,
    content: {
      version: 1,
      columns: [{ type: 'step', notes: { '3': { fret: 5 } } }],
    },
    createdByUserId: null,
    updatedByUserId: null,
    updatedByName: 'Pedro Baixista',
    createdAt: '2026-12-31T10:05:00.000Z',
    updatedAt: '2026-12-31T10:05:00.000Z',
  },
];

describe('TablatureViewer', () => {
  it('transposes frets in real time, supports instrument filter, octave toggle, and optional Capo toggle', () => {
    const { rerender } = render(
      <MemoryRouter>
        <TablatureViewer
          tablatures={SAMPLE_TABS}
          songOriginalKey="G"
          targetKey="A"
          capo={2}
          accidental="sharp"
          fontSize={15}
        />
      </MemoryRouter>,
    );

    // G -> A (+2 semitones): guitar 3 -> 5, 0 -> 2, h5 -> h7 (ignoring Capo 2 by default)
    expect(screen.getByText(/e\|-5--h7-\|/)).toBeInTheDocument();
    expect(screen.getByText(/B\|-2-----\|/)).toBeInTheDocument();
    expect(screen.getByText(/Delay pontuado 1\/8/)).toBeInTheDocument();

    // Enabling "Aplicar Capo 2ª" shifts A with Capo 2 back to G shape (3, 0, h5)
    fireEvent.click(screen.getByLabelText(/Aplicar Capo 2ª/i));
    expect(screen.getByText(/e\|-3--h5-\|/)).toBeInTheDocument();
    expect(screen.getAllByText(/Forma G \(Capo 2ª\)/)).toHaveLength(2);

    // Filter by Bass 4c hides Guitar card
    fireEvent.click(screen.getByRole('button', { name: /Baixo 4c \(1\)/i }));
    expect(screen.queryByText(/Delay pontuado 1\/8/)).not.toBeInTheDocument();
    expect(screen.getByText(/Groove Ponte/)).toBeInTheDocument();

    // Switch back to All and transpose down G -> F (-2 -> auto +12 = +10)
    fireEvent.click(screen.getByRole('button', { name: /Todos \(2\)/i }));
    fireEvent.click(screen.getByLabelText(/Aplicar Capo 2ª/i)); // disable capo
    rerender(
      <MemoryRouter>
        <TablatureViewer
          tablatures={SAMPLE_TABS}
          songOriginalKey="G"
          targetKey="F"
          capo={0}
          accidental="flat"
          fontSize={15}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/\+1 oitava \(auto\)/)).toBeInTheDocument();
    expect(screen.getByText(/e\|-13-h15-\|/)).toBeInTheDocument();
  });

  it('triggers reorder and 2-step delete confirmation callbacks', () => {
    const onReorder = vi.fn();
    const onDelete = vi.fn();

    render(
      <MemoryRouter>
        <TablatureViewer
          tablatures={SAMPLE_TABS}
          songOriginalKey="G"
          targetKey="G"
          capo={0}
          accidental="sharp"
          fontSize={15}
          onReorderTablatures={onReorder}
          onDeleteTablature={onDelete}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Mover Introdução para baixo/i }));
    expect(onReorder).toHaveBeenCalledWith([SAMPLE_TABS[1]!.id, SAMPLE_TABS[0]!.id]);

    fireEvent.click(screen.getByRole('button', { name: /Excluir Introdução/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onDelete).toHaveBeenCalledWith(SAMPLE_TABS[0]);
  });
});

describe('TablatureEditorModal', () => {
  it('supports editing cells in visual grid and converting pasted ASCII into structured columns', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <TablatureEditorModal
        isOpen
        initialTablature={null}
        defaultBaseKey="G"
        isSaving={false}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    // Switch to ASCII mode and paste a Cifra Club snippet
    fireEvent.click(screen.getByRole('tab', { name: /Colar \/ ASCII/i }));
    fireEvent.change(screen.getByLabelText('Colar tablatura ASCII'), {
      target: {
        value: [
          'e|---5h7---5---|',
          'B|---5-----5---|',
          'G|-------------|',
          'D|-------------|',
          'A|-------------|',
          'E|-------------|',
        ].join('\n'),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Converter para a grade/i }));

    // Should switch back to grid with parsed notes
    expect(screen.getByRole('tab', { name: /Grade visual/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByLabelText('Corda e, coluna 1: 5')).toBeInTheDocument();
    expect(screen.getByLabelText('Corda e, coluna 2: h7')).toBeInTheDocument();

    // Choose part SOLO + custom label and save
    fireEvent.change(screen.getByLabelText('Parte da música'), { target: { value: 'SOLO' } });
    fireEvent.change(screen.getByLabelText('Rótulo da parte'), { target: { value: 'Solo 1' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar tablatura/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        instrument: 'GUITAR_6',
        tuning: 'STANDARD',
        part: 'SOLO',
        partLabel: 'Solo 1',
        baseKey: 'G',
      }),
    );
  });
});
