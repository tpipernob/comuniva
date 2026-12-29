import { HttpStatus, Injectable } from '@nestjs/common';
import {
  DEFAULT_KIDS_ROTATION_TEAMS,
  ErrorCode,
  KidsAnnualScheduleStatus,
  KidsAnnualScheduleTeamSetup,
  KidsGenerateOccurrencesMode,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
  KidsTeamRole,
  computeShiftedKidsOccurrenceTeams,
  generateKidsRotationPlan,
  getZonedDateParts,
  makeKidsOccurrenceKey,
  sortActiveRotationTeams,
  type BatchUpsertKidsRoomLessonsInput,
  type CreateKidsAnnualScheduleInput,
  type CreateKidsRotationTeamInput,
  type CreateKidsScheduleOccurrenceInput,
  type GenerateKidsOccurrencesInput,
  type KidsAnnualScheduleDetailDto,
  type KidsAnnualScheduleSummaryDto,
  type KidsAnnualSchedulesListResponseDto,
  type KidsRotationTeamDto,
  type KidsRotationTeamMemberDto,
  type KidsScheduleByDateOccurrenceDto,
  type KidsScheduleByDateQuery,
  type KidsScheduleByDateResponseDto,
  type KidsScheduleOccurrenceDto,
  type KidsScheduleRoomLessonDto,
  type KidsSchedulingEligibleMemberDto,
  type KidsSchedulingEligibleRoomDto,
  type KidsUpcomingAssignmentDto,
  type KidsUpcomingResponseDto,
  type ListKidsAnnualSchedulesQuery,
  type ReplaceKidsRotationTeamMembersInput,
  type UpdateKidsAnnualScheduleInput,
  type UpdateKidsRotationTeamInput,
  type UpdateKidsScheduleOccurrenceInput,
  type UpsertKidsRoomLessonInput,
} from '@comuniva/shared';
import {
  KidsAnnualScheduleStatus as PrismaKidsAnnualScheduleStatus,
  KidsLessonMaterialStatus as PrismaKidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus as PrismaKidsRotationOccurrenceStatus,
  KidsTeamRole as PrismaKidsTeamRole,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { KidsCheckinService } from '../kids-checkin/kids-checkin.service';

function dateToIso(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function isoToUtcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

function personDisplayLabel(person: { fullName: string; displayName: string | null }): string {
  return person.displayName?.trim() || person.fullName;
}

@Injectable()
export class KidsSchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly kidsCheckinService: KidsCheckinService,
  ) {}

  private async requireOperateAccess(actor: AuthenticatedContext) {
    const access = await this.kidsCheckinService.resolveActorAccess(actor);
    if (!access.canOperateKids) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Acesso restrito à equipe operacional do Ministério Infantil.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private async requireManageAccess(actor: AuthenticatedContext) {
    const access = await this.kidsCheckinService.resolveActorAccess(actor);
    if (!access.canManageKids) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas administradores ou líderes do Ministério Infantil podem editar a escala.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private handlePrismaError(error: unknown): never {
    if (error instanceof AppException) {
      throw error;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe um registro com esses mesmos dados nesta escala.',
          HttpStatus.CONFLICT,
        );
      }
    }
    throw error;
  }

  private mapScheduleSummary(row: {
    id: string;
    churchId: string;
    year: number;
    title: string;
    status: PrismaKidsAnnualScheduleStatus;
    notes: string | null;
    publishedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    _count: { teams: number; occurrences: number };
  }): KidsAnnualScheduleSummaryDto {
    return {
      id: row.id,
      churchId: row.churchId,
      year: row.year,
      title: row.title,
      status: row.status as KidsAnnualScheduleStatus,
      notes: row.notes,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      teamsCount: row._count.teams,
      occurrencesCount: row._count.occurrences,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapTeamMember(row: {
    id: string;
    teamId: string;
    roomId: string;
    kidsTeamMemberId: string;
    displayOrder: number;
    notes: string | null;
    room: { name: string };
    kidsTeamMember: {
      personId: string;
      role: PrismaKidsTeamRole;
      isActive: boolean;
      person: { fullName: string; displayName: string | null };
    };
  }): KidsRotationTeamMemberDto {
    return {
      id: row.id,
      teamId: row.teamId,
      roomId: row.roomId,
      roomName: row.room.name,
      kidsTeamMemberId: row.kidsTeamMemberId,
      personId: row.kidsTeamMember.personId,
      fullName: row.kidsTeamMember.person.fullName,
      displayName: row.kidsTeamMember.person.displayName,
      role: row.kidsTeamMember.role as KidsTeamRole,
      isTeamMemberActive: row.kidsTeamMember.isActive,
      displayOrder: row.displayOrder,
      notes: row.notes,
    };
  }

  private mapLesson(row: {
    id: string;
    occurrenceId: string;
    roomId: string;
    lessonTitle: string | null;
    materialStatus: PrismaKidsLessonMaterialStatus;
    materialDeliveredAt: Date | null;
    materialNotes: string | null;
    materialUrl: string | null;
    updatedAt: Date;
    room: { name: string };
  }): KidsScheduleRoomLessonDto {
    return {
      id: row.id,
      occurrenceId: row.occurrenceId,
      roomId: row.roomId,
      roomName: row.room.name,
      lessonTitle: row.lessonTitle,
      materialStatus: row.materialStatus as KidsLessonMaterialStatus,
      materialDeliveredAt: row.materialDeliveredAt ? row.materialDeliveredAt.toISOString() : null,
      materialNotes: row.materialNotes,
      materialUrl: row.materialUrl,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapOccurrence(row: {
    id: string;
    annualScheduleId: string;
    serviceDate: Date;
    startTime: string | null;
    title: string;
    teamId: string | null;
    status: PrismaKidsRotationOccurrenceStatus;
    isExtraService: boolean;
    isTeamOverride: boolean;
    notes: string | null;
    team: { name: string; colorHex: string } | null;
    lessons: Array<{
      id: string;
      occurrenceId: string;
      roomId: string;
      lessonTitle: string | null;
      materialStatus: PrismaKidsLessonMaterialStatus;
      materialDeliveredAt: Date | null;
      materialNotes: string | null;
      materialUrl: string | null;
      updatedAt: Date;
      room: { name: string };
    }>;
  }): KidsScheduleOccurrenceDto {
    return {
      id: row.id,
      annualScheduleId: row.annualScheduleId,
      serviceDate: dateToIso(row.serviceDate),
      startTime: row.startTime,
      title: row.title,
      teamId: row.teamId,
      teamName: row.team?.name ?? null,
      teamColorHex: row.team?.colorHex ?? null,
      status: row.status as KidsRotationOccurrenceStatus,
      isExtraService: row.isExtraService,
      isTeamOverride: row.isTeamOverride,
      notes: row.notes,
      lessons: row.lessons.map((lesson) => this.mapLesson(lesson)),
    };
  }

  private async loadScheduleDetail(
    churchId: string,
    scheduleId: string,
    canManage: boolean,
  ): Promise<KidsAnnualScheduleDetailDto> {
    const schedule = await this.prisma.kidsAnnualSchedule.findFirst({
      where: {
        id: scheduleId,
        churchId,
        ...(canManage ? {} : { status: PrismaKidsAnnualScheduleStatus.PUBLISHED }),
      },
      include: {
        _count: { select: { teams: true, occurrences: true } },
        teams: {
          orderBy: [{ rotationOrder: 'asc' }, { name: 'asc' }],
          include: {
            members: {
              orderBy: [
                { room: { displayOrder: 'asc' } },
                { displayOrder: 'asc' },
                { kidsTeamMember: { person: { fullName: 'asc' } } },
              ],
              include: {
                room: { select: { name: true } },
                kidsTeamMember: {
                  select: {
                    personId: true,
                    role: true,
                    isActive: true,
                    person: { select: { fullName: true, displayName: true } },
                  },
                },
              },
            },
          },
        },
        occurrences: {
          orderBy: [{ serviceDate: 'asc' }, { startTime: 'asc' }, { title: 'asc' }],
          include: {
            team: { select: { name: true, colorHex: true } },
            lessons: {
              orderBy: [{ room: { displayOrder: 'asc' } }, { room: { name: 'asc' } }],
              include: {
                room: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    if (!schedule) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Escala anual do Infantil não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }

    const [rooms, teamMembers] = await Promise.all([
      this.prisma.kidsRoom.findMany({
        where: { churchId },
        orderBy: [{ displayOrder: 'asc' }, { minAgeYears: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          minAgeYears: true,
          maxAgeYears: true,
          displayOrder: true,
          isActive: true,
        },
      }),
      this.prisma.kidsTeamMember.findMany({
        where: {
          churchId,
          isActive: true,
          role: { in: [PrismaKidsTeamRole.LEADER, PrismaKidsTeamRole.VOLUNTEER] },
        },
        orderBy: [{ person: { fullName: 'asc' } }],
        select: {
          id: true,
          personId: true,
          role: true,
          isActive: true,
          person: { select: { fullName: true, displayName: true } },
        },
      }),
    ]);

    const eligibleRooms: KidsSchedulingEligibleRoomDto[] = rooms;
    const eligibleMembers: KidsSchedulingEligibleMemberDto[] = teamMembers.map((member) => ({
      kidsTeamMemberId: member.id,
      personId: member.personId,
      fullName: member.person.fullName,
      displayName: member.person.displayName,
      role: member.role as KidsTeamRole,
      isActive: member.isActive,
    }));

    return {
      ...this.mapScheduleSummary(schedule),
      canManage,
      teams: schedule.teams.map((team) => ({
        id: team.id,
        annualScheduleId: team.annualScheduleId,
        name: team.name,
        colorHex: team.colorHex,
        rotationOrder: team.rotationOrder,
        isActive: team.isActive,
        members: team.members.map((member) => this.mapTeamMember(member)),
      })),
      occurrences: schedule.occurrences.map((occ) => this.mapOccurrence(occ)),
      eligibleRooms,
      eligibleMembers,
    };
  }

  private async ensureScheduleExistsForManage(churchId: string, scheduleId: string) {
    const schedule = await this.prisma.kidsAnnualSchedule.findFirst({
      where: { id: scheduleId, churchId },
    });
    if (!schedule) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Escala anual do Infantil não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
    return schedule;
  }

  private async loadTeamDto(churchId: string, teamId: string): Promise<KidsRotationTeamDto> {
    const team = await this.prisma.kidsRotationTeam.findFirst({
      where: { id: teamId, churchId },
      include: {
        members: {
          orderBy: [
            { room: { displayOrder: 'asc' } },
            { displayOrder: 'asc' },
            { kidsTeamMember: { person: { fullName: 'asc' } } },
          ],
          include: {
            room: { select: { name: true } },
            kidsTeamMember: {
              select: {
                personId: true,
                role: true,
                isActive: true,
                person: { select: { fullName: true, displayName: true } },
              },
            },
          },
        },
      },
    });
    if (!team) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Equipe não encontrada.', HttpStatus.NOT_FOUND);
    }
    return {
      id: team.id,
      annualScheduleId: team.annualScheduleId,
      name: team.name,
      colorHex: team.colorHex,
      rotationOrder: team.rotationOrder,
      isActive: team.isActive,
      members: team.members.map((m) => this.mapTeamMember(m)),
    };
  }

  async listYears(
    actor: AuthenticatedContext,
    query: ListKidsAnnualSchedulesQuery,
  ): Promise<KidsAnnualSchedulesListResponseDto> {
    const access = await this.requireOperateAccess(actor);
    const canManage = access.canManageKids;

    const rows = await this.prisma.kidsAnnualSchedule.findMany({
      where: {
        churchId: actor.churchId,
        ...(canManage ? {} : { status: PrismaKidsAnnualScheduleStatus.PUBLISHED }),
      },
      orderBy: [{ year: 'desc' }],
      include: {
        _count: { select: { teams: true, occurrences: true } },
      },
    });

    const data = rows.map((row) => this.mapScheduleSummary(row));
    let initialDetail: KidsAnnualScheduleDetailDto | null = null;

    if (query.includeLatestDetail && data.length > 0) {
      const currentYear = new Date().getUTCFullYear();
      const preferred = data.find((item) => item.year === currentYear) ?? data[0]!;
      initialDetail = await this.loadScheduleDetail(actor.churchId, preferred.id, canManage);
    }

    return {
      canManage,
      data,
      initialDetail,
    };
  }

  async getYearDetail(
    actor: AuthenticatedContext,
    id: string,
  ): Promise<KidsAnnualScheduleDetailDto> {
    const access = await this.requireOperateAccess(actor);
    return this.loadScheduleDetail(actor.churchId, id, access.canManageKids);
  }

  async createYear(
    actor: AuthenticatedContext,
    input: CreateKidsAnnualScheduleInput,
  ): Promise<KidsAnnualScheduleDetailDto> {
    await this.requireManageAccess(actor);

    const existing = await this.prisma.kidsAnnualSchedule.findFirst({
      where: { churchId: actor.churchId, year: input.year },
      select: { id: true },
    });
    if (existing) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Já existe uma escala anual cadastrada para ${input.year}.`,
        HttpStatus.CONFLICT,
      );
    }

    let sourceTeams: Array<{
      name: string;
      colorHex: string;
      rotationOrder: number;
      isActive: boolean;
      members: Array<{
        roomId: string;
        kidsTeamMemberId: string;
        displayOrder: number;
        notes: string | null;
      }>;
    }> = [];

    if (input.teamSetup === KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS && input.cloneFromYearId) {
      const source = await this.prisma.kidsAnnualSchedule.findFirst({
        where: { id: input.cloneFromYearId, churchId: actor.churchId },
        include: {
          teams: {
            orderBy: [{ rotationOrder: 'asc' }, { name: 'asc' }],
            include: {
              members: {
                where: {
                  kidsTeamMember: {
                    isActive: true,
                    role: { in: [PrismaKidsTeamRole.LEADER, PrismaKidsTeamRole.VOLUNTEER] },
                  },
                },
                select: {
                  roomId: true,
                  kidsTeamMemberId: true,
                  displayOrder: true,
                  notes: true,
                },
              },
            },
          },
        },
      });
      if (!source) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Ano de origem para clonagem não encontrado.',
          HttpStatus.NOT_FOUND,
        );
      }
      sourceTeams = source.teams;
    }

    try {
      const createdId = await this.prisma.$transaction(async (tx) => {
        const created = await tx.kidsAnnualSchedule.create({
          data: {
            churchId: actor.churchId,
            year: input.year,
            title: input.title ?? `Escala Infantil ${input.year}`,
            status: PrismaKidsAnnualScheduleStatus.DRAFT,
            notes: input.notes ?? null,
            createdByUserId: actor.userId,
          },
        });

        if (input.teamSetup === KidsAnnualScheduleTeamSetup.PRESET_DEFAULT) {
          for (const preset of DEFAULT_KIDS_ROTATION_TEAMS) {
            await tx.kidsRotationTeam.create({
              data: {
                churchId: actor.churchId,
                annualScheduleId: created.id,
                name: preset.name,
                colorHex: preset.colorHex,
                rotationOrder: preset.rotationOrder,
                isActive: true,
              },
            });
          }
        } else if (input.teamSetup === KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS) {
          for (const team of sourceTeams) {
            const createdTeam = await tx.kidsRotationTeam.create({
              data: {
                churchId: actor.churchId,
                annualScheduleId: created.id,
                name: team.name,
                colorHex: team.colorHex,
                rotationOrder: team.rotationOrder,
                isActive: team.isActive,
              },
            });
            if (team.members.length > 0) {
              await tx.kidsRotationTeamMember.createMany({
                data: team.members.map((member) => ({
                  churchId: actor.churchId,
                  annualScheduleId: created.id,
                  teamId: createdTeam.id,
                  roomId: member.roomId,
                  kidsTeamMemberId: member.kidsTeamMemberId,
                  displayOrder: member.displayOrder,
                  notes: member.notes,
                })),
              });
            }
          }
        }

        return created.id;
      });

      return this.loadScheduleDetail(actor.churchId, createdId, true);
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async updateYear(
    actor: AuthenticatedContext,
    id: string,
    input: UpdateKidsAnnualScheduleInput,
  ): Promise<KidsAnnualScheduleDetailDto> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, id);

    await this.prisma.kidsAnnualSchedule.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    return this.loadScheduleDetail(actor.churchId, id, true);
  }

  async publishYear(actor: AuthenticatedContext, id: string): Promise<KidsAnnualScheduleDetailDto> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, id);

    const activeTeamsCount = await this.prisma.kidsRotationTeam.count({
      where: { churchId: actor.churchId, annualScheduleId: id, isActive: true },
    });
    if (activeTeamsCount === 0) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Cadastre pelo menos uma equipe ativa antes de publicar a escala.',
        HttpStatus.CONFLICT,
      );
    }

    await this.prisma.kidsAnnualSchedule.update({
      where: { id },
      data: {
        status: PrismaKidsAnnualScheduleStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });

    return this.loadScheduleDetail(actor.churchId, id, true);
  }

  async unpublishYear(
    actor: AuthenticatedContext,
    id: string,
  ): Promise<KidsAnnualScheduleDetailDto> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, id);

    await this.prisma.kidsAnnualSchedule.update({
      where: { id },
      data: {
        status: PrismaKidsAnnualScheduleStatus.DRAFT,
      },
    });

    return this.loadScheduleDetail(actor.churchId, id, true);
  }

  async deleteYear(actor: AuthenticatedContext, id: string): Promise<void> {
    await this.requireManageAccess(actor);
    const schedule = await this.ensureScheduleExistsForManage(actor.churchId, id);

    if (schedule.status === PrismaKidsAnnualScheduleStatus.PUBLISHED) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Volte a escala para rascunho antes de excluir.',
        HttpStatus.CONFLICT,
      );
    }

    await this.prisma.kidsAnnualSchedule.delete({ where: { id } });
  }

  async createTeam(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: CreateKidsRotationTeamInput,
  ): Promise<KidsRotationTeamDto> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const nextOrder =
      input.rotationOrder ??
      (await this.prisma.kidsRotationTeam.count({
        where: { churchId: actor.churchId, annualScheduleId: scheduleId },
      }));

    try {
      const created = await this.prisma.kidsRotationTeam.create({
        data: {
          churchId: actor.churchId,
          annualScheduleId: scheduleId,
          name: input.name,
          colorHex: input.colorHex,
          rotationOrder: nextOrder,
          isActive: input.isActive ?? true,
        },
      });
      return this.loadTeamDto(actor.churchId, created.id);
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async updateTeam(
    actor: AuthenticatedContext,
    scheduleId: string,
    teamId: string,
    input: UpdateKidsRotationTeamInput,
  ): Promise<KidsRotationTeamDto> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const team = await this.prisma.kidsRotationTeam.findFirst({
      where: { id: teamId, churchId: actor.churchId, annualScheduleId: scheduleId },
    });
    if (!team) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Equipe não encontrada.', HttpStatus.NOT_FOUND);
    }

    try {
      await this.prisma.kidsRotationTeam.update({
        where: { id: teamId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
          ...(input.rotationOrder !== undefined ? { rotationOrder: input.rotationOrder } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      return this.loadTeamDto(actor.churchId, teamId);
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async deleteTeam(actor: AuthenticatedContext, scheduleId: string, teamId: string): Promise<void> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const team = await this.prisma.kidsRotationTeam.findFirst({
      where: { id: teamId, churchId: actor.churchId, annualScheduleId: scheduleId },
    });
    if (!team) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Equipe não encontrada.', HttpStatus.NOT_FOUND);
    }

    const scheduledCount = await this.prisma.kidsScheduleOccurrence.count({
      where: {
        churchId: actor.churchId,
        annualScheduleId: scheduleId,
        teamId,
        status: PrismaKidsRotationOccurrenceStatus.SCHEDULED,
      },
    });
    if (scheduledCount > 0) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Não é possível excluir uma equipe com datas agendadas. Troque ou remova as datas antes.',
        HttpStatus.CONFLICT,
      );
    }

    await this.prisma.kidsRotationTeam.delete({ where: { id: teamId } });
  }

  async replaceTeamMembers(
    actor: AuthenticatedContext,
    scheduleId: string,
    teamId: string,
    input: ReplaceKidsRotationTeamMembersInput,
  ): Promise<KidsRotationTeamDto> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const team = await this.prisma.kidsRotationTeam.findFirst({
      where: { id: teamId, churchId: actor.churchId, annualScheduleId: scheduleId },
    });
    if (!team) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Equipe não encontrada.', HttpStatus.NOT_FOUND);
    }

    const uniqueRoomIds = [...new Set(input.members.map((m) => m.roomId))];
    const uniqueMemberIds = [...new Set(input.members.map((m) => m.kidsTeamMemberId))];

    if (uniqueRoomIds.length > 0) {
      const rooms = await this.prisma.kidsRoom.findMany({
        where: { churchId: actor.churchId, id: { in: uniqueRoomIds } },
        select: { id: true },
      });
      if (rooms.length !== uniqueRoomIds.length) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'Uma ou mais salas selecionadas não pertencem a esta igreja.',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    if (uniqueMemberIds.length > 0) {
      const eligible = await this.prisma.kidsTeamMember.findMany({
        where: {
          churchId: actor.churchId,
          id: { in: uniqueMemberIds },
          isActive: true,
          role: { in: [PrismaKidsTeamRole.LEADER, PrismaKidsTeamRole.VOLUNTEER] },
        },
        select: { id: true },
      });
      if (eligible.length !== uniqueMemberIds.length) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'Apenas voluntários e líderes ativos do Infantil (não Mídia) podem integrar as equipes.',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    // Deduplicate (roomId, kidsTeamMemberId) pairs defensively
    const deduped = new Map<string, (typeof input.members)[number]>();
    for (const member of input.members) {
      deduped.set(`${member.roomId}|${member.kidsTeamMemberId}`, member);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.kidsRotationTeamMember.deleteMany({
        where: { churchId: actor.churchId, teamId },
      });
      if (deduped.size > 0) {
        await tx.kidsRotationTeamMember.createMany({
          data: [...deduped.values()].map((item, idx) => ({
            churchId: actor.churchId,
            annualScheduleId: scheduleId,
            teamId,
            roomId: item.roomId,
            kidsTeamMemberId: item.kidsTeamMemberId,
            displayOrder: item.displayOrder ?? idx,
            notes: item.notes ?? null,
          })),
        });
      }
    });

    return this.loadTeamDto(actor.churchId, teamId);
  }

  async generateOccurrences(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: GenerateKidsOccurrencesInput,
  ): Promise<KidsAnnualScheduleDetailDto> {
    await this.requireManageAccess(actor);
    const schedule = await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const startYear = Number(input.startDate.slice(0, 4));
    const endYear = Number(input.endDate.slice(0, 4));
    if (startYear !== schedule.year || endYear !== schedule.year) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        `As datas geradas devem pertencer ao ano ${schedule.year}.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const teams = await this.prisma.kidsRotationTeam.findMany({
      where: { churchId: actor.churchId, annualScheduleId: scheduleId },
      orderBy: [{ rotationOrder: 'asc' }, { name: 'asc' }],
    });

    const activeTeams = sortActiveRotationTeams(teams);
    if (activeTeams.length === 0) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Cadastre pelo menos uma equipe ativa antes de gerar o rodízio.',
        HttpStatus.CONFLICT,
      );
    }
    if (!activeTeams.some((team) => team.id === input.startingTeamId)) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'A equipe inicial deve estar ativa neste ciclo anual.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const startUtc = isoToUtcDate(input.startDate);
    const endUtc = isoToUtcDate(input.endDate);

    await this.prisma.$transaction(async (tx) => {
      if (input.mode === KidsGenerateOccurrencesMode.REPLACE_RANGE) {
        const existingInRange = await tx.kidsScheduleOccurrence.findMany({
          where: {
            churchId: actor.churchId,
            annualScheduleId: scheduleId,
            serviceDate: { gte: startUtc, lte: endUtc },
            isExtraService: false,
          },
          include: { lessons: true },
        });

        // Snapshot lessons keyed by serviceDate|startTime so we can restore them after replacing
        const preservedLessonsByKey = new Map<
          string,
          Array<{
            roomId: string;
            lessonTitle: string | null;
            materialStatus: PrismaKidsLessonMaterialStatus;
            materialDeliveredAt: Date | null;
            materialNotes: string | null;
            materialUrl: string | null;
            updatedByUserId: string | null;
          }>
        >();

        for (const occ of existingInRange) {
          if (occ.lessons.length === 0) continue;
          const key = makeKidsOccurrenceKey(dateToIso(occ.serviceDate), occ.startTime);
          preservedLessonsByKey.set(
            key,
            occ.lessons.map((lesson) => ({
              roomId: lesson.roomId,
              lessonTitle: lesson.lessonTitle,
              materialStatus: lesson.materialStatus,
              materialDeliveredAt: lesson.materialDeliveredAt,
              materialNotes: lesson.materialNotes,
              materialUrl: lesson.materialUrl,
              updatedByUserId: lesson.updatedByUserId,
            })),
          );
        }

        const extraInRange = await tx.kidsScheduleOccurrence.findMany({
          where: {
            churchId: actor.churchId,
            annualScheduleId: scheduleId,
            serviceDate: { gte: startUtc, lte: endUtc },
            isExtraService: true,
          },
          select: { serviceDate: true, startTime: true },
        });
        const extraKeys = new Set(
          extraInRange.map((occ) =>
            makeKidsOccurrenceKey(dateToIso(occ.serviceDate), occ.startTime),
          ),
        );

        await tx.kidsScheduleOccurrence.deleteMany({
          where: {
            churchId: actor.churchId,
            annualScheduleId: scheduleId,
            serviceDate: { gte: startUtc, lte: endUtc },
            isExtraService: false,
          },
        });

        const planned = generateKidsRotationPlan({
          startDate: input.startDate,
          endDate: input.endDate,
          slots: input.slots,
          teams: activeTeams,
          startingTeamId: input.startingTeamId,
          existingKeys: extraKeys,
        });

        for (const item of planned) {
          const createdOcc = await tx.kidsScheduleOccurrence.create({
            data: {
              churchId: actor.churchId,
              annualScheduleId: scheduleId,
              serviceDate: isoToUtcDate(item.serviceDate),
              startTime: item.startTime,
              title: item.title,
              teamId: item.teamId,
              status: PrismaKidsRotationOccurrenceStatus.SCHEDULED,
              isExtraService: false,
              isTeamOverride: false,
            },
          });

          const key = makeKidsOccurrenceKey(item.serviceDate, item.startTime);
          const preserved = preservedLessonsByKey.get(key);
          if (preserved && preserved.length > 0) {
            await tx.kidsScheduleRoomLesson.createMany({
              data: preserved.map((lesson) => ({
                churchId: actor.churchId,
                occurrenceId: createdOcc.id,
                roomId: lesson.roomId,
                lessonTitle: lesson.lessonTitle,
                materialStatus: lesson.materialStatus,
                materialDeliveredAt: lesson.materialDeliveredAt,
                materialNotes: lesson.materialNotes,
                materialUrl: lesson.materialUrl,
                updatedByUserId: lesson.updatedByUserId,
              })),
            });
          }
        }
      } else {
        const existing = await tx.kidsScheduleOccurrence.findMany({
          where: {
            churchId: actor.churchId,
            annualScheduleId: scheduleId,
            serviceDate: { gte: startUtc, lte: endUtc },
          },
          select: { serviceDate: true, startTime: true },
        });
        const existingKeys = new Set(
          existing.map((occ) => makeKidsOccurrenceKey(dateToIso(occ.serviceDate), occ.startTime)),
        );

        const planned = generateKidsRotationPlan({
          startDate: input.startDate,
          endDate: input.endDate,
          slots: input.slots,
          teams: activeTeams,
          startingTeamId: input.startingTeamId,
          existingKeys,
        });

        if (planned.length > 0) {
          await tx.kidsScheduleOccurrence.createMany({
            data: planned.map((item) => ({
              churchId: actor.churchId,
              annualScheduleId: scheduleId,
              serviceDate: isoToUtcDate(item.serviceDate),
              startTime: item.startTime,
              title: item.title,
              teamId: item.teamId,
              status: PrismaKidsRotationOccurrenceStatus.SCHEDULED,
              isExtraService: false,
              isTeamOverride: false,
            })),
          });
        }
      }
    });

    return this.loadScheduleDetail(actor.churchId, scheduleId, true);
  }

  async createOccurrence(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: CreateKidsScheduleOccurrenceInput,
  ): Promise<KidsScheduleOccurrenceDto> {
    await this.requireManageAccess(actor);
    const schedule = await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    if (Number(input.serviceDate.slice(0, 4)) !== schedule.year) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        `A data deve pertencer ao ano ${schedule.year}.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    if (input.status === KidsRotationOccurrenceStatus.SCHEDULED && input.teamId) {
      const team = await this.prisma.kidsRotationTeam.findFirst({
        where: { id: input.teamId, churchId: actor.churchId, annualScheduleId: scheduleId },
        select: { id: true },
      });
      if (!team) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'Equipe selecionada não pertence a este ciclo anual.',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    try {
      const created = await this.prisma.kidsScheduleOccurrence.create({
        data: {
          churchId: actor.churchId,
          annualScheduleId: scheduleId,
          serviceDate: isoToUtcDate(input.serviceDate),
          startTime: input.startTime ?? null,
          title: input.title,
          status: input.status as PrismaKidsRotationOccurrenceStatus,
          teamId:
            input.status === KidsRotationOccurrenceStatus.NO_KIDS ? null : (input.teamId ?? null),
          isExtraService: input.isExtraService,
          isTeamOverride: input.isExtraService,
          notes: input.notes ?? null,
        },
        include: {
          team: { select: { name: true, colorHex: true } },
          lessons: { include: { room: { select: { name: true } } } },
        },
      });
      return this.mapOccurrence(created);
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async updateOccurrence(
    actor: AuthenticatedContext,
    scheduleId: string,
    occurrenceId: string,
    input: UpdateKidsScheduleOccurrenceInput,
  ): Promise<KidsAnnualScheduleDetailDto> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const existing = await this.prisma.kidsScheduleOccurrence.findFirst({
      where: { id: occurrenceId, churchId: actor.churchId, annualScheduleId: scheduleId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Data da escala não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }

    const nextStatus = (input.status ?? existing.status) as KidsRotationOccurrenceStatus;
    let nextTeamId: string | null = input.teamId !== undefined ? input.teamId : existing.teamId;

    if (nextStatus === KidsRotationOccurrenceStatus.NO_KIDS) {
      nextTeamId = null;
    } else if (!nextTeamId) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'Selecione uma equipe para datas agendadas.',
        HttpStatus.BAD_REQUEST,
      );
    } else {
      const team = await this.prisma.kidsRotationTeam.findFirst({
        where: { id: nextTeamId, churchId: actor.churchId, annualScheduleId: scheduleId },
        select: { id: true },
      });
      if (!team) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'Equipe selecionada não pertence a este ciclo anual.',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    const isTeamChanged = nextTeamId !== existing.teamId;
    const nextIsTeamOverride =
      nextStatus === KidsRotationOccurrenceStatus.NO_KIDS
        ? false
        : (input.isTeamOverride ?? (isTeamChanged ? true : existing.isTeamOverride));

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.kidsScheduleOccurrence.update({
          where: { id: occurrenceId },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
            status: nextStatus as PrismaKidsRotationOccurrenceStatus,
            teamId: nextTeamId,
            isTeamOverride: nextIsTeamOverride,
          },
        });

        if (
          nextStatus === KidsRotationOccurrenceStatus.NO_KIDS &&
          existing.status === PrismaKidsRotationOccurrenceStatus.SCHEDULED &&
          input.shiftSubsequentTeams
        ) {
          const [teams, occurrences] = await Promise.all([
            tx.kidsRotationTeam.findMany({
              where: { churchId: actor.churchId, annualScheduleId: scheduleId },
              orderBy: [{ rotationOrder: 'asc' }, { name: 'asc' }],
            }),
            tx.kidsScheduleOccurrence.findMany({
              where: { churchId: actor.churchId, annualScheduleId: scheduleId },
              orderBy: [{ serviceDate: 'asc' }, { startTime: 'asc' }],
            }),
          ]);

          const updates = computeShiftedKidsOccurrenceTeams({
            pivotOccurrenceId: occurrenceId,
            teams,
            occurrences: occurrences.map((occ) => ({
              id: occ.id,
              serviceDate: dateToIso(occ.serviceDate),
              startTime: occ.startTime,
              status: occ.status as KidsRotationOccurrenceStatus,
              teamId: occ.teamId,
              isExtraService: occ.isExtraService,
              isTeamOverride: occ.isTeamOverride,
            })),
          });

          for (const upd of updates) {
            await tx.kidsScheduleOccurrence.update({
              where: { id: upd.occurrenceId },
              data: { teamId: upd.teamId },
            });
          }
        }
      });

      return this.loadScheduleDetail(actor.churchId, scheduleId, true);
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async deleteOccurrence(
    actor: AuthenticatedContext,
    scheduleId: string,
    occurrenceId: string,
  ): Promise<void> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const existing = await this.prisma.kidsScheduleOccurrence.findFirst({
      where: { id: occurrenceId, churchId: actor.churchId, annualScheduleId: scheduleId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Data da escala não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.kidsScheduleOccurrence.delete({ where: { id: occurrenceId } });
  }

  async upsertRoomLesson(
    actor: AuthenticatedContext,
    scheduleId: string,
    occurrenceId: string,
    roomId: string,
    input: UpsertKidsRoomLessonInput,
  ): Promise<KidsScheduleRoomLessonDto> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const [occurrence, room] = await Promise.all([
      this.prisma.kidsScheduleOccurrence.findFirst({
        where: { id: occurrenceId, churchId: actor.churchId, annualScheduleId: scheduleId },
        select: { id: true },
      }),
      this.prisma.kidsRoom.findFirst({
        where: { id: roomId, churchId: actor.churchId },
        select: { id: true, name: true },
      }),
    ]);

    if (!occurrence) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Data da escala não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (!room) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Sala não encontrada.', HttpStatus.NOT_FOUND);
    }

    const existing = await this.prisma.kidsScheduleRoomLesson.findFirst({
      where: { churchId: actor.churchId, occurrenceId, roomId },
    });

    const deliveredAt =
      input.materialStatus === KidsLessonMaterialStatus.DELIVERED
        ? (existing?.materialDeliveredAt ?? new Date())
        : null;

    const saved = await this.prisma.kidsScheduleRoomLesson.upsert({
      where: {
        occurrenceId_roomId: { occurrenceId, roomId },
      },
      create: {
        churchId: actor.churchId,
        occurrenceId,
        roomId,
        lessonTitle: input.lessonTitle ?? null,
        materialStatus: input.materialStatus as PrismaKidsLessonMaterialStatus,
        materialDeliveredAt: deliveredAt,
        materialNotes: input.materialNotes ?? null,
        materialUrl: input.materialUrl ?? null,
        updatedByUserId: actor.userId,
      },
      update: {
        lessonTitle: input.lessonTitle ?? null,
        materialStatus: input.materialStatus as PrismaKidsLessonMaterialStatus,
        materialDeliveredAt: deliveredAt,
        materialNotes: input.materialNotes ?? null,
        materialUrl: input.materialUrl ?? null,
        updatedByUserId: actor.userId,
      },
      include: { room: { select: { name: true } } },
    });

    return this.mapLesson(saved);
  }

  async batchUpsertRoomLessons(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: BatchUpsertKidsRoomLessonsInput,
  ): Promise<KidsScheduleRoomLessonDto[]> {
    await this.requireManageAccess(actor);
    await this.ensureScheduleExistsForManage(actor.churchId, scheduleId);

    const occurrenceIds = [...new Set(input.items.map((item) => item.occurrenceId))];
    const roomIds = [...new Set(input.items.map((item) => item.roomId))];

    const [occurrences, rooms] = await Promise.all([
      this.prisma.kidsScheduleOccurrence.findMany({
        where: {
          churchId: actor.churchId,
          annualScheduleId: scheduleId,
          id: { in: occurrenceIds },
        },
        select: { id: true },
      }),
      this.prisma.kidsRoom.findMany({
        where: { churchId: actor.churchId, id: { in: roomIds } },
        select: { id: true },
      }),
    ]);

    if (occurrences.length !== occurrenceIds.length) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'Uma ou mais datas não pertencem a este ciclo anual.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (rooms.length !== roomIds.length) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'Uma ou mais salas não pertencem a esta igreja.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const now = new Date();
    const results = await this.prisma.$transaction(async (tx) => {
      const savedList: KidsScheduleRoomLessonDto[] = [];
      for (const item of input.items) {
        const existing = await tx.kidsScheduleRoomLesson.findFirst({
          where: { churchId: actor.churchId, occurrenceId: item.occurrenceId, roomId: item.roomId },
        });
        const deliveredAt =
          item.materialStatus === KidsLessonMaterialStatus.DELIVERED
            ? (existing?.materialDeliveredAt ?? now)
            : null;
        const saved = await tx.kidsScheduleRoomLesson.upsert({
          where: {
            occurrenceId_roomId: { occurrenceId: item.occurrenceId, roomId: item.roomId },
          },
          create: {
            churchId: actor.churchId,
            occurrenceId: item.occurrenceId,
            roomId: item.roomId,
            lessonTitle: item.lessonTitle ?? null,
            materialStatus: item.materialStatus as PrismaKidsLessonMaterialStatus,
            materialDeliveredAt: deliveredAt,
            materialNotes: item.materialNotes ?? null,
            materialUrl: item.materialUrl ?? null,
            updatedByUserId: actor.userId,
          },
          update: {
            lessonTitle: item.lessonTitle ?? null,
            materialStatus: item.materialStatus as PrismaKidsLessonMaterialStatus,
            materialDeliveredAt: deliveredAt,
            materialNotes: item.materialNotes ?? null,
            materialUrl: item.materialUrl ?? null,
            updatedByUserId: actor.userId,
          },
          include: { room: { select: { name: true } } },
        });
        savedList.push(this.mapLesson(saved));
      }
      return savedList;
    });

    return results;
  }

  async getMyUpcoming(actor: AuthenticatedContext): Promise<KidsUpcomingResponseDto> {
    await this.requireOperateAccess(actor);

    const church = await this.prisma.church.findUnique({
      where: { id: actor.churchId },
      select: { timezone: true },
    });
    const todayIso = getZonedDateParts(new Date(), church?.timezone ?? 'America/Sao_Paulo').dateIso;

    const myTeamMember = await this.prisma.kidsTeamMember.findFirst({
      where: {
        churchId: actor.churchId,
        isActive: true,
        person: { userId: actor.userId },
      },
      select: { id: true },
    });

    if (!myTeamMember) {
      return { todayIso, assignments: [] };
    }

    const myMemberships = await this.prisma.kidsRotationTeamMember.findMany({
      where: {
        churchId: actor.churchId,
        kidsTeamMemberId: myTeamMember.id,
        annualSchedule: { status: PrismaKidsAnnualScheduleStatus.PUBLISHED },
      },
      select: {
        annualScheduleId: true,
        teamId: true,
        roomId: true,
      },
    });

    if (myMemberships.length === 0) {
      return { todayIso, assignments: [] };
    }

    const teamIds = [...new Set(myMemberships.map((m) => m.teamId))];
    const scheduleIds = [...new Set(myMemberships.map((m) => m.annualScheduleId))];

    const occurrences = await this.prisma.kidsScheduleOccurrence.findMany({
      where: {
        churchId: actor.churchId,
        annualScheduleId: { in: scheduleIds },
        teamId: { in: teamIds },
        status: PrismaKidsRotationOccurrenceStatus.SCHEDULED,
        serviceDate: { gte: isoToUtcDate(todayIso) },
      },
      orderBy: [{ serviceDate: 'asc' }, { startTime: 'asc' }],
      take: 6,
      include: {
        annualSchedule: { select: { year: true } },
        team: { select: { id: true, name: true, colorHex: true } },
        lessons: {
          include: { room: { select: { name: true } } },
        },
      },
    });

    if (occurrences.length === 0) {
      return { todayIso, assignments: [] };
    }

    const allTeamMembers = await this.prisma.kidsRotationTeamMember.findMany({
      where: {
        churchId: actor.churchId,
        annualScheduleId: { in: scheduleIds },
      },
      include: {
        team: { select: { id: true, name: true, colorHex: true } },
        room: { select: { id: true, name: true, displayOrder: true } },
        kidsTeamMember: {
          select: {
            id: true,
            personId: true,
            isActive: true,
            person: { select: { fullName: true, displayName: true } },
          },
        },
      },
    });

    const assignments: KidsUpcomingAssignmentDto[] = [];

    for (const occ of occurrences) {
      if (!occ.team) continue;
      const myRoomsForTeam = [
        ...new Set(
          myMemberships
            .filter((m) => m.annualScheduleId === occ.annualScheduleId && m.teamId === occ.teamId)
            .map((m) => m.roomId),
        ),
      ];

      const rooms = myRoomsForTeam.map((roomId) => {
        const roomRow = allTeamMembers.find((tm) => tm.roomId === roomId);
        const lesson = occ.lessons.find((l) => l.roomId === roomId) ?? null;

        const sameTeamMembers = allTeamMembers
          .filter(
            (tm) =>
              tm.annualScheduleId === occ.annualScheduleId &&
              tm.teamId === occ.teamId &&
              tm.roomId === roomId &&
              tm.kidsTeamMember.isActive,
          )
          .map((tm) => personDisplayLabel(tm.kidsTeamMember.person));

        const otherTeamsPeers = allTeamMembers
          .filter(
            (tm) =>
              tm.annualScheduleId === occ.annualScheduleId &&
              tm.teamId !== occ.teamId &&
              tm.roomId === roomId &&
              tm.kidsTeamMember.isActive,
          )
          .map((tm) => ({
            kidsTeamMemberId: tm.kidsTeamMember.id,
            personId: tm.kidsTeamMember.personId,
            name: personDisplayLabel(tm.kidsTeamMember.person),
            teamName: tm.team.name,
            teamColorHex: tm.team.colorHex,
          }));

        return {
          roomId,
          roomName: lesson?.room.name ?? roomRow?.room.name ?? 'Sala',
          lessonTitle: lesson?.lessonTitle ?? null,
          materialStatus: (lesson?.materialStatus ??
            KidsLessonMaterialStatus.PENDING) as KidsLessonMaterialStatus,
          materialNotes: lesson?.materialNotes ?? null,
          materialUrl: lesson?.materialUrl ?? null,
          sameTeamMembers,
          otherTeamsPeers,
        };
      });

      assignments.push({
        annualScheduleId: occ.annualScheduleId,
        year: occ.annualSchedule.year,
        occurrenceId: occ.id,
        serviceDate: dateToIso(occ.serviceDate),
        startTime: occ.startTime,
        title: occ.title,
        teamId: occ.team.id,
        teamName: occ.team.name,
        teamColorHex: occ.team.colorHex,
        rooms,
      });
    }

    return { todayIso, assignments };
  }

  async getByDate(
    actor: AuthenticatedContext,
    query: KidsScheduleByDateQuery,
  ): Promise<KidsScheduleByDateResponseDto> {
    const access = await this.requireOperateAccess(actor);
    const allowDraft = access.canManageKids && query.includeDraft;

    const rows = await this.prisma.kidsScheduleOccurrence.findMany({
      where: {
        churchId: actor.churchId,
        serviceDate: isoToUtcDate(query.date),
        ...(allowDraft
          ? {}
          : { annualSchedule: { status: PrismaKidsAnnualScheduleStatus.PUBLISHED } }),
      },
      orderBy: [{ startTime: 'asc' }, { title: 'asc' }],
      include: {
        annualSchedule: { select: { id: true, year: true, status: true } },
        team: {
          select: {
            id: true,
            name: true,
            colorHex: true,
            members: {
              where: { kidsTeamMember: { isActive: true } },
              orderBy: [{ room: { displayOrder: 'asc' } }, { displayOrder: 'asc' }],
              include: {
                room: { select: { id: true, name: true, displayOrder: true } },
                kidsTeamMember: {
                  select: { person: { select: { fullName: true, displayName: true } } },
                },
              },
            },
          },
        },
        lessons: {
          orderBy: [{ room: { displayOrder: 'asc' } }, { room: { name: 'asc' } }],
          include: { room: { select: { id: true, name: true, displayOrder: true } } },
        },
      },
    });

    const occurrences: KidsScheduleByDateOccurrenceDto[] = rows.map((occ) => {
      const roomMap = new Map<
        string,
        {
          roomId: string;
          roomName: string;
          displayOrder: number;
          volunteers: string[];
          lessonTitle: string | null;
          materialStatus: KidsLessonMaterialStatus;
          materialNotes: string | null;
          materialUrl: string | null;
        }
      >();

      for (const member of occ.team?.members ?? []) {
        const entry = roomMap.get(member.roomId) ?? {
          roomId: member.roomId,
          roomName: member.room.name,
          displayOrder: member.room.displayOrder,
          volunteers: [],
          lessonTitle: null,
          materialStatus: KidsLessonMaterialStatus.PENDING,
          materialNotes: null,
          materialUrl: null,
        };
        entry.volunteers.push(personDisplayLabel(member.kidsTeamMember.person));
        roomMap.set(member.roomId, entry);
      }

      for (const lesson of occ.lessons) {
        const entry = roomMap.get(lesson.roomId) ?? {
          roomId: lesson.roomId,
          roomName: lesson.room.name,
          displayOrder: lesson.room.displayOrder,
          volunteers: [],
          lessonTitle: null,
          materialStatus: KidsLessonMaterialStatus.PENDING,
          materialNotes: null,
          materialUrl: null,
        };
        entry.lessonTitle = lesson.lessonTitle;
        entry.materialStatus = lesson.materialStatus as KidsLessonMaterialStatus;
        entry.materialNotes = lesson.materialNotes;
        entry.materialUrl = lesson.materialUrl;
        roomMap.set(lesson.roomId, entry);
      }

      const rooms = [...roomMap.values()]
        .sort(
          (a, b) =>
            a.displayOrder - b.displayOrder || a.roomName.localeCompare(b.roomName, 'pt-BR'),
        )
        .map(({ displayOrder: _ignored, ...rest }) => rest);

      return {
        occurrenceId: occ.id,
        annualScheduleId: occ.annualSchedule.id,
        year: occ.annualSchedule.year,
        scheduleStatus: occ.annualSchedule.status as KidsAnnualScheduleStatus,
        serviceDate: dateToIso(occ.serviceDate),
        startTime: occ.startTime,
        title: occ.title,
        status: occ.status as KidsRotationOccurrenceStatus,
        teamId: occ.team?.id ?? null,
        teamName: occ.team?.name ?? null,
        teamColorHex: occ.team?.colorHex ?? null,
        rooms,
      };
    });

    return {
      date: query.date,
      occurrences,
    };
  }
}
