import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ErrorCode,
  PersonGender,
  ScheduleSlotSource,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipPairMode,
  WorshipScheduleStatus,
  WorshipSlotGender,
  type ApplyDefaultSlotsInput,
  type BatchCreateWorshipConstraintsInput,
  type BatchCreateWorshipServicesInput,
  type CreateServiceAssignmentInput,
  type CreateWorshipConstraintInput,
  type CreateWorshipScheduleInput,
  type CreateWorshipServiceInput,
  type DeleteWorshipConstraintResponseDto,
  type DeleteWorshipScheduleResponseDto,
  type DeleteWorshipServiceResponseDto,
  type GenerateWorshipScheduleResponseDto,
  type ListWorshipConstraintsQuery,
  type ListWorshipSchedulesQuery,
  type ReplaceDefaultSlotsInput,
  type ReplaceScheduleAssignmentsInput,
  type UpdateServiceAssignmentInput,
  type UpdateWorshipConstraintInput,
  type UpdateWorshipScheduleInput,
  type UpdateWorshipServiceInput,
  type WorshipConstraintDto,
  type WorshipConstraintsResponseDto,
  type WorshipDefaultSlotDto,
  type WorshipDefaultSlotsResponseDto,
  type WorshipScheduleDetailDto,
  type WorshipScheduleDiagnosticsDto,
  type WorshipScheduleServiceDto,
  type WorshipScheduleSummaryDto,
  type WorshipSchedulesListResponseDto,
  type WorshipServiceAssignmentDto,
  type WorshipServiceMutationResponseDto,
  type WorshipSlotDto,
  type WorshipSlotInput,
} from '@comuniva/shared';
import {
  PersonGender as PrismaPersonGender,
  Prisma,
  WorshipConstraintSeverity as PrismaWorshipConstraintSeverity,
  WorshipConstraintType as PrismaWorshipConstraintType,
  WorshipFunctionCategory as PrismaWorshipFunctionCategory,
  WorshipPairMode as PrismaWorshipPairMode,
  WorshipScheduleStatus as PrismaWorshipScheduleStatus,
  WorshipSlotGender as PrismaWorshipSlotGender,
  type WorshipDefaultSlot,
  type WorshipFunction,
  type WorshipSchedule,
  type WorshipScheduleConstraint,
  type WorshipScheduleService,
  type WorshipServiceAssignment,
  type WorshipServiceSlot,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipTeamService, type WorshipActorAccess } from '../worship-team/worship-team.service';
import { expandWeeklyRecurrencesForMonth } from './worship-scheduling.recurrence';
import {
  evaluateScheduleDiagnostics,
  solveWorshipSchedule,
  type SolveWorshipScheduleInput,
} from './worship-scheduling.solver';

export interface RepertoireServiceContext {
  serviceId: string;
  scheduleId: string;
  churchId: string;
  year: number;
  month: number;
  scheduleStatus: WorshipScheduleStatus;
  title: string;
  serviceDate: string;
  startTime: string;
  notes: string | null;
  ministers: Array<{
    teamMemberId: string;
    personId: string;
    memberName: string;
  }>;
}

type SlotWithFunction = WorshipServiceSlot & {
  function: WorshipFunction;
};

type DefaultSlotWithFunction = WorshipDefaultSlot & {
  function: WorshipFunction;
};

type AssignmentWithDetails = WorshipServiceAssignment & {
  function: WorshipFunction;
  teamMember: {
    id: string;
    personId: string;
    person: {
      id: string;
      fullName: string;
      displayName: string | null;
      gender: PrismaPersonGender | null;
    };
  };
};

type FullServiceRecord = WorshipScheduleService & {
  slots: SlotWithFunction[];
  assignments: AssignmentWithDetails[];
};

type FullConstraintRecord = WorshipScheduleConstraint & {
  teamMember: {
    id: string;
    person: {
      fullName: string;
      displayName: string | null;
    };
  };
  targetTeamMember: {
    id: string;
    person: {
      fullName: string;
      displayName: string | null;
    };
  } | null;
  service: {
    id: string;
    title: string;
    serviceDate: Date;
    startTime: string;
  } | null;
};

type FullScheduleRecord = WorshipSchedule & {
  services: FullServiceRecord[];
  constraints: FullConstraintRecord[];
};

const SERVICE_INCLUDE = {
  slots: {
    include: {
      function: true,
    },
    orderBy: [
      { function: { displayOrder: 'asc' as const } },
      { function: { name: 'asc' as const } },
      { vocalGender: 'asc' as const },
    ],
  },
  assignments: {
    include: {
      function: true,
      teamMember: {
        select: {
          id: true,
          personId: true,
          person: {
            select: {
              id: true,
              fullName: true,
              displayName: true,
              gender: true,
            },
          },
        },
      },
    },
    orderBy: [
      { function: { displayOrder: 'asc' as const } },
      { function: { name: 'asc' as const } },
      { teamMember: { person: { fullName: 'asc' as const } } },
    ],
  },
};

const CONSTRAINT_INCLUDE = {
  teamMember: {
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
  targetTeamMember: {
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
  service: {
    select: {
      id: true,
      title: true,
      serviceDate: true,
      startTime: true,
    },
  },
};

const SCHEDULE_DETAIL_INCLUDE = {
  services: {
    include: SERVICE_INCLUDE,
    orderBy: [
      { serviceDate: 'asc' as const },
      { startTime: 'asc' as const },
      { id: 'asc' as const },
    ],
  },
  constraints: {
    include: CONSTRAINT_INCLUDE,
    orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }],
  },
};

@Injectable()
export class WorshipSchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly worshipTeamService: WorshipTeamService,
  ) {}

  private async requireCanManage(actor: AuthenticatedContext): Promise<WorshipActorAccess> {
    const access = await this.worshipTeamService.resolveActorAccess(actor, {
      includeTeamMember: false,
    });
    if (!access.canManageWorshipTeam) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas líderes do louvor ou administradores podem gerenciar escalas.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private async requireCanViewTeam(
    actor: AuthenticatedContext,
    options: { includeTeamMember?: boolean } = {},
  ): Promise<WorshipActorAccess> {
    const access = await this.worshipTeamService.resolveActorAccess(actor, {
      includeTeamMember: options.includeTeamMember ?? false,
    });
    if (!access.canViewWorshipTeam) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Acesso restrito a membros ativos do ministério de louvor.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  async getDefaultSlots(actor: AuthenticatedContext): Promise<WorshipDefaultSlotsResponseDto> {
    await this.requireCanManage(actor);

    const rows = await this.prisma.worshipDefaultSlot.findMany({
      where: {
        churchId: actor.churchId,
        function: { isActive: true },
      },
      include: { function: true },
      orderBy: [
        { function: { displayOrder: 'asc' } },
        { function: { name: 'asc' } },
        { vocalGender: 'asc' },
      ],
    });

    return {
      data: rows.map((row) => this.toDefaultSlotDto(row)),
    };
  }

  async replaceDefaultSlots(
    actor: AuthenticatedContext,
    input: ReplaceDefaultSlotsInput,
  ): Promise<WorshipDefaultSlotsResponseDto> {
    await this.requireCanManage(actor);
    const validatedSlots = await this.validateSlotInputs(actor.churchId, input.slots);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.worshipDefaultSlot.deleteMany({
        where: { churchId: actor.churchId },
      });

      if (validatedSlots.length > 0) {
        await tx.worshipDefaultSlot.createMany({
          data: validatedSlots.map((slot) => ({
            churchId: actor.churchId,
            functionId: slot.functionId,
            vocalGender: slot.vocalGender as PrismaWorshipSlotGender,
            requiredCount: slot.requiredCount,
          })),
        });
      }

      return tx.worshipDefaultSlot.findMany({
        where: {
          churchId: actor.churchId,
          function: { isActive: true },
        },
        include: { function: true },
        orderBy: [
          { function: { displayOrder: 'asc' } },
          { function: { name: 'asc' } },
          { vocalGender: 'asc' },
        ],
      });
    });

    return {
      data: updated.map((row) => this.toDefaultSlotDto(row)),
    };
  }

  async listSchedules(
    actor: AuthenticatedContext,
    query: ListWorshipSchedulesQuery,
  ): Promise<WorshipSchedulesListResponseDto> {
    const access = await this.requireCanViewTeam(actor);

    const schedules = await this.prisma.worshipSchedule.findMany({
      where: {
        churchId: actor.churchId,
        ...(query.year !== undefined ? { year: query.year } : {}),
      },
      include: {
        services: {
          include: {
            slots: {
              select: { requiredCount: true },
            },
            _count: {
              select: { assignments: true },
            },
          },
        },
        constraints: {
          select: { id: true, teamMemberId: true },
        },
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });

    const data = schedules.map((item) => {
      const showAssignments =
        access.canManageWorshipTeam || item.status === PrismaWorshipScheduleStatus.PUBLISHED;
      const requiredSlotCount = item.services.reduce(
        (sum, svc) => sum + svc.slots.reduce((slotSum, sl) => slotSum + sl.requiredCount, 0),
        0,
      );
      const assignedCount = showAssignments
        ? item.services.reduce((sum, svc) => sum + svc._count.assignments, 0)
        : 0;
      const constraintCount = access.canManageWorshipTeam
        ? item.constraints.length
        : item.constraints.filter((c) => c.teamMemberId === access.teamMemberId).length;

      return this.toScheduleSummaryDto(item, {
        serviceCount: item.services.length,
        constraintCount,
        requiredSlotCount,
        assignedCount,
      });
    });

    if (query.includeLatestDetail && schedules.length > 0) {
      const record = await this.loadFullScheduleRecord(actor.churchId, schedules[0]!.id);
      const initialDetail = await this.buildScheduleDetailDto(record, access, actor.churchId);
      return { data, initialDetail };
    }

    return { data };
  }

  async createSchedule(
    actor: AuthenticatedContext,
    input: CreateWorshipScheduleInput,
  ): Promise<WorshipScheduleDetailDto> {
    const access = await this.requireCanManage(actor);

    const existing = await this.prisma.worshipSchedule.findFirst({
      where: {
        churchId: actor.churchId,
        year: input.year,
        month: input.month,
      },
    });
    if (existing) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Já existe uma escala cadastrada para ${String(input.month).padStart(2, '0')}/${input.year}.`,
        HttpStatus.CONFLICT,
      );
    }

    const baseSlots = await this.resolveBaseSlotsForSource(
      actor.churchId,
      input.slotSource ?? ScheduleSlotSource.DEFAULT,
      input.previousScheduleId ?? null,
    );

    const expandedServices = input.recurrences?.length
      ? expandWeeklyRecurrencesForMonth(input.year, input.month, input.recurrences)
      : [];

    const allCustomSlots = expandedServices.flatMap((svc) => svc.slots ?? []);
    if (allCustomSlots.length > 0) {
      await this.validateSlotInputs(actor.churchId, allCustomSlots);
    }

    const createdId = await this.prisma.$transaction(async (tx) => {
      const schedule = await tx.worshipSchedule.create({
        data: {
          churchId: actor.churchId,
          year: input.year,
          month: input.month,
          status: PrismaWorshipScheduleStatus.COLLECTING,
          constraintDeadlineAt: input.constraintDeadlineAt
            ? new Date(input.constraintDeadlineAt)
            : null,
          notes: input.notes ?? null,
        },
      });

      for (const svc of expandedServices) {
        const serviceSlots = svc.slots ?? baseSlots;
        const createdSvc = await tx.worshipScheduleService.create({
          data: {
            churchId: actor.churchId,
            scheduleId: schedule.id,
            title: svc.title,
            serviceDate: this.parseDateOnlyToUtc(svc.serviceDate),
            startTime: svc.startTime,
            notes: svc.notes,
          },
        });

        if (serviceSlots.length > 0) {
          await tx.worshipServiceSlot.createMany({
            data: serviceSlots.map((slot) => ({
              churchId: actor.churchId,
              serviceId: createdSvc.id,
              functionId: slot.functionId,
              vocalGender: slot.vocalGender as PrismaWorshipSlotGender,
              requiredCount: slot.requiredCount,
            })),
          });
        }
      }

      return schedule.id;
    });

    const record = await this.loadFullScheduleRecord(actor.churchId, createdId);
    return this.buildScheduleDetailDto(record, access, actor.churchId);
  }

  async getScheduleDetail(
    actor: AuthenticatedContext,
    scheduleId: string,
  ): Promise<WorshipScheduleDetailDto> {
    const access = await this.requireCanViewTeam(actor);
    const record = await this.loadFullScheduleRecord(actor.churchId, scheduleId);
    return this.buildScheduleDetailDto(record, access, actor.churchId);
  }

  async updateSchedule(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: UpdateWorshipScheduleInput,
  ): Promise<WorshipScheduleDetailDto> {
    const access = await this.requireCanManage(actor);
    const existing = await this.findScheduleOrThrow(actor.churchId, scheduleId);

    const nextStatus = input.status
      ? (input.status as PrismaWorshipScheduleStatus)
      : existing.status;

    let nextPublishedAt = existing.publishedAt;
    if (input.status === WorshipScheduleStatus.PUBLISHED) {
      nextPublishedAt = existing.publishedAt ?? new Date();
    } else if (input.status === WorshipScheduleStatus.COLLECTING) {
      nextPublishedAt = null;
    }

    await this.prisma.worshipSchedule.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        publishedAt: nextPublishedAt,
        ...(input.constraintDeadlineAt !== undefined
          ? {
              constraintDeadlineAt: input.constraintDeadlineAt
                ? new Date(input.constraintDeadlineAt)
                : null,
            }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    const record = await this.loadFullScheduleRecord(actor.churchId, existing.id);
    return this.buildScheduleDetailDto(record, access, actor.churchId);
  }

  async deleteSchedule(
    actor: AuthenticatedContext,
    scheduleId: string,
  ): Promise<DeleteWorshipScheduleResponseDto> {
    await this.requireCanManage(actor);
    const existing = await this.findScheduleOrThrow(actor.churchId, scheduleId);

    if (existing.status === PrismaWorshipScheduleStatus.PUBLISHED) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Não é possível excluir uma escala publicada. Volte-a para coleta antes de excluir.',
        HttpStatus.CONFLICT,
      );
    }

    await this.prisma.worshipSchedule.delete({
      where: { id: existing.id },
    });

    return { deletedScheduleId: existing.id };
  }

  async createService(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: CreateWorshipServiceInput,
  ): Promise<WorshipServiceMutationResponseDto> {
    await this.requireCanManage(actor);
    const schedule = await this.findScheduleOrThrow(actor.churchId, scheduleId);
    this.assertDateInScheduleMonth(input.serviceDate, schedule.year, schedule.month);

    const slotInputs = input.slots
      ? await this.validateSlotInputs(actor.churchId, input.slots)
      : await this.resolveBaseSlotsForSource(actor.churchId, ScheduleSlotSource.DEFAULT, null);

    const createdServiceId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.worshipScheduleService.create({
        data: {
          churchId: actor.churchId,
          scheduleId: schedule.id,
          title: input.title,
          serviceDate: this.parseDateOnlyToUtc(input.serviceDate),
          startTime: input.startTime,
          notes: input.notes ?? null,
        },
      });

      if (slotInputs.length > 0) {
        await tx.worshipServiceSlot.createMany({
          data: slotInputs.map((slot) => ({
            churchId: actor.churchId,
            serviceId: created.id,
            functionId: slot.functionId,
            vocalGender: slot.vocalGender as PrismaWorshipSlotGender,
            requiredCount: slot.requiredCount,
          })),
        });
      }

      return created.id;
    });

    const record = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    const diagnostics = await this.computeLiveDiagnostics(actor.churchId, record);
    const service = record.services.find((s) => s.id === createdServiceId)!;

    return {
      service: this.toServiceDto(service, true),
      diagnostics,
    };
  }

  async batchCreateServices(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: BatchCreateWorshipServicesInput,
  ): Promise<WorshipScheduleDetailDto> {
    const access = await this.requireCanManage(actor);
    const schedule = await this.loadFullScheduleRecord(actor.churchId, scheduleId);

    const existingIdentities = schedule.services.map((svc) => ({
      serviceDate: this.formatUtcDateToIso(svc.serviceDate),
      startTime: svc.startTime,
      title: svc.title,
    }));

    const expanded = expandWeeklyRecurrencesForMonth(
      schedule.year,
      schedule.month,
      input.recurrences,
      existingIdentities,
    );

    const defaultSlots = await this.resolveBaseSlotsForSource(
      actor.churchId,
      ScheduleSlotSource.DEFAULT,
      null,
    );

    const allCustomSlots = expanded.flatMap((svc) => svc.slots ?? []);
    if (allCustomSlots.length > 0) {
      await this.validateSlotInputs(actor.churchId, allCustomSlots);
    }

    await this.prisma.$transaction(async (tx) => {
      for (const svc of expanded) {
        const slotsToCreate = svc.slots ?? defaultSlots;
        const created = await tx.worshipScheduleService.create({
          data: {
            churchId: actor.churchId,
            scheduleId: schedule.id,
            title: svc.title,
            serviceDate: this.parseDateOnlyToUtc(svc.serviceDate),
            startTime: svc.startTime,
            notes: svc.notes,
          },
        });

        if (slotsToCreate.length > 0) {
          await tx.worshipServiceSlot.createMany({
            data: slotsToCreate.map((slot) => ({
              churchId: actor.churchId,
              serviceId: created.id,
              functionId: slot.functionId,
              vocalGender: slot.vocalGender as PrismaWorshipSlotGender,
              requiredCount: slot.requiredCount,
            })),
          });
        }
      }
    });

    const refreshed = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    return this.buildScheduleDetailDto(refreshed, access, actor.churchId);
  }

  async updateService(
    actor: AuthenticatedContext,
    scheduleId: string,
    serviceId: string,
    input: UpdateWorshipServiceInput,
  ): Promise<WorshipServiceMutationResponseDto> {
    await this.requireCanManage(actor);
    const schedule = await this.findScheduleOrThrow(actor.churchId, scheduleId);
    const service = await this.findServiceInScheduleOrThrow(actor.churchId, schedule.id, serviceId);

    if (input.serviceDate !== undefined) {
      this.assertDateInScheduleMonth(input.serviceDate, schedule.year, schedule.month);
    }

    const validatedSlots =
      input.slots !== undefined
        ? await this.validateSlotInputs(actor.churchId, input.slots)
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.worshipScheduleService.update({
        where: { id: service.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.serviceDate !== undefined
            ? { serviceDate: this.parseDateOnlyToUtc(input.serviceDate) }
            : {}),
          ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      if (validatedSlots !== undefined) {
        await tx.worshipServiceSlot.deleteMany({
          where: { serviceId: service.id },
        });
        if (validatedSlots.length > 0) {
          await tx.worshipServiceSlot.createMany({
            data: validatedSlots.map((slot) => ({
              churchId: actor.churchId,
              serviceId: service.id,
              functionId: slot.functionId,
              vocalGender: slot.vocalGender as PrismaWorshipSlotGender,
              requiredCount: slot.requiredCount,
            })),
          });
        }
      }
    });

    const record = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    const diagnostics = await this.computeLiveDiagnostics(actor.churchId, record);
    const updatedService = record.services.find((s) => s.id === service.id)!;

    return {
      service: this.toServiceDto(updatedService, true),
      diagnostics,
    };
  }

  async deleteService(
    actor: AuthenticatedContext,
    scheduleId: string,
    serviceId: string,
  ): Promise<DeleteWorshipServiceResponseDto> {
    await this.requireCanManage(actor);
    const schedule = await this.findScheduleOrThrow(actor.churchId, scheduleId);
    const service = await this.findServiceInScheduleOrThrow(actor.churchId, schedule.id, serviceId);

    await this.prisma.worshipScheduleService.delete({
      where: { id: service.id },
    });

    const record = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    const diagnostics = await this.computeLiveDiagnostics(actor.churchId, record);

    return {
      deletedServiceId: service.id,
      diagnostics,
    };
  }

  async applyDefaultSlots(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: ApplyDefaultSlotsInput,
  ): Promise<WorshipScheduleDetailDto> {
    const access = await this.requireCanManage(actor);
    const schedule = await this.loadFullScheduleRecord(actor.churchId, scheduleId);

    const baseSlots = input.sourceScheduleId
      ? await this.resolveBaseSlotsForSource(
          actor.churchId,
          ScheduleSlotSource.PREVIOUS_SCHEDULE,
          input.sourceScheduleId,
        )
      : await this.resolveBaseSlotsForSource(actor.churchId, ScheduleSlotSource.DEFAULT, null);

    const targetServiceIds = input.serviceIds
      ? input.serviceIds
      : schedule.services.map((s) => s.id);

    const scheduleServiceIdSet = new Set(schedule.services.map((s) => s.id));
    for (const id of targetServiceIds) {
      if (!scheduleServiceIdSet.has(id)) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Culto informado não encontrado nesta escala.',
          HttpStatus.NOT_FOUND,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (targetServiceIds.length === 0) {
        return;
      }

      await tx.worshipServiceSlot.deleteMany({
        where: { serviceId: { in: targetServiceIds } },
      });

      if (baseSlots.length > 0) {
        await tx.worshipServiceSlot.createMany({
          data: targetServiceIds.flatMap((targetId) =>
            baseSlots.map((slot) => ({
              churchId: actor.churchId,
              serviceId: targetId,
              functionId: slot.functionId,
              vocalGender: slot.vocalGender as PrismaWorshipSlotGender,
              requiredCount: slot.requiredCount,
            })),
          ),
        });
      }
    });

    const refreshed = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    return this.buildScheduleDetailDto(refreshed, access, actor.churchId);
  }

  async listConstraints(
    actor: AuthenticatedContext,
    scheduleId: string,
    query: ListWorshipConstraintsQuery,
  ): Promise<WorshipConstraintsResponseDto> {
    const access = await this.requireCanViewTeam(actor);
    await this.findScheduleOrThrow(actor.churchId, scheduleId);

    if (
      !access.canManageWorshipTeam &&
      query.teamMemberId &&
      query.teamMemberId !== access.teamMemberId
    ) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você só pode consultar as suas próprias restrições.',
        HttpStatus.FORBIDDEN,
      );
    }

    const effectiveTeamMemberId = access.canManageWorshipTeam
      ? query.teamMemberId
      : (access.teamMemberId ?? undefined);

    const rows = await this.prisma.worshipScheduleConstraint.findMany({
      where: {
        churchId: actor.churchId,
        scheduleId,
        ...(effectiveTeamMemberId ? { teamMemberId: effectiveTeamMemberId } : {}),
        ...(query.type ? { type: query.type as PrismaWorshipConstraintType } : {}),
        ...(query.severity ? { severity: query.severity as PrismaWorshipConstraintSeverity } : {}),
      },
      include: CONSTRAINT_INCLUDE,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    return {
      data: rows.map((row) => this.toConstraintDto(row)),
    };
  }

  private resolveConstraintOwnerTeamMemberId(
    access: WorshipActorAccess,
    requestedTeamMemberId?: string,
  ): string {
    if (access.canManageWorshipTeam) {
      if (requestedTeamMemberId) {
        return requestedTeamMemberId;
      }
      if (access.teamMemberId) {
        return access.teamMemberId;
      }
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Selecione o membro da equipe para esta restrição.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (requestedTeamMemberId && requestedTeamMemberId !== access.teamMemberId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você só pode cadastrar restrições para você mesmo.',
        HttpStatus.FORBIDDEN,
      );
    }
    if (!access.teamMemberId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Membro da equipe de louvor não identificado.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access.teamMemberId;
  }

  async batchCreateUnavailableConstraints(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: BatchCreateWorshipConstraintsInput,
  ): Promise<WorshipConstraintsResponseDto> {
    const access = await this.requireCanViewTeam(actor, { includeTeamMember: true });
    await this.findScheduleOrThrow(actor.churchId, scheduleId);

    const ownerTeamMemberId = this.resolveConstraintOwnerTeamMemberId(access, input.teamMemberId);
    await this.assertActiveTeamMemberInChurch(actor.churchId, ownerTeamMemberId);

    try {
      const createdRows = await this.prisma.$transaction(async (tx) => {
        const services = await tx.worshipScheduleService.findMany({
          where: {
            churchId: actor.churchId,
            scheduleId,
            id: { in: input.serviceIds },
          },
          orderBy: [{ serviceDate: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
        });

        if (services.length !== input.serviceIds.length) {
          throw new AppException(
            ErrorCode.NOT_FOUND,
            'Um ou mais cultos informados não foram encontrados nesta escala.',
            HttpStatus.NOT_FOUND,
          );
        }

        const existingConflicts = await tx.worshipScheduleConstraint.findMany({
          where: {
            churchId: actor.churchId,
            scheduleId,
            teamMemberId: ownerTeamMemberId,
            type: PrismaWorshipConstraintType.UNAVAILABLE_SERVICE,
            serviceId: { in: input.serviceIds },
          },
        });

        if (existingConflicts.length > 0) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Um ou mais cultos selecionados já possuem indisponibilidade cadastrada para este membro.',
            HttpStatus.CONFLICT,
          );
        }

        const rows: FullConstraintRecord[] = [];
        for (const svc of services) {
          const created = await tx.worshipScheduleConstraint.create({
            data: {
              churchId: actor.churchId,
              scheduleId,
              teamMemberId: ownerTeamMemberId,
              type: PrismaWorshipConstraintType.UNAVAILABLE_SERVICE,
              severity: input.severity as PrismaWorshipConstraintSeverity,
              serviceId: svc.id,
              maxServices: null,
              targetTeamMemberId: null,
              pairMode: null,
              reason: input.reason ?? null,
              createdByUserId: actor.userId,
            },
            include: CONSTRAINT_INCLUDE,
          });
          rows.push(created);
        }

        return rows;
      });

      return {
        data: createdRows.map((row) => this.toConstraintDto(row)),
      };
    } catch (error) {
      if (this.isPrismaUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Um ou mais cultos selecionados já possuem indisponibilidade cadastrada para este membro.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async createConstraint(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: CreateWorshipConstraintInput,
  ): Promise<WorshipConstraintDto> {
    const access = await this.requireCanViewTeam(actor, { includeTeamMember: true });
    await this.findScheduleOrThrow(actor.churchId, scheduleId);

    const ownerTeamMemberId = this.resolveConstraintOwnerTeamMemberId(access, input.teamMemberId);

    await this.assertActiveTeamMemberInChurch(actor.churchId, ownerTeamMemberId);

    if (input.type === WorshipConstraintType.UNAVAILABLE_SERVICE && input.serviceId) {
      await this.findServiceInScheduleOrThrow(actor.churchId, scheduleId, input.serviceId);
    }

    if (input.type === WorshipConstraintType.PAIR_WITH_MEMBER && input.targetTeamMemberId) {
      if (input.targetTeamMemberId === ownerTeamMemberId) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Um membro não pode criar vínculo consigo mesmo.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      await this.assertActiveTeamMemberInChurch(actor.churchId, input.targetTeamMemberId);
    }

    try {
      const created = await this.prisma.worshipScheduleConstraint.create({
        data: {
          churchId: actor.churchId,
          scheduleId,
          teamMemberId: ownerTeamMemberId,
          type: input.type as PrismaWorshipConstraintType,
          severity: input.severity as PrismaWorshipConstraintSeverity,
          serviceId:
            input.type === WorshipConstraintType.UNAVAILABLE_SERVICE
              ? (input.serviceId ?? null)
              : null,
          maxServices:
            input.type === WorshipConstraintType.MAX_SERVICES_PER_MONTH
              ? (input.maxServices ?? null)
              : null,
          targetTeamMemberId:
            input.type === WorshipConstraintType.PAIR_WITH_MEMBER
              ? (input.targetTeamMemberId ?? null)
              : null,
          pairMode:
            input.type === WorshipConstraintType.PAIR_WITH_MEMBER
              ? ((input.pairMode ?? null) as PrismaWorshipPairMode | null)
              : null,
          reason: input.reason ?? null,
          createdByUserId: actor.userId,
        },
        include: CONSTRAINT_INCLUDE,
      });

      return this.toConstraintDto(created);
    } catch (error) {
      if (this.isPrismaUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe uma restrição idêntica cadastrada para este membro nesta escala.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async updateConstraint(
    actor: AuthenticatedContext,
    scheduleId: string,
    constraintId: string,
    input: UpdateWorshipConstraintInput,
  ): Promise<WorshipConstraintDto> {
    const access = await this.requireCanViewTeam(actor);
    await this.findScheduleOrThrow(actor.churchId, scheduleId);

    const existing = await this.prisma.worshipScheduleConstraint.findFirst({
      where: {
        id: constraintId,
        churchId: actor.churchId,
        scheduleId,
      },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Restrição não encontrada nesta escala.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!access.canManageWorshipTeam && existing.teamMemberId !== access.teamMemberId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você só pode editar as suas próprias restrições.',
        HttpStatus.FORBIDDEN,
      );
    }

    const nextServiceId = input.serviceId !== undefined ? input.serviceId : existing.serviceId;
    const nextMaxServices =
      input.maxServices !== undefined ? input.maxServices : existing.maxServices;
    const nextTargetId =
      input.targetTeamMemberId !== undefined
        ? input.targetTeamMemberId
        : existing.targetTeamMemberId;
    const nextPairMode =
      input.pairMode !== undefined
        ? (input.pairMode as PrismaWorshipPairMode | null)
        : existing.pairMode;

    if (existing.type === PrismaWorshipConstraintType.UNAVAILABLE_SERVICE) {
      if (!nextServiceId) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Selecione o culto da indisponibilidade.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      await this.findServiceInScheduleOrThrow(actor.churchId, scheduleId, nextServiceId);
    } else if (existing.type === PrismaWorshipConstraintType.MAX_SERVICES_PER_MONTH) {
      if (nextMaxServices === null || nextMaxServices === undefined) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Informe o limite máximo de cultos no mês.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    } else if (existing.type === PrismaWorshipConstraintType.PAIR_WITH_MEMBER) {
      if (!nextTargetId || !nextPairMode) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Informe o membro vinculado e o modo do vínculo.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      if (nextTargetId === existing.teamMemberId) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Um membro não pode criar vínculo consigo mesmo.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      await this.assertActiveTeamMemberInChurch(actor.churchId, nextTargetId);
    }

    try {
      const updated = await this.prisma.worshipScheduleConstraint.update({
        where: { id: existing.id },
        data: {
          ...(input.severity !== undefined
            ? { severity: input.severity as PrismaWorshipConstraintSeverity }
            : {}),
          ...(existing.type === PrismaWorshipConstraintType.UNAVAILABLE_SERVICE
            ? { serviceId: nextServiceId }
            : {}),
          ...(existing.type === PrismaWorshipConstraintType.MAX_SERVICES_PER_MONTH
            ? { maxServices: nextMaxServices }
            : {}),
          ...(existing.type === PrismaWorshipConstraintType.PAIR_WITH_MEMBER
            ? { targetTeamMemberId: nextTargetId, pairMode: nextPairMode }
            : {}),
          ...(input.reason !== undefined ? { reason: input.reason } : {}),
        },
        include: CONSTRAINT_INCLUDE,
      });

      return this.toConstraintDto(updated);
    } catch (error) {
      if (this.isPrismaUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe outra restrição idêntica cadastrada para este membro nesta escala.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async deleteConstraint(
    actor: AuthenticatedContext,
    scheduleId: string,
    constraintId: string,
  ): Promise<DeleteWorshipConstraintResponseDto> {
    const access = await this.requireCanViewTeam(actor);
    await this.findScheduleOrThrow(actor.churchId, scheduleId);

    const existing = await this.prisma.worshipScheduleConstraint.findFirst({
      where: {
        id: constraintId,
        churchId: actor.churchId,
        scheduleId,
      },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Restrição não encontrada nesta escala.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!access.canManageWorshipTeam && existing.teamMemberId !== access.teamMemberId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você só pode excluir as suas próprias restrições.',
        HttpStatus.FORBIDDEN,
      );
    }

    await this.prisma.worshipScheduleConstraint.delete({
      where: { id: existing.id },
    });

    return { deletedConstraintId: existing.id };
  }

  async generateOptions(
    actor: AuthenticatedContext,
    scheduleId: string,
  ): Promise<GenerateWorshipScheduleResponseDto> {
    await this.requireCanManage(actor);
    const record = await this.loadFullScheduleRecord(actor.churchId, scheduleId);
    const solverInput = await this.buildSolverInput(actor.churchId, record);
    const options = solveWorshipSchedule(solverInput);
    return { options };
  }

  async replaceAssignments(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: ReplaceScheduleAssignmentsInput,
  ): Promise<WorshipScheduleDetailDto> {
    const access = await this.requireCanManage(actor);
    const schedule = await this.loadFullScheduleRecord(actor.churchId, scheduleId);

    const serviceIdsInSchedule = new Set(schedule.services.map((s) => s.id));
    for (const item of input.assignments) {
      if (!serviceIdsInSchedule.has(item.serviceId)) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Um dos cultos informados não pertence a esta escala.',
          HttpStatus.NOT_FOUND,
        );
      }
    }

    if (input.assignments.length > 0) {
      const fnIds = [...new Set(input.assignments.map((a) => a.functionId))];
      const memberIds = [...new Set(input.assignments.map((a) => a.teamMemberId))];

      const [foundFns, foundMembers] = await Promise.all([
        this.prisma.worshipFunction.findMany({
          where: { churchId: actor.churchId, id: { in: fnIds } },
          select: { id: true },
        }),
        this.prisma.worshipTeamMember.findMany({
          where: { churchId: actor.churchId, id: { in: memberIds } },
          select: { id: true },
        }),
      ]);

      if (foundFns.length !== fnIds.length) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Uma ou mais funções informadas não pertencem a esta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }
      if (foundMembers.length !== memberIds.length) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Um ou mais membros informados não pertencem a esta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.worshipServiceAssignment.deleteMany({
        where: {
          churchId: actor.churchId,
          serviceId: { in: schedule.services.map((s) => s.id) },
        },
      });

      if (input.assignments.length > 0) {
        await tx.worshipServiceAssignment.createMany({
          data: input.assignments.map((a) => ({
            churchId: actor.churchId,
            serviceId: a.serviceId,
            functionId: a.functionId,
            teamMemberId: a.teamMemberId,
          })),
        });
      }
    });

    const refreshed = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    return this.buildScheduleDetailDto(refreshed, access, actor.churchId);
  }

  async addServiceAssignment(
    actor: AuthenticatedContext,
    scheduleId: string,
    serviceId: string,
    input: CreateServiceAssignmentInput,
  ): Promise<WorshipServiceMutationResponseDto> {
    await this.requireCanManage(actor);
    const schedule = await this.findScheduleOrThrow(actor.churchId, scheduleId);
    const service = await this.findServiceInScheduleOrThrow(actor.churchId, schedule.id, serviceId);

    const [fn, member] = await Promise.all([
      this.prisma.worshipFunction.findFirst({
        where: { id: input.functionId, churchId: actor.churchId },
      }),
      this.prisma.worshipTeamMember.findFirst({
        where: { id: input.teamMemberId, churchId: actor.churchId },
      }),
    ]);

    if (!fn) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Função não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (!member) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Membro da equipe de louvor não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    try {
      await this.prisma.worshipServiceAssignment.create({
        data: {
          churchId: actor.churchId,
          serviceId: service.id,
          functionId: input.functionId,
          teamMemberId: input.teamMemberId,
        },
      });
    } catch (error) {
      if (this.isPrismaUniqueViolation(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Este membro já está escalado nesta mesma função neste culto.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }

    const record = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    const diagnostics = await this.computeLiveDiagnostics(actor.churchId, record);
    const updatedService = record.services.find((s) => s.id === service.id)!;

    return {
      service: this.toServiceDto(updatedService, true),
      diagnostics,
    };
  }

  async updateServiceAssignment(
    actor: AuthenticatedContext,
    scheduleId: string,
    serviceId: string,
    assignmentId: string,
    input: UpdateServiceAssignmentInput,
  ): Promise<WorshipServiceMutationResponseDto> {
    await this.requireCanManage(actor);
    const schedule = await this.findScheduleOrThrow(actor.churchId, scheduleId);
    const service = await this.findServiceInScheduleOrThrow(actor.churchId, schedule.id, serviceId);

    const existing = await this.prisma.worshipServiceAssignment.findFirst({
      where: {
        id: assignmentId,
        churchId: actor.churchId,
        serviceId: service.id,
      },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Atribuição não encontrada neste culto.',
        HttpStatus.NOT_FOUND,
      );
    }

    const member = await this.prisma.worshipTeamMember.findFirst({
      where: { id: input.teamMemberId, churchId: actor.churchId },
    });
    if (!member) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Membro da equipe de louvor não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (existing.teamMemberId !== input.teamMemberId) {
      try {
        await this.prisma.worshipServiceAssignment.update({
          where: { id: existing.id },
          data: { teamMemberId: input.teamMemberId },
        });
      } catch (error) {
        if (this.isPrismaUniqueViolation(error)) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Este membro já está escalado nesta mesma função neste culto.',
            HttpStatus.CONFLICT,
          );
        }
        throw error;
      }
    }

    const record = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    const diagnostics = await this.computeLiveDiagnostics(actor.churchId, record);
    const updatedService = record.services.find((s) => s.id === service.id)!;

    return {
      service: this.toServiceDto(updatedService, true),
      diagnostics,
    };
  }

  async removeServiceAssignment(
    actor: AuthenticatedContext,
    scheduleId: string,
    serviceId: string,
    assignmentId: string,
  ): Promise<WorshipServiceMutationResponseDto> {
    await this.requireCanManage(actor);
    const schedule = await this.findScheduleOrThrow(actor.churchId, scheduleId);
    const service = await this.findServiceInScheduleOrThrow(actor.churchId, schedule.id, serviceId);

    const existing = await this.prisma.worshipServiceAssignment.findFirst({
      where: {
        id: assignmentId,
        churchId: actor.churchId,
        serviceId: service.id,
      },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Atribuição não encontrada neste culto.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.worshipServiceAssignment.delete({
      where: { id: existing.id },
    });

    const record = await this.loadFullScheduleRecord(actor.churchId, schedule.id);
    const diagnostics = await this.computeLiveDiagnostics(actor.churchId, record);
    const updatedService = record.services.find((s) => s.id === service.id)!;

    return {
      service: this.toServiceDto(updatedService, true),
      diagnostics,
    };
  }

  // --- Downstream facade methods for worship-repertoire ---

  async findServiceForRepertoire(
    churchId: string,
    serviceId: string,
  ): Promise<RepertoireServiceContext | null> {
    const service = await this.prisma.worshipScheduleService.findFirst({
      where: {
        id: serviceId,
        churchId,
      },
      include: {
        schedule: true,
        assignments: {
          where: {
            function: {
              category: PrismaWorshipFunctionCategory.MINISTER,
            },
          },
          include: {
            teamMember: {
              select: {
                id: true,
                personId: true,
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
      },
    });

    if (!service) {
      return null;
    }

    return this.toRepertoireServiceContext(service);
  }

  async listServicesForRepertoire(
    churchId: string,
    query?: { year?: number; month?: number },
  ): Promise<RepertoireServiceContext[]> {
    const services = await this.prisma.worshipScheduleService.findMany({
      where: {
        churchId,
        ...(query?.year !== undefined || query?.month !== undefined
          ? {
              schedule: {
                ...(query.year !== undefined ? { year: query.year } : {}),
                ...(query.month !== undefined ? { month: query.month } : {}),
              },
            }
          : {}),
      },
      include: {
        schedule: true,
        assignments: {
          where: {
            function: {
              category: PrismaWorshipFunctionCategory.MINISTER,
            },
          },
          include: {
            teamMember: {
              select: {
                id: true,
                personId: true,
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
      },
      orderBy: [{ serviceDate: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
    });

    return services.map((service) => this.toRepertoireServiceContext(service));
  }

  async isMemberAssignedAsMinister(
    churchId: string,
    serviceId: string,
    teamMemberId: string,
  ): Promise<boolean> {
    const count = await this.prisma.worshipServiceAssignment.count({
      where: {
        churchId,
        serviceId,
        teamMemberId,
        function: {
          category: PrismaWorshipFunctionCategory.MINISTER,
        },
      },
    });

    return count > 0;
  }

  // --- Internal helpers ---

  private async findScheduleOrThrow(
    churchId: string,
    scheduleId: string,
  ): Promise<WorshipSchedule> {
    const schedule = await this.prisma.worshipSchedule.findFirst({
      where: { id: scheduleId, churchId },
    });
    if (!schedule) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Escala mensal não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
    return schedule;
  }

  private async findServiceInScheduleOrThrow(
    churchId: string,
    scheduleId: string,
    serviceId: string,
  ): Promise<WorshipScheduleService> {
    const service = await this.prisma.worshipScheduleService.findFirst({
      where: {
        id: serviceId,
        scheduleId,
        churchId,
      },
    });
    if (!service) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Culto não encontrado nesta escala.',
        HttpStatus.NOT_FOUND,
      );
    }
    return service;
  }

  private async loadFullScheduleRecord(
    churchId: string,
    scheduleId: string,
  ): Promise<FullScheduleRecord> {
    const schedule = await this.prisma.worshipSchedule.findFirst({
      where: { id: scheduleId, churchId },
      include: SCHEDULE_DETAIL_INCLUDE,
    });
    if (!schedule) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Escala mensal não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
    return schedule as FullScheduleRecord;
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
        'Apenas membros ativos da equipe de louvor podem receber restrições.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
  }

  private async validateSlotInputs(
    churchId: string,
    slots: WorshipSlotInput[],
  ): Promise<WorshipSlotInput[]> {
    if (slots.length === 0) {
      return [];
    }

    const fnIds = [...new Set(slots.map((s) => s.functionId))];
    const functions = await this.prisma.worshipFunction.findMany({
      where: { churchId, id: { in: fnIds } },
    });

    if (functions.length !== fnIds.length) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Uma ou mais funções selecionadas não pertencem a esta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const fnMap = new Map(functions.map((f) => [f.id, f]));
    for (const slot of slots) {
      const fn = fnMap.get(slot.functionId)!;
      if (!fn.isActive) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          `A função "${fn.name}" está inativa e não pode ser configurada em vagas.`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      if (
        fn.category !== PrismaWorshipFunctionCategory.VOCAL &&
        slot.vocalGender !== WorshipSlotGender.ANY
      ) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          `Apenas funções da categoria Vocal aceitam filtro de gênero (função "${fn.name}").`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }

    return slots;
  }

  private async resolveBaseSlotsForSource(
    churchId: string,
    source: ScheduleSlotSource,
    previousScheduleId: string | null,
  ): Promise<WorshipSlotInput[]> {
    if (source === ScheduleSlotSource.NONE) {
      return [];
    }

    if (source === ScheduleSlotSource.PREVIOUS_SCHEDULE) {
      const prevSchedule = previousScheduleId
        ? await this.prisma.worshipSchedule.findFirst({
            where: { id: previousScheduleId, churchId },
            include: {
              services: {
                include: { slots: { include: { function: true } } },
                orderBy: [{ serviceDate: 'asc' }, { startTime: 'asc' }],
              },
            },
          })
        : await this.prisma.worshipSchedule.findFirst({
            where: { churchId },
            orderBy: [{ year: 'desc' }, { month: 'desc' }],
            include: {
              services: {
                include: { slots: { include: { function: true } } },
                orderBy: [{ serviceDate: 'asc' }, { startTime: 'asc' }],
              },
            },
          });

      if (previousScheduleId && !prevSchedule) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Escala anterior informada não foi encontrada.',
          HttpStatus.NOT_FOUND,
        );
      }

      const firstWithSlots = prevSchedule?.services.find((s) => s.slots.length > 0);
      if (firstWithSlots) {
        return firstWithSlots.slots
          .filter((sl) => sl.function.isActive)
          .map((sl) => ({
            functionId: sl.functionId,
            vocalGender: sl.vocalGender as WorshipSlotGender,
            requiredCount: sl.requiredCount,
          }));
      }
    }

    const defaults = await this.prisma.worshipDefaultSlot.findMany({
      where: { churchId, function: { isActive: true } },
    });
    return defaults.map((d) => ({
      functionId: d.functionId,
      vocalGender: d.vocalGender as WorshipSlotGender,
      requiredCount: d.requiredCount,
    }));
  }

  private assertDateInScheduleMonth(serviceDate: string, year: number, month: number): void {
    const [yStr, mStr] = serviceDate.split('-');
    if (Number(yStr) !== year || Number(mStr) !== month) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `A data do culto (${serviceDate}) deve pertencer ao mês ${String(month).padStart(2, '0')}/${year}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
  }

  private parseDateOnlyToUtc(serviceDate: string): Date {
    const [y, m, d] = serviceDate.split('-').map(Number);
    return new Date(Date.UTC(y!, m! - 1, d!));
  }

  private formatUtcDateToIso(date: Date): string {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private async buildSolverInput(
    churchId: string,
    record: FullScheduleRecord,
  ): Promise<SolveWorshipScheduleInput> {
    const [functions, roster] = await Promise.all([
      this.worshipTeamService.listActiveFunctionsInChurch(churchId),
      this.worshipTeamService.listActiveRosterForScheduling(churchId),
    ]);

    return {
      services: record.services.map((svc) => ({
        id: svc.id,
        title: svc.title,
        serviceDate: this.formatUtcDateToIso(svc.serviceDate),
        startTime: svc.startTime,
        slots: svc.slots.map((slot) => ({
          functionId: slot.functionId,
          functionName: slot.function.name,
          functionCategory: slot.function.category as WorshipFunctionCategory,
          functionDisplayOrder: slot.function.displayOrder,
          vocalGender: slot.vocalGender as WorshipSlotGender,
          requiredCount: slot.requiredCount,
        })),
      })),
      functions: functions.map((fn) => ({
        id: fn.id,
        name: fn.name,
        category: fn.category,
        displayOrder: fn.displayOrder,
      })),
      roster,
      constraints: record.constraints.map((c) => ({
        id: c.id,
        teamMemberId: c.teamMemberId,
        type: c.type as WorshipConstraintType,
        severity: c.severity as WorshipConstraintSeverity,
        serviceId: c.serviceId,
        maxServices: c.maxServices,
        targetTeamMemberId: c.targetTeamMemberId,
        pairMode: c.pairMode as WorshipPairMode | null,
        reason: c.reason,
      })),
    };
  }

  private async computeLiveDiagnostics(
    churchId: string,
    record: FullScheduleRecord,
  ): Promise<WorshipScheduleDiagnosticsDto> {
    const solverInput = await this.buildSolverInput(churchId, record);
    const assignments = record.services.flatMap((svc) =>
      svc.assignments.map((a) => ({
        serviceId: svc.id,
        functionId: a.functionId,
        teamMemberId: a.teamMemberId,
      })),
    );
    return evaluateScheduleDiagnostics(solverInput, assignments);
  }

  private async buildScheduleDetailDto(
    record: FullScheduleRecord,
    access: WorshipActorAccess,
    churchId: string,
  ): Promise<WorshipScheduleDetailDto> {
    const showAssignments =
      access.canManageWorshipTeam || record.status === PrismaWorshipScheduleStatus.PUBLISHED;

    const requiredSlotCount = record.services.reduce(
      (sum, svc) => sum + svc.slots.reduce((slotSum, sl) => slotSum + sl.requiredCount, 0),
      0,
    );
    const assignedCount = showAssignments
      ? record.services.reduce((sum, svc) => sum + svc.assignments.length, 0)
      : 0;

    const visibleConstraints = access.canManageWorshipTeam
      ? record.constraints
      : record.constraints.filter((c) => c.teamMemberId === access.teamMemberId);

    const diagnostics = showAssignments
      ? await this.computeLiveDiagnostics(churchId, record)
      : null;

    return {
      schedule: this.toScheduleSummaryDto(record, {
        serviceCount: record.services.length,
        constraintCount: visibleConstraints.length,
        requiredSlotCount,
        assignedCount,
      }),
      services: record.services.map((svc) => this.toServiceDto(svc, showAssignments)),
      constraints: visibleConstraints.map((c) => this.toConstraintDto(c)),
      diagnostics,
    };
  }

  private toDefaultSlotDto(row: DefaultSlotWithFunction): WorshipDefaultSlotDto {
    return {
      id: row.id,
      functionId: row.functionId,
      functionName: row.function.name,
      functionCategory: row.function.category as WorshipFunctionCategory,
      functionDisplayOrder: row.function.displayOrder,
      vocalGender: row.vocalGender as WorshipSlotGender,
      requiredCount: row.requiredCount,
    };
  }

  private toSlotDto(slot: SlotWithFunction): WorshipSlotDto {
    return {
      id: slot.id,
      functionId: slot.functionId,
      functionName: slot.function.name,
      functionCategory: slot.function.category as WorshipFunctionCategory,
      functionDisplayOrder: slot.function.displayOrder,
      vocalGender: slot.vocalGender as WorshipSlotGender,
      requiredCount: slot.requiredCount,
    };
  }

  private toAssignmentDto(assignment: AssignmentWithDetails): WorshipServiceAssignmentDto {
    const display = assignment.teamMember.person.displayName?.trim();
    const memberName =
      display && display.length > 0 ? display : assignment.teamMember.person.fullName;

    return {
      id: assignment.id,
      serviceId: assignment.serviceId,
      functionId: assignment.functionId,
      functionName: assignment.function.name,
      functionCategory: assignment.function.category as WorshipFunctionCategory,
      functionDisplayOrder: assignment.function.displayOrder,
      teamMemberId: assignment.teamMemberId,
      personId: assignment.teamMember.personId,
      memberName,
      memberGender: (assignment.teamMember.person.gender as PersonGender | null) ?? null,
    };
  }

  private toServiceDto(
    service: FullServiceRecord,
    includeAssignments: boolean,
  ): WorshipScheduleServiceDto {
    return {
      id: service.id,
      scheduleId: service.scheduleId,
      title: service.title,
      serviceDate: this.formatUtcDateToIso(service.serviceDate),
      startTime: service.startTime,
      notes: service.notes,
      slots: service.slots.map((s) => this.toSlotDto(s)),
      assignments: includeAssignments
        ? service.assignments.map((a) => this.toAssignmentDto(a))
        : [],
    };
  }

  private toConstraintDto(constraint: FullConstraintRecord): WorshipConstraintDto {
    const ownerDisplay = constraint.teamMember.person.displayName?.trim();
    const memberName =
      ownerDisplay && ownerDisplay.length > 0
        ? ownerDisplay
        : constraint.teamMember.person.fullName;

    const targetDisplay = constraint.targetTeamMember?.person.displayName?.trim();
    const targetMemberName = constraint.targetTeamMember
      ? targetDisplay && targetDisplay.length > 0
        ? targetDisplay
        : constraint.targetTeamMember.person.fullName
      : null;

    return {
      id: constraint.id,
      scheduleId: constraint.scheduleId,
      teamMemberId: constraint.teamMemberId,
      memberName,
      type: constraint.type as WorshipConstraintType,
      severity: constraint.severity as WorshipConstraintSeverity,
      serviceId: constraint.serviceId,
      serviceTitle: constraint.service?.title ?? null,
      serviceDate: constraint.service
        ? this.formatUtcDateToIso(constraint.service.serviceDate)
        : null,
      startTime: constraint.service?.startTime ?? null,
      maxServices: constraint.maxServices,
      targetTeamMemberId: constraint.targetTeamMemberId,
      targetMemberName,
      pairMode: (constraint.pairMode as WorshipPairMode | null) ?? null,
      reason: constraint.reason,
      createdAt: constraint.createdAt.toISOString(),
      updatedAt: constraint.updatedAt.toISOString(),
    };
  }

  private toScheduleSummaryDto(
    schedule: WorshipSchedule,
    counts: {
      serviceCount: number;
      constraintCount: number;
      requiredSlotCount: number;
      assignedCount: number;
    },
  ): WorshipScheduleSummaryDto {
    return {
      id: schedule.id,
      churchId: schedule.churchId,
      year: schedule.year,
      month: schedule.month,
      status: schedule.status as WorshipScheduleStatus,
      constraintDeadlineAt: schedule.constraintDeadlineAt
        ? schedule.constraintDeadlineAt.toISOString()
        : null,
      notes: schedule.notes,
      publishedAt: schedule.publishedAt ? schedule.publishedAt.toISOString() : null,
      serviceCount: counts.serviceCount,
      constraintCount: counts.constraintCount,
      requiredSlotCount: counts.requiredSlotCount,
      assignedCount: counts.assignedCount,
      createdAt: schedule.createdAt.toISOString(),
      updatedAt: schedule.updatedAt.toISOString(),
    };
  }

  private toRepertoireServiceContext(
    service: WorshipScheduleService & {
      schedule: WorshipSchedule;
      assignments: Array<{
        teamMember: {
          id: string;
          personId: string;
          person: {
            fullName: string;
            displayName: string | null;
          };
        };
      }>;
    },
  ): RepertoireServiceContext {
    const seenMinisters = new Set<string>();
    const ministers: RepertoireServiceContext['ministers'] = [];
    for (const assignment of service.assignments) {
      if (seenMinisters.has(assignment.teamMember.id)) {
        continue;
      }
      seenMinisters.add(assignment.teamMember.id);
      const display = assignment.teamMember.person.displayName?.trim();
      ministers.push({
        teamMemberId: assignment.teamMember.id,
        personId: assignment.teamMember.personId,
        memberName: display && display.length > 0 ? display : assignment.teamMember.person.fullName,
      });
    }

    return {
      serviceId: service.id,
      scheduleId: service.scheduleId,
      churchId: service.churchId,
      year: service.schedule.year,
      month: service.schedule.month,
      scheduleStatus: service.schedule.status as WorshipScheduleStatus,
      title: service.title,
      serviceDate: this.formatUtcDateToIso(service.serviceDate),
      startTime: service.startTime,
      notes: service.notes,
      ministers,
    };
  }

  private isPrismaUniqueViolation(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }
}
