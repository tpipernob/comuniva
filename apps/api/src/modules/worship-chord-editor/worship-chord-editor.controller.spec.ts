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
  it('delegates all 6 routes to WorshipChordEditorService', async () => {
    const mockService = {
      importFromUrl: jest.fn().mockResolvedValue({ provider: 'cifraclub' }),
      getSongChart: jest.fn().mockResolvedValue({ chart: null }),
      upsertSongChart: jest.fn().mockResolvedValue({ chart: { version: 1 } }),
      listSongChartRevisions: jest.fn().mockResolvedValue({ data: [] }),
      restoreSongChartRevision: jest.fn().mockResolvedValue({ chart: { version: 2 } }),
      getServiceCharts: jest.fn().mockResolvedValue({ items: [] }),
    };

    const controller = new WorshipChordEditorController(
      mockService as unknown as WorshipChordEditorService,
    );

    await controller.importFromUrl(ACTOR, { url: 'https://www.cifraclub.com.br/a/b/' });
    await controller.getSongChart(ACTOR, { songId: 'song-1' });
    await controller.upsertSongChart(ACTOR, { songId: 'song-1' }, { contentChordPro: '[G]Oi' });
    await controller.listSongChartRevisions(ACTOR, { songId: 'song-1' });
    await controller.restoreSongChartRevision(
      ACTOR,
      { songId: 'song-1', revisionId: 'rev-1' },
      { expectedVersion: 1 },
    );
    await controller.getServiceCharts(ACTOR, { serviceId: 'svc-1' });

    expect(mockService.importFromUrl).toHaveBeenCalledTimes(1);
    expect(mockService.getSongChart).toHaveBeenCalledTimes(1);
    expect(mockService.upsertSongChart).toHaveBeenCalledTimes(1);
    expect(mockService.listSongChartRevisions).toHaveBeenCalledTimes(1);
    expect(mockService.restoreSongChartRevision).toHaveBeenCalledTimes(1);
    expect(mockService.getServiceCharts).toHaveBeenCalledTimes(1);
  });
});
