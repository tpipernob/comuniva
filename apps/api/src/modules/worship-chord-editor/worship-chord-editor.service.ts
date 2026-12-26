import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ErrorCode,
  MAX_CHART_REVISIONS,
  WorshipScheduleStatus,
  extractPlainLyrics,
  parseChordPro,
  type ImportChordChartUrlInput,
  type ImportChordChartUrlResponseDto,
  type MusicalKey,
  type RestoreWorshipSongChartRevisionInput,
  type UpsertWorshipSongChartInput,
  type WorshipServiceChartItemDto,
  type WorshipServiceChartsResponseDto,
  type WorshipSongChartDetailResponseDto,
  type WorshipSongChartDto,
  type WorshipSongChartRevisionDto,
  type WorshipSongChartRevisionsResponseDto,
} from '@comuniva/shared';
import type { WorshipSongChart, WorshipSongChartRevision } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipSchedulingService } from '../worship-scheduling/worship-scheduling.service';
import { WorshipTeamService, type WorshipActorAccess } from '../worship-team/worship-team.service';
import { UrlImporterService } from './url-importer.service';

type ChartWithUser = WorshipSongChart & {
  updatedByUser: {
    id: string;
    name: string;
  } | null;
};

type RevisionWithUser = WorshipSongChartRevision & {
  editedByUser: {
    id: string;
    name: string;
  } | null;
};

const CHART_INCLUDE = {
  updatedByUser: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

const REVISION_INCLUDE = {
  editedByUser: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

@Injectable()
export class WorshipChordEditorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly worshipTeamService: WorshipTeamService,
    private readonly worshipSchedulingService: WorshipSchedulingService,
    private readonly urlImporterService: UrlImporterService,
  ) {}

  private async requireCanViewTeam(actor: AuthenticatedContext): Promise<WorshipActorAccess> {
    const access = await this.worshipTeamService.resolveActorAccess(actor, {
      includeTeamMember: false,
    });
    if (!access.canViewWorshipTeam) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas membros ativos do Ministério de Louvor podem acessar cifras.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private toChartDto(chart: ChartWithUser): WorshipSongChartDto {
    return {
      id: chart.id,
      churchId: chart.churchId,
      songId: chart.songId,
      contentChordPro: chart.contentChordPro,
      originalKey: (chart.originalKey as MusicalKey | null) ?? null,
      bpm: chart.bpm,
      timeSignature: chart.timeSignature,
      capo: chart.capo,
      sourceUrl: chart.sourceUrl,
      version: chart.version,
      updatedByUserId: chart.updatedByUserId,
      updatedByName: chart.updatedByUser?.name ?? null,
      createdAt: chart.createdAt.toISOString(),
      updatedAt: chart.updatedAt.toISOString(),
    };
  }

  private toRevisionDto(revision: RevisionWithUser): WorshipSongChartRevisionDto {
    return {
      id: revision.id,
      chartId: revision.chartId,
      version: revision.version,
      contentChordPro: revision.contentChordPro,
      originalKey: (revision.originalKey as MusicalKey | null) ?? null,
      bpm: revision.bpm,
      timeSignature: revision.timeSignature,
      capo: revision.capo,
      sourceUrl: revision.sourceUrl,
      editedByUserId: revision.editedByUserId,
      editedByName: revision.editedByUser?.name ?? null,
      changeSummary: revision.changeSummary,
      createdAt: revision.createdAt.toISOString(),
    };
  }

  private async pruneRevisions(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    churchId: string,
    chartId: string,
  ): Promise<void> {
    const staleRevisions = await tx.worshipSongChartRevision.findMany({
      where: { churchId, chartId },
      orderBy: { version: 'desc' },
      skip: MAX_CHART_REVISIONS,
      select: { id: true },
    });

    if (staleRevisions.length > 0) {
      await tx.worshipSongChartRevision.deleteMany({
        where: {
          churchId,
          id: { in: staleRevisions.map((r) => r.id) },
        },
      });
    }
  }

  async getSongChart(
    actor: AuthenticatedContext,
    songId: string,
  ): Promise<WorshipSongChartDetailResponseDto> {
    const access = await this.requireCanViewTeam(actor);

    const song = await this.prisma.worshipSong.findFirst({
      where: {
        id: songId,
        churchId: actor.churchId,
        ...(access.canManageWorshipTeam ? {} : { isActive: true }),
      },
      include: {
        chordChart: {
          include: CHART_INCLUDE,
        },
      },
    });

    if (!song) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Música não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    return {
      song: {
        id: song.id,
        title: song.title,
        artist: song.artist,
        defaultKey: (song.defaultKey as MusicalKey | null) ?? null,
        frequentKeys: song.frequentKeys as MusicalKey[],
        chordChartUrl: song.chordChartUrl,
        referenceUrl: song.referenceUrl,
        lyrics: song.lyrics,
        hasLyrics: Boolean(song.lyrics && song.lyrics.trim().length > 0),
      },
      chart: song.chordChart ? this.toChartDto(song.chordChart as ChartWithUser) : null,
    };
  }

  async upsertSongChart(
    actor: AuthenticatedContext,
    songId: string,
    input: UpsertWorshipSongChartInput,
  ): Promise<WorshipSongChartDetailResponseDto> {
    const access = await this.requireCanViewTeam(actor);

    const saved = await this.prisma.$transaction(async (tx) => {
      const song = await tx.worshipSong.findFirst({
        where: {
          id: songId,
          churchId: actor.churchId,
          ...(access.canManageWorshipTeam ? {} : { isActive: true }),
        },
        include: {
          chordChart: {
            include: CHART_INCLUDE,
          },
        },
      });

      if (!song) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Música não encontrada nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }

      const existing = song.chordChart as ChartWithUser | null;

      if (existing) {
        if (input.expectedVersion === undefined || input.expectedVersion !== existing.version) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Esta cifra foi atualizada por outro membro. Recarregue antes de salvar.',
            HttpStatus.CONFLICT,
            {
              currentVersion: existing.version,
              updatedAt: existing.updatedAt.toISOString(),
              updatedByName: existing.updatedByUser?.name ?? null,
            },
          );
        }
      }

      const nextVersion = existing ? existing.version + 1 : 1;
      const chartData = {
        contentChordPro: input.contentChordPro,
        originalKey:
          input.originalKey !== undefined ? input.originalKey : (existing?.originalKey ?? null),
        bpm: input.bpm !== undefined ? input.bpm : (existing?.bpm ?? null),
        timeSignature:
          input.timeSignature !== undefined
            ? input.timeSignature
            : (existing?.timeSignature ?? null),
        capo: input.capo !== undefined ? input.capo : (existing?.capo ?? 0),
        sourceUrl: input.sourceUrl !== undefined ? input.sourceUrl : (existing?.sourceUrl ?? null),
        version: nextVersion,
        updatedByUserId: actor.userId,
      };

      const chart = (await tx.worshipSongChart.upsert({
        where: { songId: song.id },
        create: {
          churchId: actor.churchId,
          songId: song.id,
          ...chartData,
        },
        update: chartData,
        include: CHART_INCLUDE,
      })) as ChartWithUser;

      await tx.worshipSongChartRevision.create({
        data: {
          churchId: actor.churchId,
          chartId: chart.id,
          version: nextVersion,
          contentChordPro: chart.contentChordPro,
          originalKey: chart.originalKey,
          bpm: chart.bpm,
          timeSignature: chart.timeSignature,
          capo: chart.capo,
          sourceUrl: chart.sourceUrl,
          editedByUserId: actor.userId,
          changeSummary:
            input.changeSummary ?? (existing ? 'Atualização da cifra' : 'Versão inicial da cifra'),
        },
      });

      await this.pruneRevisions(tx, actor.churchId, chart.id);

      let updatedLyrics = song.lyrics;
      let updatedDefaultKey = song.defaultKey;
      const songUpdateData: { lyrics?: string | null; defaultKey?: string | null } = {};

      if (input.syncLyrics === true) {
        const plainLyrics = extractPlainLyrics(parseChordPro(input.contentChordPro)).slice(
          0,
          12000,
        );
        if (plainLyrics.length > 0) {
          songUpdateData.lyrics = plainLyrics;
          updatedLyrics = plainLyrics;
        }
      }

      if (input.syncDefaultKey === true && chart.originalKey) {
        songUpdateData.defaultKey = chart.originalKey;
        updatedDefaultKey = chart.originalKey;
      }

      if (Object.keys(songUpdateData).length > 0) {
        await tx.worshipSong.update({
          where: { id: song.id },
          data: songUpdateData,
        });
      }

      return {
        song: {
          id: song.id,
          title: song.title,
          artist: song.artist,
          defaultKey: (updatedDefaultKey as MusicalKey | null) ?? null,
          frequentKeys: song.frequentKeys as MusicalKey[],
          chordChartUrl: song.chordChartUrl,
          referenceUrl: song.referenceUrl,
          lyrics: updatedLyrics,
          hasLyrics: Boolean(updatedLyrics && updatedLyrics.trim().length > 0),
        },
        chart: this.toChartDto(chart),
      };
    });

    return saved;
  }

  async listSongChartRevisions(
    actor: AuthenticatedContext,
    songId: string,
  ): Promise<WorshipSongChartRevisionsResponseDto> {
    const access = await this.requireCanViewTeam(actor);

    const song = await this.prisma.worshipSong.findFirst({
      where: {
        id: songId,
        churchId: actor.churchId,
        ...(access.canManageWorshipTeam ? {} : { isActive: true }),
      },
      select: {
        id: true,
        chordChart: {
          select: { id: true },
        },
      },
    });

    if (!song) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Música não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!song.chordChart) {
      return { data: [] };
    }

    const revisions = (await this.prisma.worshipSongChartRevision.findMany({
      where: {
        churchId: actor.churchId,
        chartId: song.chordChart.id,
      },
      orderBy: { version: 'desc' },
      take: MAX_CHART_REVISIONS,
      include: REVISION_INCLUDE,
    })) as RevisionWithUser[];

    return {
      data: revisions.map((rev) => this.toRevisionDto(rev)),
    };
  }

  async restoreSongChartRevision(
    actor: AuthenticatedContext,
    songId: string,
    revisionId: string,
    input: RestoreWorshipSongChartRevisionInput,
  ): Promise<WorshipSongChartDetailResponseDto> {
    const access = await this.requireCanViewTeam(actor);

    return this.prisma.$transaction(async (tx) => {
      const song = await tx.worshipSong.findFirst({
        where: {
          id: songId,
          churchId: actor.churchId,
          ...(access.canManageWorshipTeam ? {} : { isActive: true }),
        },
        include: {
          chordChart: {
            include: CHART_INCLUDE,
          },
        },
      });

      if (!song || !song.chordChart) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Cifra não encontrada para esta música.',
          HttpStatus.NOT_FOUND,
        );
      }

      const existing = song.chordChart as ChartWithUser;
      if (input.expectedVersion !== undefined && input.expectedVersion !== existing.version) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Esta cifra foi atualizada por outro membro. Recarregue antes de restaurar.',
          HttpStatus.CONFLICT,
          {
            currentVersion: existing.version,
            updatedAt: existing.updatedAt.toISOString(),
            updatedByName: existing.updatedByUser?.name ?? null,
          },
        );
      }

      const revision = await tx.worshipSongChartRevision.findFirst({
        where: {
          id: revisionId,
          chartId: existing.id,
          churchId: actor.churchId,
        },
      });

      if (!revision) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Revisão não encontrada para esta cifra.',
          HttpStatus.NOT_FOUND,
        );
      }

      const nextVersion = existing.version + 1;
      const updated = (await tx.worshipSongChart.update({
        where: { id: existing.id },
        data: {
          contentChordPro: revision.contentChordPro,
          originalKey: revision.originalKey,
          bpm: revision.bpm,
          timeSignature: revision.timeSignature,
          capo: revision.capo,
          sourceUrl: revision.sourceUrl,
          version: nextVersion,
          updatedByUserId: actor.userId,
        },
        include: CHART_INCLUDE,
      })) as ChartWithUser;

      await tx.worshipSongChartRevision.create({
        data: {
          churchId: actor.churchId,
          chartId: updated.id,
          version: nextVersion,
          contentChordPro: updated.contentChordPro,
          originalKey: updated.originalKey,
          bpm: updated.bpm,
          timeSignature: updated.timeSignature,
          capo: updated.capo,
          sourceUrl: updated.sourceUrl,
          editedByUserId: actor.userId,
          changeSummary: `Restaurada a partir da versão ${revision.version}`,
        },
      });

      await this.pruneRevisions(tx, actor.churchId, updated.id);

      return {
        song: {
          id: song.id,
          title: song.title,
          artist: song.artist,
          defaultKey: (song.defaultKey as MusicalKey | null) ?? null,
          frequentKeys: song.frequentKeys as MusicalKey[],
          chordChartUrl: song.chordChartUrl,
          referenceUrl: song.referenceUrl,
          lyrics: song.lyrics,
          hasLyrics: Boolean(song.lyrics && song.lyrics.trim().length > 0),
        },
        chart: this.toChartDto(updated),
      };
    });
  }

  async getServiceCharts(
    actor: AuthenticatedContext,
    serviceId: string,
  ): Promise<WorshipServiceChartsResponseDto> {
    const access = await this.requireCanViewTeam(actor);
    const service = await this.worshipSchedulingService.findServiceForRepertoire(
      actor.churchId,
      serviceId,
    );

    if (!service) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Culto não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (
      service.scheduleStatus === WorshipScheduleStatus.COLLECTING &&
      !access.canManageWorshipTeam
    ) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'As cifras deste culto ainda não estão disponíveis porque a escala não foi publicada.',
        HttpStatus.FORBIDDEN,
      );
    }

    const repertoireItems = await this.prisma.worshipServiceRepertoireItem.findMany({
      where: {
        churchId: actor.churchId,
        serviceId: service.serviceId,
      },
      orderBy: { position: 'asc' },
      include: {
        song: {
          include: {
            chordChart: {
              include: CHART_INCLUDE,
            },
          },
        },
      },
    });

    const items: WorshipServiceChartItemDto[] = repertoireItems.map((item) => ({
      itemId: item.id,
      songId: item.songId,
      position: item.position,
      title: item.song.title,
      artist: item.song.artist,
      musicalKey: (item.musicalKey as MusicalKey | null) ?? null,
      notes: item.notes,
      chart: item.song.chordChart ? this.toChartDto(item.song.chordChart as ChartWithUser) : null,
    }));

    return {
      serviceId: service.serviceId,
      title: service.title,
      serviceDate: service.serviceDate,
      startTime: service.startTime,
      scheduleStatus: service.scheduleStatus,
      ministers: service.ministers,
      items,
    };
  }

  async importFromUrl(
    actor: AuthenticatedContext,
    input: ImportChordChartUrlInput,
  ): Promise<ImportChordChartUrlResponseDto> {
    await this.requireCanViewTeam(actor);
    return this.urlImporterService.importFromUrl(input.url);
  }
}
