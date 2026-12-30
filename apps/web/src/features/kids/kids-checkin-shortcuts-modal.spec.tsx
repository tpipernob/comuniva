import { KidsRoomCheckinMode, type KidsRoomDto } from '@comuniva/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as plaqueExporter from './checkin-plaque-exporter';
import { KidsCheckinShortcutsModal } from './kids-checkin-shortcuts-modal';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';

const ROOMS: KidsRoomDto[] = [
  {
    id: '550e8400-e29b-41d4-a716-446655440030',
    churchId: CHURCH_ID,
    name: 'Berçário',
    slug: 'bercario',
    minAgeYears: 0,
    maxAgeYears: 2,
    displayOrder: 10,
    capacity: 10,
    notes: null,
    checkinMode: KidsRoomCheckinMode.PICKUP_CODE,
    isActive: true,
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
  },
  {
    id: '550e8400-e29b-41d4-a716-446655440031',
    churchId: CHURCH_ID,
    name: 'Juniores',
    slug: 'juniores',
    minAgeYears: 9,
    maxAgeYears: 11,
    displayOrder: 40,
    capacity: 20,
    notes: null,
    checkinMode: KidsRoomCheckinMode.ATTENDANCE,
    isActive: true,
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
  },
  {
    id: '550e8400-e29b-41d4-a716-446655440032',
    churchId: CHURCH_ID,
    name: 'Sala Desativada',
    slug: 'sala-desativada',
    minAgeYears: 6,
    maxAgeYears: 8,
    displayOrder: 50,
    capacity: null,
    notes: null,
    checkinMode: KidsRoomCheckinMode.PICKUP_CODE,
    isActive: false,
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
  },
];

describe('KidsCheckinShortcutsModal', () => {
  it('lists general reception + active rooms only, copies short slug link, provides WhatsApp link and prints all plaques', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const printSpy = vi.spyOn(plaqueExporter, 'printAllCheckinPlaques').mockReturnValue(true);
    const downloadSpy = vi
      .spyOn(plaqueExporter, 'downloadCheckinPlaquePng')
      .mockResolvedValue(undefined);

    render(
      <KidsCheckinShortcutsModal
        isOpen
        churchName="Igreja Missionária"
        rooms={ROOMS}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('QR Codes e Links de Chegada')).toBeInTheDocument();
    expect(within(dialog).getByText('Recepção — Check-in Infantil')).toBeInTheDocument();
    expect(within(dialog).getByText('Berçário')).toBeInTheDocument();
    expect(within(dialog).getByText('Juniores')).toBeInTheDocument();
    expect(within(dialog).queryByText('Sala Desativada')).not.toBeInTheDocument();

    // Renders inline SVG QR codes for Reception + 2 active rooms
    expect(within(dialog).getAllByRole('img', { name: /QR Code de/ })).toHaveLength(3);

    // Copy link for Berçário copies the human-friendly slug URL
    const copyButtons = within(dialog).getAllByRole('button', { name: /Copiar link/ });
    await user.click(copyButtons[1]!);
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/checkin\/bercario$/));

    // WhatsApp link points to wa.me/?text=...
    const whatsappLinks = within(dialog).getAllByRole('link', { name: /WhatsApp/ });
    expect(whatsappLinks[1]).toHaveAttribute(
      'href',
      expect.stringContaining('https://wa.me/?text='),
    );

    // Download PNG plaque passes stable id in qrUrl and slug in displayUrl
    const downloadButtons = within(dialog).getAllByRole('button', { name: /Baixar placa \(PNG\)/ });
    await user.click(downloadButtons[1]!);
    expect(downloadSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        churchName: 'Igreja Missionária',
        item: expect.objectContaining({
          title: 'Berçário',
          qrUrl: expect.stringContaining('/checkin/550e8400-e29b-41d4-a716-446655440030'),
          displayUrl: expect.stringContaining('/checkin/bercario'),
        }),
      }),
    );

    // Print all plaques
    await user.click(within(dialog).getByRole('button', { name: 'Imprimir todas as placas' }));
    expect(printSpy).toHaveBeenCalledWith('Igreja Missionária', expect.any(Array));
    expect(printSpy.mock.calls[0]?.[1]).toHaveLength(3);

    // Send all links in one WhatsApp message
    const shareAllLink = within(dialog).getByRole('link', {
      name: 'Enviar todos no WhatsApp',
    });
    const shareAllHref = shareAllLink.getAttribute('href') ?? '';
    expect(shareAllHref).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const decodedAllMsg = decodeURIComponent(shareAllHref.replace('https://wa.me/?text=', ''));
    expect(decodedAllMsg).toContain('Igreja Missionária');
    expect(decodedAllMsg).toContain('/checkin');
    expect(decodedAllMsg).toContain('Berçário');
    expect(decodedAllMsg).toContain('/checkin/bercario');
    expect(decodedAllMsg).toContain('Juniores');
    expect(decodedAllMsg).toContain('/checkin/juniores');
    expect(decodedAllMsg).not.toContain('Sala Desativada');

    // Copy all links in one message
    await user.click(within(dialog).getByRole('button', { name: 'Copiar todos os links' }));
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('/checkin/bercario'));
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('/checkin/juniores'));

    printSpy.mockRestore();
    downloadSpy.mockRestore();
  });
});
