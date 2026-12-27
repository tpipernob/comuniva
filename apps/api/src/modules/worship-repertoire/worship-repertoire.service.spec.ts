import { HttpStatus } from '@nestjs/common';
import { ChurchRole, ErrorCode, WorshipScheduleStatus, WorshipTeamRole } from '@comuniva/shared';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type {
  RepertoireServiceContext,
  WorshipSchedulingService,
} from '../worship-scheduling/worship-scheduling.service';
import type { WorshipActorAccess, WorshipTeamService } from '../worship-team/worship-team.service';
import { WorshipRepertoireService } from './worship-repertoire.service';

const CHURCH_ID = '00000000-0000-4000-8000-000000000010';
const LEADER_USER = '00000000-0000-4000-8000-000000000021';
const MINISTER_USER = '00000000-0000-4000-8000-000000000022';
const MEMBER_USER = '00000000-0000-4000-8000-000000000023';
const OUTSIDER_USER = '00000000-0000-4000-8000-000000000024';

const MEMBER_LEADER_ID = '00000000-0000-4000-8000-000000000101';
const MEMBER_MINISTER_ID = '00000000-0000-4000-8000-000000000102';
const MEMBER_COMMON_ID = '00000000-0000-4000-8000-000000000103';

const TAG_ID = '00000000-0000-4000-8000-000000000201';
const SONG_ID = '00000000-0000-4000-8000-000000000301';
const SCHEDULE_ID = '00000000-0000-4000-8000-000000000401';
const SERVICE_ID = '00000000-0000-4000-8000-000000000501';
const ITEM_ID_1 = '00000000-0000-4000-8000-000000000601';
const ITEM_ID_2 = '00000000-0000-4000-8000-000000000602';

const LEADER_ACTOR: AuthenticatedContext = {
  userId: LEADER_USER,
  authUserId: 'auth-leader',
  email: 'lider@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

const MINISTER_ACTOR: AuthenticatedContext = {
  userId: MINISTER_USER,
  authUserId: 'auth-minister',
  email: 'ministro@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

const MEMBER_ACTOR: AuthenticatedContext = {
  userId: MEMBER_USER,
  authUserId: 'auth-member',
  email: 'membro@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

const OUTSIDER_ACTOR: AuthenticatedContext = {
  userId: OUTSIDER_USER,
  authUserId: 'auth-outsider',
  email: 'fora@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

const LEADER_ACCESS: WorshipActorAccess = {
  personId: 'p-1',
  teamMemberId: MEMBER_LEADER_ID,
  teamRole: WorshipTeamRole.LEADER,
  isTeamMemberActive: true,
  canManageWorshipTeam: true,
  canViewWorshipTeam: true,
};

const MINISTER_ACCESS: WorshipActorAccess = {
  personId: 'p-2',
  teamMemberId: MEMBER_MINISTER_ID,
  teamRole: WorshipTeamRole.MINISTER,
  isTeamMemberActive: true,
  canManageWorshipTeam: false,
  canViewWorshipTeam: true,
};

const MEMBER_ACCESS: WorshipActorAccess = {
  personId: 'p-3',
  teamMemberId: MEMBER_COMMON_ID,
  teamRole: WorshipTeamRole.MEMBER,
  isTeamMemberActive: true,
  canManageWorshipTeam: false,
  canViewWorshipTeam: true,
};

const OUTSIDER_ACCESS: WorshipActorAccess = {
  personId: null,
  teamMemberId: null,
  teamRole: null,
  isTeamMemberActive: false,
  canManageWorshipTeam: false,
  canViewWorshipTeam: false,
};

function makeServiceContext(
  overrides: Partial<RepertoireServiceContext> = {},
): RepertoireServiceContext {
  return {
    serviceId: SERVICE_ID,
    scheduleId: SCHEDULE_ID,
    churchId: CHURCH_ID,
    year: 2026,
    month: 5,
    scheduleStatus: WorshipScheduleStatus.PUBLISHED,
    title: 'Culto Domingo Noite',
    serviceDate: '2026-05-17',
    startTime: '19:00',
    notes: 'Santa Ceia',
    ministers: [
      {
        teamMemberId: MEMBER_MINISTER_ID,
        personId: 'p-2',
        memberName: 'Ana Paula',
      },
    ],
    ...overrides,
  };
}

function makeSongRecord(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-05-01T10:00:00.000Z');
  return {
    id: SONG_ID,
    churchId: CHURCH_ID,
    title: 'A Casa É Sua',
    artist: 'Casa Worship',
    openingLine: 'Você é bem-vindo aqui',
    defaultKey: 'G',
    frequentKeys: ['G', 'A'],
    referenceUrl: 'https://youtube.com/watch?v=123',
    chordChart: {
      id: 'chart-1',
      originalKey: 'G',
      contentChordPro: '[G]Você é bem-vindo aqui...',
    },
    notes: 'Ponte forte',
    isActive: true,
    createdByUserId: LEADER_USER,
    createdAt: now,
    updatedAt: now,
    tagAssignments: [
      {
        tag: {
          id: TAG_ID,
          churchId: CHURCH_ID,
          name: 'Adoração / Lenta',
          slug: 'adoracao-lenta',
          createdAt: now,
          updatedAt: now,
        },
      },
    ],
    ministerKeys: [
      {
        id: 'mk-1',
        churchId: CHURCH_ID,
        songId: SONG_ID,
        ministerTeamMemberId: MEMBER_MINISTER_ID,
        preferredKey: 'A',
        lastUsedServiceDate: new Date('2026-05-03T00:00:00.000Z'),
        createdAt: now,
        updatedAt: now,
        ministerTeamMember: {
          id: MEMBER_MINISTER_ID,
          person: {
            fullName: 'Ana Paula Souza',
            displayName: 'Ana Paula',
          },
        },
      },
    ],
    ...overrides,
  };
}

function createPrismaUniqueError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.6.0',
  });
}

describe('WorshipRepertoireService', () => {
  let prisma: {
    $transaction: jest.Mock;
    worshipSongTag: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      createMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    worshipSong: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    worshipSongTagAssignment: {
      createMany: jest.Mock;
      deleteMany: jest.Mock;
    };
    worshipSongMinisterKey: {
      upsert: jest.Mock;
    };
    worshipServiceRepertoireItem: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    worshipTeamMember: {
      findFirst: jest.Mock;
    };
  };
  let worshipTeamService: jest.Mocked<WorshipTeamService>;
  let worshipSchedulingService: jest.Mocked<WorshipSchedulingService>;
  let service: WorshipRepertoireService;

  beforeEach(() => {
    prisma = {
      $transaction: jest.fn(async (callback: (tx: typeof prisma) => unknown) => callback(prisma)),
      worshipSongTag: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      worshipSong: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      worshipSongTagAssignment: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      worshipSongMinisterKey: {
        upsert: jest.fn(),
      },
      worshipServiceRepertoireItem: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      worshipTeamMember: {
        findFirst: jest.fn(),
      },
    };

    worshipTeamService = {
      resolveActorAccess: jest.fn(async (actor: AuthenticatedContext) => {
        if (actor.userId === LEADER_USER) return LEADER_ACCESS;
        if (actor.userId === MINISTER_USER) return MINISTER_ACCESS;
        if (actor.userId === MEMBER_USER) return MEMBER_ACCESS;
        return OUTSIDER_ACCESS;
      }),
    } as unknown as jest.Mocked<WorshipTeamService>;

    worshipSchedulingService = {
      listServicesForRepertoire: jest.fn().mockResolvedValue([]),
      findServiceForRepertoire: jest.fn().mockResolvedValue(null),
      isMemberAssignedAsMinister: jest.fn().mockResolvedValue(false),
    } as unknown as jest.Mocked<WorshipSchedulingService>;

    service = new WorshipRepertoireService(
      prisma as unknown as PrismaService,
      worshipTeamService,
      worshipSchedulingService,
    );
  });

  it('rejects outsiders across all endpoints with 403', async () => {
    await expect(service.listTags(OUTSIDER_ACTOR)).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
    await expect(service.listSongs(OUTSIDER_ACTOR, {})).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
    await expect(service.listServices(OUTSIDER_ACTOR, {})).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
  });

  it('seeds default tags idempotently for leaders and forbids non-leaders', async () => {
    await expect(service.seedDefaultTags(MINISTER_ACTOR)).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });

    const now = new Date('2026-05-01T10:00:00.000Z');
    prisma.worshipSongTag.findMany
      .mockResolvedValueOnce([{ slug: 'celebracao' }])
      .mockResolvedValueOnce([
        {
          id: TAG_ID,
          churchId: CHURCH_ID,
          name: 'Celebração',
          slug: 'celebracao',
          createdAt: now,
          updatedAt: now,
          _count: { assignments: 1 },
        },
      ]);

    const result = await service.seedDefaultTags(LEADER_ACTOR);
    expect(result.createdCount).toBe(5);
    expect(prisma.worshipSongTag.createMany).toHaveBeenCalledTimes(1);
    expect(result.data[0]?.songCount).toBe(1);
    expect(worshipTeamService.resolveActorAccess).toHaveBeenCalledTimes(2);
  });

  it('handles tag CRUD, duplicate conflict 409, and leader-only update/delete', async () => {
    await expect(service.createTag(MEMBER_ACTOR, { name: 'Abertura' })).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });

    const now = new Date('2026-05-01T10:00:00.000Z');
    prisma.worshipSongTag.create.mockResolvedValueOnce({
      id: TAG_ID,
      churchId: CHURCH_ID,
      name: 'Ofertório',
      slug: 'ofertorio',
      createdAt: now,
      updatedAt: now,
    });

    const created = await service.createTag(MINISTER_ACTOR, { name: 'Ofertório' });
    expect(created.slug).toBe('ofertorio');

    prisma.worshipSongTag.create.mockRejectedValueOnce(createPrismaUniqueError());
    await expect(service.createTag(MINISTER_ACTOR, { name: 'Ofertório' })).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: 'Já existe um tema com esse nome nesta igreja.',
    });

    await expect(
      service.updateTag(MINISTER_ACTOR, TAG_ID, { name: 'Outro' }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    prisma.worshipSongTag.findFirst.mockResolvedValueOnce(null);
    await expect(service.updateTag(LEADER_ACTOR, TAG_ID, { name: 'Novo' })).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
      message: 'Tema não encontrado nesta igreja.',
    });

    prisma.worshipSongTag.findFirst.mockResolvedValueOnce({ id: TAG_ID, churchId: CHURCH_ID });
    prisma.worshipSongTag.update.mockRejectedValueOnce(createPrismaUniqueError());
    await expect(
      service.updateTag(LEADER_ACTOR, TAG_ID, { name: 'Duplicada' }),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: 'Já existe outro tema com esse nome nesta igreja.',
    });

    prisma.worshipSongTag.findFirst.mockResolvedValueOnce({ id: TAG_ID, churchId: CHURCH_ID });
    prisma.worshipSongTag.update.mockResolvedValueOnce({
      id: TAG_ID,
      churchId: CHURCH_ID,
      name: 'Ceia',
      slug: 'ceia',
      createdAt: now,
      updatedAt: now,
      _count: { assignments: 0 },
    });
    const updated = await service.updateTag(LEADER_ACTOR, TAG_ID, { name: 'Ceia' });
    expect(updated.slug).toBe('ceia');

    prisma.worshipSongTag.findFirst.mockResolvedValueOnce({ id: TAG_ID, churchId: CHURCH_ID });
    const deleted = await service.deleteTag(LEADER_ACTOR, TAG_ID);
    expect(deleted.deletedTagId).toBe(TAG_ID);
  });

  it('lists, creates and updates songs enforcing openingLine search and minister archive restrictions', async () => {
    prisma.worshipSong.findMany.mockResolvedValueOnce([makeSongRecord()]);
    const listRes = await service.listSongs(MEMBER_ACTOR, {
      search: 'bem-vindo',
      tagId: TAG_ID,
      isActive: false,
    });
    expect(listRes.data[0]?.openingLine).toBe('Você é bem-vindo aqui');
    expect(prisma.worshipSong.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isActive: true }),
      }),
    );

    prisma.worshipSong.findFirst.mockResolvedValueOnce(makeSongRecord({ isActive: false }));
    await expect(service.getSongById(MEMBER_ACTOR, SONG_ID)).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
    });

    prisma.worshipSongTag.findMany.mockResolvedValueOnce([]);
    await expect(
      service.createSong(MINISTER_ACTOR, { title: 'Nova', tagIds: [TAG_ID] }),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });

    prisma.worshipSongTag.findMany.mockResolvedValueOnce([{ id: TAG_ID }]);
    prisma.worshipSong.create.mockResolvedValueOnce({ id: SONG_ID });
    prisma.worshipSong.findFirst.mockResolvedValueOnce(makeSongRecord());
    const createdSong = await service.createSong(MINISTER_ACTOR, {
      title: 'A Casa É Sua',
      openingLine: 'Você é bem-vindo aqui',
      tagIds: [TAG_ID],
    });
    expect(createdSong.id).toBe(SONG_ID);
    expect(createdSong.ministerKeys[0]?.preferredKey).toBe('A');

    prisma.worshipSong.findFirst.mockResolvedValueOnce(makeSongRecord());
    await expect(
      service.updateSong(MINISTER_ACTOR, SONG_ID, { isActive: false }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    prisma.worshipSong.findFirst.mockResolvedValueOnce(makeSongRecord({ isActive: false }));
    await expect(
      service.updateSong(MINISTER_ACTOR, SONG_ID, { title: 'Tentativa' }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    prisma.worshipSong.findFirst
      .mockResolvedValueOnce(makeSongRecord())
      .mockResolvedValueOnce(makeSongRecord({ isActive: false }));
    const archived = await service.updateSong(LEADER_ACTOR, SONG_ID, {
      isActive: false,
      tagIds: [],
    });
    expect(archived.isActive).toBe(false);
    expect(prisma.worshipSongTagAssignment.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('enforces COLLECTING vs PUBLISHED visibility and assigned-minister edit authorization', async () => {
    const collectingSvc = makeServiceContext({
      serviceId: '00000000-0000-4000-8000-000000000599',
      scheduleStatus: WorshipScheduleStatus.COLLECTING,
    });
    const publishedSvc = makeServiceContext();
    worshipSchedulingService.listServicesForRepertoire.mockResolvedValueOnce([
      collectingSvc,
      publishedSvc,
    ]);
    prisma.worshipServiceRepertoireItem.findMany.mockResolvedValueOnce([
      { serviceId: SERVICE_ID, song: { title: 'A Casa É Sua' } },
    ]);

    const ministerList = await service.listServices(MINISTER_ACTOR, { year: 2026, month: 5 });
    expect(ministerList.data).toHaveLength(1);
    expect(ministerList.data[0]?.canEdit).toBe(true);
    expect(ministerList.data[0]?.itemCount).toBe(1);

    worshipSchedulingService.findServiceForRepertoire.mockResolvedValueOnce(collectingSvc);
    await expect(
      service.getServiceRepertoireDetail(MINISTER_ACTOR, collectingSvc.serviceId),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    worshipSchedulingService.findServiceForRepertoire.mockResolvedValueOnce(publishedSvc);
    worshipSchedulingService.isMemberAssignedAsMinister.mockResolvedValueOnce(false);
    await expect(
      service.addRepertoireItem(MINISTER_ACTOR, SERVICE_ID, { songId: SONG_ID }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
  });

  it('adds, updates (with minister key memory upsert), reorders, and removes items with renumbering', async () => {
    const publishedSvc = makeServiceContext();
    worshipSchedulingService.findServiceForRepertoire.mockResolvedValue(publishedSvc);
    worshipSchedulingService.isMemberAssignedAsMinister.mockResolvedValue(true);

    prisma.worshipSong.findFirst.mockResolvedValueOnce(makeSongRecord({ isActive: false }));
    await expect(
      service.addRepertoireItem(MINISTER_ACTOR, SERVICE_ID, { songId: SONG_ID }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });

    const now = new Date('2026-05-01T10:00:00.000Z');
    prisma.worshipSong.findFirst.mockResolvedValueOnce(makeSongRecord());
    prisma.worshipServiceRepertoireItem.findMany
      .mockResolvedValueOnce([{ position: 1 }])
      .mockResolvedValueOnce([
        {
          id: ITEM_ID_1,
          churchId: CHURCH_ID,
          serviceId: SERVICE_ID,
          songId: SONG_ID,
          position: 2,
          musicalKey: 'A',
          ministerTeamMemberId: MEMBER_MINISTER_ID,
          notes: 'Ponte forte',
          createdByUserId: MINISTER_USER,
          createdAt: now,
          updatedAt: now,
          song: makeSongRecord(),
          ministerTeamMember: {
            id: MEMBER_MINISTER_ID,
            person: { fullName: 'Ana Paula Souza', displayName: 'Ana Paula' },
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          songId: SONG_ID,
          musicalKey: 'G',
          service: {
            id: '00000000-0000-4000-8000-000000000509',
            title: 'Culto Anterior',
            serviceDate: new Date('2026-05-03T00:00:00.000Z'),
            startTime: '19:00',
          },
          ministerTeamMember: {
            person: { fullName: 'Ana Paula Souza', displayName: 'Ana Paula' },
          },
        },
      ]);

    const added = await service.addRepertoireItem(MINISTER_ACTOR, SERVICE_ID, {
      songId: SONG_ID,
      musicalKey: 'A',
      notes: 'Ponte forte',
    });

    expect(prisma.worshipServiceRepertoireItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          position: 2,
          musicalKey: 'A',
          ministerTeamMemberId: MEMBER_MINISTER_ID,
        }),
      }),
    );
    expect(prisma.worshipSongMinisterKey.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          songId_ministerTeamMemberId: {
            songId: SONG_ID,
            ministerTeamMemberId: MEMBER_MINISTER_ID,
          },
        },
      }),
    );
    expect(added.items[0]?.recentRepetitions).toHaveLength(1);
    expect(added.items[0]?.recentRepetitions[0]?.daysDiff).toBe(-14);

    // Conflict 409 on duplicate song in same service
    prisma.worshipSong.findFirst.mockResolvedValueOnce(makeSongRecord());
    prisma.worshipServiceRepertoireItem.findMany.mockResolvedValueOnce([]);
    prisma.worshipServiceRepertoireItem.create.mockRejectedValueOnce(createPrismaUniqueError());
    await expect(
      service.addRepertoireItem(MINISTER_ACTOR, SERVICE_ID, { songId: SONG_ID }),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, status: HttpStatus.CONFLICT });

    // Update item & key memory
    prisma.worshipServiceRepertoireItem.findFirst.mockResolvedValueOnce({
      id: ITEM_ID_1,
      churchId: CHURCH_ID,
      serviceId: SERVICE_ID,
      songId: SONG_ID,
      position: 1,
      musicalKey: 'A',
      ministerTeamMemberId: MEMBER_MINISTER_ID,
      notes: null,
    });
    prisma.worshipTeamMember.findFirst.mockResolvedValueOnce({
      id: MEMBER_LEADER_ID,
      isActive: true,
      person: { isActive: true },
    });
    prisma.worshipServiceRepertoireItem.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    await service.updateRepertoireItem(MINISTER_ACTOR, SERVICE_ID, ITEM_ID_1, {
      musicalKey: 'Bb',
      ministerTeamMemberId: MEMBER_LEADER_ID,
    });
    expect(prisma.worshipSongMinisterKey.upsert).toHaveBeenCalledTimes(2);

    // Reorder mismatch 422
    prisma.worshipServiceRepertoireItem.findMany.mockResolvedValueOnce([
      { id: ITEM_ID_1 },
      { id: ITEM_ID_2 },
    ]);
    await expect(
      service.reorderRepertoireItems(MINISTER_ACTOR, SERVICE_ID, { itemIds: [ITEM_ID_1] }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });

    // Valid reorder
    prisma.worshipServiceRepertoireItem.findMany
      .mockResolvedValueOnce([{ id: ITEM_ID_1 }, { id: ITEM_ID_2 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    await service.reorderRepertoireItems(MINISTER_ACTOR, SERVICE_ID, {
      itemIds: [ITEM_ID_2, ITEM_ID_1],
    });
    expect(prisma.worshipServiceRepertoireItem.update).toHaveBeenCalledWith({
      where: { id: ITEM_ID_2 },
      data: { position: 1 },
    });

    // Remove item and renumber remaining
    prisma.worshipServiceRepertoireItem.findFirst.mockResolvedValueOnce({
      id: ITEM_ID_1,
      churchId: CHURCH_ID,
      serviceId: SERVICE_ID,
    });
    prisma.worshipServiceRepertoireItem.findMany
      .mockResolvedValueOnce([{ id: ITEM_ID_2, position: 2 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    await service.removeRepertoireItem(MINISTER_ACTOR, SERVICE_ID, ITEM_ID_1);
    expect(prisma.worshipServiceRepertoireItem.delete).toHaveBeenCalledWith({
      where: { id: ITEM_ID_1 },
    });
    expect(prisma.worshipServiceRepertoireItem.update).toHaveBeenCalledWith({
      where: { id: ITEM_ID_2 },
      data: { position: 1 },
    });
  });

  it('adds multiple repertoire items atomically in batch with sequential positions and key memory', async () => {
    const SONG_ID_2 = '00000000-0000-4000-8000-000000000302';
    const publishedSvc = makeServiceContext();
    worshipSchedulingService.findServiceForRepertoire.mockResolvedValue(publishedSvc);

    // 403 when actor cannot edit
    worshipSchedulingService.isMemberAssignedAsMinister.mockResolvedValueOnce(false);
    await expect(
      service.addRepertoireItemsBatch(MINISTER_ACTOR, SERVICE_ID, {
        items: [{ songId: SONG_ID }, { songId: SONG_ID_2 }],
      }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN, status: HttpStatus.FORBIDDEN });

    worshipSchedulingService.isMemberAssignedAsMinister.mockResolvedValue(true);

    // 404 when one or more songs do not belong to church
    prisma.worshipSong.findMany.mockResolvedValueOnce([makeSongRecord({ id: SONG_ID })]);
    await expect(
      service.addRepertoireItemsBatch(MINISTER_ACTOR, SERVICE_ID, {
        items: [{ songId: SONG_ID }, { songId: SONG_ID_2 }],
      }),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND, status: HttpStatus.NOT_FOUND });

    // 422 when one song is archived
    prisma.worshipSong.findMany.mockResolvedValueOnce([
      makeSongRecord({ id: SONG_ID }),
      makeSongRecord({ id: SONG_ID_2, isActive: false }),
    ]);
    await expect(
      service.addRepertoireItemsBatch(MINISTER_ACTOR, SERVICE_ID, {
        items: [{ songId: SONG_ID }, { songId: SONG_ID_2 }],
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
      status: HttpStatus.UNPROCESSABLE_ENTITY,
    });

    // 409 when a song is already in the service
    prisma.worshipSong.findMany.mockResolvedValueOnce([
      makeSongRecord({ id: SONG_ID }),
      makeSongRecord({ id: SONG_ID_2 }),
    ]);
    prisma.worshipServiceRepertoireItem.findMany.mockResolvedValueOnce([
      { position: 1, songId: SONG_ID },
    ]);
    await expect(
      service.addRepertoireItemsBatch(MINISTER_ACTOR, SERVICE_ID, {
        items: [{ songId: SONG_ID }, { songId: SONG_ID_2 }],
      }),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, status: HttpStatus.CONFLICT });

    // Happy path: inserts 2 songs at positions 2 and 3 and upserts minister keys for each with musicalKey
    prisma.worshipSong.findMany.mockResolvedValueOnce([
      makeSongRecord({ id: SONG_ID }),
      makeSongRecord({ id: SONG_ID_2 }),
    ]);
    prisma.worshipServiceRepertoireItem.findMany
      .mockResolvedValueOnce([{ position: 1, songId: '00000000-0000-4000-8000-000000000399' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await service.addRepertoireItemsBatch(MINISTER_ACTOR, SERVICE_ID, {
      items: [
        { songId: SONG_ID, musicalKey: 'G', notes: 'Abertura' },
        { songId: SONG_ID_2, musicalKey: 'D' },
      ],
    });

    expect(prisma.worshipServiceRepertoireItem.create).toHaveBeenCalledTimes(2);
    expect(prisma.worshipServiceRepertoireItem.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          songId: SONG_ID,
          position: 2,
          musicalKey: 'G',
          ministerTeamMemberId: MEMBER_MINISTER_ID,
          notes: 'Abertura',
        }),
      }),
    );
    expect(prisma.worshipServiceRepertoireItem.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          songId: SONG_ID_2,
          position: 3,
          musicalKey: 'D',
          ministerTeamMemberId: MEMBER_MINISTER_ID,
          notes: null,
        }),
      }),
    );
    expect(prisma.worshipSongMinisterKey.upsert).toHaveBeenCalledTimes(2);
  });

  it('returns 404 when service or repertoire item does not exist', async () => {
    worshipSchedulingService.findServiceForRepertoire.mockResolvedValueOnce(null);
    await expect(
      service.getServiceRepertoireDetail(LEADER_ACTOR, SERVICE_ID),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });

    worshipSchedulingService.findServiceForRepertoire.mockResolvedValueOnce(makeServiceContext());
    prisma.worshipServiceRepertoireItem.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.removeRepertoireItem(LEADER_ACTOR, SERVICE_ID, ITEM_ID_1),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });
  });
});
