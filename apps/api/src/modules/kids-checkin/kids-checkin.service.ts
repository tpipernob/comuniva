import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ChurchRole,
  DEFAULT_KIDS_ALERT_DURATION_SECONDS,
  DEFAULT_KIDS_ALERT_PREFIX,
  DEFAULT_KIDS_SESSION_EXTEND_MINUTES,
  ErrorCode,
  GuardianRelationship,
  KIDS_ALERT_COOLDOWN_SECONDS,
  KIDS_AUTO_SESSION_SAFETY_CAP_MINUTES,
  KidsAlertDisplayMode,
  KidsAlertReason,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsRoomCheckinMode,
  KidsSessionCloseReason,
  KidsSessionStatus,
  KidsTeamRole,
  MinistryCode,
  PersonAffiliation,
  calculateAgeInYears,
  computeNextScheduledKidsSession,
  extractChildFirstName,
  formatKidsAlertDisplayMessage,
  formatPickupCode,
  getZonedDateParts,
  isEligibleKidsCheckinChild,
  normalizePersonNameForMatch,
  parseTimeToMinutes,
  slugifyKidsRoomName,
  subtractMinutesFromTime,
  suggestKidsRoomForAge,
  zonedLocalToUtc,
  type ApproveDependentLinkRequestResponseDto,
  type BatchCreateKidsCheckinInput,
  type BatchCreateKidsCheckinResponseDto,
  type BridgePendingAlertDto,
  type ChangeCheckinRoomInput,
  type CheckoutKidsCheckinInput,
  type CloseKidsSessionInput,
  type CreateKidsAlertInput,
  type CreateKidsCheckinInput,
  type CreateKidsRoomInput,
  type CreateKidsServiceScheduleInput,
  type CreateKidsSessionInput,
  type CreateKidsTeamMemberInput,
  type CreatePersonGuardianInput,
  type ExtendKidsSessionInput,
  type KidsActorAccessDto,
  type KidsAlertDto,
  type KidsAlertsResponseDto,
  type KidsCheckinDto,
  type KidsChildGuardianRefDto,
  type KidsChildProfileDto,
  type KidsChildSearchItemDto,
  type KidsChildrenSearchResponseDto,
  type KidsChurchSettingsDto,
  type KidsGuardianCandidatesQuery,
  type KidsGuardianCandidatesResponseDto,
  type KidsRoomDto,
  type KidsRoomsResponseDto,
  type KidsServiceScheduleDto,
  type KidsServiceSchedulesResponseDto,
  type KidsSessionDetailDto,
  type KidsSessionRoomBreakdownDto,
  type KidsSessionSummaryDto,
  type KidsSessionsListResponseDto,
  type KidsTeamMemberDto,
  type KidsTeamResponseDto,
  type ListKidsAlertsQuery,
  type ListKidsSessionsQuery,
  type MyChildCareItemDto,
  type MyChildCheckinDto,
  type MyChildrenCareResponseDto,
  type MyKidsCheckinsResponseDto,
  type MyKidsChildSummaryDto,
  type NextScheduledKidsSessionDto,
  type PendingDependentLinkRequestsResponseDto,
  type PersonGuardianDto,
  type PersonGuardianSummary,
  type PersonSummary,
  type QuickVisitorCheckinInput,
  type SearchKidsChildrenQuery,
  type SeedKidsRoomsResponseDto,
  type UpdateKidsChurchSettingsInput,
  type UpdateKidsRoomInput,
  type UpdateKidsServiceScheduleInput,
  type UpdateKidsTeamMemberInput,
  type UpdateVisitorCheckinInput,
  type UpsertKidsChildProfileInput,
  type UpsertMyChildCareInput,
} from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaChurchAccessAuditAction,
  KidsAlertDisplayMode as PrismaKidsAlertDisplayMode,
  KidsAlertReason as PrismaKidsAlertReason,
  KidsAlertStatus as PrismaKidsAlertStatus,
  KidsCheckinStatus as PrismaKidsCheckinStatus,
  KidsRoomCheckinMode as PrismaKidsRoomCheckinMode,
  KidsSessionCloseReason as PrismaKidsSessionCloseReason,
  KidsSessionStatus as PrismaKidsSessionStatus,
  KidsTeamRole as PrismaKidsTeamRole,
  Prisma,
  type KidsCheckin,
  type KidsCheckinSession,
  type KidsChildProfile,
  type KidsChurchSettings,
  type KidsParentAlert,
  type KidsRoom,
  type KidsServiceSchedule,
  type KidsTeamMember,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleService } from '../people/people.service';
import { DEFAULT_KIDS_ROOMS } from './kids-checkin.presets';

export interface KidsMinistryMembershipSummary {
  personId: string;
  role: KidsTeamRole;
}

export type KidsActorAccess = KidsActorAccessDto;

type AlertWithRoom = KidsParentAlert & { room: { name: string } };

@Injectable()
export class KidsCheckinService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly peopleService: PeopleService,
  ) {}

  async listActiveMinistryMembershipsInChurch(
    churchId: string,
    personIds?: string[],
  ): Promise<KidsMinistryMembershipSummary[]> {
    if (personIds !== undefined && personIds.length === 0) {
      return [];
    }

    const members = await this.prisma.kidsTeamMember.findMany({
      where: {
        churchId,
        isActive: true,
        person: { isActive: true },
        ...(personIds !== undefined ? { personId: { in: personIds } } : {}),
      },
      select: {
        personId: true,
        role: true,
      },
    });

    return members.map((member) => ({
      personId: member.personId,
      role: KidsTeamRole[member.role],
    }));
  }

  // --- Hybrid RBAC (also exported for holyrics-bridge) ---

  async resolveActorAccess(
    actor: AuthenticatedContext,
    options: { includeTeamRole?: boolean } = {},
  ): Promise<KidsActorAccess> {
    const includeTeamRole = options.includeTeamRole ?? true;

    if (actor.role === ChurchRole.ADMIN) {
      const { member, hasKidsDependents } = includeTeamRole
        ? await this.resolveActorTeamAndDependents(actor)
        : { member: null, hasKidsDependents: false };
      return {
        canManageKids: true,
        canOperateKids: true,
        canViewAlerts: true,
        canEditAlertSettings: true,
        hasKidsDependents,
        role: member && member.isActive ? KidsTeamRole[member.role] : null,
      };
    }

    const { member, hasKidsDependents } = await this.resolveActorTeamAndDependents(actor);
    if (!member || !member.isActive) {
      return {
        canManageKids: false,
        canOperateKids: false,
        canViewAlerts: false,
        canEditAlertSettings: false,
        hasKidsDependents,
        role: null,
      };
    }

    const role = KidsTeamRole[member.role];
    if (role === KidsTeamRole.LEADER) {
      return {
        canManageKids: true,
        canOperateKids: true,
        canViewAlerts: true,
        canEditAlertSettings: false,
        hasKidsDependents,
        role,
      };
    }

    if (role === KidsTeamRole.VOLUNTEER) {
      return {
        canManageKids: false,
        canOperateKids: true,
        canViewAlerts: true,
        canEditAlertSettings: false,
        hasKidsDependents,
        role,
      };
    }

    return {
      canManageKids: false,
      canOperateKids: false,
      canViewAlerts: true,
      canEditAlertSettings: false,
      hasKidsDependents,
      role: KidsTeamRole.MEDIA,
    };
  }

  // --- Parent self-service check-ins (/me/checkins) ---

  async listMyChildrenCheckins(actor: AuthenticatedContext): Promise<MyKidsCheckinsResponseDto> {
    const actorPerson = await this.peopleService.resolvePersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!actorPerson) {
      return { activeCheckins: [], recentCheckouts: [], children: [] };
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    const dependentLinks = await this.peopleService.listDependentsForGuardianInChurch(
      actor.churchId,
      actorPerson.id,
    );
    const activeLinks = dependentLinks.filter((link) => link.dependent.isActive);

    if (activeLinks.length === 0) {
      return { activeCheckins: [], recentCheckouts: [], children: [] };
    }

    const childIds = activeLinks.map((link) => link.dependentPersonId);
    const linkByChildId = new Map(activeLinks.map((link) => [link.dependentPersonId, link]));

    await this.reconcileChurchSessions(actor.churchId);

    const [profiles, checkins] = await Promise.all([
      this.prisma.kidsChildProfile.findMany({
        where: {
          churchId: actor.churchId,
          childPersonId: { in: childIds },
        },
      }),
      this.prisma.kidsCheckin.findMany({
        where: {
          churchId: actor.churchId,
          childPersonId: { in: childIds },
          status: { in: [PrismaKidsCheckinStatus.CHECKED_IN, PrismaKidsCheckinStatus.CHECKED_OUT] },
          session: { status: PrismaKidsSessionStatus.OPEN },
        },
        include: {
          session: true,
          room: true,
          alerts: {
            where: {
              status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
            },
            orderBy: [{ triggeredAt: 'desc' }],
            take: 1,
          },
        },
        orderBy: [{ checkedInAt: 'desc' }],
      }),
    ]);

    const profileByChildId = new Map(profiles.map((profile) => [profile.childPersonId, profile]));

    const children: MyKidsChildSummaryDto[] = activeLinks.map((link) => {
      const profile = profileByChildId.get(link.dependentPersonId);
      return {
        childPersonId: link.dependentPersonId,
        fullName: link.dependent.fullName,
        displayName: link.dependent.displayName,
        care: {
          allergies: profile?.allergies ?? null,
          medicalNotes: profile?.medicalNotes ?? null,
          specialNeeds: profile?.specialNeeds ?? null,
        },
      };
    });

    const activeCheckins: MyChildCheckinDto[] = [];
    const recentCheckouts: MyChildCheckinDto[] = [];

    for (const checkin of checkins) {
      const link = linkByChildId.get(checkin.childPersonId);
      if (!link) continue;

      const profile = profileByChildId.get(checkin.childPersonId);
      const activeAlertRecord = checkin.alerts[0] ?? null;

      const dto: MyChildCheckinDto = {
        id: checkin.id,
        sessionId: checkin.sessionId,
        sessionTitle: checkin.session.title,
        sessionDate: this.formatUtcDateToIso(checkin.session.sessionDate),
        sessionStartTime: checkin.session.startTime,
        sessionStatus: KidsSessionStatus[checkin.session.status],
        childPersonId: checkin.childPersonId,
        childFullName: link.dependent.fullName,
        childDisplayName: link.dependent.displayName,
        roomId: checkin.roomId,
        roomName: checkin.room.name,
        checkinMode: KidsRoomCheckinMode[checkin.checkinMode],
        pickupNumber: checkin.pickupNumber,
        pickupCode: checkin.pickupCode,
        status: KidsCheckinStatus[checkin.status],
        droppedOffByName: checkin.droppedOffByName,
        checkedInAt: checkin.checkedInAt.toISOString(),
        checkedOutByName: checkin.checkedOutByName,
        checkedOutAt: checkin.checkedOutAt ? checkin.checkedOutAt.toISOString() : null,
        checkinNotes: checkin.checkinNotes,
        care: {
          allergies: profile?.allergies ?? null,
          medicalNotes: profile?.medicalNotes ?? null,
          specialNeeds: profile?.specialNeeds ?? null,
        },
        activeAlert: activeAlertRecord
          ? {
              id: activeAlertRecord.id,
              status: KidsAlertStatus[activeAlertRecord.status],
              displayMessage: activeAlertRecord.displayMessage,
              triggeredAt: activeAlertRecord.triggeredAt.toISOString(),
              displayedAt: activeAlertRecord.displayedAt
                ? activeAlertRecord.displayedAt.toISOString()
                : null,
            }
          : null,
      };

      if (checkin.status === PrismaKidsCheckinStatus.CHECKED_IN) {
        activeCheckins.push(dto);
      } else {
        recentCheckouts.push(dto);
      }
    }

    return { activeCheckins, recentCheckouts, children };
  }

  // --- Parent self-service care (/me/children/care) ---

  async listMyChildrenCare(actor: AuthenticatedContext): Promise<MyChildrenCareResponseDto> {
    const actorPerson = await this.peopleService.resolvePersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!actorPerson) {
      return { data: [] };
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    const dependentLinks = await this.peopleService.listDependentsForGuardianInChurch(
      actor.churchId,
      actorPerson.id,
    );

    if (dependentLinks.length === 0) {
      return { data: [] };
    }

    const childIds = dependentLinks.map((link) => link.dependentPersonId);
    const profiles = await this.prisma.kidsChildProfile.findMany({
      where: {
        churchId: actor.churchId,
        childPersonId: { in: childIds },
      },
    });
    const profileByChildId = new Map(profiles.map((p) => [p.childPersonId, p]));

    const data: MyChildCareItemDto[] = dependentLinks.map((link) => {
      const profile = profileByChildId.get(link.dependentPersonId);
      return {
        childPersonId: link.dependentPersonId,
        allergies: profile?.allergies ?? null,
        medicalNotes: profile?.medicalNotes ?? null,
        specialNeeds: profile?.specialNeeds ?? null,
        updatedAt: profile ? profile.updatedAt.toISOString() : null,
      };
    });

    return { data };
  }

  async upsertMyChildCare(
    actor: AuthenticatedContext,
    childPersonId: string,
    input: UpsertMyChildCareInput,
  ): Promise<MyChildCareItemDto> {
    const actorPerson = await this.peopleService.resolvePersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!actorPerson) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Complete seu cadastro em Meu Perfil antes de informar cuidados dos filhos.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    const dependentLinks = await this.peopleService.listDependentsForGuardianInChurch(
      actor.churchId,
      actorPerson.id,
    );
    const match = dependentLinks.find((link) => link.dependentPersonId === childPersonId);

    if (!match) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Dependente não encontrado no seu perfil.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!match.dependent.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'O cadastro deste dependente está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    const saved = await this.prisma.kidsChildProfile.upsert({
      where: {
        churchId_childPersonId: {
          churchId: actor.churchId,
          childPersonId,
        },
      },
      create: {
        churchId: actor.churchId,
        childPersonId,
        allergies: input.allergies ?? null,
        medicalNotes: input.medicalNotes ?? null,
        specialNeeds: input.specialNeeds ?? null,
      },
      update: {
        ...(input.allergies !== undefined ? { allergies: input.allergies } : {}),
        ...(input.medicalNotes !== undefined ? { medicalNotes: input.medicalNotes } : {}),
        ...(input.specialNeeds !== undefined ? { specialNeeds: input.specialNeeds } : {}),
      },
    });

    return {
      childPersonId: saved.childPersonId,
      allergies: saved.allergies,
      medicalNotes: saved.medicalNotes,
      specialNeeds: saved.specialNeeds,
      updatedAt: saved.updatedAt.toISOString(),
    };
  }

  // --- Settings (ADMIN-only write) ---

  async getSettings(actor: AuthenticatedContext): Promise<KidsChurchSettingsDto> {
    const access = await this.resolveActorAccess(actor, { includeTeamRole: false });
    if (!access.canOperateKids && !access.canViewAlerts && !access.canEditAlertSettings) {
      this.throwForbidden('Acesso restrito à equipe do Ministério Infantil.');
    }

    return this.getEffectiveSettings(actor.churchId);
  }

  async updateSettings(
    actor: AuthenticatedContext,
    input: UpdateKidsChurchSettingsInput,
  ): Promise<KidsChurchSettingsDto> {
    if (actor.role !== ChurchRole.ADMIN) {
      this.throwForbidden('Apenas administradores podem alterar a privacidade do telão.');
    }

    const saved = await this.prisma.kidsChurchSettings.upsert({
      where: { churchId: actor.churchId },
      create: {
        churchId: actor.churchId,
        alertDisplayMode: input.alertDisplayMode
          ? PrismaKidsAlertDisplayMode[input.alertDisplayMode]
          : PrismaKidsAlertDisplayMode.CODE_ONLY,
        alertPrefix: input.alertPrefix ?? DEFAULT_KIDS_ALERT_PREFIX,
        alertDefaultDurationSeconds:
          input.alertDefaultDurationSeconds ?? DEFAULT_KIDS_ALERT_DURATION_SECONDS,
      },
      update: {
        ...(input.alertDisplayMode !== undefined
          ? { alertDisplayMode: PrismaKidsAlertDisplayMode[input.alertDisplayMode] }
          : {}),
        ...(input.alertPrefix !== undefined ? { alertPrefix: input.alertPrefix } : {}),
        ...(input.alertDefaultDurationSeconds !== undefined
          ? { alertDefaultDurationSeconds: input.alertDefaultDurationSeconds }
          : {}),
      },
    });

    return this.toSettingsDto(saved);
  }

  // --- Team ---

  async listTeam(actor: AuthenticatedContext): Promise<KidsTeamResponseDto> {
    await this.requireManageKids(actor);

    const [members, activePeople] = await Promise.all([
      this.prisma.kidsTeamMember.findMany({
        where: { churchId: actor.churchId },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      }),
      this.peopleService.listActiveSummariesInChurch(actor.churchId),
    ]);

    const activeById = new Map(activePeople.map((person) => [person.id, person]));
    const missingPersonIds = members
      .map((m) => m.personId)
      .filter((personId) => !activeById.has(personId));

    const inactiveSummaries =
      missingPersonIds.length > 0
        ? await this.peopleService.findSummariesByIdsInChurch(actor.churchId, missingPersonIds)
        : [];
    const summaryById = new Map<string, PersonSummary>(activeById);
    for (const summary of inactiveSummaries) {
      summaryById.set(summary.id, summary);
    }
    const existingMemberPersonIds = new Set(members.map((m) => m.personId));

    const memberDtos: KidsTeamMemberDto[] = members
      .map((member) => {
        const person = summaryById.get(member.personId);
        if (!person) return null;
        return this.toTeamMemberDto(member, person);
      })
      .filter((dto): dto is KidsTeamMemberDto => dto !== null)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    const eligiblePeople = activePeople
      .filter((person) => !existingMemberPersonIds.has(person.id))
      .map((person) => ({
        id: person.id,
        fullName: person.fullName,
        displayName: person.displayName,
        phone: person.phone,
        affiliation: person.affiliation,
      }));

    return { members: memberDtos, eligiblePeople };
  }

  async addTeamMember(
    actor: AuthenticatedContext,
    input: CreateKidsTeamMemberInput,
  ): Promise<KidsTeamMemberDto> {
    await this.requireManageKids(actor);

    const nextRole = input.role ? PrismaKidsTeamRole[input.role] : PrismaKidsTeamRole.VOLUNTEER;
    if (nextRole === PrismaKidsTeamRole.LEADER && actor.role !== ChurchRole.ADMIN) {
      this.throwForbidden('Somente administradores podem definir líderes do Ministério Infantil.');
    }

    const person = await this.peopleService.findSummaryByIdInChurch(actor.churchId, input.personId);
    if (!person || !person.isActive) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Pessoa ativa não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    try {
      const created = await this.prisma.kidsTeamMember.create({
        data: {
          churchId: actor.churchId,
          personId: input.personId,
          role: nextRole,
          notes: input.notes ?? null,
          isActive: true,
        },
      });
      await this.recordKidsMinistryAudit(
        actor,
        person.id,
        person.fullName,
        PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
        null,
        created.role,
      );
      return this.toTeamMemberDto(created, person);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Esta pessoa já faz parte da equipe do Ministério Infantil.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async updateTeamMember(
    actor: AuthenticatedContext,
    id: string,
    input: UpdateKidsTeamMemberInput,
  ): Promise<KidsTeamMemberDto> {
    await this.requireManageKids(actor);

    const existing = await this.prisma.kidsTeamMember.findFirst({
      where: { id, churchId: actor.churchId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Integrante da equipe não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (actor.role !== ChurchRole.ADMIN) {
      const isPromotingToLeader =
        input.role === KidsTeamRole.LEADER && existing.role !== PrismaKidsTeamRole.LEADER;
      const isTouchingLeader = existing.role === PrismaKidsTeamRole.LEADER;
      if (isPromotingToLeader || isTouchingLeader) {
        this.throwForbidden(
          'Somente administradores podem promover, alterar ou desativar líderes do Ministério Infantil.',
        );
      }
    }

    const updated = await this.prisma.kidsTeamMember.update({
      where: { id: existing.id },
      data: {
        ...(input.role !== undefined ? { role: PrismaKidsTeamRole[input.role] } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    const person = await this.peopleService.findSummaryByIdInChurch(
      actor.churchId,
      updated.personId,
    );
    if (!person) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    if (!existing.isActive && updated.isActive) {
      await this.recordKidsMinistryAudit(
        actor,
        person.id,
        person.fullName,
        PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
        null,
        updated.role,
      );
    } else if (existing.isActive && !updated.isActive) {
      await this.recordKidsMinistryAudit(
        actor,
        person.id,
        person.fullName,
        PrismaChurchAccessAuditAction.MINISTRY_REMOVED,
        existing.role,
        null,
      );
    } else if (existing.isActive && updated.isActive && existing.role !== updated.role) {
      await this.recordKidsMinistryAudit(
        actor,
        person.id,
        person.fullName,
        PrismaChurchAccessAuditAction.MINISTRY_ROLE_CHANGED,
        existing.role,
        updated.role,
      );
    }

    return this.toTeamMemberDto(updated, person);
  }

  private async recordKidsMinistryAudit(
    actor: AuthenticatedContext,
    personId: string,
    personName: string,
    action: PrismaChurchAccessAuditAction,
    previousMinistryRole: PrismaKidsTeamRole | null,
    newMinistryRole: PrismaKidsTeamRole | null,
  ): Promise<void> {
    if (typeof this.prisma.churchAccessAuditLog?.create !== 'function') {
      return;
    }

    let targetUserId: string | null = null;
    let targetEmail: string | null = null;
    if (typeof this.prisma.person?.findFirst === 'function') {
      const personMeta = await this.prisma.person.findFirst({
        where: { id: personId, churchId: actor.churchId },
        select: { userId: true, email: true },
      });
      targetUserId = personMeta?.userId ?? null;
      targetEmail = personMeta?.email ?? null;
    }

    await this.prisma.churchAccessAuditLog.create({
      data: {
        churchId: actor.churchId,
        actorUserId: actor.userId,
        actorName: actor.userProfile?.name?.trim() || actor.email,
        actorEmail: actor.email,
        targetUserId,
        targetPersonId: personId,
        targetName: personName,
        targetEmail,
        action,
        previousRole: null,
        newRole: null,
        ministry: MinistryCode.KIDS,
        previousMinistryRole,
        newMinistryRole,
      },
    });
  }

  // --- Rooms ---

  async listRooms(actor: AuthenticatedContext): Promise<KidsRoomsResponseDto> {
    const access = await this.resolveActorAccess(actor, { includeTeamRole: false });
    if (!access.canOperateKids && !access.canViewAlerts) {
      this.throwForbidden('Acesso restrito à equipe do Ministério Infantil.');
    }

    const rooms = await this.prisma.kidsRoom.findMany({
      where: { churchId: actor.churchId },
      orderBy: [{ displayOrder: 'asc' }, { minAgeYears: 'asc' }, { name: 'asc' }],
    });

    return { data: rooms.map((room) => this.toRoomDto(room)) };
  }

  async seedDefaultRooms(actor: AuthenticatedContext): Promise<SeedKidsRoomsResponseDto> {
    await this.requireManageKids(actor);

    const existing = await this.prisma.kidsRoom.findMany({
      where: { churchId: actor.churchId },
      select: { slug: true },
    });
    const existingSlugs = new Set(existing.map((room) => room.slug));

    const toCreate = DEFAULT_KIDS_ROOMS.filter((preset) => !existingSlugs.has(preset.slug)).map(
      (preset) => ({
        churchId: actor.churchId,
        name: preset.name,
        slug: preset.slug,
        minAgeYears: preset.minAgeYears,
        maxAgeYears: preset.maxAgeYears,
        displayOrder: preset.displayOrder,
        checkinMode: PrismaKidsRoomCheckinMode[preset.checkinMode],
        isActive: true,
      }),
    );

    let createdCount = 0;
    if (toCreate.length > 0) {
      const result = await this.prisma.kidsRoom.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
      createdCount = result.count;
    }

    const rooms = await this.prisma.kidsRoom.findMany({
      where: { churchId: actor.churchId },
      orderBy: [{ displayOrder: 'asc' }, { minAgeYears: 'asc' }, { name: 'asc' }],
    });

    return {
      createdCount,
      rooms: rooms.map((room) => this.toRoomDto(room)),
    };
  }

  async createRoom(actor: AuthenticatedContext, input: CreateKidsRoomInput): Promise<KidsRoomDto> {
    await this.requireManageKids(actor);

    const slug = slugifyKidsRoomName(input.name);
    if (!slug) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Informe um nome válido para a sala.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    try {
      const created = await this.prisma.kidsRoom.create({
        data: {
          churchId: actor.churchId,
          name: input.name,
          slug,
          minAgeYears: input.minAgeYears,
          maxAgeYears: input.maxAgeYears,
          displayOrder: input.displayOrder ?? 0,
          capacity: input.capacity ?? null,
          notes: input.notes ?? null,
          checkinMode: input.checkinMode
            ? PrismaKidsRoomCheckinMode[input.checkinMode]
            : PrismaKidsRoomCheckinMode.PICKUP_CODE,
          isActive: true,
        },
      });
      return this.toRoomDto(created);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe uma sala com este nome nesta igreja.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async updateRoom(
    actor: AuthenticatedContext,
    id: string,
    input: UpdateKidsRoomInput,
  ): Promise<KidsRoomDto> {
    await this.requireManageKids(actor);

    const existing = await this.prisma.kidsRoom.findFirst({
      where: { id, churchId: actor.churchId },
    });
    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Sala não encontrada.', HttpStatus.NOT_FOUND);
    }

    const nextMinAge = input.minAgeYears ?? existing.minAgeYears;
    const nextMaxAge = input.maxAgeYears ?? existing.maxAgeYears;
    if (nextMaxAge < nextMinAge) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'A idade máxima deve ser maior ou igual à idade mínima.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const nextSlug = input.name !== undefined ? slugifyKidsRoomName(input.name) : undefined;
    if (nextSlug !== undefined && !nextSlug) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Informe um nome válido para a sala.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    try {
      const updated = await this.prisma.kidsRoom.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name, slug: nextSlug } : {}),
          ...(input.minAgeYears !== undefined ? { minAgeYears: input.minAgeYears } : {}),
          ...(input.maxAgeYears !== undefined ? { maxAgeYears: input.maxAgeYears } : {}),
          ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.checkinMode !== undefined
            ? { checkinMode: PrismaKidsRoomCheckinMode[input.checkinMode] }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      return this.toRoomDto(updated);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe uma sala com este nome nesta igreja.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  // --- Children search, care profile & guardian linking ---

  async searchChildren(
    actor: AuthenticatedContext,
    query: SearchKidsChildrenQuery,
  ): Promise<KidsChildrenSearchResponseDto> {
    await this.requireOperateKids(actor);

    const [activePeople, rooms, sessionCheckins, referenceDate] = await Promise.all([
      this.peopleService.listActiveSummariesInChurch(actor.churchId),
      this.prisma.kidsRoom.findMany({
        where: { churchId: actor.churchId, isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { minAgeYears: 'asc' }, { name: 'asc' }],
      }),
      query.sessionId
        ? this.prisma.kidsCheckin.findMany({
            where: {
              churchId: actor.churchId,
              sessionId: query.sessionId,
              status: PrismaKidsCheckinStatus.CHECKED_IN,
            },
            select: { childPersonId: true },
          })
        : Promise.resolve([]),
      this.getReferenceDateForSearch(actor.churchId, query.sessionId),
    ]);

    if (activePeople.length === 0) {
      return { data: [] };
    }

    const personIds = activePeople.map((p) => p.id);
    const [guardianLinks, profiles] = await Promise.all([
      this.peopleService.listGuardiansForDependentsInChurch(actor.churchId, personIds),
      this.prisma.kidsChildProfile.findMany({
        where: { churchId: actor.churchId, childPersonId: { in: personIds } },
      }),
    ]);

    const guardiansByChild = this.groupGuardianRefsByChild(guardianLinks);
    const profileByChild = new Map(profiles.map((p) => [p.childPersonId, p]));
    const checkedInIds = new Set(sessionCheckins.map((c) => c.childPersonId));

    const normalizedSearch = query.search ? normalizePersonNameForMatch(query.search) : '';
    const digitsSearch = query.search ? query.search.replace(/\D/g, '') : '';

    const data: KidsChildSearchItemDto[] = [];
    for (const person of activePeople) {
      const guardians = guardiansByChild.get(person.id) ?? [];
      const profile = profileByChild.get(person.id);
      const ageYears = person.birthDate
        ? calculateAgeInYears(person.birthDate, referenceDate)
        : null;
      const isCheckedInActiveSession = checkedInIds.has(person.id);

      if (
        !isEligibleKidsCheckinChild({
          ageYears,
          hasGuardians: guardians.length > 0,
          hasKidsProfile: profile !== undefined,
          hasUserAccount: person.userId !== null,
          isCheckedInActiveSession,
          rooms,
        })
      ) {
        continue;
      }

      if (normalizedSearch.length > 0 || digitsSearch.length > 0) {
        const matchesChild =
          normalizedSearch.length > 0 &&
          (normalizePersonNameForMatch(person.fullName).includes(normalizedSearch) ||
            (person.displayName
              ? normalizePersonNameForMatch(person.displayName).includes(normalizedSearch)
              : false));
        const matchesGuardian = guardians.some((g) => {
          const nameMatch =
            normalizedSearch.length > 0 &&
            (normalizePersonNameForMatch(g.fullName).includes(normalizedSearch) ||
              (g.displayName
                ? normalizePersonNameForMatch(g.displayName).includes(normalizedSearch)
                : false));
          const phoneMatch =
            digitsSearch.length >= 3 && g.phone
              ? g.phone.replace(/\D/g, '').includes(digitsSearch)
              : false;
          return nameMatch || phoneMatch;
        });

        if (!matchesChild && !matchesGuardian) {
          continue;
        }
      }

      data.push({
        childPersonId: person.id,
        fullName: person.fullName,
        displayName: person.displayName,
        birthDate: person.birthDate,
        ageYears,
        gender: person.gender,
        affiliation: person.affiliation,
        care: {
          allergies: profile?.allergies ?? null,
          medicalNotes: profile?.medicalNotes ?? null,
          specialNeeds: profile?.specialNeeds ?? null,
        },
        defaultRoomId: profile?.defaultRoomId ?? null,
        internalNotes: profile?.internalNotes ?? null,
        suggestedRoomId: suggestKidsRoomForAge(rooms, ageYears, profile?.defaultRoomId),
        isCheckedInActiveSession,
        guardians,
      });
    }

    return { data };
  }

  async upsertChildProfile(
    actor: AuthenticatedContext,
    childPersonId: string,
    input: UpsertKidsChildProfileInput,
  ): Promise<KidsChildProfileDto> {
    await this.requireOperateKids(actor);

    const child = await this.peopleService.findSummaryByIdInChurch(actor.churchId, childPersonId);
    if (!child) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Criança não encontrada.', HttpStatus.NOT_FOUND);
    }

    if (input.defaultRoomId) {
      await this.requireActiveRoom(actor.churchId, input.defaultRoomId);
    }

    const saved = await this.prisma.kidsChildProfile.upsert({
      where: {
        churchId_childPersonId: {
          churchId: actor.churchId,
          childPersonId,
        },
      },
      create: {
        churchId: actor.churchId,
        childPersonId,
        allergies: input.allergies ?? null,
        medicalNotes: input.medicalNotes ?? null,
        specialNeeds: input.specialNeeds ?? null,
        defaultRoomId: input.defaultRoomId ?? null,
        internalNotes: input.internalNotes ?? null,
      },
      update: {
        ...(input.allergies !== undefined ? { allergies: input.allergies } : {}),
        ...(input.medicalNotes !== undefined ? { medicalNotes: input.medicalNotes } : {}),
        ...(input.specialNeeds !== undefined ? { specialNeeds: input.specialNeeds } : {}),
        ...(input.defaultRoomId !== undefined ? { defaultRoomId: input.defaultRoomId } : {}),
        ...(input.internalNotes !== undefined ? { internalNotes: input.internalNotes } : {}),
      },
    });

    return {
      childPersonId: saved.childPersonId,
      allergies: saved.allergies,
      medicalNotes: saved.medicalNotes,
      specialNeeds: saved.specialNeeds,
      defaultRoomId: saved.defaultRoomId,
      internalNotes: saved.internalNotes,
      updatedAt: saved.updatedAt.toISOString(),
    };
  }

  async linkChildGuardian(
    actor: AuthenticatedContext,
    childPersonId: string,
    input: CreatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    await this.requireManageKids(actor);
    return this.peopleService.linkGuardianInChurch(actor.churchId, childPersonId, input);
  }

  async searchGuardianCandidates(
    actor: AuthenticatedContext,
    query: KidsGuardianCandidatesQuery = {},
  ): Promise<KidsGuardianCandidatesResponseDto> {
    await this.requireManageKids(actor);
    const people = await this.peopleService.listActiveSummariesInChurch(
      actor.churchId,
      query.search,
    );
    return {
      data: people.slice(0, 30).map((person) => ({
        id: person.id,
        fullName: person.fullName,
        displayName: person.displayName,
        phone: person.phone,
        affiliation: person.affiliation,
      })),
    };
  }

  async listDependentLinkRequests(
    actor: AuthenticatedContext,
  ): Promise<PendingDependentLinkRequestsResponseDto> {
    await this.requireManageKids(actor);
    return this.peopleService.listPendingDependentLinkRequestsInChurch(actor.churchId);
  }

  async approveDependentLinkRequest(
    actor: AuthenticatedContext,
    requestId: string,
  ): Promise<ApproveDependentLinkRequestResponseDto> {
    await this.requireManageKids(actor);
    return this.peopleService.approveDependentLinkRequestInChurch(
      actor.churchId,
      actor.userId,
      requestId,
    );
  }

  async rejectDependentLinkRequest(actor: AuthenticatedContext, requestId: string): Promise<void> {
    await this.requireManageKids(actor);
    return this.peopleService.rejectDependentLinkRequestInChurch(
      actor.churchId,
      actor.userId,
      requestId,
    );
  }

  // --- Service Schedules & Auto Sessions ---

  async listSchedules(actor: AuthenticatedContext): Promise<KidsServiceSchedulesResponseDto> {
    await this.requireOperateKids(actor);
    const now = new Date();
    const churchTimezone = await this.reconcileChurchSessions(actor.churchId, now);

    const schedules = await this.prisma.kidsServiceSchedule.findMany({
      where: { churchId: actor.churchId },
      orderBy: [{ displayOrder: 'asc' }, { dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });

    const nextScheduledSession = await this.computeNextScheduledForChurch(
      actor.churchId,
      churchTimezone,
      now,
      schedules,
    );

    return {
      data: schedules.map((s) => this.toScheduleDto(s)),
      nextScheduledSession,
      churchTimezone,
    };
  }

  async createSchedule(
    actor: AuthenticatedContext,
    input: CreateKidsServiceScheduleInput,
  ): Promise<KidsServiceScheduleDto> {
    await this.requireManageKids(actor);

    const created = await this.prisma.kidsServiceSchedule.create({
      data: {
        churchId: actor.churchId,
        title: input.title,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        openMinutesBefore: input.openMinutesBefore,
        autoCloseTime: input.autoCloseTime,
        isActive: input.isActive ?? true,
        displayOrder: input.displayOrder ?? 0,
        notes: input.notes ?? null,
      },
    });

    return this.toScheduleDto(created);
  }

  async updateSchedule(
    actor: AuthenticatedContext,
    scheduleId: string,
    input: UpdateKidsServiceScheduleInput,
  ): Promise<KidsServiceScheduleDto> {
    await this.requireManageKids(actor);

    const existing = await this.prisma.kidsServiceSchedule.findFirst({
      where: { id: scheduleId, churchId: actor.churchId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Horário automático não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }

    const nextStartTime = input.startTime ?? existing.startTime;
    const nextOpenMinutesBefore = input.openMinutesBefore ?? existing.openMinutesBefore;
    const nextAutoCloseTime = input.autoCloseTime ?? existing.autoCloseTime;

    if (parseTimeToMinutes(nextAutoCloseTime) <= parseTimeToMinutes(nextStartTime)) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'O horário de encerramento deve ser posterior ao horário do culto.',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (parseTimeToMinutes(nextStartTime) - nextOpenMinutesBefore < 0) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'A abertura da recepção deve permanecer no mesmo dia (a partir de 00:00).',
        HttpStatus.BAD_REQUEST,
      );
    }

    const updated = await this.prisma.kidsServiceSchedule.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.dayOfWeek !== undefined ? { dayOfWeek: input.dayOfWeek } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.openMinutesBefore !== undefined
          ? { openMinutesBefore: input.openMinutesBefore }
          : {}),
        ...(input.autoCloseTime !== undefined ? { autoCloseTime: input.autoCloseTime } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    return this.toScheduleDto(updated);
  }

  async deleteSchedule(actor: AuthenticatedContext, scheduleId: string): Promise<void> {
    await this.requireManageKids(actor);

    const existing = await this.prisma.kidsServiceSchedule.findFirst({
      where: { id: scheduleId, churchId: actor.churchId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Horário automático não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.kidsServiceSchedule.delete({ where: { id: existing.id } });
  }

  async openScheduledSessionNow(
    actor: AuthenticatedContext,
    scheduleId: string,
  ): Promise<KidsSessionSummaryDto> {
    await this.requireOperateKids(actor);
    const now = new Date();
    const churchTimezone = await this.reconcileChurchSessions(actor.churchId, now);

    const schedule = await this.prisma.kidsServiceSchedule.findFirst({
      where: { id: scheduleId, churchId: actor.churchId, isActive: true },
    });
    if (!schedule) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Horário automático ativo não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }

    const nextOccurrence = computeNextScheduledKidsSession(
      [schedule],
      now,
      churchTimezone,
      new Set(),
    );
    if (!nextOccurrence) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Não há ocorrência disponível para abrir neste horário.',
        HttpStatus.CONFLICT,
      );
    }

    if (!nextOccurrence.isToday) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'A abertura antecipada está disponível apenas no dia do culto.',
        HttpStatus.CONFLICT,
      );
    }

    const sessionDateUtc = this.parseDateOnlyToUtc(nextOccurrence.sessionDate);
    const existing = await this.prisma.kidsCheckinSession.findFirst({
      where: {
        churchId: actor.churchId,
        scheduleId: schedule.id,
        sessionDate: sessionDateUtc,
      },
    });
    if (existing) {
      if (existing.status === PrismaKidsSessionStatus.OPEN) {
        return this.buildSessionSummaryForSingle(actor.churchId, existing, now);
      }
      throw new AppException(
        ErrorCode.CONFLICT,
        'Este culto já foi encerrado nesta data e não pode ser reaberto automaticamente.',
        HttpStatus.CONFLICT,
      );
    }

    const scheduledCloseAt = new Date(nextOccurrence.scheduledCloseAt);
    const safetyCloseAt = new Date(
      scheduledCloseAt.getTime() + KIDS_AUTO_SESSION_SAFETY_CAP_MINUTES * 60_000,
    );

    try {
      const created = await this.prisma.kidsCheckinSession.create({
        data: {
          churchId: actor.churchId,
          scheduleId: schedule.id,
          title: schedule.title,
          sessionDate: sessionDateUtc,
          startTime: schedule.startTime,
          autoCloseTime: schedule.autoCloseTime,
          scheduledCloseAt,
          safetyCloseAt,
          openedAutomatically: false,
          notes: schedule.notes,
          status: PrismaKidsSessionStatus.OPEN,
          nextPickupNumber: 1,
          openedByUserId: actor.userId,
        },
      });
      return this.buildSessionSummary(created, [], new Map(), new Map(), 0, now, {
        schedule,
        churchTimezone,
      });
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
      const raced = await this.prisma.kidsCheckinSession.findFirst({
        where: {
          churchId: actor.churchId,
          scheduleId: schedule.id,
          sessionDate: sessionDateUtc,
        },
      });
      if (raced && raced.status === PrismaKidsSessionStatus.OPEN) {
        return this.buildSessionSummaryForSingle(actor.churchId, raced, now);
      }
      throw new AppException(
        ErrorCode.CONFLICT,
        'Este culto já foi encerrado nesta data e não pode ser reaberto automaticamente.',
        HttpStatus.CONFLICT,
      );
    }
  }

  async extendSession(
    actor: AuthenticatedContext,
    sessionId: string,
    input: ExtendKidsSessionInput,
  ): Promise<KidsSessionSummaryDto> {
    await this.requireOperateKids(actor);

    const session = await this.prisma.kidsCheckinSession.findFirst({
      where: { id: sessionId, churchId: actor.churchId },
    });
    if (!session) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Sessão de check-in não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (session.status === PrismaKidsSessionStatus.CLOSED) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Não é possível prorrogar uma sessão já encerrada.',
        HttpStatus.CONFLICT,
      );
    }

    const now = new Date();
    const minutes = input.minutes ?? DEFAULT_KIDS_SESSION_EXTEND_MINUTES;
    const baseMs =
      session.scheduledCloseAt && session.scheduledCloseAt.getTime() > now.getTime()
        ? session.scheduledCloseAt.getTime()
        : now.getTime();
    const nextScheduledCloseAt = new Date(baseMs + minutes * 60_000);
    const nextSafetyCloseAt = new Date(
      nextScheduledCloseAt.getTime() + KIDS_AUTO_SESSION_SAFETY_CAP_MINUTES * 60_000,
    );
    const churchTimezone = await this.getChurchTimezone(actor.churchId);
    const nextParts = getZonedDateParts(nextScheduledCloseAt, churchTimezone);
    const nextAutoCloseTime = `${String(Math.floor(nextParts.minutesOfDay / 60)).padStart(2, '0')}:${String(nextParts.minutesOfDay % 60).padStart(2, '0')}`;

    const updated = await this.prisma.kidsCheckinSession.update({
      where: { id: session.id },
      data: {
        autoCloseTime: nextAutoCloseTime,
        scheduledCloseAt: nextScheduledCloseAt,
        safetyCloseAt: nextSafetyCloseAt,
        extendedMinutesTotal: { increment: minutes },
      },
    });

    return this.buildSessionSummaryForSingle(actor.churchId, updated, now);
  }

  // --- Sessions ---

  async listSessions(
    actor: AuthenticatedContext,
    query: ListKidsSessionsQuery = {},
  ): Promise<KidsSessionsListResponseDto> {
    const access = await this.resolveActorAccess(actor, { includeTeamRole: false });
    if (!access.canOperateKids && !access.canViewAlerts) {
      this.throwForbidden('Acesso restrito à equipe do Ministério Infantil.');
    }

    const now = new Date();
    const churchTimezone = await this.reconcileChurchSessions(actor.churchId, now);

    const [sessions, nextScheduledSession] = await Promise.all([
      this.prisma.kidsCheckinSession.findMany({
        where: {
          churchId: actor.churchId,
          ...(query.includeHidden ? {} : { isHiddenFromHistory: false }),
        },
        orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
      }),
      this.computeNextScheduledForChurch(actor.churchId, churchTimezone, now),
    ]);

    if (sessions.length === 0) {
      return { data: [], nextScheduledSession, churchTimezone };
    }

    const sessionIds = sessions.map((s) => s.id);
    const scheduleIds = Array.from(
      new Set(sessions.map((s) => s.scheduleId).filter((id): id is string => id !== null)),
    );
    const [checkins, rooms, activeAlerts, linkedSchedules] = await Promise.all([
      this.prisma.kidsCheckin.findMany({
        where: { churchId: actor.churchId, sessionId: { in: sessionIds } },
        select: {
          sessionId: true,
          roomId: true,
          status: true,
          childPersonId: true,
          checkinMode: true,
        },
      }),
      this.prisma.kidsRoom.findMany({
        where: { churchId: actor.churchId },
        orderBy: [{ displayOrder: 'asc' }, { minAgeYears: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.kidsParentAlert.findMany({
        where: {
          churchId: actor.churchId,
          sessionId: { in: sessionIds },
          status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
        },
        select: { sessionId: true },
      }),
      scheduleIds.length > 0
        ? this.prisma.kidsServiceSchedule.findMany({
            where: { churchId: actor.churchId, id: { in: scheduleIds } },
          })
        : Promise.resolve([]),
    ]);

    const scheduleById = new Map(linkedSchedules.map((s) => [s.id, s]));

    const childIds = Array.from(new Set(checkins.map((c) => c.childPersonId)));
    const childSummaries = await this.peopleService.findSummariesByIdsInChurch(
      actor.churchId,
      childIds,
    );
    const summaryById = new Map(childSummaries.map((s) => [s.id, s]));
    const roomById = new Map(rooms.map((r) => [r.id, r]));

    const checkinsBySession = new Map<string, typeof checkins>();
    for (const checkin of checkins) {
      const list = checkinsBySession.get(checkin.sessionId);
      if (list) {
        list.push(checkin);
      } else {
        checkinsBySession.set(checkin.sessionId, [checkin]);
      }
    }

    const activeAlertCountBySession = new Map<string, number>();
    for (const alert of activeAlerts) {
      activeAlertCountBySession.set(
        alert.sessionId,
        (activeAlertCountBySession.get(alert.sessionId) ?? 0) + 1,
      );
    }

    const data = sessions.map((session) => {
      const sessionCheckins = checkinsBySession.get(session.id) ?? [];
      const pendingCount = activeAlertCountBySession.get(session.id) ?? 0;
      return this.buildSessionSummary(
        session,
        sessionCheckins,
        summaryById,
        roomById,
        pendingCount,
        now,
        {
          schedule: session.scheduleId ? (scheduleById.get(session.scheduleId) ?? null) : null,
          churchTimezone,
        },
      );
    });

    if (query.includeActiveDetail && access.canOperateKids) {
      const openSession = sessions.find((s) => s.status === PrismaKidsSessionStatus.OPEN);
      if (openSession) {
        const initialDetail = await this.buildSessionDetailForSession(
          actor.churchId,
          openSession,
          rooms,
          now,
          {
            churchTimezone,
            schedule: openSession.scheduleId
              ? (scheduleById.get(openSession.scheduleId) ?? null)
              : null,
          },
        );
        return { data, initialDetail, nextScheduledSession, churchTimezone };
      }
    }

    return { data, nextScheduledSession, churchTimezone };
  }

  async openSession(
    actor: AuthenticatedContext,
    input: CreateKidsSessionInput,
  ): Promise<KidsSessionSummaryDto> {
    await this.requireOperateKids(actor);

    const now = new Date();
    let scheduledCloseAt: Date | null = null;
    let safetyCloseAt: Date | null = null;
    if (input.autoCloseTime) {
      const churchTimezone = await this.getChurchTimezone(actor.churchId);
      scheduledCloseAt = zonedLocalToUtc(input.sessionDate, input.autoCloseTime, churchTimezone);
      safetyCloseAt = new Date(
        scheduledCloseAt.getTime() + KIDS_AUTO_SESSION_SAFETY_CAP_MINUTES * 60_000,
      );
    }

    const created = await this.prisma.kidsCheckinSession.create({
      data: {
        churchId: actor.churchId,
        title: input.title,
        sessionDate: this.parseDateOnlyToUtc(input.sessionDate),
        startTime: input.startTime ?? null,
        autoCloseTime: input.autoCloseTime ?? null,
        scheduledCloseAt,
        safetyCloseAt,
        openedAutomatically: false,
        notes: input.notes ?? null,
        status: PrismaKidsSessionStatus.OPEN,
        nextPickupNumber: 1,
        openedByUserId: actor.userId,
      },
    });

    return this.buildSessionSummary(created, [], new Map(), new Map(), 0, now);
  }

  async getSessionDetail(
    actor: AuthenticatedContext,
    sessionId: string,
  ): Promise<KidsSessionDetailDto> {
    await this.requireOperateKids(actor);
    const now = new Date();
    await this.reconcileChurchSessions(actor.churchId, now);

    const session = await this.prisma.kidsCheckinSession.findFirst({
      where: { id: sessionId, churchId: actor.churchId },
    });
    if (!session) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Sessão de check-in não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.buildSessionDetailForSession(actor.churchId, session, undefined, now);
  }

  private async buildSessionDetailForSession(
    churchId: string,
    session: KidsCheckinSession,
    preloadedRooms?: KidsRoom[],
    now = new Date(),
    scheduleContext?: { churchTimezone?: string; schedule?: KidsServiceSchedule | null },
  ): Promise<KidsSessionDetailDto> {
    const sessionId = session.id;
    const [rooms, checkins, alerts, churchTimezone, schedule] = await Promise.all([
      preloadedRooms
        ? Promise.resolve(preloadedRooms)
        : this.prisma.kidsRoom.findMany({
            where: { churchId },
            orderBy: [{ displayOrder: 'asc' }, { minAgeYears: 'asc' }, { name: 'asc' }],
          }),
      this.prisma.kidsCheckin.findMany({
        where: { churchId, sessionId },
        orderBy: [{ pickupNumber: 'asc' }, { checkedInAt: 'asc' }],
      }),
      this.prisma.kidsParentAlert.findMany({
        where: {
          churchId,
          sessionId,
          status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
        },
        include: { room: { select: { name: true } } },
        orderBy: [{ triggeredAt: 'desc' }],
      }),
      scheduleContext?.churchTimezone
        ? Promise.resolve(scheduleContext.churchTimezone)
        : this.getChurchTimezone(churchId),
      scheduleContext && scheduleContext.schedule !== undefined
        ? Promise.resolve(scheduleContext.schedule)
        : session.scheduleId
          ? this.prisma.kidsServiceSchedule.findFirst({
              where: { id: session.scheduleId, churchId },
            })
          : Promise.resolve(null),
    ]);

    const childIds = Array.from(new Set(checkins.map((c) => c.childPersonId)));
    const [childSummaries, guardianLinks, profiles] = await Promise.all([
      this.peopleService.findSummariesByIdsInChurch(churchId, childIds),
      this.peopleService.listGuardiansForDependentsInChurch(churchId, childIds),
      childIds.length > 0
        ? this.prisma.kidsChildProfile.findMany({
            where: { churchId, childPersonId: { in: childIds } },
          })
        : Promise.resolve([]),
    ]);

    const summaryById = new Map(childSummaries.map((s) => [s.id, s]));
    const guardiansByChild = this.groupGuardianRefsByChild(guardianLinks);
    const profileByChild = new Map(profiles.map((p) => [p.childPersonId, p]));
    const roomById = new Map(rooms.map((r) => [r.id, r]));
    const activeAlertByCheckin = new Map<string, KidsAlertDto>();
    const activeAlertDtos = alerts.map((alert) => this.toAlertDto(alert, false));
    for (const alertDto of activeAlertDtos) {
      if (!activeAlertByCheckin.has(alertDto.checkinId)) {
        activeAlertByCheckin.set(alertDto.checkinId, alertDto);
      }
    }

    const sessionDateIso = this.formatUtcDateToIso(session.sessionDate);
    const checkinDtos: KidsCheckinDto[] = checkins
      .map((checkin) => {
        const child = summaryById.get(checkin.childPersonId);
        const room = roomById.get(checkin.roomId);
        if (!child || !room) return null;
        return this.toCheckinDto({
          checkin,
          child,
          roomName: room.name,
          profile: profileByChild.get(child.id) ?? null,
          guardians: guardiansByChild.get(child.id) ?? [],
          referenceDate: sessionDateIso,
          activeAlert: activeAlertByCheckin.get(checkin.id) ?? null,
        });
      })
      .filter((item): item is KidsCheckinDto => item !== null);

    return {
      session: this.buildSessionSummary(
        session,
        checkins,
        summaryById,
        roomById,
        alerts.length,
        now,
        { schedule, churchTimezone },
      ),
      rooms: rooms.map((r) => this.toRoomDto(r)),
      checkins: checkinDtos,
      activeAlerts: activeAlertDtos,
    };
  }

  async closeSession(
    actor: AuthenticatedContext,
    sessionId: string,
    input: CloseKidsSessionInput,
  ): Promise<KidsSessionSummaryDto> {
    await this.requireOperateKids(actor);

    const session = await this.prisma.kidsCheckinSession.findFirst({
      where: { id: sessionId, churchId: actor.churchId },
    });
    if (!session) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Sessão de check-in não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (session.status === PrismaKidsSessionStatus.CLOSED) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Esta sessão já está encerrada.',
        HttpStatus.CONFLICT,
      );
    }

    const pendingPickupCount = await this.prisma.kidsCheckin.count({
      where: {
        churchId: actor.churchId,
        sessionId,
        status: PrismaKidsCheckinStatus.CHECKED_IN,
        checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
      },
    });

    if (pendingPickupCount > 0 && input.forceCloseWithActiveCheckins !== true) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Ainda há ${pendingPickupCount} criança(s) sem retirada registrada neste culto. Confirme para encerrar mesmo assim.`,
        HttpStatus.CONFLICT,
        { reason: 'SESSION_HAS_ACTIVE_CHECKINS', activeCount: pendingPickupCount },
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const validCheckinsCount = await tx.kidsCheckin.count({
        where: {
          churchId: actor.churchId,
          sessionId,
          status: { in: [PrismaKidsCheckinStatus.CHECKED_IN, PrismaKidsCheckinStatus.CHECKED_OUT] },
        },
      });

      const closed = await tx.kidsCheckinSession.update({
        where: { id: session.id },
        data: {
          status: PrismaKidsSessionStatus.CLOSED,
          closedAt: now,
          closedByUserId: actor.userId,
          closeReason: PrismaKidsSessionCloseReason.MANUAL,
          isHiddenFromHistory: session.scheduleId !== null && validCheckinsCount === 0,
        },
      });

      await tx.kidsParentAlert.updateMany({
        where: {
          churchId: actor.churchId,
          sessionId: session.id,
          status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
        },
        data: {
          status: PrismaKidsAlertStatus.CANCELLED,
          resolvedAt: now,
          resolvedByUserId: actor.userId,
        },
      });

      return closed;
    });

    return this.buildSessionSummaryForSingle(actor.churchId, updated, now);
  }

  async cancelSessionOpening(actor: AuthenticatedContext, sessionId: string): Promise<void> {
    await this.requireOperateKids(actor);

    const session = await this.prisma.kidsCheckinSession.findFirst({
      where: { id: sessionId, churchId: actor.churchId },
    });
    if (!session) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Sessão de check-in não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (session.status !== PrismaKidsSessionStatus.OPEN) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Apenas sessões abertas podem ter a abertura cancelada.',
        HttpStatus.CONFLICT,
      );
    }

    const [validCheckinsCount, churchTimezone, schedule] = await Promise.all([
      this.prisma.kidsCheckin.count({
        where: {
          churchId: actor.churchId,
          sessionId: session.id,
          status: { in: [PrismaKidsCheckinStatus.CHECKED_IN, PrismaKidsCheckinStatus.CHECKED_OUT] },
        },
      }),
      this.getChurchTimezone(actor.churchId),
      session.scheduleId
        ? this.prisma.kidsServiceSchedule.findFirst({
            where: { id: session.scheduleId, churchId: actor.churchId },
          })
        : Promise.resolve(null),
    ]);

    if (validCheckinsCount > 0) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Não é possível cancelar a abertura porque já existem crianças registradas neste culto. Use "Encerrar culto".',
        HttpStatus.CONFLICT,
      );
    }

    const { canCancelOpening } = this.computeSessionCancelOpeningInfo({
      session,
      totalValidCheckinsCount: validCheckinsCount,
      schedule,
      churchTimezone,
      now: new Date(),
    });

    if (!canCancelOpening) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'O horário de abertura automática já iniciou. Use "Encerrar culto".',
        HttpStatus.CONFLICT,
      );
    }

    await this.prisma.kidsCheckinSession.delete({ where: { id: session.id } });
  }

  // --- Check-in / Check-out ---

  async createCheckin(
    actor: AuthenticatedContext,
    sessionId: string,
    input: CreateKidsCheckinInput,
  ): Promise<KidsCheckinDto> {
    await this.requireOperateKids(actor);

    const [session, room, child] = await Promise.all([
      this.requireOpenSession(actor.churchId, sessionId),
      this.requireActiveRoom(actor.churchId, input.roomId),
      this.peopleService.findSummaryByIdInChurch(actor.churchId, input.childPersonId),
    ]);

    if (!child || !child.isActive) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Criança ativa não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const created = await this.createCheckinAtomic(actor, session.id, room.id, child.id, {
      checkinMode: room.checkinMode,
      droppedOffByPersonId: input.droppedOffByPersonId ?? null,
      droppedOffByName: input.droppedOffByName ?? null,
      checkinNotes: input.checkinNotes ?? null,
    });

    const [profile, guardianLinks] = await Promise.all([
      this.prisma.kidsChildProfile.findUnique({
        where: {
          churchId_childPersonId: { churchId: actor.churchId, childPersonId: child.id },
        },
      }),
      this.peopleService.listGuardiansForDependentsInChurch(actor.churchId, [child.id]),
    ]);

    return this.toCheckinDto({
      checkin: created,
      child,
      roomName: room.name,
      profile,
      guardians: this.groupGuardianRefsByChild(guardianLinks).get(child.id) ?? [],
      referenceDate: this.formatUtcDateToIso(session.sessionDate),
      activeAlert: null,
    });
  }

  async batchCreateCheckins(
    actor: AuthenticatedContext,
    sessionId: string,
    input: BatchCreateKidsCheckinInput,
  ): Promise<BatchCreateKidsCheckinResponseDto> {
    await this.requireOperateKids(actor);

    const [session, room, children] = await Promise.all([
      this.requireOpenSession(actor.churchId, sessionId),
      this.requireActiveRoom(actor.churchId, input.roomId),
      this.peopleService.findSummariesByIdsInChurch(actor.churchId, input.childPersonIds),
    ]);

    if (room.checkinMode !== PrismaKidsRoomCheckinMode.ATTENDANCE) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Check-in em lote está disponível apenas para salas em modo Chamada.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const activeChildById = new Map(children.filter((c) => c.isActive).map((c) => [c.id, c]));
    const missingChildId = input.childPersonIds.find((id) => !activeChildById.has(id));
    if (missingChildId) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Uma ou mais crianças selecionadas não foram encontradas ou estão inativas.',
        HttpStatus.NOT_FOUND,
      );
    }

    let createdCheckins: KidsCheckin[] = [];
    let skippedAlreadyCheckedInIds: string[] = [];

    try {
      const txResult = await this.prisma.$transaction(async (tx) => {
        const existingActive = await tx.kidsCheckin.findMany({
          where: {
            churchId: actor.churchId,
            sessionId: session.id,
            childPersonId: { in: input.childPersonIds },
            status: PrismaKidsCheckinStatus.CHECKED_IN,
          },
          select: { childPersonId: true },
        });

        const existingSet = new Set(existingActive.map((item) => item.childPersonId));
        const toCreateIds = input.childPersonIds.filter((id) => !existingSet.has(id));
        const skippedIds = input.childPersonIds.filter((id) => existingSet.has(id));

        if (toCreateIds.length === 0) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Todas as crianças selecionadas já estão presentes neste culto.',
            HttpStatus.CONFLICT,
          );
        }

        const created: KidsCheckin[] = [];
        for (const childPersonId of toCreateIds) {
          const record = await tx.kidsCheckin.create({
            data: {
              churchId: actor.churchId,
              sessionId: session.id,
              childPersonId,
              roomId: room.id,
              checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
              pickupNumber: null,
              pickupCode: null,
              status: PrismaKidsCheckinStatus.CHECKED_IN,
              droppedOffByPersonId: null,
              droppedOffByName: null,
              checkedInByUserId: actor.userId,
              checkinNotes: input.checkinNotes ?? null,
            },
          });
          created.push(record);
        }

        return { created, skippedIds };
      });
      createdCheckins = txResult.created;
      skippedAlreadyCheckedInIds = txResult.skippedIds;
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Uma ou mais crianças selecionadas acabaram de ser registradas por outro voluntário. Tente novamente.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }

    const createdChildIds = createdCheckins.map((c) => c.childPersonId);
    const [profiles, guardianLinks] = await Promise.all([
      this.prisma.kidsChildProfile.findMany({
        where: {
          churchId: actor.churchId,
          childPersonId: { in: createdChildIds },
        },
      }),
      this.peopleService.listGuardiansForDependentsInChurch(actor.churchId, createdChildIds),
    ]);

    const profileByChildId = new Map(profiles.map((p) => [p.childPersonId, p]));
    const guardiansByChildId = this.groupGuardianRefsByChild(guardianLinks);
    const referenceDate = this.formatUtcDateToIso(session.sessionDate);

    return {
      created: createdCheckins.map((checkin) =>
        this.toCheckinDto({
          checkin,
          child: activeChildById.get(checkin.childPersonId)!,
          roomName: room.name,
          profile: profileByChildId.get(checkin.childPersonId) ?? null,
          guardians: guardiansByChildId.get(checkin.childPersonId) ?? [],
          referenceDate,
          activeAlert: null,
        }),
      ),
      skippedAlreadyCheckedInIds,
    };
  }

  async quickVisitorCheckin(
    actor: AuthenticatedContext,
    sessionId: string,
    input: QuickVisitorCheckinInput,
  ): Promise<KidsCheckinDto> {
    await this.requireOperateKids(actor);

    const [session, room] = await Promise.all([
      this.requireOpenSession(actor.churchId, sessionId),
      this.requireActiveRoom(actor.churchId, input.roomId),
    ]);

    const hasGuardian = Boolean(input.guardianFullName && input.guardianFullName.trim().length > 0);
    if (room.checkinMode === PrismaKidsRoomCheckinMode.PICKUP_CODE && !hasGuardian) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'O nome do responsável é obrigatório para salas com código de retirada.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const sessionDateIso = this.formatUtcDateToIso(session.sessionDate);
    const derivedBirthDate =
      input.childBirthDate ??
      (input.childApproximateAgeYears !== undefined && input.childApproximateAgeYears !== null
        ? this.subtractYearsIso(sessionDateIso, input.childApproximateAgeYears)
        : null);

    const affiliation = input.affiliation ?? PersonAffiliation.VISITOR;

    const child = await this.peopleService.createPersonForModule(actor.churchId, {
      fullName: input.childFullName,
      displayName: input.childDisplayName ?? null,
      birthDate: derivedBirthDate,
      gender: input.childGender ?? null,
      affiliation,
      userId: null,
    });

    let guardian: PersonSummary | null = null;
    const guardians: KidsChildGuardianRefDto[] = [];
    if (hasGuardian) {
      guardian = await this.peopleService.createPersonForModule(actor.churchId, {
        fullName: input.guardianFullName!.trim(),
        phone: input.guardianPhone ?? null,
        affiliation,
        userId: null,
      });

      const guardianLink = await this.peopleService.linkGuardianInChurch(actor.churchId, child.id, {
        guardianPersonId: guardian.id,
        relationship: input.guardianRelationship ?? GuardianRelationship.PARENT,
        isPrimary: true,
        canPickup: true,
      });

      guardians.push({
        linkId: guardianLink.id,
        guardianPersonId: guardian.id,
        fullName: guardian.fullName,
        displayName: guardian.displayName,
        phone: guardian.phone,
        relationship:
          guardianLink.relationship ?? input.guardianRelationship ?? GuardianRelationship.PARENT,
        isPrimary: guardianLink.isPrimary ?? true,
        canPickup: guardianLink.canPickup ?? true,
      });
    }

    const hasCare = Boolean(input.allergies || input.medicalNotes || input.specialNeeds);
    const profile = hasCare
      ? await this.prisma.kidsChildProfile.create({
          data: {
            churchId: actor.churchId,
            childPersonId: child.id,
            allergies: input.allergies ?? null,
            medicalNotes: input.medicalNotes ?? null,
            specialNeeds: input.specialNeeds ?? null,
          },
        })
      : null;

    const created = await this.createCheckinAtomic(actor, session.id, room.id, child.id, {
      checkinMode: room.checkinMode,
      droppedOffByPersonId: guardian?.id ?? null,
      droppedOffByName: guardian?.fullName ?? null,
      checkinNotes: input.checkinNotes ?? null,
    });

    return this.toCheckinDto({
      checkin: created,
      child,
      roomName: room.name,
      profile,
      guardians,
      referenceDate: sessionDateIso,
      activeAlert: null,
    });
  }

  async changeCheckinRoom(
    actor: AuthenticatedContext,
    checkinId: string,
    input: ChangeCheckinRoomInput,
  ): Promise<KidsCheckinDto> {
    await this.requireOperateKids(actor);

    const existing = await this.requireActiveCheckin(actor.churchId, checkinId);
    const room = await this.requireActiveRoom(actor.churchId, input.roomId);

    const updated =
      room.checkinMode === PrismaKidsRoomCheckinMode.PICKUP_CODE && existing.pickupNumber === null
        ? await this.prisma.$transaction(async (tx) => {
            const updatedSession = await tx.kidsCheckinSession.update({
              where: { id: existing.sessionId },
              data: { nextPickupNumber: { increment: 1 } },
              select: { nextPickupNumber: true },
            });
            const pickupNumber = updatedSession.nextPickupNumber - 1;
            return tx.kidsCheckin.update({
              where: { id: existing.id },
              data: {
                roomId: room.id,
                checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
                pickupNumber,
                pickupCode: formatPickupCode(pickupNumber),
              },
            });
          })
        : await this.prisma.kidsCheckin.update({
            where: { id: existing.id },
            data: {
              roomId: room.id,
              checkinMode: room.checkinMode,
            },
          });

    return this.hydrateCheckinDto(actor.churchId, updated);
  }

  async updateVisitorCheckin(
    actor: AuthenticatedContext,
    checkinId: string,
    input: UpdateVisitorCheckinInput,
  ): Promise<KidsCheckinDto> {
    await this.requireOperateKids(actor);

    const existing = await this.requireActiveCheckin(actor.churchId, checkinId);
    const [session, child, guardianLinks] = await Promise.all([
      this.prisma.kidsCheckinSession.findFirst({
        where: { id: existing.sessionId, churchId: actor.churchId },
      }),
      this.peopleService.findSummaryByIdInChurch(actor.churchId, existing.childPersonId),
      this.peopleService.listGuardiansForDependentsInChurch(actor.churchId, [
        existing.childPersonId,
      ]),
    ]);

    if (!session || !child) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Registro de check-in não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (child.affiliation !== PersonAffiliation.VISITOR) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Apenas check-ins de crianças visitantes podem ser editados.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (input.roomId !== undefined && input.roomId !== existing.roomId) {
      await this.requireActiveRoom(actor.churchId, input.roomId);
    }

    const sessionDateIso = this.formatUtcDateToIso(session.sessionDate);
    const hasChildBirthDateChange =
      input.childBirthDate !== undefined || input.childApproximateAgeYears !== undefined;
    const nextBirthDate =
      input.childBirthDate !== undefined
        ? input.childBirthDate
        : input.childApproximateAgeYears !== undefined
          ? input.childApproximateAgeYears === null
            ? null
            : this.subtractYearsIso(sessionDateIso, input.childApproximateAgeYears)
          : undefined;

    if (
      input.childFullName !== undefined ||
      input.childDisplayName !== undefined ||
      input.childGender !== undefined ||
      hasChildBirthDateChange
    ) {
      await this.peopleService.updatePersonBasicForModule(actor.churchId, child.id, {
        ...(input.childFullName !== undefined ? { fullName: input.childFullName } : {}),
        ...(input.childDisplayName !== undefined ? { displayName: input.childDisplayName } : {}),
        ...(input.childGender !== undefined ? { gender: input.childGender } : {}),
        ...(nextBirthDate !== undefined ? { birthDate: nextBirthDate } : {}),
      });
    }

    if (input.allergies !== undefined) {
      await this.prisma.kidsChildProfile.upsert({
        where: {
          churchId_childPersonId: {
            churchId: actor.churchId,
            childPersonId: child.id,
          },
        },
        create: {
          churchId: actor.churchId,
          childPersonId: child.id,
          allergies: input.allergies,
        },
        update: {
          allergies: input.allergies,
        },
      });
    }

    const primaryLink = guardianLinks.find((g) => g.isPrimary) ?? guardianLinks[0] ?? null;
    let updatedDroppedOffByName: string | undefined;

    if (
      input.guardianFullName !== undefined ||
      input.guardianPhone !== undefined ||
      input.guardianRelationship !== undefined
    ) {
      if (primaryLink) {
        if (
          (input.guardianFullName !== undefined || input.guardianPhone !== undefined) &&
          primaryLink.guardian.affiliation === PersonAffiliation.VISITOR
        ) {
          await this.peopleService.updatePersonBasicForModule(
            actor.churchId,
            primaryLink.guardianPersonId,
            {
              ...(input.guardianFullName !== undefined ? { fullName: input.guardianFullName } : {}),
              ...(input.guardianPhone !== undefined ? { phone: input.guardianPhone } : {}),
            },
          );
          if (
            input.guardianFullName !== undefined &&
            existing.droppedOffByPersonId === primaryLink.guardianPersonId
          ) {
            updatedDroppedOffByName = input.guardianFullName;
          }
        }

        if (input.guardianRelationship !== undefined) {
          await this.peopleService.updateGuardianLink(actor.churchId, child.id, primaryLink.id, {
            relationship: input.guardianRelationship,
          });
        }
      } else if (input.guardianFullName !== undefined) {
        const createdGuardian = await this.peopleService.createPersonForModule(actor.churchId, {
          fullName: input.guardianFullName,
          phone: input.guardianPhone ?? null,
          affiliation: PersonAffiliation.VISITOR,
          userId: null,
        });
        await this.peopleService.linkGuardianInChurch(actor.churchId, child.id, {
          guardianPersonId: createdGuardian.id,
          relationship: input.guardianRelationship ?? GuardianRelationship.PARENT,
          isPrimary: true,
          canPickup: true,
        });
      }
    }

    const needsCheckinUpdate =
      input.roomId !== undefined ||
      input.checkinNotes !== undefined ||
      updatedDroppedOffByName !== undefined;

    const updatedCheckin = needsCheckinUpdate
      ? await this.prisma.kidsCheckin.update({
          where: { id: existing.id },
          data: {
            ...(input.roomId !== undefined ? { roomId: input.roomId } : {}),
            ...(input.checkinNotes !== undefined ? { checkinNotes: input.checkinNotes } : {}),
            ...(updatedDroppedOffByName !== undefined
              ? { droppedOffByName: updatedDroppedOffByName }
              : {}),
          },
        })
      : existing;

    return this.hydrateCheckinDto(actor.churchId, updatedCheckin);
  }

  async checkoutCheckin(
    actor: AuthenticatedContext,
    checkinId: string,
    input: CheckoutKidsCheckinInput,
  ): Promise<KidsCheckinDto> {
    await this.requireOperateKids(actor);

    const existing = await this.requireActiveCheckin(actor.churchId, checkinId);
    let resolvedName = input.checkedOutByName ?? null;
    if (input.checkedOutByPersonId) {
      const person = await this.peopleService.findSummaryByIdInChurch(
        actor.churchId,
        input.checkedOutByPersonId,
      );
      if (!person) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Responsável pela retirada não encontrado nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }
      if (!resolvedName) {
        resolvedName = person.fullName;
      }
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const nextCheckin = await tx.kidsCheckin.update({
        where: { id: existing.id },
        data: {
          status: PrismaKidsCheckinStatus.CHECKED_OUT,
          checkedOutByPersonId: input.checkedOutByPersonId ?? null,
          checkedOutByName: resolvedName,
          checkedOutByUserId: actor.userId,
          checkedOutAt: now,
        },
      });

      await tx.kidsParentAlert.updateMany({
        where: {
          churchId: actor.churchId,
          checkinId: existing.id,
          status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
        },
        data: {
          status: PrismaKidsAlertStatus.RESOLVED,
          resolvedAt: now,
          resolvedByUserId: actor.userId,
        },
      });

      await this.maybeAutoCloseAfterLastCheckout(tx, actor.churchId, existing.sessionId, now);

      return nextCheckin;
    });

    return this.hydrateCheckinDto(actor.churchId, updated);
  }

  async cancelCheckin(actor: AuthenticatedContext, checkinId: string): Promise<KidsCheckinDto> {
    await this.requireOperateKids(actor);

    const existing = await this.requireActiveCheckin(actor.churchId, checkinId);
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextCheckin = await tx.kidsCheckin.update({
        where: { id: existing.id },
        data: {
          status: PrismaKidsCheckinStatus.CANCELLED,
        },
      });

      await tx.kidsParentAlert.updateMany({
        where: {
          churchId: actor.churchId,
          checkinId: existing.id,
          status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
        },
        data: {
          status: PrismaKidsAlertStatus.CANCELLED,
          resolvedAt: now,
          resolvedByUserId: actor.userId,
        },
      });

      await this.maybeAutoCloseAfterLastCheckout(tx, actor.churchId, existing.sessionId, now);

      return nextCheckin;
    });

    return this.hydrateCheckinDto(actor.churchId, updated);
  }

  // --- Parent alerts & Central de Avisos ---

  async triggerAlert(
    actor: AuthenticatedContext,
    checkinId: string,
    input: CreateKidsAlertInput,
  ): Promise<KidsAlertDto> {
    await this.requireOperateKids(actor);

    const checkin = await this.requireActiveCheckin(actor.churchId, checkinId);
    const [session, room, child, settings] = await Promise.all([
      this.requireOpenSession(actor.churchId, checkin.sessionId),
      this.prisma.kidsRoom.findFirst({ where: { id: checkin.roomId, churchId: actor.churchId } }),
      this.peopleService.findSummaryByIdInChurch(actor.churchId, checkin.childPersonId),
      this.getEffectiveSettings(actor.churchId),
    ]);

    if (!room || !child) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Sala ou criança do check-in não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }

    const cooldownSince = new Date(Date.now() - KIDS_ALERT_COOLDOWN_SECONDS * 1000);
    const recentBlocking = await this.prisma.kidsParentAlert.findFirst({
      where: {
        churchId: actor.churchId,
        checkinId: checkin.id,
        OR: [
          { status: PrismaKidsAlertStatus.PENDING },
          {
            status: PrismaKidsAlertStatus.DISPLAYED,
            triggeredAt: { gte: cooldownSince },
          },
        ],
      },
      select: { id: true },
    });

    if (recentBlocking) {
      const targetLabel = checkin.pickupCode
        ? `o código #${checkin.pickupCode}`
        : child.displayName || child.fullName;
      throw new AppException(
        ErrorCode.CONFLICT,
        `Já existe um aviso recente para ${targetLabel}. Aguarde ${KIDS_ALERT_COOLDOWN_SECONDS}s antes de disparar novamente.`,
        HttpStatus.CONFLICT,
        { reason: 'ALERT_COOLDOWN_ACTIVE' },
      );
    }

    const childFirstName = extractChildFirstName(child.fullName, child.displayName);
    const displayMessage = formatKidsAlertDisplayMessage({
      mode: settings.alertDisplayMode,
      prefix: settings.alertPrefix,
      roomName: room.name,
      pickupCode: checkin.pickupCode,
      childFirstName,
    });

    const created = await this.prisma.kidsParentAlert.create({
      data: {
        churchId: actor.churchId,
        sessionId: session.id,
        checkinId: checkin.id,
        roomId: room.id,
        pickupCode: checkin.pickupCode,
        reason: input.reason ? PrismaKidsAlertReason[input.reason] : PrismaKidsAlertReason.OTHER,
        internalNote: input.internalNote ?? null,
        displayMessage,
        displayModeSnapshot: PrismaKidsAlertDisplayMode[settings.alertDisplayMode],
        durationSeconds: settings.alertDefaultDurationSeconds,
        status: PrismaKidsAlertStatus.PENDING,
        triggeredByUserId: actor.userId,
      },
      include: { room: { select: { name: true } } },
    });

    return this.toAlertDto(created, false);
  }

  async listAlerts(
    actor: AuthenticatedContext,
    query: ListKidsAlertsQuery,
  ): Promise<KidsAlertsResponseDto> {
    const access = await this.resolveActorAccess(actor, { includeTeamRole: false });
    if (!access.canOperateKids && !access.canViewAlerts) {
      this.throwForbidden('Acesso restrito à equipe do Ministério Infantil.');
    }

    await this.reconcileChurchSessions(actor.churchId);

    const statusFilter = query.status ?? 'ACTIVE';
    const alerts = await this.prisma.kidsParentAlert.findMany({
      where: {
        churchId: actor.churchId,
        ...(query.sessionId ? { sessionId: query.sessionId } : {}),
        ...(statusFilter === 'ACTIVE'
          ? { status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] } }
          : {}),
      },
      include: { room: { select: { name: true } } },
      orderBy: [{ triggeredAt: 'desc' }],
    });

    const redactSensitive = !access.canOperateKids;
    return {
      data: alerts.map((alert) => this.toAlertDto(alert, redactSensitive)),
    };
  }

  async markAlertDisplayed(actor: AuthenticatedContext, alertId: string): Promise<KidsAlertDto> {
    const access = await this.resolveActorAccess(actor, { includeTeamRole: false });
    if (!access.canOperateKids && !access.canViewAlerts) {
      this.throwForbidden('Acesso restrito à equipe do Ministério Infantil.');
    }

    const existing = await this.prisma.kidsParentAlert.findFirst({
      where: { id: alertId, churchId: actor.churchId },
      include: { room: { select: { name: true } } },
    });
    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Aviso não encontrado.', HttpStatus.NOT_FOUND);
    }

    if (
      existing.status === PrismaKidsAlertStatus.RESOLVED ||
      existing.status === PrismaKidsAlertStatus.CANCELLED
    ) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Este aviso já foi encerrado.',
        HttpStatus.CONFLICT,
      );
    }

    if (existing.status === PrismaKidsAlertStatus.DISPLAYED) {
      return this.toAlertDto(existing, !access.canOperateKids);
    }

    const updated = await this.prisma.kidsParentAlert.update({
      where: { id: existing.id },
      data: {
        status: PrismaKidsAlertStatus.DISPLAYED,
        displayedAt: new Date(),
        displayedBySource: 'WEB_OPERATOR',
      },
      include: { room: { select: { name: true } } },
    });

    return this.toAlertDto(updated, !access.canOperateKids);
  }

  async resolveAlert(actor: AuthenticatedContext, alertId: string): Promise<KidsAlertDto> {
    const access = await this.resolveActorAccess(actor, { includeTeamRole: false });
    if (!access.canOperateKids && !access.canViewAlerts) {
      this.throwForbidden('Acesso restrito à equipe do Ministério Infantil.');
    }

    const existing = await this.prisma.kidsParentAlert.findFirst({
      where: { id: alertId, churchId: actor.churchId },
    });
    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Aviso não encontrado.', HttpStatus.NOT_FOUND);
    }

    const updated = await this.prisma.kidsParentAlert.update({
      where: { id: existing.id },
      data: {
        status: PrismaKidsAlertStatus.RESOLVED,
        resolvedAt: new Date(),
        resolvedByUserId: actor.userId,
      },
      include: { room: { select: { name: true } } },
    });

    return this.toAlertDto(updated, !access.canOperateKids);
  }

  async cancelAlert(actor: AuthenticatedContext, alertId: string): Promise<KidsAlertDto> {
    await this.requireOperateKids(actor);

    const existing = await this.prisma.kidsParentAlert.findFirst({
      where: { id: alertId, churchId: actor.churchId },
    });
    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Aviso não encontrado.', HttpStatus.NOT_FOUND);
    }

    const updated = await this.prisma.kidsParentAlert.update({
      where: { id: existing.id },
      data: {
        status: PrismaKidsAlertStatus.CANCELLED,
        resolvedAt: new Date(),
        resolvedByUserId: actor.userId,
      },
      include: { room: { select: { name: true } } },
    });

    return this.toAlertDto(updated, false);
  }

  // --- Facade exported for holyrics-bridge ---

  async listPendingAlertsForBridge(churchId: string): Promise<BridgePendingAlertDto[]> {
    await this.reconcileChurchSessions(churchId);

    const alerts = await this.prisma.kidsParentAlert.findMany({
      where: {
        churchId,
        status: PrismaKidsAlertStatus.PENDING,
        session: { status: PrismaKidsSessionStatus.OPEN },
      },
      include: { room: { select: { name: true } } },
      orderBy: [{ triggeredAt: 'asc' }],
    });

    return alerts.map((alert) => ({
      id: alert.id,
      churchId: alert.churchId,
      sessionId: alert.sessionId,
      roomName: alert.room.name,
      pickupCode: alert.pickupCode,
      displayMessage: alert.displayMessage,
      durationSeconds: alert.durationSeconds,
      triggeredAt: alert.triggeredAt.toISOString(),
    }));
  }

  async markAlertDisplayedByBridge(churchId: string, alertId: string): Promise<boolean> {
    const result = await this.prisma.kidsParentAlert.updateMany({
      where: {
        id: alertId,
        churchId,
        status: PrismaKidsAlertStatus.PENDING,
      },
      data: {
        status: PrismaKidsAlertStatus.DISPLAYED,
        displayedAt: new Date(),
        displayedBySource: 'HOLYRICS_BRIDGE',
      },
    });
    if (result.count > 0) {
      return true;
    }

    const existing = await this.prisma.kidsParentAlert.findFirst({
      where: { id: alertId, churchId },
      select: { status: true },
    });
    return existing !== null;
  }

  // --- Internal helpers ---

  private async resolveActorTeamAndDependents(
    actor: AuthenticatedContext,
  ): Promise<{ member: KidsTeamMember | null; hasKidsDependents: boolean }> {
    const person = await this.peopleService.resolvePersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );
    if (!person || !person.isActive) {
      return { member: null, hasKidsDependents: false };
    }

    const [member, dependentLinks] = await Promise.all([
      this.prisma.kidsTeamMember.findUnique({
        where: {
          churchId_personId: {
            churchId: actor.churchId,
            personId: person.id,
          },
        },
      }),
      this.peopleService.listDependentsForGuardianInChurch(actor.churchId, person.id),
    ]);

    const hasKidsDependents = (dependentLinks ?? []).some(
      (link) => link.dependent?.isActive !== false,
    );

    return { member, hasKidsDependents };
  }

  private async requireManageKids(actor: AuthenticatedContext): Promise<KidsActorAccess> {
    const access = await this.resolveActorAccess(actor, { includeTeamRole: false });
    if (!access.canManageKids) {
      this.throwForbidden('Apenas líderes do Ministério Infantil podem realizar esta ação.');
    }
    return access;
  }

  private async requireOperateKids(actor: AuthenticatedContext): Promise<KidsActorAccess> {
    const access = await this.resolveActorAccess(actor, { includeTeamRole: false });
    if (!access.canOperateKids) {
      this.throwForbidden('Acesso restrito à equipe operacional do Ministério Infantil.');
    }
    return access;
  }

  private throwForbidden(message: string): never {
    throw new AppException(ErrorCode.FORBIDDEN, message, HttpStatus.FORBIDDEN);
  }

  private async getEffectiveSettings(churchId: string): Promise<KidsChurchSettingsDto> {
    const existing = await this.prisma.kidsChurchSettings.findUnique({
      where: { churchId },
    });
    if (existing) {
      return this.toSettingsDto(existing);
    }

    return {
      churchId,
      alertDisplayMode: KidsAlertDisplayMode.CODE_ONLY,
      alertPrefix: DEFAULT_KIDS_ALERT_PREFIX,
      alertDefaultDurationSeconds: DEFAULT_KIDS_ALERT_DURATION_SECONDS,
      updatedAt: null,
    };
  }

  private async requireActiveRoom(churchId: string, roomId: string): Promise<KidsRoom> {
    const room = await this.prisma.kidsRoom.findFirst({
      where: { id: roomId, churchId, isActive: true },
    });
    if (!room) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Sala ativa não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }
    return room;
  }

  private async requireOpenSession(
    churchId: string,
    sessionId: string,
  ): Promise<KidsCheckinSession> {
    const session = await this.prisma.kidsCheckinSession.findFirst({
      where: { id: sessionId, churchId },
    });
    if (!session) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Sessão de check-in não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (session.status !== PrismaKidsSessionStatus.OPEN) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Esta sessão de culto já está encerrada.',
        HttpStatus.CONFLICT,
      );
    }
    return session;
  }

  private async requireActiveCheckin(churchId: string, checkinId: string): Promise<KidsCheckin> {
    const checkin = await this.prisma.kidsCheckin.findFirst({
      where: { id: checkinId, churchId },
    });
    if (!checkin) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Registro de check-in não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (checkin.status !== PrismaKidsCheckinStatus.CHECKED_IN) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Esta criança não está mais presente neste check-in.',
        HttpStatus.CONFLICT,
      );
    }
    return checkin;
  }

  private async createCheckinAtomic(
    actor: AuthenticatedContext,
    sessionId: string,
    roomId: string,
    childPersonId: string,
    meta: {
      checkinMode: PrismaKidsRoomCheckinMode;
      droppedOffByPersonId: string | null;
      droppedOffByName: string | null;
      checkinNotes: string | null;
    },
  ): Promise<KidsCheckin> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const alreadyActive = await tx.kidsCheckin.findFirst({
          where: {
            churchId: actor.churchId,
            sessionId,
            childPersonId,
            status: PrismaKidsCheckinStatus.CHECKED_IN,
          },
          select: { id: true },
        });
        if (alreadyActive) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Esta criança já possui um check-in ativo neste culto.',
            HttpStatus.CONFLICT,
          );
        }

        let pickupNumber: number | null = null;
        let pickupCode: string | null = null;
        if (meta.checkinMode === PrismaKidsRoomCheckinMode.PICKUP_CODE) {
          const updatedSession = await tx.kidsCheckinSession.update({
            where: { id: sessionId },
            data: { nextPickupNumber: { increment: 1 } },
            select: { nextPickupNumber: true },
          });
          pickupNumber = updatedSession.nextPickupNumber - 1;
          pickupCode = formatPickupCode(pickupNumber);
        }

        return tx.kidsCheckin.create({
          data: {
            churchId: actor.churchId,
            sessionId,
            childPersonId,
            roomId,
            checkinMode: meta.checkinMode,
            pickupNumber,
            pickupCode,
            status: PrismaKidsCheckinStatus.CHECKED_IN,
            droppedOffByPersonId: meta.droppedOffByPersonId,
            droppedOffByName: meta.droppedOffByName,
            checkedInByUserId: actor.userId,
            checkinNotes: meta.checkinNotes,
          },
        });
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Esta criança já possui um check-in ativo neste culto.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  private async hydrateCheckinDto(churchId: string, checkin: KidsCheckin): Promise<KidsCheckinDto> {
    const [session, room, child, profile, guardianLinks, activeAlert] = await Promise.all([
      this.prisma.kidsCheckinSession.findFirst({ where: { id: checkin.sessionId, churchId } }),
      this.prisma.kidsRoom.findFirst({ where: { id: checkin.roomId, churchId } }),
      this.peopleService.findSummaryByIdInChurch(churchId, checkin.childPersonId),
      this.prisma.kidsChildProfile.findUnique({
        where: { churchId_childPersonId: { churchId, childPersonId: checkin.childPersonId } },
      }),
      this.peopleService.listGuardiansForDependentsInChurch(churchId, [checkin.childPersonId]),
      this.prisma.kidsParentAlert.findFirst({
        where: {
          churchId,
          checkinId: checkin.id,
          status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
        },
        include: { room: { select: { name: true } } },
        orderBy: [{ triggeredAt: 'desc' }],
      }),
    ]);

    if (!session || !room || !child) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Dados do check-in não encontrados.',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.toCheckinDto({
      checkin,
      child,
      roomName: room.name,
      profile,
      guardians: this.groupGuardianRefsByChild(guardianLinks).get(child.id) ?? [],
      referenceDate: this.formatUtcDateToIso(session.sessionDate),
      activeAlert: activeAlert ? this.toAlertDto(activeAlert, false) : null,
    });
  }

  private async getReferenceDateForSearch(churchId: string, sessionId?: string): Promise<string> {
    if (sessionId) {
      const session = await this.prisma.kidsCheckinSession.findFirst({
        where: { id: sessionId, churchId },
        select: { sessionDate: true },
      });
      if (session) {
        return this.formatUtcDateToIso(session.sessionDate);
      }
    }

    const now = new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }

  private groupGuardianRefsByChild(
    links: PersonGuardianSummary[],
  ): Map<string, KidsChildGuardianRefDto[]> {
    const map = new Map<string, KidsChildGuardianRefDto[]>();
    for (const link of links) {
      const list = map.get(link.dependentPersonId) ?? [];
      list.push({
        linkId: link.id,
        guardianPersonId: link.guardianPersonId,
        fullName: link.guardian.fullName,
        displayName: link.guardian.displayName,
        phone: link.guardian.phone,
        relationship: link.relationship,
        isPrimary: link.isPrimary,
        canPickup: link.canPickup,
      });
      map.set(link.dependentPersonId, list);
    }
    return map;
  }

  private async getChurchTimezone(churchId: string): Promise<string> {
    const church = await this.prisma.church.findUnique({
      where: { id: churchId },
      select: { timezone: true },
    });
    return church?.timezone || 'America/Sao_Paulo';
  }

  private async reconcileChurchSessions(churchId: string, now = new Date()): Promise<string> {
    const [churchTimezone, activeSchedules, overdueOpenSessions] = await Promise.all([
      this.getChurchTimezone(churchId),
      this.prisma.kidsServiceSchedule.findMany({
        where: { churchId, isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { dayOfWeek: 'asc' }, { startTime: 'asc' }],
      }),
      this.prisma.kidsCheckinSession.findMany({
        where: {
          churchId,
          status: PrismaKidsSessionStatus.OPEN,
          scheduledCloseAt: { lte: now },
        },
      }),
    ]);

    for (const session of overdueOpenSessions) {
      const [pendingPickupCount, validCount] = await Promise.all([
        this.prisma.kidsCheckin.count({
          where: {
            churchId,
            sessionId: session.id,
            status: PrismaKidsCheckinStatus.CHECKED_IN,
            checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
          },
        }),
        this.prisma.kidsCheckin.count({
          where: {
            churchId,
            sessionId: session.id,
            status: {
              in: [PrismaKidsCheckinStatus.CHECKED_IN, PrismaKidsCheckinStatus.CHECKED_OUT],
            },
          },
        }),
      ]);

      if (pendingPickupCount === 0) {
        await this.prisma.$transaction(async (tx) => {
          await tx.kidsCheckinSession.update({
            where: { id: session.id },
            data: {
              status: PrismaKidsSessionStatus.CLOSED,
              closedAt: now,
              closedByUserId: null,
              closeReason: PrismaKidsSessionCloseReason.AUTO_ON_TIME,
              isHiddenFromHistory: session.scheduleId !== null && validCount === 0,
            },
          });
          await tx.kidsParentAlert.updateMany({
            where: {
              churchId,
              sessionId: session.id,
              status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
            },
            data: {
              status: PrismaKidsAlertStatus.CANCELLED,
              resolvedAt: now,
            },
          });
        });
      } else if (session.safetyCloseAt && now.getTime() >= session.safetyCloseAt.getTime()) {
        await this.prisma.$transaction(async (tx) => {
          await tx.kidsCheckinSession.update({
            where: { id: session.id },
            data: {
              status: PrismaKidsSessionStatus.CLOSED,
              closedAt: now,
              closedByUserId: null,
              closeReason: PrismaKidsSessionCloseReason.AUTO_SAFETY_CAP,
              isHiddenFromHistory: false,
            },
          });
          await tx.kidsParentAlert.updateMany({
            where: {
              churchId,
              sessionId: session.id,
              status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
            },
            data: {
              status: PrismaKidsAlertStatus.CANCELLED,
              resolvedAt: now,
            },
          });
        });
      }
    }

    if (activeSchedules.length === 0) {
      return churchTimezone;
    }

    const today = getZonedDateParts(now, churchTimezone);
    const todayDateUtc = this.parseDateOnlyToUtc(today.dateIso);
    const todaysActiveRules = activeSchedules.filter((rule) => {
      if (rule.dayOfWeek !== today.dayOfWeek) {
        return false;
      }
      const openTime = subtractMinutesFromTime(rule.startTime, rule.openMinutesBefore);
      const opensAt = zonedLocalToUtc(today.dateIso, openTime, churchTimezone);
      const scheduledCloseAt = zonedLocalToUtc(today.dateIso, rule.autoCloseTime, churchTimezone);
      return now.getTime() >= opensAt.getTime() && now.getTime() < scheduledCloseAt.getTime();
    });

    if (todaysActiveRules.length === 0) {
      return churchTimezone;
    }

    const existingToday = await this.prisma.kidsCheckinSession.findMany({
      where: {
        churchId,
        scheduleId: { in: todaysActiveRules.map((r) => r.id) },
        sessionDate: todayDateUtc,
      },
      select: { scheduleId: true },
    });
    const existingScheduleIds = new Set(existingToday.map((s) => s.scheduleId));

    for (const rule of todaysActiveRules) {
      if (existingScheduleIds.has(rule.id)) {
        continue;
      }
      const scheduledCloseAt = zonedLocalToUtc(today.dateIso, rule.autoCloseTime, churchTimezone);
      const safetyCloseAt = new Date(
        scheduledCloseAt.getTime() + KIDS_AUTO_SESSION_SAFETY_CAP_MINUTES * 60_000,
      );
      try {
        await this.prisma.kidsCheckinSession.create({
          data: {
            churchId,
            scheduleId: rule.id,
            title: rule.title,
            sessionDate: todayDateUtc,
            startTime: rule.startTime,
            autoCloseTime: rule.autoCloseTime,
            scheduledCloseAt,
            safetyCloseAt,
            openedAutomatically: true,
            notes: rule.notes,
            status: PrismaKidsSessionStatus.OPEN,
            nextPickupNumber: 1,
            openedByUserId: null,
          },
        });
      } catch (error) {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
      }
    }

    return churchTimezone;
  }

  private async maybeAutoCloseAfterLastCheckout(
    tx: Prisma.TransactionClient,
    churchId: string,
    sessionId: string,
    now: Date,
  ): Promise<void> {
    const session = await tx.kidsCheckinSession.findFirst({
      where: { id: sessionId, churchId },
      select: {
        id: true,
        status: true,
        scheduleId: true,
        scheduledCloseAt: true,
      },
    });
    if (
      !session ||
      session.status !== PrismaKidsSessionStatus.OPEN ||
      !session.scheduledCloseAt ||
      now.getTime() < session.scheduledCloseAt.getTime()
    ) {
      return;
    }

    const remainingPendingPickup = await tx.kidsCheckin.count({
      where: {
        churchId,
        sessionId,
        status: PrismaKidsCheckinStatus.CHECKED_IN,
        checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
      },
    });
    if (remainingPendingPickup > 0) {
      return;
    }

    const validCount = await tx.kidsCheckin.count({
      where: {
        churchId,
        sessionId,
        status: {
          in: [PrismaKidsCheckinStatus.CHECKED_IN, PrismaKidsCheckinStatus.CHECKED_OUT],
        },
      },
    });

    await tx.kidsCheckinSession.update({
      where: { id: session.id },
      data: {
        status: PrismaKidsSessionStatus.CLOSED,
        closedAt: now,
        closedByUserId: null,
        closeReason: PrismaKidsSessionCloseReason.AUTO_AFTER_LAST_CHECKOUT,
        isHiddenFromHistory: session.scheduleId !== null && validCount === 0,
      },
    });

    await tx.kidsParentAlert.updateMany({
      where: {
        churchId,
        sessionId: session.id,
        status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
      },
      data: {
        status: PrismaKidsAlertStatus.CANCELLED,
        resolvedAt: now,
      },
    });
  }

  private async computeNextScheduledForChurch(
    churchId: string,
    churchTimezone: string,
    now: Date,
    preloadedSchedules?: KidsServiceSchedule[],
  ): Promise<NextScheduledKidsSessionDto | null> {
    const schedules =
      preloadedSchedules ??
      (await this.prisma.kidsServiceSchedule.findMany({
        where: { churchId, isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { dayOfWeek: 'asc' }, { startTime: 'asc' }],
      }));
    const activeSchedules = schedules.filter((s) => s.isActive);
    if (activeSchedules.length === 0) {
      return null;
    }

    const today = getZonedDateParts(now, churchTimezone);
    const todayDateUtc = this.parseDateOnlyToUtc(today.dateIso);
    const existingSessions = await this.prisma.kidsCheckinSession.findMany({
      where: {
        churchId,
        scheduleId: { in: activeSchedules.map((s) => s.id) },
        sessionDate: { gte: todayDateUtc },
      },
      select: { scheduleId: true, sessionDate: true },
    });

    const existingKeys = new Set(
      existingSessions
        .filter((s): s is { scheduleId: string; sessionDate: Date } => s.scheduleId !== null)
        .map((s) => `${s.scheduleId}:${this.formatUtcDateToIso(s.sessionDate)}`),
    );

    return computeNextScheduledKidsSession(activeSchedules, now, churchTimezone, existingKeys);
  }

  private computeSessionCancelOpeningInfo(input: {
    session: KidsCheckinSession;
    totalValidCheckinsCount: number;
    schedule: KidsServiceSchedule | null;
    churchTimezone: string;
    now: Date;
  }): { canCancelOpening: boolean; scheduledOpenTime: string | null } {
    const scheduledOpenTime = input.schedule
      ? subtractMinutesFromTime(input.schedule.startTime, input.schedule.openMinutesBefore)
      : null;

    if (
      input.session.status !== PrismaKidsSessionStatus.OPEN ||
      input.totalValidCheckinsCount > 0
    ) {
      return { canCancelOpening: false, scheduledOpenTime };
    }

    if (input.session.scheduleId && input.schedule?.isActive && scheduledOpenTime) {
      const opensAt = zonedLocalToUtc(
        this.formatUtcDateToIso(input.session.sessionDate),
        scheduledOpenTime,
        input.churchTimezone,
      );
      if (input.now.getTime() >= opensAt.getTime()) {
        return { canCancelOpening: false, scheduledOpenTime };
      }
    }

    return { canCancelOpening: true, scheduledOpenTime };
  }

  private async buildSessionSummaryForSingle(
    churchId: string,
    session: KidsCheckinSession,
    now = new Date(),
  ): Promise<KidsSessionSummaryDto> {
    const [checkins, rooms, pendingAlertsCount, churchTimezone, schedule] = await Promise.all([
      this.prisma.kidsCheckin.findMany({
        where: { churchId, sessionId: session.id },
        select: {
          sessionId: true,
          roomId: true,
          status: true,
          childPersonId: true,
          checkinMode: true,
        },
      }),
      this.prisma.kidsRoom.findMany({ where: { churchId } }),
      this.prisma.kidsParentAlert.count({
        where: {
          churchId,
          sessionId: session.id,
          status: { in: [PrismaKidsAlertStatus.PENDING, PrismaKidsAlertStatus.DISPLAYED] },
        },
      }),
      this.getChurchTimezone(churchId),
      session.scheduleId
        ? this.prisma.kidsServiceSchedule.findFirst({
            where: { id: session.scheduleId, churchId },
          })
        : Promise.resolve(null),
    ]);

    const summaries = await this.peopleService.findSummariesByIdsInChurch(
      churchId,
      Array.from(new Set(checkins.map((c) => c.childPersonId))),
    );

    return this.buildSessionSummary(
      session,
      checkins,
      new Map(summaries.map((s) => [s.id, s])),
      new Map(rooms.map((r) => [r.id, r])),
      pendingAlertsCount,
      now,
      { schedule, churchTimezone },
    );
  }

  private toScheduleDto(schedule: KidsServiceSchedule): KidsServiceScheduleDto {
    return {
      id: schedule.id,
      churchId: schedule.churchId,
      title: schedule.title,
      dayOfWeek: schedule.dayOfWeek,
      startTime: schedule.startTime,
      openMinutesBefore: schedule.openMinutesBefore,
      openTime: subtractMinutesFromTime(schedule.startTime, schedule.openMinutesBefore),
      autoCloseTime: schedule.autoCloseTime,
      isActive: schedule.isActive,
      displayOrder: schedule.displayOrder,
      notes: schedule.notes,
      createdAt: schedule.createdAt.toISOString(),
      updatedAt: schedule.updatedAt.toISOString(),
    };
  }

  private buildSessionSummary(
    session: KidsCheckinSession,
    checkins: Array<{
      roomId: string;
      status: PrismaKidsCheckinStatus;
      childPersonId: string;
      checkinMode?: PrismaKidsRoomCheckinMode;
    }>,
    summaryById: Map<string, PersonSummary>,
    roomById: Map<string, KidsRoom>,
    pendingAlertsCount: number,
    now = new Date(),
    cancelContext?: { schedule?: KidsServiceSchedule | null; churchTimezone?: string },
  ): KidsSessionSummaryDto {
    const nonCancelled = checkins.filter((c) => c.status !== PrismaKidsCheckinStatus.CANCELLED);
    const activeCheckins = nonCancelled.filter(
      (c) => c.status === PrismaKidsCheckinStatus.CHECKED_IN,
    );
    const activeCheckinsCount = activeCheckins.length;
    const pendingPickupCheckinsCount = activeCheckins.filter(
      (c) =>
        (c.checkinMode ?? PrismaKidsRoomCheckinMode.PICKUP_CODE) ===
        PrismaKidsRoomCheckinMode.PICKUP_CODE,
    ).length;
    const checkedOutCount = nonCancelled.filter(
      (c) => c.status === PrismaKidsCheckinStatus.CHECKED_OUT,
    ).length;
    const visitorsCount = nonCancelled.filter(
      (c) => summaryById.get(c.childPersonId)?.affiliation === PersonAffiliation.VISITOR,
    ).length;

    const breakdownMap = new Map<string, KidsSessionRoomBreakdownDto>();
    for (const c of nonCancelled) {
      const existing = breakdownMap.get(c.roomId) ?? {
        roomId: c.roomId,
        roomName: roomById.get(c.roomId)?.name ?? 'Sala',
        activeCount: 0,
        checkedOutCount: 0,
        totalCount: 0,
      };
      if (c.status === PrismaKidsCheckinStatus.CHECKED_IN) existing.activeCount += 1;
      if (c.status === PrismaKidsCheckinStatus.CHECKED_OUT) existing.checkedOutCount += 1;
      existing.totalCount += 1;
      breakdownMap.set(c.roomId, existing);
    }

    const isAwaitingCheckoutClose =
      session.status === PrismaKidsSessionStatus.OPEN &&
      session.scheduledCloseAt !== null &&
      now.getTime() >= session.scheduledCloseAt.getTime() &&
      pendingPickupCheckinsCount > 0;

    const { canCancelOpening, scheduledOpenTime } = this.computeSessionCancelOpeningInfo({
      session,
      totalValidCheckinsCount: nonCancelled.length,
      schedule: cancelContext?.schedule ?? null,
      churchTimezone: cancelContext?.churchTimezone ?? 'America/Sao_Paulo',
      now,
    });

    return {
      id: session.id,
      churchId: session.churchId,
      title: session.title,
      sessionDate: this.formatUtcDateToIso(session.sessionDate),
      startTime: session.startTime,
      status: KidsSessionStatus[session.status],
      notes: session.notes,
      scheduleId: session.scheduleId,
      autoCloseTime: session.autoCloseTime,
      scheduledCloseAt: session.scheduledCloseAt ? session.scheduledCloseAt.toISOString() : null,
      safetyCloseAt: session.safetyCloseAt ? session.safetyCloseAt.toISOString() : null,
      openedAutomatically: session.openedAutomatically,
      closeReason: session.closeReason ? KidsSessionCloseReason[session.closeReason] : null,
      isAwaitingCheckoutClose,
      isHiddenFromHistory: session.isHiddenFromHistory,
      extendedMinutesTotal: session.extendedMinutesTotal,
      canCancelOpening,
      scheduledOpenTime,
      activeCheckinsCount,
      pendingPickupCheckinsCount,
      checkedOutCount,
      totalCheckinsCount: nonCancelled.length,
      visitorsCount,
      pendingAlertsCount,
      roomBreakdown: Array.from(breakdownMap.values()),
      closedAt: session.closedAt ? session.closedAt.toISOString() : null,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
    };
  }

  private subtractYearsIso(isoDate: string, years: number): string {
    const [year, month, day] = isoDate.split('-').map(Number);
    const targetYear = Math.max(1900, (year ?? 2020) - years);
    const candidate = new Date(Date.UTC(targetYear, (month ?? 1) - 1, day ?? 1));
    if (candidate.getUTCMonth() !== (month ?? 1) - 1) {
      return `${targetYear}-02-28`;
    }
    return candidate.toISOString().slice(0, 10);
  }

  private parseDateOnlyToUtc(dateStr: string): Date {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, day ?? 1));
  }

  private formatUtcDateToIso(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private isUniqueConstraintError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private toSettingsDto(settings: KidsChurchSettings): KidsChurchSettingsDto {
    return {
      churchId: settings.churchId,
      alertDisplayMode: KidsAlertDisplayMode[settings.alertDisplayMode],
      alertPrefix: settings.alertPrefix,
      alertDefaultDurationSeconds: settings.alertDefaultDurationSeconds,
      updatedAt: settings.updatedAt.toISOString(),
    };
  }

  private toTeamMemberDto(member: KidsTeamMember, person: PersonSummary): KidsTeamMemberDto {
    return {
      id: member.id,
      churchId: member.churchId,
      personId: member.personId,
      fullName: person.fullName,
      displayName: person.displayName,
      phone: person.phone,
      role: KidsTeamRole[member.role],
      isActive: member.isActive,
      notes: member.notes,
      createdAt: member.createdAt.toISOString(),
      updatedAt: member.updatedAt.toISOString(),
    };
  }

  private toRoomDto(room: KidsRoom): KidsRoomDto {
    return {
      id: room.id,
      churchId: room.churchId,
      name: room.name,
      slug: room.slug,
      minAgeYears: room.minAgeYears,
      maxAgeYears: room.maxAgeYears,
      displayOrder: room.displayOrder,
      capacity: room.capacity,
      notes: room.notes,
      checkinMode: KidsRoomCheckinMode[room.checkinMode],
      isActive: room.isActive,
      createdAt: room.createdAt.toISOString(),
      updatedAt: room.updatedAt.toISOString(),
    };
  }

  private toAlertDto(alert: AlertWithRoom, redactSensitive: boolean): KidsAlertDto {
    return {
      id: alert.id,
      churchId: alert.churchId,
      sessionId: alert.sessionId,
      checkinId: alert.checkinId,
      roomId: alert.roomId,
      roomName: alert.room.name,
      pickupCode: alert.pickupCode,
      reason: redactSensitive ? null : KidsAlertReason[alert.reason],
      internalNote: redactSensitive ? null : alert.internalNote,
      displayMessage: alert.displayMessage,
      displayModeSnapshot: KidsAlertDisplayMode[alert.displayModeSnapshot],
      durationSeconds: alert.durationSeconds,
      status: KidsAlertStatus[alert.status],
      triggeredAt: alert.triggeredAt.toISOString(),
      displayedAt: alert.displayedAt ? alert.displayedAt.toISOString() : null,
      displayedBySource: alert.displayedBySource,
      resolvedAt: alert.resolvedAt ? alert.resolvedAt.toISOString() : null,
    };
  }

  private toCheckinDto(input: {
    checkin: KidsCheckin;
    child: PersonSummary;
    roomName: string;
    profile: KidsChildProfile | null;
    guardians: KidsChildGuardianRefDto[];
    referenceDate: string;
    activeAlert: KidsAlertDto | null;
  }): KidsCheckinDto {
    return {
      id: input.checkin.id,
      churchId: input.checkin.churchId,
      sessionId: input.checkin.sessionId,
      childPersonId: input.child.id,
      childFullName: input.child.fullName,
      childDisplayName: input.child.displayName,
      childBirthDate: input.child.birthDate,
      childAgeYears: input.child.birthDate
        ? calculateAgeInYears(input.child.birthDate, input.referenceDate)
        : null,
      childAffiliation: input.child.affiliation,
      roomId: input.checkin.roomId,
      roomName: input.roomName,
      checkinMode: KidsRoomCheckinMode[input.checkin.checkinMode],
      pickupNumber: input.checkin.pickupNumber,
      pickupCode: input.checkin.pickupCode,
      status: KidsCheckinStatus[input.checkin.status],
      care: {
        allergies: input.profile?.allergies ?? null,
        medicalNotes: input.profile?.medicalNotes ?? null,
        specialNeeds: input.profile?.specialNeeds ?? null,
      },
      defaultRoomId: input.profile?.defaultRoomId ?? null,
      internalNotes: input.profile?.internalNotes ?? null,
      guardians: input.guardians,
      droppedOffByPersonId: input.checkin.droppedOffByPersonId,
      droppedOffByName: input.checkin.droppedOffByName,
      checkedInAt: input.checkin.checkedInAt.toISOString(),
      checkedOutByPersonId: input.checkin.checkedOutByPersonId,
      checkedOutByName: input.checkin.checkedOutByName,
      checkedOutAt: input.checkin.checkedOutAt ? input.checkin.checkedOutAt.toISOString() : null,
      checkinNotes: input.checkin.checkinNotes,
      activeAlert: input.activeAlert,
    };
  }
}
