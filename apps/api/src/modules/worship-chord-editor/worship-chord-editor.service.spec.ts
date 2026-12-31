import { HttpStatus } from '@nestjs/common';
import { ChurchRole, WorshipScheduleStatus, WorshipTeamRole } from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { PrismaService } from '../../common/database/prisma.service';
import type { WorshipSchedulingService } from '../worship-scheduling/worship-scheduling.service';
import type { WorshipTeamService } from '../worship-team/worship-team.service';
import type { UrlImporterService } from './url-importer.service';
import { WorshipChordEditorService } from './worship-chord-editor.service';

const CHURCH_ID = '11111111-1111-4111-8111-111111111111';
const SONG_ID = '22222222-2222-4222-8222-222222222222';
const CHART_ID = '33333333-3333-4333-8333-333333333333';
const REVISION_ID = '44444444-4444-4444-8444-444444444444';
const SERVICE_ID = '55555555-5555-4555-8555-555555555555';
const USER_ID = '66666666-6666-4666-8666-666666666666';

const MEMBER_ACTOR: AuthenticatedContext = {
  userId: USER_ID,
  authUserId: 'auth-1',
  email: 'member@example.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
  userProfile: { name: 'Membro Louvor', avatarUrl: null },
};

function createMocks() {
  const tx = {
    user: {
      findUnique: jest.fn().mockResolvedValue({ preferences: {} }),
      update: jest.fn().mockResolvedValue({}),
    },
    worshipSong: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    worshipSongChart: {
      upsert: jest.fn(),
      update: jest.fn(),
    },
    worshipSongChartRevision: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn(),
    },
    worshipSongChartCustomization: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    worshipSongTablature: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  };

  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue({ preferences: {} }),
    },
    worshipSong: {
      findFirst: jest.fn(),
    },
    worshipSongChartRevision: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    worshipSongChartCustomization: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      upsert: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    worshipSongTablature: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    worshipServiceRepertoireItem: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    $transaction: jest.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  const worshipTeamService = {
    resolveActorAccess: jest.fn().mockResolvedValue({
      personId: 'p1',
      teamMemberId: 'tm1',
      teamRole: WorshipTeamRole.MEMBER,
      isTeamMemberActive: true,
      canManageWorshipTeam: false,
      canViewWorshipTeam: true,
    }),
  };

  const worshipSchedulingService = {
    findServiceForRepertoire: jest.fn(),
  };

  const urlImporterService = {
    importFromUrl: jest.fn(),
  };

  const service = new WorshipChordEditorService(
    prisma as unknown as PrismaService,
    worshipTeamService as unknown as WorshipTeamService,
    worshipSchedulingService as unknown as WorshipSchedulingService,
    urlImporterService as unknown as UrlImporterService,
  );

  return { service, tx, prisma, worshipTeamService, worshipSchedulingService, urlImporterService };
}

describe('WorshipChordEditorService', () => {
  it('blocks users outside worship team with 403', async () => {
    const { service, worshipTeamService } = createMocks();
    worshipTeamService.resolveActorAccess.mockResolvedValueOnce({
      personId: null,
      teamMemberId: null,
      teamRole: null,
      isTeamMemberActive: false,
      canManageWorshipTeam: false,
      canViewWorshipTeam: false,
    });

    await expect(service.getSongChart(MEMBER_ACTOR, SONG_ID)).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
  });

  it('creates initial chart, creates revision 1, and syncs lyrics/defaultKey when requested', async () => {
    const { service, tx } = createMocks();
    const now = new Date('2026-12-26T18:00:00.000Z');

    tx.worshipSong.findFirst.mockResolvedValueOnce({
      id: SONG_ID,
      title: 'A Casa É Sua',
      artist: 'Casa Worship',
      defaultKey: null,
      frequentKeys: [],
      referenceUrl: null,
      chordChart: null,
    });

    tx.worshipSongChart.upsert.mockResolvedValueOnce({
      id: CHART_ID,
      churchId: CHURCH_ID,
      songId: SONG_ID,
      contentChordPro: '[G]Essa casa é [D]sua casa',
      originalKey: 'G',
      bpm: 72,
      timeSignature: '4/4',
      capo: 0,
      sourceUrl: null,
      version: 1,
      updatedByUserId: USER_ID,
      updatedByUser: { id: USER_ID, name: 'Membro Louvor' },
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.upsertSongChart(MEMBER_ACTOR, SONG_ID, {
      contentChordPro: '[G]Essa casa é [D]sua casa',
      originalKey: 'G',
      bpm: 72,
      timeSignature: '4/4',
      referenceUrl: 'https://youtube.com/watch?v=test',
      syncDefaultKey: true,
    });

    expect(result.chart?.version).toBe(1);
    expect(result.song.defaultKey).toBe('G');
    expect(result.song.referenceUrl).toBe('https://youtube.com/watch?v=test');
    expect(tx.worshipSongChartRevision.create).toHaveBeenCalledTimes(1);
    expect(tx.worshipSong.update).toHaveBeenCalledWith({
      where: { id: SONG_ID },
      data: {
        defaultKey: 'G',
        referenceUrl: 'https://youtube.com/watch?v=test',
      },
    });
  });

  it('throws 409 CONFLICT when expectedVersion does not match current chart version', async () => {
    const { service, tx } = createMocks();
    const now = new Date('2026-12-26T18:00:00.000Z');

    tx.worshipSong.findFirst.mockResolvedValueOnce({
      id: SONG_ID,
      title: 'A Casa É Sua',
      artist: null,
      defaultKey: 'G',
      frequentKeys: [],
      referenceUrl: null,
      chordChart: {
        id: CHART_ID,
        version: 4,
        updatedAt: now,
        updatedByUser: { id: 'other', name: 'Ana Paula' },
      },
    });

    await expect(
      service.upsertSongChart(MEMBER_ACTOR, SONG_ID, {
        contentChordPro: '[G]Teste',
        expectedVersion: 3,
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
      details: {
        currentVersion: 4,
        updatedByName: 'Ana Paula',
      },
    });
  });

  it('prunes stale revisions keeping only the 10 most recent', async () => {
    const { service, tx } = createMocks();
    const now = new Date('2026-12-26T18:00:00.000Z');

    tx.worshipSong.findFirst.mockResolvedValueOnce({
      id: SONG_ID,
      title: 'Teste',
      artist: null,
      defaultKey: 'C',
      frequentKeys: [],
      referenceUrl: null,
      chordChart: {
        id: CHART_ID,
        version: 10,
        updatedAt: now,
        updatedByUser: { id: USER_ID, name: 'Membro Louvor' },
      },
    });

    tx.worshipSongChart.upsert.mockResolvedValueOnce({
      id: CHART_ID,
      churchId: CHURCH_ID,
      songId: SONG_ID,
      contentChordPro: '[C]Teste v11',
      originalKey: 'C',
      bpm: null,
      timeSignature: null,
      capo: 0,
      sourceUrl: null,
      version: 11,
      updatedByUserId: USER_ID,
      updatedByUser: { id: USER_ID, name: 'Membro Louvor' },
      createdAt: now,
      updatedAt: now,
    });

    tx.worshipSongChartRevision.findMany.mockResolvedValueOnce([{ id: 'old-rev-1' }]);

    await service.upsertSongChart(MEMBER_ACTOR, SONG_ID, {
      contentChordPro: '[C]Teste v11',
      expectedVersion: 10,
    });

    expect(tx.worshipSongChartRevision.deleteMany).toHaveBeenCalledWith({
      where: {
        churchId: CHURCH_ID,
        id: { in: ['old-rev-1'] },
      },
    });
  });

  it('restores a previous revision as a new incremented version', async () => {
    const { service, tx } = createMocks();
    const now = new Date('2026-12-26T18:00:00.000Z');

    tx.worshipSong.findFirst.mockResolvedValueOnce({
      id: SONG_ID,
      title: 'Teste',
      artist: null,
      defaultKey: 'C',
      frequentKeys: [],
      referenceUrl: null,
      chordChart: {
        id: CHART_ID,
        version: 2,
        updatedAt: now,
        updatedByUser: { id: USER_ID, name: 'Membro Louvor' },
      },
    });

    tx.worshipSongChartRevision.findFirst.mockResolvedValueOnce({
      id: REVISION_ID,
      chartId: CHART_ID,
      version: 1,
      contentChordPro: '[C]Versão original',
      originalKey: 'C',
      bpm: 70,
      timeSignature: '4/4',
      capo: 0,
      sourceUrl: null,
    });

    tx.worshipSongChart.update.mockResolvedValueOnce({
      id: CHART_ID,
      churchId: CHURCH_ID,
      songId: SONG_ID,
      contentChordPro: '[C]Versão original',
      originalKey: 'C',
      bpm: 70,
      timeSignature: '4/4',
      capo: 0,
      sourceUrl: null,
      version: 3,
      updatedByUserId: USER_ID,
      updatedByUser: { id: USER_ID, name: 'Membro Louvor' },
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.restoreSongChartRevision(MEMBER_ACTOR, SONG_ID, REVISION_ID, {
      expectedVersion: 2,
    });

    expect(result.chart?.version).toBe(3);
    expect(tx.worshipSongChartRevision.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          version: 3,
          changeSummary: 'Restaurada a partir da versão 1',
        }),
      }),
    );
  });

  it('blocks COLLECTING service charts for non-managers with 403', async () => {
    const { service, worshipSchedulingService } = createMocks();
    worshipSchedulingService.findServiceForRepertoire.mockResolvedValueOnce({
      serviceId: SERVICE_ID,
      scheduleId: 'sched-1',
      year: 2026,
      month: 12,
      scheduleStatus: WorshipScheduleStatus.COLLECTING,
      title: 'Culto Domingo',
      serviceDate: '2026-12-27',
      startTime: '19:00',
      notes: null,
      ministers: [],
    });

    await expect(service.getServiceCharts(MEMBER_ACTOR, SERVICE_ID)).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
  });

  it('upserts personal customization scoped to actor.userId and chart version', async () => {
    const { service, prisma } = createMocks();
    const now = new Date('2026-12-26T18:00:00.000Z');

    prisma.worshipSong.findFirst.mockResolvedValueOnce({
      id: SONG_ID,
      chordChart: { id: CHART_ID, version: 3 },
    });

    prisma.worshipSongChartCustomization.upsert.mockResolvedValueOnce({
      id: '77777777-7777-4777-8777-777777777777',
      churchId: CHURCH_ID,
      songId: SONG_ID,
      userId: USER_ID,
      baseChartVersion: 3,
      config: { sectionOrder: ['refrao#1'], sections: { 'refrao#1': { highlight: 'amber' } } },
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.upsertSongChartCustomization(MEMBER_ACTOR, SONG_ID, {
      config: { sectionOrder: ['refrao#1'], sections: { 'refrao#1': { highlight: 'amber' } } },
    });

    expect(result.isOutdated).toBe(false);
    expect(result.baseChartVersion).toBe(3);
    expect(result.userId).toBe(USER_ID);
    expect(prisma.worshipSongChartCustomization.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          churchId_songId_userId: {
            churchId: CHURCH_ID,
            songId: SONG_ID,
            userId: USER_ID,
          },
        },
      }),
    );
  });

  it('returns 404 when saving customization for a song without chart', async () => {
    const { service, prisma } = createMocks();
    prisma.worshipSong.findFirst.mockResolvedValueOnce({ id: SONG_ID, chordChart: null });

    await expect(
      service.upsertSongChartCustomization(MEMBER_ACTOR, SONG_ID, {
        config: { sectionOrder: [], sections: {} },
      }),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });

  it('deletes personal customization idempotently', async () => {
    const { service, prisma } = createMocks();
    await service.deleteSongChartCustomization(MEMBER_ACTOR, SONG_ID);

    expect(prisma.worshipSongChartCustomization.deleteMany).toHaveBeenCalledWith({
      where: {
        churchId: CHURCH_ID,
        songId: SONG_ID,
        userId: USER_ID,
      },
    });
  });

  it('batch-loads user customizations and flags isOutdated in getServiceCharts', async () => {
    const { service, prisma, worshipSchedulingService } = createMocks();
    const now = new Date('2026-12-26T18:00:00.000Z');

    worshipSchedulingService.findServiceForRepertoire.mockResolvedValueOnce({
      serviceId: SERVICE_ID,
      scheduleId: 'sched-1',
      year: 2026,
      month: 12,
      scheduleStatus: WorshipScheduleStatus.PUBLISHED,
      title: 'Culto Domingo',
      serviceDate: '2026-12-27',
      startTime: '19:00',
      notes: null,
      ministers: [],
    });

    prisma.worshipServiceRepertoireItem.findMany.mockResolvedValueOnce([
      {
        id: 'item-1',
        songId: SONG_ID,
        position: 1,
        musicalKey: 'A',
        notes: null,
        song: {
          title: 'Música 1',
          artist: null,
          chordChart: {
            id: CHART_ID,
            churchId: CHURCH_ID,
            songId: SONG_ID,
            contentChordPro: '[G]Teste',
            originalKey: 'G',
            bpm: null,
            timeSignature: null,
            capo: 0,
            sourceUrl: null,
            version: 2,
            updatedByUserId: USER_ID,
            updatedByUser: { id: USER_ID, name: 'Membro' },
            createdAt: now,
            updatedAt: now,
          },
        },
      },
    ]);

    prisma.worshipSongChartCustomization.findMany.mockResolvedValueOnce([
      {
        id: '77777777-7777-4777-8777-777777777777',
        churchId: CHURCH_ID,
        songId: SONG_ID,
        userId: USER_ID,
        baseChartVersion: 1,
        config: { sectionOrder: [], sections: { 'verso#1': { hidden: true } } },
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const res = await service.getServiceCharts(MEMBER_ACTOR, SERVICE_ID);
    expect(prisma.worshipSongChartCustomization.findMany).toHaveBeenCalledTimes(1);
    expect(res.items[0]?.customization?.isOutdated).toBe(true);
    expect(res.items[0]?.customization?.config.sections['verso#1']?.hidden).toBe(true);
  });

  it('returns default chart preferences and hasStoredPreferences=false when user preferences are empty', async () => {
    const { service, prisma } = createMocks();
    prisma.user.findUnique.mockResolvedValueOnce({ preferences: {} });

    const res = await service.getChartPreferences(MEMBER_ACTOR);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: USER_ID },
      select: { preferences: true },
    });
    expect(res.hasStoredPreferences).toBe(false);
    expect(res.preferences.accidental).toBe('sharp');
    expect(res.preferences.layouts).toEqual({
      compact: { fontSize: 15, columns: 1 },
      wide: { fontSize: 15, columns: 1 },
    });
  });

  it('partially updates chart preferences preserving sibling viewport layout and unrelated preference keys', async () => {
    const { service, tx } = createMocks();
    tx.user.findUnique.mockResolvedValueOnce({
      preferences: {
        futureFlag: 'keep-me',
        worshipCharts: {
          accidental: 'flat',
          viewMode: 'compact',
          layouts: {
            wide: { fontSize: 14, columns: 2 },
            compact: { fontSize: 17, columns: 1 },
          },
        },
      },
    });

    const res = await service.updateChartPreferences(MEMBER_ACTOR, {
      layouts: {
        compact: { fontSize: 20 },
      },
    });

    expect(res.hasStoredPreferences).toBe(true);
    expect(res.preferences.accidental).toBe('flat');
    expect(res.preferences.viewMode).toBe('compact');
    expect(res.preferences.layouts).toEqual({
      wide: { fontSize: 14, columns: 2 },
      compact: { fontSize: 20, columns: 1 },
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: USER_ID },
      data: {
        preferences: {
          futureFlag: 'keep-me',
          worshipCharts: res.preferences,
        },
      },
    });
  });

  it('creates, updates, reorders, and deletes song tablatures while enforcing limits and invariants', async () => {
    const { service, tx, prisma } = createMocks();
    const now = new Date('2026-12-31T10:00:00.000Z');
    const tabId1 = '77777777-7777-4777-8777-777777777771';
    const tabId2 = '77777777-7777-4777-8777-777777777772';

    // Create first tablature
    tx.worshipSong.findFirst.mockResolvedValueOnce({ id: SONG_ID });
    tx.worshipSongTablature.findMany.mockResolvedValueOnce([]);
    tx.worshipSongTablature.create.mockResolvedValueOnce({
      id: tabId1,
      churchId: CHURCH_ID,
      songId: SONG_ID,
      instrument: 'GUITAR_6',
      tuning: 'STANDARD',
      part: 'INTRO',
      partLabel: null,
      baseKey: 'G',
      notes: 'Delay 1/8',
      displayOrder: 0,
      content: { version: 1, columns: [{ type: 'step', notes: { '0': { fret: 5 } } }] },
      createdByUserId: USER_ID,
      updatedByUserId: USER_ID,
      updatedByUser: { id: USER_ID, name: 'Membro Louvor' },
      createdAt: now,
      updatedAt: now,
    });

    const created = await service.createSongTablature(MEMBER_ACTOR, SONG_ID, {
      instrument: 'GUITAR_6',
      tuning: 'STANDARD',
      part: 'INTRO',
      baseKey: 'G',
      notes: 'Delay 1/8',
      content: { version: 1, columns: [{ type: 'step', notes: { '0': { fret: 5 } } }] },
    });
    expect(created.id).toBe(tabId1);
    expect(created.displayOrder).toBe(0);
    expect(created.updatedByName).toBe('Membro Louvor');

    // Enforce MAX_TABLATURES_PER_SONG = 20
    tx.worshipSong.findFirst.mockResolvedValueOnce({ id: SONG_ID });
    tx.worshipSongTablature.findMany.mockResolvedValueOnce(
      Array.from({ length: 20 }, (_, i) => ({ id: `id-${i}`, displayOrder: i })),
    );
    await expect(
      service.createSongTablature(MEMBER_ACTOR, SONG_ID, {
        instrument: 'GUITAR_6',
        tuning: 'STANDARD',
        part: 'SOLO',
        content: { version: 1, columns: [{ type: 'step', notes: { '0': { fret: 7 } } }] },
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    // Reject PATCH switching to BASS_4 when existing content has string index 5
    tx.worshipSong.findFirst.mockResolvedValueOnce({ id: SONG_ID });
    tx.worshipSongTablature.findFirst.mockResolvedValueOnce({
      id: tabId1,
      churchId: CHURCH_ID,
      songId: SONG_ID,
      instrument: 'GUITAR_6',
      tuning: 'STANDARD',
      part: 'INTRO',
      partLabel: null,
      baseKey: 'G',
      notes: null,
      displayOrder: 0,
      content: { version: 1, columns: [{ type: 'step', notes: { '5': { fret: 3 } } }] },
    });
    await expect(
      service.updateSongTablature(MEMBER_ACTOR, SONG_ID, tabId1, {
        instrument: 'BASS_4',
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    // Reorder requires exact set of current IDs
    tx.worshipSong.findFirst.mockResolvedValueOnce({ id: SONG_ID });
    tx.worshipSongTablature.findMany.mockResolvedValueOnce([{ id: tabId1 }, { id: tabId2 }]);
    await expect(
      service.reorderSongTablatures(MEMBER_ACTOR, SONG_ID, { tablatureIds: [tabId1] }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    // Delete returns 404 when not found
    prisma.worshipSong.findFirst.mockResolvedValueOnce({ id: SONG_ID });
    prisma.worshipSongTablature.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.deleteSongTablature(MEMBER_ACTOR, SONG_ID, tabId2)).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });
  });
});
