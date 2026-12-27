import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ErrorCode,
  WorshipScheduleStatus,
  WorshipTeamRole,
  RECENT_REPETITION_WINDOW_DAYS,
  extractPlainLyrics,
  parseChordPro,
  slugifyWorshipTagName,
  type AddRepertoireItemInput,
  type AddRepertoireItemsBatchInput,
  type CreateWorshipSongInput,
  type CreateWorshipSongTagInput,
  type DeleteWorshipTagResponseDto,
  type ListRepertoireServicesQuery,
  type ListWorshipSongsQuery,
  type MusicalKey,
  type ReorderRepertoireItemsInput,
  type SeedDefaultWorshipTagsResponseDto,
  type UpdateRepertoireItemInput,
  type UpdateWorshipSongInput,
  type UpdateWorshipSongTagInput,
  type WorshipServiceRepertoireDetailDto,
  type WorshipServiceRepertoireItemDto,
  type WorshipServiceRepertoireListResponseDto,
  type WorshipServiceRepertoireSummaryDto,
  type WorshipSongDto,
  type WorshipSongMinisterKeyDto,
  type WorshipSongTagDto,
  type WorshipSongTagRefDto,
  type WorshipSongTagsResponseDto,
  type WorshipSongsResponseDto,
} from '@comuniva/shared';
import {
  Prisma,
  WorshipScheduleStatus as PrismaWorshipScheduleStatus,
  type WorshipServiceRepertoireItem,
  type WorshipSong,
  type WorshipSongMinisterKey,
  type WorshipSongTag,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import {
  WorshipSchedulingService,
  type RepertoireServiceContext,
} from '../worship-scheduling/worship-scheduling.service';
import { WorshipTeamService, type WorshipActorAccess } from '../worship-team/worship-team.service';
import {
  addUtcDaysToDateOnly,
  evaluateRecentSongRepetitions,
  formatUtcDateOnly,
  type SongOccurrenceEntry,
} from './worship-repertoire.helpers';
import { DEFAULT_WORSHIP_TAG_PRESETS } from './worship-repertoire.presets';

type TagWithActiveCount = WorshipSongTag & {
  _count: {
    assignments: number;
  };
};

const TAG_ACTIVE_COUNT_INCLUDE = {
  _count: {
    select: {
      assignments: {
        where: {
          song: {
            isActive: true,
          },
        },
      },
    },
  },
} as const;

type SongWithDetails = WorshipSong & {
  chordChart?: {
    id: string;
    originalKey: string | null;
    contentChordPro: string;
  } | null;
  tagAssignments: Array<{
    tag: WorshipSongTag;
  }>;
  ministerKeys: Array<
    WorshipSongMinisterKey & {
      ministerTeamMember: {
        id: string;
        person: {
          fullName: string;
          displayName: string | null;
        };
      };
    }
  >;
};

type RepertoireItemWithDetails = WorshipServiceRepertoireItem & {
  song: WorshipSong & {
    chordChart?: {
      id: string;
      originalKey: string | null;
      contentChordPro: string;
    } | null;
    tagAssignments: Array<{
      tag: WorshipSongTag;
    }>;
  };
  ministerTeamMember: {
    id: string;
    person: {
      fullName: string;
      displayName: string | null;
    };
  } | null;
};

const SONG_INCLUDE = {
  chordChart: {
    select: {
      id: true,
      originalKey: true,
      contentChordPro: true,
    },
  },
  tagAssignments: {
    include: {
      tag: true,
    },
  },
  ministerKeys: {
    include: {
      ministerTeamMember: {
        select: {
          id: true,
          person: {
            select: {
              fullName: true,
              displayName: true,
            },
          },
        },
      },
    },
  },
} as const;

const REPERTOIRE_ITEM_INCLUDE = {
  song: {
    include: {
      chordChart: {
        select: {
          id: true,
          originalKey: true,
          contentChordPro: true,
        },
      },
      tagAssignments: {
        include: {
          tag: true,
        },
      },
    },
  },
  ministerTeamMember: {
    select: {
      id: true,
      person: {
        select: {
          fullName: true,
          displayName: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class WorshipRepertoireService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly worshipTeamService: WorshipTeamService,
    private readonly worshipSchedulingService: WorshipSchedulingService,
  ) {}

  async listTags(actor: AuthenticatedContext): Promise<WorshipSongTagsResponseDto> {
    await this.requireCanViewTeam(actor);
    return {
      data: await this.fetchTagsForChurch(actor.churchId),
    };
  }

  async seedDefaultTags(actor: AuthenticatedContext): Promise<SeedDefaultWorshipTagsResponseDto> {
    await this.requireCanManage(actor);

    const existing = await this.prisma.worshipSongTag.findMany({
      where: { churchId: actor.churchId },
      select: { slug: true },
    });
    const existingSlugs = new Set(existing.map((tag) => tag.slug));
    const missing = DEFAULT_WORSHIP_TAG_PRESETS.filter((preset) => !existingSlugs.has(preset.slug));

    if (missing.length > 0) {
      await this.prisma.worshipSongTag.createMany({
        data: missing.map((preset) => ({
          churchId: actor.churchId,
          name: preset.name,
          slug: preset.slug,
        })),
        skipDuplicates: true,
      });
    }

    const data = await this.fetchTagsForChurch(actor.churchId);
    return {
      createdCount: missing.length,
      data,
    };
  }

  private async fetchTagsForChurch(churchId: string): Promise<WorshipSongTagDto[]> {
    const rows = await this.prisma.worshipSongTag.findMany({
      where: { churchId },
      include: TAG_ACTIVE_COUNT_INCLUDE,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    return rows.map((row) => this.toTagDto(row));
  }

  async createTag(
    actor: AuthenticatedContext,
    input: CreateWorshipSongTagInput,
  ): Promise<WorshipSongTagDto> {
    await this.requireCanAuthorCatalog(actor);
    const slug = slugifyWorshipTagName(input.name);

    try {
      const created = await this.prisma.worshipSongTag.create({
        data: {
          churchId: actor.churchId,
          name: input.name,
          slug,
        },
      });

      return this.toTagDto({ ...created, _count: { assignments: 0 } });
    } catch (error) {
      if (this.isPrismaUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe uma tag temática com esse nome nesta igreja.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async updateTag(
    actor: AuthenticatedContext,
    tagId: string,
    input: UpdateWorshipSongTagInput,
  ): Promise<WorshipSongTagDto> {
    await this.requireCanManage(actor);

    const existing = await this.prisma.worshipSongTag.findFirst({
      where: { id: tagId, churchId: actor.churchId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Tag temática não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const slug = slugifyWorshipTagName(input.name);

    try {
      const updated = await this.prisma.worshipSongTag.update({
        where: { id: existing.id },
        data: {
          name: input.name,
          slug,
        },
        include: TAG_ACTIVE_COUNT_INCLUDE,
      });

      return this.toTagDto(updated);
    } catch (error) {
      if (this.isPrismaUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe outra tag temática com esse nome nesta igreja.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async deleteTag(
    actor: AuthenticatedContext,
    tagId: string,
  ): Promise<DeleteWorshipTagResponseDto> {
    await this.requireCanManage(actor);

    const existing = await this.prisma.worshipSongTag.findFirst({
      where: { id: tagId, churchId: actor.churchId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Tag temática não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.worshipSongTag.delete({
      where: { id: existing.id },
    });

    return { deletedTagId: existing.id };
  }

  async listSongs(
    actor: AuthenticatedContext,
    query: ListWorshipSongsQuery,
  ): Promise<WorshipSongsResponseDto> {
    const access = await this.requireCanViewTeam(actor);

    const isActiveFilter = access.canManageWorshipTeam ? query.isActive : true;
    const andFilters: Prisma.WorshipSongWhereInput[] = [];

    if (query.search) {
      andFilters.push({
        OR: [
          { title: { contains: query.search, mode: 'insensitive' } },
          { artist: { contains: query.search, mode: 'insensitive' } },
          { openingLine: { contains: query.search, mode: 'insensitive' } },
        ],
      });
    }

    const rows = await this.prisma.worshipSong.findMany({
      where: {
        churchId: actor.churchId,
        ...(isActiveFilter !== undefined ? { isActive: isActiveFilter } : {}),
        ...(query.tagId ? { tagAssignments: { some: { tagId: query.tagId } } } : {}),
        ...(andFilters.length > 0 ? { AND: andFilters } : {}),
      },
      include: SONG_INCLUDE,
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
    });

    return {
      data: rows.map((row) => this.toSongDto(row)),
    };
  }

  async getSongById(actor: AuthenticatedContext, songId: string): Promise<WorshipSongDto> {
    const access = await this.requireCanViewTeam(actor);

    const song = await this.prisma.worshipSong.findFirst({
      where: { id: songId, churchId: actor.churchId },
      include: SONG_INCLUDE,
    });

    if (!song || (!access.canManageWorshipTeam && !song.isActive)) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Música não encontrada no catálogo desta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.toSongDto(song);
  }

  async createSong(
    actor: AuthenticatedContext,
    input: CreateWorshipSongInput,
  ): Promise<WorshipSongDto> {
    await this.requireCanAuthorCatalog(actor);

    const tagIds = input.tagIds ?? [];
    if (tagIds.length > 0) {
      await this.assertTagsInChurch(actor.churchId, tagIds);
    }

    const createdId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.worshipSong.create({
        data: {
          churchId: actor.churchId,
          title: input.title,
          artist: input.artist ?? null,
          openingLine: input.openingLine ?? null,
          defaultKey: input.defaultKey ?? null,
          frequentKeys: input.frequentKeys ?? [],
          referenceUrl: input.referenceUrl ?? null,
          notes: input.notes ?? null,
          createdByUserId: actor.userId,
        },
      });

      if (tagIds.length > 0) {
        await tx.worshipSongTagAssignment.createMany({
          data: tagIds.map((tagId) => ({
            churchId: actor.churchId,
            songId: created.id,
            tagId,
          })),
        });
      }

      return created.id;
    });

    const loaded = await this.prisma.worshipSong.findFirst({
      where: { id: createdId, churchId: actor.churchId },
      include: SONG_INCLUDE,
    });

    return this.toSongDto(loaded!);
  }

  async updateSong(
    actor: AuthenticatedContext,
    songId: string,
    input: UpdateWorshipSongInput,
  ): Promise<WorshipSongDto> {
    const access = await this.requireCanAuthorCatalog(actor);

    const existing = await this.prisma.worshipSong.findFirst({
      where: { id: songId, churchId: actor.churchId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Música não encontrada no catálogo desta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!access.canManageWorshipTeam) {
      if (input.isActive !== undefined) {
        throw new AppException(
          ErrorCode.FORBIDDEN,
          'Apenas líderes do louvor podem arquivar ou reativar músicas.',
          HttpStatus.FORBIDDEN,
        );
      }
      if (!existing.isActive) {
        throw new AppException(
          ErrorCode.FORBIDDEN,
          'Apenas líderes do louvor podem editar músicas arquivadas.',
          HttpStatus.FORBIDDEN,
        );
      }
    }

    if (input.tagIds !== undefined && input.tagIds.length > 0) {
      await this.assertTagsInChurch(actor.churchId, input.tagIds);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.worshipSong.update({
        where: { id: existing.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.artist !== undefined ? { artist: input.artist } : {}),
          ...(input.openingLine !== undefined ? { openingLine: input.openingLine } : {}),
          ...(input.defaultKey !== undefined ? { defaultKey: input.defaultKey } : {}),
          ...(input.frequentKeys !== undefined ? { frequentKeys: input.frequentKeys } : {}),
          ...(input.referenceUrl !== undefined ? { referenceUrl: input.referenceUrl } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      if (input.tagIds !== undefined) {
        await tx.worshipSongTagAssignment.deleteMany({
          where: { churchId: actor.churchId, songId: existing.id },
        });
        if (input.tagIds.length > 0) {
          await tx.worshipSongTagAssignment.createMany({
            data: input.tagIds.map((tagId) => ({
              churchId: actor.churchId,
              songId: existing.id,
              tagId,
            })),
          });
        }
      }
    });

    const loaded = await this.prisma.worshipSong.findFirst({
      where: { id: existing.id, churchId: actor.churchId },
      include: SONG_INCLUDE,
    });

    return this.toSongDto(loaded!);
  }

  async listServices(
    actor: AuthenticatedContext,
    query: ListRepertoireServicesQuery,
  ): Promise<WorshipServiceRepertoireListResponseDto> {
    const access = await this.requireCanViewTeam(actor);

    const services = await this.worshipSchedulingService.listServicesForRepertoire(
      actor.churchId,
      query,
    );

    const visibleServices = access.canManageWorshipTeam
      ? services
      : services.filter((service) => service.scheduleStatus === WorshipScheduleStatus.PUBLISHED);

    if (visibleServices.length === 0) {
      return { data: [] };
    }

    const items = await this.prisma.worshipServiceRepertoireItem.findMany({
      where: {
        churchId: actor.churchId,
        serviceId: { in: visibleServices.map((service) => service.serviceId) },
      },
      include: {
        song: {
          select: { title: true },
        },
      },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });

    const titlesByServiceId = new Map<string, string[]>();
    for (const item of items) {
      const list = titlesByServiceId.get(item.serviceId) ?? [];
      list.push(item.song.title);
      titlesByServiceId.set(item.serviceId, list);
    }

    const summaries: WorshipServiceRepertoireSummaryDto[] = visibleServices.map((service) => {
      const songTitles = titlesByServiceId.get(service.serviceId) ?? [];
      const canEdit =
        access.canManageWorshipTeam ||
        (service.scheduleStatus === WorshipScheduleStatus.PUBLISHED &&
          access.isTeamMemberActive &&
          access.teamRole === WorshipTeamRole.MINISTER &&
          Boolean(
            access.teamMemberId &&
            service.ministers.some((minister) => minister.teamMemberId === access.teamMemberId),
          ));

      return {
        serviceId: service.serviceId,
        scheduleId: service.scheduleId,
        year: service.year,
        month: service.month,
        scheduleStatus: service.scheduleStatus,
        title: service.title,
        serviceDate: service.serviceDate,
        startTime: service.startTime,
        notes: service.notes,
        ministers: service.ministers,
        canEdit,
        itemCount: songTitles.length,
        songTitles,
      };
    });

    if (query.includeFirstDetail && visibleServices.length > 0) {
      const firstService = visibleServices[0]!;
      const firstSummary = summaries[0]!;
      const initialDetail = await this.loadServiceRepertoireDetail(
        actor.churchId,
        firstService,
        access,
        firstSummary.canEdit,
      );
      return { data: summaries, initialDetail };
    }

    return { data: summaries };
  }

  async getServiceRepertoireDetail(
    actor: AuthenticatedContext,
    serviceId: string,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    const access = await this.requireCanViewTeam(actor);
    const service = await this.findServiceForRepertoireOrThrow(actor.churchId, serviceId);

    if (
      service.scheduleStatus !== WorshipScheduleStatus.PUBLISHED &&
      !access.canManageWorshipTeam
    ) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'O repertório deste culto ficará visível após a publicação da escala.',
        HttpStatus.FORBIDDEN,
      );
    }

    const canEdit = await this.canEditServiceRepertoire(access, actor.churchId, service);
    return this.loadServiceRepertoireDetail(actor.churchId, service, access, canEdit);
  }

  async addRepertoireItem(
    actor: AuthenticatedContext,
    serviceId: string,
    input: AddRepertoireItemInput,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    const access = await this.requireCanViewTeam(actor);
    const service = await this.findServiceForRepertoireOrThrow(actor.churchId, serviceId);
    const canEdit = await this.canEditServiceRepertoire(access, actor.churchId, service);

    if (!canEdit) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas líderes ou o ministro escalado deste culto podem editar o repertório.',
        HttpStatus.FORBIDDEN,
      );
    }

    const song = await this.prisma.worshipSong.findFirst({
      where: { id: input.songId, churchId: actor.churchId },
    });
    if (!song) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Música não encontrada no catálogo desta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (!song.isActive) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'A música selecionada está arquivada e não pode ser adicionada ao culto.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    let effectiveMinisterId: string | null = null;
    if (input.ministerTeamMemberId !== undefined) {
      if (input.ministerTeamMemberId !== null) {
        await this.assertActiveTeamMemberInChurch(actor.churchId, input.ministerTeamMemberId);
        effectiveMinisterId = input.ministerTeamMemberId;
      }
    } else if (service.ministers.length === 1) {
      effectiveMinisterId = service.ministers[0]!.teamMemberId;
    }

    const serviceDateObj = new Date(`${service.serviceDate}T00:00:00.000Z`);

    try {
      await this.prisma.$transaction(async (tx) => {
        const currentItems = await tx.worshipServiceRepertoireItem.findMany({
          where: { churchId: actor.churchId, serviceId: service.serviceId },
          select: { position: true },
          orderBy: [{ position: 'desc' }],
          take: 1,
        });
        const nextPosition = (currentItems[0]?.position ?? 0) + 1;

        await tx.worshipServiceRepertoireItem.create({
          data: {
            churchId: actor.churchId,
            serviceId: service.serviceId,
            songId: song.id,
            position: nextPosition,
            musicalKey: input.musicalKey ?? null,
            ministerTeamMemberId: effectiveMinisterId,
            notes: input.notes ?? null,
            createdByUserId: actor.userId,
          },
        });

        if (input.musicalKey && effectiveMinisterId) {
          await tx.worshipSongMinisterKey.upsert({
            where: {
              songId_ministerTeamMemberId: {
                songId: song.id,
                ministerTeamMemberId: effectiveMinisterId,
              },
            },
            update: {
              preferredKey: input.musicalKey,
              lastUsedServiceDate: serviceDateObj,
            },
            create: {
              churchId: actor.churchId,
              songId: song.id,
              ministerTeamMemberId: effectiveMinisterId,
              preferredKey: input.musicalKey,
              lastUsedServiceDate: serviceDateObj,
            },
          });
        }
      });
    } catch (error) {
      if (this.isPrismaUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Esta música já faz parte do repertório deste culto.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }

    return this.loadServiceRepertoireDetail(actor.churchId, service, access, true);
  }

  async addRepertoireItemsBatch(
    actor: AuthenticatedContext,
    serviceId: string,
    input: AddRepertoireItemsBatchInput,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    const access = await this.requireCanViewTeam(actor);
    const service = await this.findServiceForRepertoireOrThrow(actor.churchId, serviceId);
    const canEdit = await this.canEditServiceRepertoire(access, actor.churchId, service);

    if (!canEdit) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas líderes ou o ministro escalado deste culto podem editar o repertório.',
        HttpStatus.FORBIDDEN,
      );
    }

    const requestedSongIds = input.items.map((item) => item.songId);
    const songs = await this.prisma.worshipSong.findMany({
      where: { churchId: actor.churchId, id: { in: requestedSongIds } },
    });
    if (songs.length !== requestedSongIds.length) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Uma ou mais músicas não foram encontradas no catálogo desta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const inactiveSong = songs.find((song) => !song.isActive);
    if (inactiveSong) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Uma ou mais músicas selecionadas estão arquivadas e não podem ser adicionadas ao culto.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const resolvedMinisters = input.items.map((item) => {
      if (item.ministerTeamMemberId !== undefined) {
        return item.ministerTeamMemberId;
      }
      return service.ministers.length === 1 ? service.ministers[0]!.teamMemberId : null;
    });

    const explicitMinisterIds = Array.from(
      new Set(
        input.items
          .map((item) => item.ministerTeamMemberId)
          .filter((id): id is string => typeof id === 'string'),
      ),
    );
    for (const ministerId of explicitMinisterIds) {
      await this.assertActiveTeamMemberInChurch(actor.churchId, ministerId);
    }

    const serviceDateObj = new Date(`${service.serviceDate}T00:00:00.000Z`);

    try {
      await this.prisma.$transaction(async (tx) => {
        const currentItems = await tx.worshipServiceRepertoireItem.findMany({
          where: { churchId: actor.churchId, serviceId: service.serviceId },
          select: { position: true, songId: true },
          orderBy: [{ position: 'desc' }],
        });

        const existingSongIds = new Set(currentItems.map((item) => item.songId));
        if (input.items.some((item) => existingSongIds.has(item.songId))) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Uma ou mais músicas selecionadas já fazem parte do repertório deste culto.',
            HttpStatus.CONFLICT,
          );
        }

        let nextPosition = (currentItems[0]?.position ?? 0) + 1;

        for (let i = 0; i < input.items.length; i += 1) {
          const item = input.items[i]!;
          const effectiveMinisterId = resolvedMinisters[i] ?? null;

          await tx.worshipServiceRepertoireItem.create({
            data: {
              churchId: actor.churchId,
              serviceId: service.serviceId,
              songId: item.songId,
              position: nextPosition,
              musicalKey: item.musicalKey ?? null,
              ministerTeamMemberId: effectiveMinisterId,
              notes: item.notes ?? null,
              createdByUserId: actor.userId,
            },
          });
          nextPosition += 1;

          if (item.musicalKey && effectiveMinisterId) {
            await tx.worshipSongMinisterKey.upsert({
              where: {
                songId_ministerTeamMemberId: {
                  songId: item.songId,
                  ministerTeamMemberId: effectiveMinisterId,
                },
              },
              update: {
                preferredKey: item.musicalKey,
                lastUsedServiceDate: serviceDateObj,
              },
              create: {
                churchId: actor.churchId,
                songId: item.songId,
                ministerTeamMemberId: effectiveMinisterId,
                preferredKey: item.musicalKey,
                lastUsedServiceDate: serviceDateObj,
              },
            });
          }
        }
      });
    } catch (error) {
      if (this.isPrismaUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Uma ou mais músicas selecionadas já fazem parte do repertório deste culto.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }

    return this.loadServiceRepertoireDetail(actor.churchId, service, access, true);
  }

  async updateRepertoireItem(
    actor: AuthenticatedContext,
    serviceId: string,
    itemId: string,
    input: UpdateRepertoireItemInput,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    const access = await this.requireCanViewTeam(actor);
    const service = await this.findServiceForRepertoireOrThrow(actor.churchId, serviceId);
    const canEdit = await this.canEditServiceRepertoire(access, actor.churchId, service);

    if (!canEdit) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas líderes ou o ministro escalado deste culto podem editar o repertório.',
        HttpStatus.FORBIDDEN,
      );
    }

    const existing = await this.prisma.worshipServiceRepertoireItem.findFirst({
      where: { id: itemId, churchId: actor.churchId, serviceId: service.serviceId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Item de repertório não encontrado neste culto.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (input.ministerTeamMemberId !== undefined && input.ministerTeamMemberId !== null) {
      await this.assertActiveTeamMemberInChurch(actor.churchId, input.ministerTeamMemberId);
    }

    const nextMusicalKey = input.musicalKey !== undefined ? input.musicalKey : existing.musicalKey;
    const nextMinisterId =
      input.ministerTeamMemberId !== undefined
        ? input.ministerTeamMemberId
        : existing.ministerTeamMemberId;
    const serviceDateObj = new Date(`${service.serviceDate}T00:00:00.000Z`);

    await this.prisma.$transaction(async (tx) => {
      await tx.worshipServiceRepertoireItem.update({
        where: { id: existing.id },
        data: {
          ...(input.musicalKey !== undefined ? { musicalKey: input.musicalKey } : {}),
          ...(input.ministerTeamMemberId !== undefined
            ? { ministerTeamMemberId: input.ministerTeamMemberId }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      if (nextMusicalKey && nextMinisterId) {
        await tx.worshipSongMinisterKey.upsert({
          where: {
            songId_ministerTeamMemberId: {
              songId: existing.songId,
              ministerTeamMemberId: nextMinisterId,
            },
          },
          update: {
            preferredKey: nextMusicalKey,
            lastUsedServiceDate: serviceDateObj,
          },
          create: {
            churchId: actor.churchId,
            songId: existing.songId,
            ministerTeamMemberId: nextMinisterId,
            preferredKey: nextMusicalKey,
            lastUsedServiceDate: serviceDateObj,
          },
        });
      }
    });

    return this.loadServiceRepertoireDetail(actor.churchId, service, access, true);
  }

  async reorderRepertoireItems(
    actor: AuthenticatedContext,
    serviceId: string,
    input: ReorderRepertoireItemsInput,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    const access = await this.requireCanViewTeam(actor);
    const service = await this.findServiceForRepertoireOrThrow(actor.churchId, serviceId);
    const canEdit = await this.canEditServiceRepertoire(access, actor.churchId, service);

    if (!canEdit) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas líderes ou o ministro escalado deste culto podem reordenar o repertório.',
        HttpStatus.FORBIDDEN,
      );
    }

    const currentItems = await this.prisma.worshipServiceRepertoireItem.findMany({
      where: { churchId: actor.churchId, serviceId: service.serviceId },
      select: { id: true },
    });

    const currentIds = new Set(currentItems.map((item) => item.id));
    if (
      input.itemIds.length !== currentItems.length ||
      input.itemIds.some((id) => !currentIds.has(id))
    ) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'A lista de ordenação deve conter exatamente os itens atuais do repertório.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await Promise.all(
        input.itemIds.map((itemId, index) =>
          tx.worshipServiceRepertoireItem.update({
            where: { id: itemId },
            data: { position: index + 1 },
          }),
        ),
      );
    });

    return this.loadServiceRepertoireDetail(actor.churchId, service, access, true);
  }

  async removeRepertoireItem(
    actor: AuthenticatedContext,
    serviceId: string,
    itemId: string,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    const access = await this.requireCanViewTeam(actor);
    const service = await this.findServiceForRepertoireOrThrow(actor.churchId, serviceId);
    const canEdit = await this.canEditServiceRepertoire(access, actor.churchId, service);

    if (!canEdit) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas líderes ou o ministro escalado deste culto podem remover itens do repertório.',
        HttpStatus.FORBIDDEN,
      );
    }

    const existing = await this.prisma.worshipServiceRepertoireItem.findFirst({
      where: { id: itemId, churchId: actor.churchId, serviceId: service.serviceId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Item de repertório não encontrado neste culto.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.worshipServiceRepertoireItem.delete({
        where: { id: existing.id },
      });

      const remaining = await tx.worshipServiceRepertoireItem.findMany({
        where: { churchId: actor.churchId, serviceId: service.serviceId },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
      });

      for (let index = 0; index < remaining.length; index += 1) {
        const item = remaining[index]!;
        if (item.position !== index + 1) {
          await tx.worshipServiceRepertoireItem.update({
            where: { id: item.id },
            data: { position: index + 1 },
          });
        }
      }
    });

    return this.loadServiceRepertoireDetail(actor.churchId, service, access, true);
  }

  // --- Authorization & internal helpers ---

  private async requireCanViewTeam(actor: AuthenticatedContext): Promise<WorshipActorAccess> {
    const access = await this.worshipTeamService.resolveActorAccess(actor, {
      includeTeamMember: false,
    });
    if (!access.canViewWorshipTeam) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Acesso restrito aos membros da equipe de louvor.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private async requireCanManage(actor: AuthenticatedContext): Promise<WorshipActorAccess> {
    const access = await this.worshipTeamService.resolveActorAccess(actor, {
      includeTeamMember: false,
    });
    if (!access.canManageWorshipTeam) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas líderes do ministério de louvor podem realizar esta operação.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private async requireCanAuthorCatalog(actor: AuthenticatedContext): Promise<WorshipActorAccess> {
    const access = await this.worshipTeamService.resolveActorAccess(actor, {
      includeTeamMember: false,
    });
    const canAuthor =
      access.canManageWorshipTeam ||
      (access.isTeamMemberActive && access.teamRole === WorshipTeamRole.MINISTER);

    if (!canAuthor) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas líderes ou ministros ativos do louvor podem cadastrar ou editar músicas.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private async canEditServiceRepertoire(
    access: WorshipActorAccess,
    churchId: string,
    service: RepertoireServiceContext,
  ): Promise<boolean> {
    if (access.canManageWorshipTeam) {
      return true;
    }

    if (service.scheduleStatus !== WorshipScheduleStatus.PUBLISHED) {
      return false;
    }

    if (
      !access.isTeamMemberActive ||
      access.teamRole !== WorshipTeamRole.MINISTER ||
      !access.teamMemberId
    ) {
      return false;
    }

    return this.worshipSchedulingService.isMemberAssignedAsMinister(
      churchId,
      service.serviceId,
      access.teamMemberId,
    );
  }

  private async findServiceForRepertoireOrThrow(
    churchId: string,
    serviceId: string,
  ): Promise<RepertoireServiceContext> {
    const service = await this.worshipSchedulingService.findServiceForRepertoire(
      churchId,
      serviceId,
    );
    if (!service) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Culto não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }
    return service;
  }

  private async assertTagsInChurch(churchId: string, tagIds: string[]): Promise<void> {
    const found = await this.prisma.worshipSongTag.findMany({
      where: { churchId, id: { in: tagIds } },
      select: { id: true },
    });
    if (found.length !== tagIds.length) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Uma ou mais tags informadas não pertencem a esta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  private async assertActiveTeamMemberInChurch(
    churchId: string,
    teamMemberId: string,
  ): Promise<void> {
    const member = await this.prisma.worshipTeamMember.findFirst({
      where: { id: teamMemberId, churchId },
      include: { person: { select: { isActive: true } } },
    });
    if (!member) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Membro da equipe de louvor não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (!member.isActive || !member.person.isActive) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'O ministro selecionado não está ativo na equipe de louvor.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
  }

  private async loadServiceRepertoireDetail(
    churchId: string,
    service: RepertoireServiceContext,
    access: WorshipActorAccess,
    canEdit: boolean,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    const windowStart = addUtcDaysToDateOnly(service.serviceDate, -RECENT_REPETITION_WINDOW_DAYS);
    const windowEnd = addUtcDaysToDateOnly(service.serviceDate, RECENT_REPETITION_WINDOW_DAYS);

    const [items, windowOccurrences] = await Promise.all([
      this.prisma.worshipServiceRepertoireItem.findMany({
        where: { churchId, serviceId: service.serviceId },
        include: REPERTOIRE_ITEM_INCLUDE,
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.worshipServiceRepertoireItem.findMany({
        where: {
          churchId,
          serviceId: { not: service.serviceId },
          service: {
            serviceDate: {
              gte: windowStart,
              lte: windowEnd,
            },
            ...(!access.canManageWorshipTeam
              ? { schedule: { status: PrismaWorshipScheduleStatus.PUBLISHED } }
              : {}),
          },
        },
        include: {
          service: {
            select: {
              id: true,
              title: true,
              serviceDate: true,
              startTime: true,
            },
          },
          ministerTeamMember: {
            select: {
              person: {
                select: {
                  fullName: true,
                  displayName: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const entries: SongOccurrenceEntry[] = windowOccurrences.map((occ) => ({
      songId: occ.songId,
      serviceId: occ.service.id,
      serviceTitle: occ.service.title,
      serviceDate: formatUtcDateOnly(occ.service.serviceDate),
      startTime: occ.service.startTime,
      musicalKey: (occ.musicalKey as MusicalKey | null) ?? null,
      ministerName: occ.ministerTeamMember
        ? (occ.ministerTeamMember.person.displayName ?? occ.ministerTeamMember.person.fullName)
        : null,
    }));

    const songRepetitionsBySongId = evaluateRecentSongRepetitions(
      service.serviceId,
      service.serviceDate,
      entries,
    );

    const mappedItems: WorshipServiceRepertoireItemDto[] = (
      items as RepertoireItemWithDetails[]
    ).map((item) => {
      const derivedLyrics = this.derivePlainLyrics(item.song.chordChart?.contentChordPro);
      return {
        id: item.id,
        serviceId: item.serviceId,
        songId: item.songId,
        position: item.position,
        title: item.song.title,
        artist: item.song.artist,
        openingLine: item.song.openingLine,
        musicalKey: (item.musicalKey as MusicalKey | null) ?? null,
        defaultKey: (item.song.defaultKey as MusicalKey | null) ?? null,
        frequentKeys: item.song.frequentKeys as MusicalKey[],
        referenceUrl: item.song.referenceUrl,
        hasLyrics: Boolean(derivedLyrics),
        hasChordChart: Boolean(item.song.chordChart),
        chartOriginalKey: (item.song.chordChart?.originalKey as MusicalKey | null) ?? null,
        notes: item.notes,
        ministerTeamMemberId: item.ministerTeamMemberId,
        ministerName: item.ministerTeamMember
          ? (item.ministerTeamMember.person.displayName ?? item.ministerTeamMember.person.fullName)
          : null,
        tags: this.mapTagRefs(item.song.tagAssignments),
        recentRepetitions: songRepetitionsBySongId[item.songId] ?? [],
      };
    });

    return {
      serviceId: service.serviceId,
      scheduleId: service.scheduleId,
      year: service.year,
      month: service.month,
      scheduleStatus: service.scheduleStatus,
      title: service.title,
      serviceDate: service.serviceDate,
      startTime: service.startTime,
      notes: service.notes,
      ministers: service.ministers,
      canEdit,
      items: mappedItems,
      songRepetitionsBySongId,
    };
  }

  private toTagDto(row: TagWithActiveCount): WorshipSongTagDto {
    return {
      id: row.id,
      churchId: row.churchId,
      name: row.name,
      slug: row.slug,
      songCount: row._count.assignments,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapTagRefs(tagAssignments: Array<{ tag: WorshipSongTag }>): WorshipSongTagRefDto[] {
    return tagAssignments
      .map((assignment) => ({
        id: assignment.tag.id,
        name: assignment.tag.name,
        slug: assignment.tag.slug,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  private toSongDto(row: SongWithDetails): WorshipSongDto {
    const ministerKeys: WorshipSongMinisterKeyDto[] = row.ministerKeys
      .map((entry) => ({
        id: entry.id,
        songId: entry.songId,
        ministerTeamMemberId: entry.ministerTeamMemberId,
        ministerName:
          entry.ministerTeamMember.person.displayName ?? entry.ministerTeamMember.person.fullName,
        preferredKey: entry.preferredKey as MusicalKey,
        lastUsedServiceDate: formatUtcDateOnly(entry.lastUsedServiceDate),
      }))
      .sort((a, b) => a.ministerName.localeCompare(b.ministerName, 'pt-BR'));

    return {
      id: row.id,
      churchId: row.churchId,
      title: row.title,
      artist: row.artist,
      openingLine: row.openingLine,
      defaultKey: (row.defaultKey as MusicalKey | null) ?? null,
      frequentKeys: row.frequentKeys as MusicalKey[],
      referenceUrl: row.referenceUrl,
      lyrics: this.derivePlainLyrics(row.chordChart?.contentChordPro),
      notes: row.notes,
      isActive: row.isActive,
      hasChordChart: Boolean(row.chordChart),
      chartOriginalKey: (row.chordChart?.originalKey as MusicalKey | null) ?? null,
      tags: this.mapTagRefs(row.tagAssignments),
      ministerKeys,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private derivePlainLyrics(contentChordPro?: string | null): string | null {
    if (!contentChordPro || contentChordPro.trim().length === 0) {
      return null;
    }
    const plain = extractPlainLyrics(parseChordPro(contentChordPro)).trim();
    return plain.length > 0 ? plain : null;
  }

  private isPrismaUniqueViolation(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }
}
