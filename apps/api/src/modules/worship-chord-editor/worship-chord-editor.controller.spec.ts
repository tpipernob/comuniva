import { ChurchRole } from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipChordEditorController } from './worship-chord-editor.controller';
import type { WorshipChordEditorService } from './worship-chord-editor.service';

const ACTOR: AuthenticatedContext = {
  userId: '11111111-1111-4111-8111-111111111111',
  authUserId: 'auth-1',
  email: 'user@example.com',
  churchId: '22222222-2222-4222-8222-222222222222',
  role: ChurchRole.MEMBER,
  userProfile: { name: 'User', avatarUrl: null },
};

describe('WorshipChordEditorController', () => {
  it('delegates all 14 routes to WorshipChordEditorService', async () => {
    const mockService = {
      getChartPreferences: jest.fn().mockResolvedValue({ hasStoredPreferences: false }),
      updateChartPreferences: jest.fn().mockResolvedValue({ hasStoredPreferences: true }),
      importFromUrl: jest.fn().mockResolvedValue({ provider: 'cifraclub' }),
      getSongChart: jest
        .fn()
        .mockResolvedValue({ chart: null, customization: null, tablatures: [] }),
      upsertSongChart: jest
        .fn()
        .mockResolvedValue({ chart: { version: 1 }, customization: null, tablatures: [] }),
      listSongChartRevisions: jest.fn().mockResolvedValue({ data: [] }),
      restoreSongChartRevision: jest
        .fn()
        .mockResolvedValue({ chart: { version: 2 }, customization: null, tablatures: [] }),
      upsertSongChartCustomization: jest.fn().mockResolvedValue({ isOutdated: false }),
      deleteSongChartCustomization: jest.fn().mockResolvedValue(undefined),
      createSongTablature: jest.fn().mockResolvedValue({ id: 'tab-1' }),
      updateSongTablature: jest.fn().mockResolvedValue({ id: 'tab-1' }),
      deleteSongTablature: jest.fn().mockResolvedValue(undefined),
      reorderSongTablatures: jest.fn().mockResolvedValue({ data: [] }),
      getServiceCharts: jest.fn().mockResolvedValue({ items: [] }),
    };

    const controller = new WorshipChordEditorController(
      mockService as unknown as WorshipChordEditorService,
    );

    await controller.getChartPreferences(ACTOR);
    await controller.updateChartPreferences(ACTOR, { accidental: 'flat' });
    await controller.importFromUrl(ACTOR, { url: 'https://www.cifraclub.com.br/a/b/' });
    await controller.getSongChart(ACTOR, { songId: 'song-1' });
    await controller.upsertSongChart(ACTOR, { songId: 'song-1' }, { contentChordPro: '[G]Oi' });
    await controller.listSongChartRevisions(ACTOR, { songId: 'song-1' });
    await controller.restoreSongChartRevision(
      ACTOR,
      { songId: 'song-1', revisionId: 'rev-1' },
      { expectedVersion: 1 },
    );
    await controller.upsertSongChartCustomization(
      ACTOR,
      { songId: 'song-1' },
      { config: { sectionOrder: [], sections: {} } },
    );
    await controller.deleteSongChartCustomization(ACTOR, { songId: 'song-1' });
    await controller.createSongTablature(
      ACTOR,
      { songId: 'song-1' },
      {
        instrument: 'GUITAR_6',
        tuning: 'STANDARD',
        part: 'INTRO',
        content: { version: 1, columns: [{ type: 'step', notes: { '0': { fret: 5 } } }] },
      },
    );
    await controller.updateSongTablature(
      ACTOR,
      { songId: 'song-1', tablatureId: 'tab-1' },
      { notes: 'Delay 1/8' },
    );
    await controller.deleteSongTablature(ACTOR, { songId: 'song-1', tablatureId: 'tab-1' });
    await controller.reorderSongTablatures(
      ACTOR,
      { songId: 'song-1' },
      { tablatureIds: ['tab-1'] },
    );
    await controller.getServiceCharts(ACTOR, { serviceId: 'svc-1' });

    expect(mockService.getChartPreferences).toHaveBeenCalledTimes(1);
    expect(mockService.updateChartPreferences).toHaveBeenCalledTimes(1);
    expect(mockService.importFromUrl).toHaveBeenCalledTimes(1);
    expect(mockService.getSongChart).toHaveBeenCalledTimes(1);
    expect(mockService.upsertSongChart).toHaveBeenCalledTimes(1);
    expect(mockService.listSongChartRevisions).toHaveBeenCalledTimes(1);
    expect(mockService.restoreSongChartRevision).toHaveBeenCalledTimes(1);
    expect(mockService.upsertSongChartCustomization).toHaveBeenCalledTimes(1);
    expect(mockService.deleteSongChartCustomization).toHaveBeenCalledTimes(1);
    expect(mockService.createSongTablature).toHaveBeenCalledTimes(1);
    expect(mockService.updateSongTablature).toHaveBeenCalledTimes(1);
    expect(mockService.deleteSongTablature).toHaveBeenCalledTimes(1);
    expect(mockService.reorderSongTablatures).toHaveBeenCalledTimes(1);
    expect(mockService.getServiceCharts).toHaveBeenCalledTimes(1);
  });
});
