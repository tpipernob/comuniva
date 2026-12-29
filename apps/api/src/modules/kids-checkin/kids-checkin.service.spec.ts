import { HttpStatus } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  GuardianRelationship,
  KidsAlertDisplayMode,
  KidsAlertReason,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsRoomCheckinMode,
  KidsSessionCloseReason,
  KidsSessionStatus,
  KidsTeamRole,
  PersonAffiliation,
  PersonGender,
  type PersonGuardianSummary,
  type PersonSummary,
} from '@comuniva/shared';
import {
  KidsAlertDisplayMode as PrismaKidsAlertDisplayMode,
  KidsAlertReason as PrismaKidsAlertReason,
  KidsAlertStatus as PrismaKidsAlertStatus,
  KidsCheckinStatus as PrismaKidsCheckinStatus,
  KidsRoomCheckinMode as PrismaKidsRoomCheckinMode,
  KidsSessionCloseReason as PrismaKidsSessionCloseReason,
  KidsSessionStatus as PrismaKidsSessionStatus,
  KidsTeamRole as PrismaKidsTeamRole,
  Prisma,
} from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { PeopleService } from '../people/people.service';
import { KidsCheckinService } from './kids-checkin.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const USER_ID = '550e8400-e29b-41d4-a716-446655440010';
const PARENT_PERSON_ID = '550e8400-e29b-41d4-a716-446655440020';
const CHILD_PERSON_ID = '550e8400-e29b-41d4-a716-446655440021';
const ROOM_ID = '550e8400-e29b-41d4-a716-446655440030';
const ROOM_2_ID = '550e8400-e29b-41d4-a716-446655440031';
const SESSION_ID = '550e8400-e29b-41d4-a716-446655440040';
const CHECKIN_ID = '550e8400-e29b-41d4-a716-446655440050';
const ALERT_ID = '550e8400-e29b-41d4-a716-446655440060';
const TEAM_ID = '550e8400-e29b-41d4-a716-446655440070';

const NOW = new Date('2026-12-20T12:00:00.000Z');

function makeActor(overrides: Partial<AuthenticatedContext> = {}): AuthenticatedContext {
  return {
    userId: USER_ID,
    authUserId: 'sub-user',
    email: 'user@igreja.com',
    churchId: CHURCH_ID,
    role: ChurchRole.MEMBER,
    ...overrides,
  };
}

function makeSummary(overrides: Partial<PersonSummary> = {}): PersonSummary {
  return {
    id: CHILD_PERSON_ID,
    churchId: CHURCH_ID,
    userId: null,
    fullName: 'Pedro Henrique Silva',
    displayName: 'Pedrinho',
    gender: PersonGender.MALE,
    birthDate: '2022-05-10',
    affiliation: PersonAffiliation.CHURCH,
    email: null,
    phone: null,
    isActive: true,
    ...overrides,
  };
}

function makeGuardianSummary(
  overrides: Partial<PersonGuardianSummary> = {},
): PersonGuardianSummary {
  return {
    id: '550e8400-e29b-41d4-a716-446655440090',
    churchId: CHURCH_ID,
    dependentPersonId: CHILD_PERSON_ID,
    guardianPersonId: PARENT_PERSON_ID,
    relationship: GuardianRelationship.PARENT,
    isPrimary: true,
    canPickup: true,
    dependent: {
      id: CHILD_PERSON_ID,
      fullName: 'Pedro Henrique Silva',
      displayName: 'Pedrinho',
      gender: PersonGender.MALE,
      birthDate: '2022-05-10',
      phone: null,
      affiliation: PersonAffiliation.CHURCH,
      isActive: true,
    },
    guardian: {
      id: PARENT_PERSON_ID,
      fullName: 'Carlos Silva',
      displayName: 'Carlão',
      gender: PersonGender.MALE,
      birthDate: '1990-01-01',
      phone: '11999990000',
      affiliation: PersonAffiliation.CHURCH,
      isActive: true,
    },
    ...overrides,
  };
}

function makeRoom(overrides: Record<string, unknown> = {}) {
  return {
    id: ROOM_ID,
    churchId: CHURCH_ID,
    name: 'Jardim',
    slug: 'jardim',
    minAgeYears: 3,
    maxAgeYears: 5,
    displayOrder: 20,
    capacity: 15,
    notes: null,
    checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
    isActive: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeSession(overrides: Record<string, unknown> = {}) {
  return {
    id: SESSION_ID,
    churchId: CHURCH_ID,
    title: 'Culto Domingo Manhã',
    sessionDate: new Date(Date.UTC(2026, 11, 20)),
    startTime: '09:30',
    scheduleId: null,
    autoCloseTime: null,
    scheduledCloseAt: null,
    safetyCloseAt: null,
    openedAutomatically: false,
    closeReason: null,
    isHiddenFromHistory: false,
    extendedMinutesTotal: 0,
    status: PrismaKidsSessionStatus.OPEN,
    nextPickupNumber: 1,
    notes: null,
    openedByUserId: USER_ID,
    closedAt: null,
    closedByUserId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeCheckin(overrides: Record<string, unknown> = {}) {
  return {
    id: CHECKIN_ID,
    churchId: CHURCH_ID,
    sessionId: SESSION_ID,
    childPersonId: CHILD_PERSON_ID,
    roomId: ROOM_ID,
    checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
    pickupNumber: 1,
    pickupCode: '01',
    status: PrismaKidsCheckinStatus.CHECKED_IN,
    droppedOffByPersonId: PARENT_PERSON_ID,
    droppedOffByName: 'Carlos Silva',
    checkedInByUserId: USER_ID,
    checkedInAt: NOW,
    checkedOutByPersonId: null,
    checkedOutByName: null,
    checkedOutByUserId: null,
    checkedOutAt: null,
    checkinNotes: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeAlert(overrides: Record<string, unknown> = {}) {
  return {
    id: ALERT_ID,
    churchId: CHURCH_ID,
    sessionId: SESSION_ID,
    checkinId: CHECKIN_ID,
    roomId: ROOM_ID,
    pickupCode: '01',
    reason: PrismaKidsAlertReason.CRYING,
    internalNote: 'Sente falta dos pais',
    displayMessage: 'Ministério Infantil (Jardim) — Código #01, favor comparecer',
    displayModeSnapshot: PrismaKidsAlertDisplayMode.CODE_ONLY,
    durationSeconds: 20,
    status: PrismaKidsAlertStatus.PENDING,
    triggeredByUserId: USER_ID,
    triggeredAt: NOW,
    displayedAt: null,
    displayedBySource: null,
    resolvedAt: null,
    resolvedByUserId: null,
    createdAt: NOW,
    updatedAt: NOW,
    room: { name: 'Jardim' },
    ...overrides,
  };
}

function createMocks() {
  const prisma = {
    church: {
      findUnique: jest.fn().mockResolvedValue({ timezone: 'America/Sao_Paulo' }),
    },
    kidsChurchSettings: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    kidsServiceSchedule: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    kidsTeamMember: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    kidsRoom: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
    },
    kidsChildProfile: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      upsert: jest.fn(),
    },
    kidsCheckinSession: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    kidsCheckin: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
      update: jest.fn(),
    },
    kidsParentAlert: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(async (cb: (tx: typeof prisma) => unknown) => cb(prisma));

  const peopleService = {
    resolvePersonForUser: jest.fn(),
    findSummaryByIdInChurch: jest.fn(),
    findSummariesByIdsInChurch: jest.fn(),
    listActiveSummariesInChurch: jest.fn(),
    createPersonForModule: jest.fn(),
    updatePersonBasicForModule: jest.fn(),
    listGuardiansForDependentsInChurch: jest.fn(),
    listDependentsForGuardianInChurch: jest.fn(),
    linkGuardianInChurch: jest.fn(),
    updateGuardianLink: jest.fn(),
  };

  return { prisma, peopleService };
}

describe('KidsCheckinService', () => {
  let service: KidsCheckinService;
  let prisma: ReturnType<typeof createMocks>['prisma'];
  let peopleService: ReturnType<typeof createMocks>['peopleService'];

  beforeEach(() => {
    const mocks = createMocks();
    prisma = mocks.prisma;
    peopleService = mocks.peopleService;
    service = new KidsCheckinService(
      prisma as unknown as PrismaService,
      peopleService as unknown as PeopleService,
    );
  });

  describe('hybrid RBAC', () => {
    it('resolves ADMIN, LEADER, Kids LEADER/VOLUNTEER/MEDIA, and outsider access accurately', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(makeSummary({ id: PARENT_PERSON_ID }));
      peopleService.listDependentsForGuardianInChurch.mockResolvedValue([]);
      prisma.kidsTeamMember.findUnique.mockResolvedValue(null);

      expect(await service.resolveActorAccess(makeActor({ role: ChurchRole.ADMIN }))).toEqual({
        canManageKids: true,
        canOperateKids: true,
        canViewAlerts: true,
        canEditAlertSettings: true,
        hasKidsDependents: false,
        role: null,
      });

      prisma.kidsTeamMember.findUnique.mockResolvedValueOnce({
        id: TEAM_ID,
        role: PrismaKidsTeamRole.LEADER,
        isActive: true,
      });
      expect(await service.resolveActorAccess(makeActor())).toMatchObject({
        canManageKids: true,
        canOperateKids: true,
        canEditAlertSettings: false,
        hasKidsDependents: false,
        role: KidsTeamRole.LEADER,
      });

      prisma.kidsTeamMember.findUnique.mockResolvedValueOnce({
        id: TEAM_ID,
        role: PrismaKidsTeamRole.VOLUNTEER,
        isActive: true,
      });
      expect(await service.resolveActorAccess(makeActor())).toMatchObject({
        canManageKids: false,
        canOperateKids: true,
        canViewAlerts: true,
        hasKidsDependents: false,
        role: KidsTeamRole.VOLUNTEER,
      });

      prisma.kidsTeamMember.findUnique.mockResolvedValueOnce({
        id: TEAM_ID,
        role: PrismaKidsTeamRole.MEDIA,
        isActive: true,
      });
      expect(await service.resolveActorAccess(makeActor())).toEqual({
        canManageKids: false,
        canOperateKids: false,
        canViewAlerts: true,
        canEditAlertSettings: false,
        hasKidsDependents: false,
        role: KidsTeamRole.MEDIA,
      });

      prisma.kidsTeamMember.findUnique.mockResolvedValueOnce(null);
      expect(await service.resolveActorAccess(makeActor())).toMatchObject({
        canManageKids: false,
        canOperateKids: false,
        canViewAlerts: false,
        hasKidsDependents: false,
        role: null,
      });

      prisma.kidsTeamMember.findUnique.mockResolvedValueOnce(null);
      peopleService.listDependentsForGuardianInChurch.mockResolvedValueOnce([
        makeGuardianSummary(),
      ]);
      expect(await service.resolveActorAccess(makeActor())).toEqual({
        canManageKids: false,
        canOperateKids: false,
        canViewAlerts: false,
        canEditAlertSettings: false,
        hasKidsDependents: true,
        role: null,
      });
    });
  });

  describe('parent self-service check-ins (listMyChildrenCheckins)', () => {
    it('returns empty payload when actor has no linked person or no active dependents', async () => {
      peopleService.resolvePersonForUser.mockResolvedValueOnce(null);
      expect(await service.listMyChildrenCheckins(makeActor())).toEqual({
        activeCheckins: [],
        recentCheckouts: [],
        children: [],
      });

      peopleService.resolvePersonForUser.mockResolvedValueOnce(
        makeSummary({ id: PARENT_PERSON_ID, isActive: true }),
      );
      peopleService.listDependentsForGuardianInChurch.mockResolvedValueOnce([]);
      expect(await service.listMyChildrenCheckins(makeActor())).toEqual({
        activeCheckins: [],
        recentCheckouts: [],
        children: [],
      });
    });

    it('throws FORBIDDEN when actor person record is inactive', async () => {
      peopleService.resolvePersonForUser.mockResolvedValueOnce(
        makeSummary({ id: PARENT_PERSON_ID, isActive: false }),
      );
      await expect(service.listMyChildrenCheckins(makeActor())).rejects.toMatchObject({
        code: ErrorCode.FORBIDDEN,
      });
    });

    it('returns active check-ins with alert and recent checkouts without leaking internal notes', async () => {
      peopleService.resolvePersonForUser.mockResolvedValueOnce(
        makeSummary({ id: PARENT_PERSON_ID, isActive: true }),
      );
      peopleService.listDependentsForGuardianInChurch.mockResolvedValueOnce([
        makeGuardianSummary(),
      ]);
      prisma.kidsChildProfile.findMany.mockResolvedValueOnce([
        {
          id: 'prof-1',
          churchId: CHURCH_ID,
          childPersonId: CHILD_PERSON_ID,
          allergies: 'Amendoim',
          medicalNotes: 'Usa bombinha',
          specialNeeds: null,
          defaultRoomId: ROOM_ID,
          internalNotes: 'NOTA INTERNA SECRETA',
          updatedAt: NOW,
        },
      ]);
      prisma.kidsCheckin.findMany.mockResolvedValueOnce([
        {
          id: CHECKIN_ID,
          churchId: CHURCH_ID,
          sessionId: SESSION_ID,
          childPersonId: CHILD_PERSON_ID,
          roomId: ROOM_ID,
          pickupNumber: 4,
          pickupCode: '04',
          status: PrismaKidsCheckinStatus.CHECKED_IN,
          droppedOffByName: 'Carlos Silva',
          checkedInAt: NOW,
          checkedOutByName: null,
          checkedOutAt: null,
          checkinNotes: 'Chegou animado',
          session: {
            id: SESSION_ID,
            title: 'Culto Domingo Manhã',
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '09:30',
            status: PrismaKidsSessionStatus.OPEN,
          },
          room: {
            id: ROOM_ID,
            name: 'Jardim',
          },
          alerts: [
            {
              id: ALERT_ID,
              status: PrismaKidsAlertStatus.PENDING,
              displayMessage: 'Ministério Infantil (Jardim) — Código #04, favor comparecer',
              reason: PrismaKidsAlertReason.CRYING,
              internalNote: 'NOTA DO ALERTA SECRETA',
              triggeredAt: NOW,
              displayedAt: null,
            },
          ],
        },
        {
          id: '550e8400-e29b-41d4-a716-446655440051',
          churchId: CHURCH_ID,
          sessionId: SESSION_ID,
          childPersonId: CHILD_PERSON_ID,
          roomId: ROOM_ID,
          pickupNumber: 1,
          pickupCode: '01',
          status: PrismaKidsCheckinStatus.CHECKED_OUT,
          droppedOffByName: 'Carlos Silva',
          checkedInAt: NOW,
          checkedOutByName: 'Ana Silva',
          checkedOutAt: NOW,
          checkinNotes: null,
          session: {
            id: SESSION_ID,
            title: 'Culto Domingo Manhã',
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '09:30',
            status: PrismaKidsSessionStatus.OPEN,
          },
          room: {
            id: ROOM_ID,
            name: 'Jardim',
          },
          alerts: [],
        },
      ]);

      const result = await service.listMyChildrenCheckins(makeActor());
      expect(result.activeCheckins).toHaveLength(1);
      expect(result.recentCheckouts).toHaveLength(1);
      expect(result.children).toHaveLength(1);
      expect(result.activeCheckins[0]).toMatchObject({
        roomName: 'Jardim',
        pickupCode: '04',
        sessionDate: '2026-12-20',
        care: { allergies: 'Amendoim', medicalNotes: 'Usa bombinha', specialNeeds: null },
        activeAlert: {
          id: ALERT_ID,
          status: KidsAlertStatus.PENDING,
          displayMessage: 'Ministério Infantil (Jardim) — Código #04, favor comparecer',
        },
      });
      expect('internalNotes' in result.activeCheckins[0]!).toBe(false);
      expect('internalNote' in result.activeCheckins[0]!.activeAlert!).toBe(false);
      expect('reason' in result.activeCheckins[0]!.activeAlert!).toBe(false);
      expect(result.recentCheckouts[0]).toMatchObject({
        pickupCode: '01',
        checkedOutByName: 'Ana Silva',
        status: KidsCheckinStatus.CHECKED_OUT,
      });
    });
  });

  describe('settings & parent care privacy', () => {
    it('restricts updateSettings to ADMIN and returns defaults when unset', async () => {
      prisma.kidsChurchSettings.findUnique.mockResolvedValue(null);
      const defaults = await service.getSettings(makeActor({ role: ChurchRole.ADMIN }));
      expect(defaults.alertDisplayMode).toBe(KidsAlertDisplayMode.CODE_ONLY);
      expect(defaults.alertDefaultDurationSeconds).toBe(20);

      await expect(
        service.updateSettings(makeActor({ role: ChurchRole.MEMBER }), {
          alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN, status: HttpStatus.FORBIDDEN });

      prisma.kidsChurchSettings.upsert.mockResolvedValue({
        id: 'set-1',
        churchId: CHURCH_ID,
        alertDisplayMode: PrismaKidsAlertDisplayMode.CODE_AND_FIRST_NAME,
        alertPrefix: 'Kids',
        alertDefaultDurationSeconds: 30,
        createdAt: NOW,
        updatedAt: NOW,
      });
      const updated = await service.updateSettings(makeActor({ role: ChurchRole.ADMIN }), {
        alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
        alertPrefix: 'Kids',
        alertDefaultDurationSeconds: 30,
      });
      expect(updated.alertPrefix).toBe('Kids');
    });

    it('lets parents read/update care for own children without exposing internalNotes', async () => {
      peopleService.resolvePersonForUser.mockResolvedValueOnce(null);
      expect(await service.listMyChildrenCare(makeActor())).toEqual({ data: [] });

      peopleService.resolvePersonForUser.mockResolvedValue(
        makeSummary({ id: PARENT_PERSON_ID, isActive: true }),
      );
      peopleService.listDependentsForGuardianInChurch.mockResolvedValue([makeGuardianSummary()]);
      prisma.kidsChildProfile.findMany.mockResolvedValue([
        {
          childPersonId: CHILD_PERSON_ID,
          allergies: 'Amendoim',
          medicalNotes: 'Bombinha',
          specialNeeds: null,
          internalNotes: 'Segredo da equipe',
          updatedAt: NOW,
        },
      ]);

      const careList = await service.listMyChildrenCare(makeActor());
      expect(careList.data[0]?.allergies).toBe('Amendoim');
      expect('internalNotes' in (careList.data[0] as object)).toBe(false);

      // Unlinked child -> 404
      peopleService.listDependentsForGuardianInChurch.mockResolvedValueOnce([]);
      await expect(
        service.upsertMyChildCare(makeActor(), CHILD_PERSON_ID, { allergies: 'Leite' }),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });

      // Linked child -> upserts without internalNotes
      prisma.kidsChildProfile.upsert.mockResolvedValueOnce({
        childPersonId: CHILD_PERSON_ID,
        allergies: 'Leite',
        medicalNotes: null,
        specialNeeds: null,
        internalNotes: 'Segredo',
        updatedAt: NOW,
      });
      const saved = await service.upsertMyChildCare(makeActor(), CHILD_PERSON_ID, {
        allergies: 'Leite',
      });
      expect(saved.allergies).toBe('Leite');
      expect('internalNotes' in saved).toBe(false);
    });
  });

  describe('rooms & team management', () => {
    it('seeds 4 default rooms idempotently in a single createMany batch and rejects invalid age range on update', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsRoom.findMany
        .mockResolvedValueOnce([{ slug: 'jardim' }])
        .mockResolvedValueOnce([makeRoom()]);
      prisma.kidsRoom.createMany.mockResolvedValueOnce({ count: 3 });

      const seeded = await service.seedDefaultRooms(admin);
      expect(seeded.createdCount).toBe(3);
      expect(prisma.kidsRoom.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.kidsRoom.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([expect.objectContaining({ churchId: CHURCH_ID })]),
        skipDuplicates: true,
      });
      expect(prisma.kidsRoom.findUnique).not.toHaveBeenCalled();
      expect(peopleService.resolvePersonForUser).not.toHaveBeenCalled();

      prisma.kidsRoom.findFirst.mockResolvedValueOnce(makeRoom({ minAgeYears: 3, maxAgeYears: 5 }));
      await expect(service.updateRoom(admin, ROOM_ID, { maxAgeYears: 2 })).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    });

    it('adds and updates team members, avoids redundant summary lookup for active members, and handles duplicate P2002', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      peopleService.listActiveSummariesInChurch.mockResolvedValue([
        makeSummary({ id: PARENT_PERSON_ID, fullName: 'Carlos Silva' }),
      ]);
      prisma.kidsTeamMember.findMany.mockResolvedValue([
        {
          id: TEAM_ID,
          churchId: CHURCH_ID,
          personId: PARENT_PERSON_ID,
          role: PrismaKidsTeamRole.VOLUNTEER,
          isActive: true,
          notes: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ]);

      const team = await service.listTeam(admin);
      expect(team.members).toHaveLength(1);
      expect(team.eligiblePeople).toHaveLength(0);
      expect(peopleService.findSummariesByIdsInChurch).not.toHaveBeenCalled();
      expect(peopleService.resolvePersonForUser).not.toHaveBeenCalled();

      peopleService.findSummaryByIdInChurch.mockResolvedValue(
        makeSummary({ id: PARENT_PERSON_ID, fullName: 'Carlos Silva' }),
      );
      prisma.kidsTeamMember.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Dup', { code: 'P2002', clientVersion: '6.0.0' }),
      );
      await expect(
        service.addTeamMember(admin, { personId: PARENT_PERSON_ID }),
      ).rejects.toMatchObject({ code: ErrorCode.CONFLICT });

      prisma.kidsTeamMember.create.mockResolvedValueOnce({
        id: TEAM_ID,
        churchId: CHURCH_ID,
        personId: PARENT_PERSON_ID,
        role: PrismaKidsTeamRole.VOLUNTEER,
        isActive: true,
        notes: null,
        createdAt: NOW,
        updatedAt: NOW,
      });
      const added = await service.addTeamMember(admin, { personId: PARENT_PERSON_ID });
      expect(added.role).toBe(KidsTeamRole.VOLUNTEER);
    });
  });

  describe('check-in, visitor express, room switch, checkout & session close', () => {
    it('creates atomic sequential check-in and blocks duplicate active check-in with 409', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckinSession.findFirst.mockResolvedValue(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValue(makeRoom());
      peopleService.findSummaryByIdInChurch.mockResolvedValue(makeSummary());

      // Duplicate active check-in -> 409
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce({ id: CHECKIN_ID });
      await expect(
        service.createCheckin(admin, SESSION_ID, {
          childPersonId: CHILD_PERSON_ID,
          roomId: ROOM_ID,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.CONFLICT });

      // Normal atomic check-in -> code 01
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(null);
      prisma.kidsCheckinSession.update.mockResolvedValueOnce({ nextPickupNumber: 2 });
      prisma.kidsCheckin.create.mockResolvedValueOnce(makeCheckin());
      prisma.kidsChildProfile.findUnique.mockResolvedValueOnce(null);
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([
        makeGuardianSummary(),
      ]);

      const checkedIn = await service.createCheckin(admin, SESSION_ID, {
        childPersonId: CHILD_PERSON_ID,
        roomId: ROOM_ID,
      });
      expect(checkedIn.pickupCode).toBe('01');
      expect(checkedIn.status).toBe(KidsCheckinStatus.CHECKED_IN);
    });

    it('creates quick visitor check-in transactionally with care profile', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckinSession.findFirst.mockResolvedValue(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValue(makeRoom());
      peopleService.createPersonForModule
        .mockResolvedValueOnce(
          makeSummary({
            id: CHILD_PERSON_ID,
            fullName: 'Sofia Visitante',
            affiliation: PersonAffiliation.VISITOR,
          }),
        )
        .mockResolvedValueOnce(
          makeSummary({
            id: PARENT_PERSON_ID,
            fullName: 'Fernanda Visitante',
            affiliation: PersonAffiliation.VISITOR,
            phone: '11988887777',
          }),
        );
      peopleService.linkGuardianInChurch.mockResolvedValueOnce({ id: 'link-1' });
      prisma.kidsChildProfile.create.mockResolvedValueOnce({
        allergies: 'Lactose',
        medicalNotes: null,
        specialNeeds: null,
        defaultRoomId: ROOM_ID,
        internalNotes: null,
      });
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(null);
      prisma.kidsCheckinSession.update.mockResolvedValueOnce({ nextPickupNumber: 2 });
      prisma.kidsCheckin.create.mockResolvedValueOnce(makeCheckin());

      const result = await service.quickVisitorCheckin(admin, SESSION_ID, {
        childFullName: 'Sofia Visitante',
        childApproximateAgeYears: 4,
        allergies: 'Lactose',
        guardianFullName: 'Fernanda Visitante',
        guardianPhone: '11988887777',
        roomId: ROOM_ID,
      });

      expect(result.pickupCode).toBe('01');
      expect(result.care.allergies).toBe('Lactose');
      expect(result.defaultRoomId).toBe(ROOM_ID);
      expect(peopleService.createPersonForModule).toHaveBeenCalledTimes(2);
      expect(peopleService.listGuardiansForDependentsInChurch).not.toHaveBeenCalled();
    });

    it('switches room, checks out resolving active alerts, and warns before closing session with active check-ins', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });

      // Room switch
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(makeCheckin());
      prisma.kidsRoom.findFirst
        .mockResolvedValueOnce(makeRoom({ id: ROOM_2_ID, name: 'Primários' }))
        .mockResolvedValueOnce(makeRoom({ id: ROOM_2_ID, name: 'Primários' }));
      prisma.kidsCheckin.update.mockResolvedValueOnce(makeCheckin({ roomId: ROOM_2_ID }));
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      peopleService.findSummaryByIdInChurch.mockResolvedValue(makeSummary());
      prisma.kidsChildProfile.findUnique.mockResolvedValue(null);
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValue([makeGuardianSummary()]);
      prisma.kidsParentAlert.findFirst.mockResolvedValue(null);

      const moved = await service.changeCheckinRoom(admin, CHECKIN_ID, { roomId: ROOM_2_ID });
      expect(moved.roomId).toBe(ROOM_2_ID);

      // Checkout auto-resolves active alerts
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(makeCheckin());
      prisma.kidsCheckin.update.mockResolvedValueOnce(
        makeCheckin({ status: PrismaKidsCheckinStatus.CHECKED_OUT, checkedOutAt: NOW }),
      );
      prisma.kidsParentAlert.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.kidsCheckinSession.findFirst
        .mockResolvedValueOnce(makeSession())
        .mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(makeRoom());

      const out = await service.checkoutCheckin(admin, CHECKIN_ID, {
        checkedOutByPersonId: PARENT_PERSON_ID,
      });
      expect(out.status).toBe(KidsCheckinStatus.CHECKED_OUT);
      expect(prisma.kidsParentAlert.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: PrismaKidsAlertStatus.RESOLVED }),
        }),
      );

      // Close session with active checkins -> 409 without force flag
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsCheckin.count.mockResolvedValueOnce(2);
      await expect(service.closeSession(admin, SESSION_ID, {})).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        details: { reason: 'SESSION_HAS_ACTIVE_CHECKINS', activeCount: 2 },
      });

      // Force close succeeds
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsCheckin.count.mockResolvedValueOnce(2);
      prisma.kidsCheckinSession.update.mockResolvedValueOnce(
        makeSession({ status: PrismaKidsSessionStatus.CLOSED, closedAt: NOW }),
      );
      prisma.kidsCheckin.findMany.mockResolvedValueOnce([]);
      prisma.kidsRoom.findMany.mockResolvedValueOnce([makeRoom()]);
      peopleService.findSummariesByIdsInChurch.mockResolvedValueOnce([]);

      const closed = await service.closeSession(admin, SESSION_ID, {
        forceCloseWithActiveCheckins: true,
      });
      expect(closed.status).toBe(KidsSessionStatus.CLOSED);
    });
  });

  describe('alerts, 30s cooldown, MEDIA privacy, and bridge facade', () => {
    it('triggers alert respecting CODE_ONLY, enforces 30s cooldown, redacts for MEDIA, and exposes bridge facade', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckin.findFirst.mockResolvedValue(makeCheckin());
      prisma.kidsCheckinSession.findFirst.mockResolvedValue(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValue(makeRoom());
      peopleService.findSummaryByIdInChurch.mockResolvedValue(makeSummary());
      prisma.kidsChurchSettings.findUnique.mockResolvedValue(null);

      // Cooldown active -> 409 ALERT_COOLDOWN_ACTIVE
      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce({ id: ALERT_ID });
      await expect(
        service.triggerAlert(admin, CHECKIN_ID, { reason: KidsAlertReason.CRYING }),
      ).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        details: { reason: 'ALERT_COOLDOWN_ACTIVE' },
      });

      // Trigger ok
      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(null);
      prisma.kidsParentAlert.create.mockResolvedValueOnce(makeAlert());
      const created = await service.triggerAlert(admin, CHECKIN_ID, {
        reason: KidsAlertReason.CRYING,
        internalNote: 'Sente falta dos pais',
      });
      expect(created.displayMessage).toBe(
        'Ministério Infantil (Jardim) — Código #01, favor comparecer',
      );
      expect(created.reason).toBe(KidsAlertReason.CRYING);

      // MEDIA sees redacted reason and internalNote
      peopleService.resolvePersonForUser.mockResolvedValue(makeSummary({ id: PARENT_PERSON_ID }));
      prisma.kidsTeamMember.findUnique.mockResolvedValue({
        id: TEAM_ID,
        role: PrismaKidsTeamRole.MEDIA,
        isActive: true,
      });
      prisma.kidsParentAlert.findMany.mockResolvedValueOnce([makeAlert()]);

      const mediaAlerts = await service.listAlerts(makeActor(), { status: 'ACTIVE' });
      expect(mediaAlerts.data[0]?.reason).toBeNull();
      expect(mediaAlerts.data[0]?.internalNote).toBeNull();

      // MEDIA cannot access session detail -> 403
      await expect(service.getSessionDetail(makeActor(), SESSION_ID)).rejects.toMatchObject({
        code: ErrorCode.FORBIDDEN,
      });

      // Bridge facade methods
      prisma.kidsParentAlert.findMany.mockResolvedValueOnce([makeAlert()]);
      const pending = await service.listPendingAlertsForBridge(CHURCH_ID);
      expect(pending).toHaveLength(1);
      expect('reason' in (pending[0] as object)).toBe(false);

      prisma.kidsParentAlert.updateMany.mockResolvedValueOnce({ count: 1 });
      expect(await service.markAlertDisplayedByBridge(CHURCH_ID, ALERT_ID)).toBe(true);
      expect(prisma.kidsParentAlert.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: PrismaKidsAlertStatus.DISPLAYED,
            displayedBySource: 'HOLYRICS_BRIDGE',
          }),
        }),
      );
    });

    it('marks alert displayed and resolved cleanly', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(makeAlert());
      prisma.kidsParentAlert.update.mockResolvedValueOnce(
        makeAlert({ status: PrismaKidsAlertStatus.DISPLAYED, displayedBySource: 'WEB_OPERATOR' }),
      );

      const displayed = await service.markAlertDisplayed(admin, ALERT_ID);
      expect(displayed.status).toBe(KidsAlertStatus.DISPLAYED);

      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(
        makeAlert({ status: PrismaKidsAlertStatus.DISPLAYED }),
      );
      prisma.kidsParentAlert.update.mockResolvedValueOnce(
        makeAlert({ status: PrismaKidsAlertStatus.RESOLVED }),
      );
      const resolved = await service.resolveAlert(admin, ALERT_ID);
      expect(resolved.status).toBe(KidsAlertStatus.RESOLVED);

      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(makeAlert());
      prisma.kidsParentAlert.update.mockResolvedValueOnce(
        makeAlert({ status: PrismaKidsAlertStatus.CANCELLED }),
      );
      const cancelled = await service.cancelAlert(admin, ALERT_ID);
      expect(cancelled.status).toBe(KidsAlertStatus.CANCELLED);
    });

    it('covers searchChildren, upsertChildProfile, linkChildGuardian, listRooms/createRoom, listSessions/openSession/getSessionDetail, cancelCheckin, and updateTeamMember', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });

      // updateTeamMember
      prisma.kidsTeamMember.findFirst.mockResolvedValueOnce({
        id: TEAM_ID,
        churchId: CHURCH_ID,
        personId: PARENT_PERSON_ID,
        role: PrismaKidsTeamRole.VOLUNTEER,
        isActive: true,
        notes: null,
        createdAt: NOW,
        updatedAt: NOW,
      });
      prisma.kidsTeamMember.update.mockResolvedValueOnce({
        id: TEAM_ID,
        churchId: CHURCH_ID,
        personId: PARENT_PERSON_ID,
        role: PrismaKidsTeamRole.LEADER,
        isActive: true,
        notes: 'Promovido',
        createdAt: NOW,
        updatedAt: NOW,
      });
      peopleService.findSummaryByIdInChurch.mockResolvedValue(
        makeSummary({ id: PARENT_PERSON_ID, fullName: 'Carlos Silva' }),
      );
      const updatedMember = await service.updateTeamMember(admin, TEAM_ID, {
        role: KidsTeamRole.LEADER,
        notes: 'Promovido',
      });
      expect(updatedMember.role).toBe(KidsTeamRole.LEADER);

      // listRooms & createRoom
      prisma.kidsRoom.findMany.mockResolvedValueOnce([makeRoom()]);
      expect((await service.listRooms(admin)).data).toHaveLength(1);

      prisma.kidsRoom.create.mockResolvedValueOnce(
        makeRoom({ name: 'Maternal', slug: 'maternal' }),
      );
      const newRoom = await service.createRoom(admin, {
        name: 'Maternal',
        minAgeYears: 1,
        maxAgeYears: 3,
      });
      expect(newRoom.slug).toBe('maternal');

      // searchChildren matching guardian phone
      peopleService.listActiveSummariesInChurch.mockResolvedValueOnce([
        makeSummary({ id: CHILD_PERSON_ID, fullName: 'Pedro Henrique Silva' }),
      ]);
      prisma.kidsRoom.findMany.mockResolvedValueOnce([makeRoom()]);
      prisma.kidsCheckin.findMany.mockResolvedValueOnce([{ childPersonId: CHILD_PERSON_ID }]);
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([
        makeGuardianSummary(),
      ]);
      prisma.kidsChildProfile.findMany.mockResolvedValueOnce([
        {
          childPersonId: CHILD_PERSON_ID,
          allergies: 'Ovo',
          medicalNotes: null,
          specialNeeds: null,
          defaultRoomId: ROOM_ID,
          internalNotes: 'Interno',
          updatedAt: NOW,
        },
      ]);

      const searchRes = await service.searchChildren(admin, {
        search: '999990000',
        sessionId: SESSION_ID,
      });
      expect(searchRes.data).toHaveLength(1);
      expect(searchRes.data[0]?.isCheckedInActiveSession).toBe(true);
      expect(searchRes.data[0]?.suggestedRoomId).toBe(ROOM_ID);

      // upsertChildProfile & linkChildGuardian
      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(makeSummary());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(makeRoom());
      prisma.kidsChildProfile.upsert.mockResolvedValueOnce({
        childPersonId: CHILD_PERSON_ID,
        allergies: 'Amendoim',
        medicalNotes: null,
        specialNeeds: null,
        defaultRoomId: ROOM_ID,
        internalNotes: 'Observação interna',
        updatedAt: NOW,
      });
      const profileRes = await service.upsertChildProfile(admin, CHILD_PERSON_ID, {
        allergies: 'Amendoim',
        defaultRoomId: ROOM_ID,
        internalNotes: 'Observação interna',
      });
      expect(profileRes.internalNotes).toBe('Observação interna');

      peopleService.linkGuardianInChurch.mockResolvedValueOnce({ id: 'link-1' });
      await service.linkChildGuardian(admin, CHILD_PERSON_ID, {
        guardianPersonId: PARENT_PERSON_ID,
      });
      expect(peopleService.linkGuardianInChurch).toHaveBeenCalled();

      // openSession, listSessions, getSessionDetail
      prisma.kidsCheckinSession.create.mockResolvedValueOnce(makeSession());
      const opened = await service.openSession(admin, {
        title: 'Culto Domingo Manhã',
        sessionDate: '2026-12-20',
      });
      expect(opened.status).toBe(KidsSessionStatus.OPEN);

      prisma.kidsCheckinSession.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([makeSession()]);
      prisma.kidsCheckin.findMany.mockResolvedValueOnce([makeCheckin()]);
      prisma.kidsRoom.findMany.mockResolvedValueOnce([makeRoom()]);
      prisma.kidsParentAlert.findMany.mockResolvedValueOnce([{ sessionId: SESSION_ID }]);
      peopleService.findSummariesByIdsInChurch.mockResolvedValueOnce([makeSummary()]);

      const sessionsList = await service.listSessions(admin);
      expect(sessionsList.data[0]?.activeCheckinsCount).toBe(1);
      expect(sessionsList.data[0]?.pendingAlertsCount).toBe(1);

      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findMany.mockResolvedValueOnce([makeRoom()]);
      prisma.kidsCheckin.findMany.mockResolvedValueOnce([makeCheckin()]);
      prisma.kidsParentAlert.findMany.mockResolvedValueOnce([makeAlert()]);
      peopleService.findSummariesByIdsInChurch.mockResolvedValueOnce([makeSummary()]);
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([
        makeGuardianSummary(),
      ]);
      prisma.kidsChildProfile.findMany.mockResolvedValueOnce([]);

      const detail = await service.getSessionDetail(admin, SESSION_ID);
      expect(detail.checkins).toHaveLength(1);
      expect(detail.checkins[0]?.activeAlert?.id).toBe(ALERT_ID);

      // cancelCheckin cancels active alerts
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(makeCheckin());
      prisma.kidsCheckin.update.mockResolvedValueOnce(
        makeCheckin({ status: PrismaKidsCheckinStatus.CANCELLED }),
      );
      prisma.kidsParentAlert.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.kidsCheckinSession.findFirst
        .mockResolvedValueOnce(makeSession())
        .mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(makeRoom());
      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(makeSummary());
      prisma.kidsChildProfile.findUnique.mockResolvedValueOnce(null);
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([]);
      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(null);

      const cancelledCheckin = await service.cancelCheckin(admin, CHECKIN_ID);
      expect(cancelledCheckin.status).toBe(KidsCheckinStatus.CANCELLED);
    });

    it('rejects editing non-visitor check-in with 422 and updates visitor child, guardian, allergies, room and notes', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });

      // Non-visitor (CHURCH) -> 422 VALIDATION_ERROR
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(makeCheckin());
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(
        makeSummary({ affiliation: PersonAffiliation.CHURCH }),
      );
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([
        makeGuardianSummary(),
      ]);
      await expect(
        service.updateVisitorCheckin(admin, CHECKIN_ID, { childFullName: 'Pedro Editado' }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });

      // Visitor -> updates child, guardian, relationship, allergies, room, and droppedOffByName
      const visitorGuardianLink = makeGuardianSummary({
        guardian: {
          id: PARENT_PERSON_ID,
          fullName: 'Fernanda Costa',
          displayName: null,
          gender: PersonGender.FEMALE,
          birthDate: null,
          phone: '11988887777',
          affiliation: PersonAffiliation.VISITOR,
          isActive: true,
        },
      });
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(makeCheckin());
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(
        makeSummary({
          fullName: 'Sofia Costa',
          affiliation: PersonAffiliation.VISITOR,
        }),
      );
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([visitorGuardianLink]);
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(
        makeRoom({ id: ROOM_2_ID, name: 'Primários' }),
      );
      peopleService.updatePersonBasicForModule.mockResolvedValue(makeSummary());
      prisma.kidsChildProfile.upsert.mockResolvedValueOnce({
        childPersonId: CHILD_PERSON_ID,
        allergies: 'Amendoim',
      });
      peopleService.updateGuardianLink.mockResolvedValueOnce({});
      prisma.kidsCheckin.update.mockResolvedValueOnce(
        makeCheckin({
          roomId: ROOM_2_ID,
          checkinNotes: 'Chegou com o avô',
          droppedOffByName: 'Fernanda Oliveira',
        }),
      );
      // hydrateCheckinDto dependencies
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(
        makeRoom({ id: ROOM_2_ID, name: 'Primários' }),
      );
      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(
        makeSummary({
          fullName: 'Sofia Oliveira',
          affiliation: PersonAffiliation.VISITOR,
        }),
      );
      prisma.kidsChildProfile.findUnique.mockResolvedValueOnce({
        allergies: 'Amendoim',
        medicalNotes: null,
        specialNeeds: null,
        internalNotes: null,
      });
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([visitorGuardianLink]);
      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(null);

      const updated = await service.updateVisitorCheckin(admin, CHECKIN_ID, {
        childFullName: 'Sofia Oliveira',
        childApproximateAgeYears: 5,
        allergies: 'Amendoim',
        guardianFullName: 'Fernanda Oliveira',
        guardianPhone: '11977776666',
        guardianRelationship: GuardianRelationship.GRANDPARENT,
        roomId: ROOM_2_ID,
        checkinNotes: 'Chegou com o avô',
      });

      expect(peopleService.updatePersonBasicForModule).toHaveBeenNthCalledWith(
        1,
        CHURCH_ID,
        CHILD_PERSON_ID,
        expect.objectContaining({
          fullName: 'Sofia Oliveira',
          birthDate: '2021-12-20',
        }),
      );
      expect(peopleService.updatePersonBasicForModule).toHaveBeenNthCalledWith(
        2,
        CHURCH_ID,
        PARENT_PERSON_ID,
        { fullName: 'Fernanda Oliveira', phone: '11977776666' },
      );
      expect(peopleService.updateGuardianLink).toHaveBeenCalledWith(
        CHURCH_ID,
        CHILD_PERSON_ID,
        visitorGuardianLink.id,
        { relationship: GuardianRelationship.GRANDPARENT },
      );
      expect(prisma.kidsCheckin.update).toHaveBeenCalledWith({
        where: { id: CHECKIN_ID },
        data: {
          roomId: ROOM_2_ID,
          checkinNotes: 'Chegou com o avô',
          droppedOffByName: 'Fernanda Oliveira',
        },
      });
      expect(updated.roomId).toBe(ROOM_2_ID);
      expect(updated.childFullName).toBe('Sofia Oliveira');
    });

    it('filters adults out of searchChildren while keeping children, visitors with guardians, profiled teens, and already checked-in people', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      const VISITOR_CHILD_ID = '550e8400-e29b-41d4-a716-446655440022';
      const PROFILED_TEEN_ID = '550e8400-e29b-41d4-a716-446655440023';
      const UNPROFILED_TEEN_ID = '550e8400-e29b-41d4-a716-446655440024';
      const ADULT_NO_BIRTH_ID = '550e8400-e29b-41d4-a716-446655440025';
      const ADULT_WITH_USER_AND_GUARDIAN_ID = '550e8400-e29b-41d4-a716-446655440026';
      const CHECKED_IN_FALLBACK_ID = '550e8400-e29b-41d4-a716-446655440027';

      const people = [
        makeSummary({
          id: CHILD_PERSON_ID,
          fullName: 'Pedro Henrique Silva',
          birthDate: '2022-05-10',
        }),
        makeSummary({
          id: VISITOR_CHILD_ID,
          fullName: 'Sofia Visitante',
          birthDate: null,
          userId: null,
          affiliation: PersonAffiliation.VISITOR,
        }),
        makeSummary({
          id: PROFILED_TEEN_ID,
          fullName: 'Lucas Perfil',
          birthDate: '2012-01-01', // 14 years old on 2026-12-20
        }),
        makeSummary({
          id: PARENT_PERSON_ID,
          fullName: 'Carlos Silva',
          birthDate: '1990-01-01',
          userId: USER_ID,
          phone: '11999990000',
        }),
        makeSummary({
          id: ADULT_NO_BIRTH_ID,
          fullName: 'Voluntária Sem Data',
          birthDate: null,
          userId: null,
        }),
        makeSummary({
          id: UNPROFILED_TEEN_ID,
          fullName: 'Marcos Sem Perfil',
          birthDate: '2011-01-01', // 15 years old on 2026-12-20
        }),
        makeSummary({
          id: ADULT_WITH_USER_AND_GUARDIAN_ID,
          fullName: 'Adulto Com Conta E Vínculo',
          birthDate: null,
          userId: '550e8400-e29b-41d4-a716-446655440099',
        }),
        makeSummary({
          id: CHECKED_IN_FALLBACK_ID,
          fullName: 'Presente Na Sessão',
          birthDate: null,
          userId: '550e8400-e29b-41d4-a716-446655440098',
        }),
      ];

      const guardians = [
        makeGuardianSummary({ dependentPersonId: CHILD_PERSON_ID }),
        makeGuardianSummary({
          id: '550e8400-e29b-41d4-a716-446655440091',
          dependentPersonId: VISITOR_CHILD_ID,
        }),
        makeGuardianSummary({
          id: '550e8400-e29b-41d4-a716-446655440092',
          dependentPersonId: ADULT_WITH_USER_AND_GUARDIAN_ID,
        }),
      ];

      const profiles = [
        {
          childPersonId: PROFILED_TEEN_ID,
          allergies: null,
          medicalNotes: null,
          specialNeeds: null,
          defaultRoomId: null,
          internalNotes: null,
          updatedAt: NOW,
        },
      ];

      const mockSearchDeps = () => {
        peopleService.listActiveSummariesInChurch.mockResolvedValueOnce(people);
        prisma.kidsRoom.findMany.mockResolvedValueOnce([makeRoom()]);
        prisma.kidsCheckin.findMany.mockResolvedValueOnce([
          { childPersonId: CHECKED_IN_FALLBACK_ID },
        ]);
        prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
        peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce(guardians);
        prisma.kidsChildProfile.findMany.mockResolvedValueOnce(profiles);
      };

      // 1. Without search query, only eligible children appear
      mockSearchDeps();
      const allRes = await service.searchChildren(admin, { sessionId: SESSION_ID });
      expect(allRes.data.map((item) => item.childPersonId)).toEqual([
        CHILD_PERSON_ID,
        VISITOR_CHILD_ID,
        PROFILED_TEEN_ID,
        CHECKED_IN_FALLBACK_ID,
      ]);
      expect(
        allRes.data.find((item) => item.childPersonId === CHECKED_IN_FALLBACK_ID)
          ?.isCheckedInActiveSession,
      ).toBe(true);

      // 2. Searching by guardian name returns linked children, never the adult guardian
      mockSearchDeps();
      const byGuardianName = await service.searchChildren(admin, {
        search: 'Carlos',
        sessionId: SESSION_ID,
      });
      expect(byGuardianName.data.map((item) => item.childPersonId)).toEqual([
        CHILD_PERSON_ID,
        VISITOR_CHILD_ID,
      ]);

      // 3. Searching by guardian phone returns linked children, never the adult guardian
      mockSearchDeps();
      const byGuardianPhone = await service.searchChildren(admin, {
        search: '999990000',
        sessionId: SESSION_ID,
      });
      expect(byGuardianPhone.data.map((item) => item.childPersonId)).toEqual([
        CHILD_PERSON_ID,
        VISITOR_CHILD_ID,
      ]);
    });
  });

  describe('members-overview facade', () => {
    it('listActiveMinistryMembershipsInChurch returns active kids team memberships and short-circuits empty personIds', async () => {
      expect(await service.listActiveMinistryMembershipsInChurch(CHURCH_ID, [])).toEqual([]);
      expect(prisma.kidsTeamMember.findMany).not.toHaveBeenCalled();

      prisma.kidsTeamMember.findMany.mockResolvedValue([
        { personId: PARENT_PERSON_ID, role: PrismaKidsTeamRole.VOLUNTEER },
      ]);

      const result = await service.listActiveMinistryMembershipsInChurch(CHURCH_ID, [
        PARENT_PERSON_ID,
      ]);
      expect(result).toEqual([
        {
          personId: PARENT_PERSON_ID,
          role: KidsTeamRole.VOLUNTEER,
        },
      ]);
      expect(prisma.kidsTeamMember.findMany).toHaveBeenCalledWith({
        where: {
          churchId: CHURCH_ID,
          isActive: true,
          person: { isActive: true },
          personId: { in: [PARENT_PERSON_ID] },
        },
        select: {
          personId: true,
          role: true,
        },
      });
    });
  });

  describe('auto sessions & weekly schedules (BL-012)', () => {
    const SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440088';

    function makeSchedule(overrides: Record<string, unknown> = {}) {
      return {
        id: SCHEDULE_ID,
        churchId: CHURCH_ID,
        title: 'Culto Domingo Manhã',
        dayOfWeek: 0,
        startTime: '09:30',
        openMinutesBefore: 30,
        autoCloseTime: '12:00',
        isActive: true,
        displayOrder: 0,
        notes: null,
        createdAt: NOW,
        updatedAt: NOW,
        ...overrides,
      };
    }

    it('restricts schedule CRUD to canManageKids and allows VOLUNTEER to list schedules', async () => {
      const volunteer = makeActor({ role: ChurchRole.MEMBER });
      peopleService.resolvePersonForUser.mockResolvedValue(makeSummary({ id: PARENT_PERSON_ID }));
      prisma.kidsTeamMember.findUnique.mockResolvedValue({
        id: TEAM_ID,
        churchId: CHURCH_ID,
        personId: PARENT_PERSON_ID,
        role: PrismaKidsTeamRole.VOLUNTEER,
        isActive: true,
      });

      await expect(
        service.createSchedule(volunteer, {
          title: 'Culto',
          dayOfWeek: 0,
          startTime: '09:30',
          openMinutesBefore: 30,
          autoCloseTime: '12:00',
        }),
      ).rejects.toThrow(/líderes/i);

      await expect(service.deleteSchedule(volunteer, SCHEDULE_ID)).rejects.toThrow(/líderes/i);

      const list = await service.listSchedules(volunteer);
      expect(list).toEqual({
        data: [],
        nextScheduledSession: null,
        churchTimezone: 'America/Sao_Paulo',
      });
    });

    it('creates, updates (validating merged window), and deletes weekly schedules', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      const createdRow = makeSchedule();
      prisma.kidsServiceSchedule.create.mockResolvedValue(createdRow);

      const created = await service.createSchedule(admin, {
        title: 'Culto Domingo Manhã',
        dayOfWeek: 0,
        startTime: '09:30',
        openMinutesBefore: 30,
        autoCloseTime: '12:00',
      });
      expect(created.openTime).toBe('09:00');

      // Invalid merged update: autoCloseTime <= startTime
      prisma.kidsServiceSchedule.findFirst.mockResolvedValue(createdRow);
      await expect(
        service.updateSchedule(admin, SCHEDULE_ID, { autoCloseTime: '09:00' }),
      ).rejects.toMatchObject({
        status: HttpStatus.BAD_REQUEST,
      });

      // Invalid merged update: openMinutesBefore crosses midnight
      await expect(
        service.updateSchedule(admin, SCHEDULE_ID, { startTime: '00:15' }),
      ).rejects.toMatchObject({
        status: HttpStatus.BAD_REQUEST,
      });

      prisma.kidsServiceSchedule.update.mockResolvedValue({ ...createdRow, isActive: false });
      const updated = await service.updateSchedule(admin, SCHEDULE_ID, { isActive: false });
      expect(updated.isActive).toBe(false);

      prisma.kidsServiceSchedule.delete.mockResolvedValue(createdRow);
      await expect(service.deleteSchedule(admin, SCHEDULE_ID)).resolves.toBeUndefined();
    });

    it('reconciles auto-open inside window, swallows P2002 race, and auto-closes stage 1 & safety cap', async () => {
      jest.useFakeTimers();
      // Sunday 2026-12-27 09:15 BRT (12:15 UTC)
      jest.setSystemTime(new Date('2026-12-27T12:15:00.000Z'));
      const admin = makeActor({ role: ChurchRole.ADMIN });
      const rule = makeSchedule();

      try {
        prisma.kidsServiceSchedule.findMany.mockResolvedValue([rule]);
        prisma.kidsCheckinSession.findMany.mockResolvedValue([]);
        prisma.kidsCheckinSession.create.mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError('Unique constraint', {
            code: 'P2002',
            clientVersion: '6.0.0',
          }),
        );

        await expect(service.listSessions(admin)).resolves.toMatchObject({
          churchTimezone: 'America/Sao_Paulo',
        });
        expect(prisma.kidsCheckinSession.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              churchId: CHURCH_ID,
              scheduleId: SCHEDULE_ID,
              openedAutomatically: true,
              autoCloseTime: '12:00',
            }),
          }),
        );

        // Stage 1: overdue with 0 active check-ins -> AUTO_ON_TIME + hidden when 0 valid check-ins
        const overdueEmpty = makeSession({
          scheduleId: SCHEDULE_ID,
          scheduledCloseAt: new Date('2026-12-27T12:00:00.000Z'),
          safetyCloseAt: new Date('2026-12-27T14:00:00.000Z'),
        });
        prisma.kidsServiceSchedule.findMany.mockResolvedValue([]);
        prisma.kidsCheckinSession.findMany
          .mockResolvedValueOnce([overdueEmpty])
          .mockResolvedValueOnce([]);
        prisma.kidsCheckin.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
        prisma.kidsCheckinSession.update.mockResolvedValue({
          ...overdueEmpty,
          status: PrismaKidsSessionStatus.CLOSED,
        });

        await service.listSessions(admin);
        expect(prisma.kidsCheckinSession.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              status: PrismaKidsSessionStatus.CLOSED,
              closeReason: PrismaKidsSessionCloseReason.AUTO_ON_TIME,
              isHiddenFromHistory: true,
            }),
          }),
        );

        // Stage 2 safety cap: active check-ins past safetyCloseAt -> AUTO_SAFETY_CAP, cancels alerts, keeps check-in
        jest.clearAllMocks();
        prisma.church.findUnique.mockResolvedValue({ timezone: 'America/Sao_Paulo' });
        prisma.kidsServiceSchedule.findMany.mockResolvedValue([]);
        const overdueSafety = makeSession({
          scheduleId: SCHEDULE_ID,
          scheduledCloseAt: new Date('2026-12-27T10:00:00.000Z'),
          safetyCloseAt: new Date('2026-12-27T12:00:00.000Z'),
        });
        prisma.kidsCheckinSession.findMany
          .mockResolvedValueOnce([overdueSafety])
          .mockResolvedValueOnce([]);
        prisma.kidsCheckin.count.mockResolvedValueOnce(2).mockResolvedValueOnce(2);
        prisma.kidsParentAlert.findMany.mockResolvedValue([]);
        prisma.kidsParentAlert.updateMany.mockResolvedValue({ count: 1 });
        prisma.kidsCheckinSession.update.mockResolvedValue({
          ...overdueSafety,
          status: PrismaKidsSessionStatus.CLOSED,
        });

        await service.listPendingAlertsForBridge(CHURCH_ID);
        expect(prisma.kidsCheckinSession.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              status: PrismaKidsSessionStatus.CLOSED,
              closeReason: PrismaKidsSessionCloseReason.AUTO_SAFETY_CAP,
              isHiddenFromHistory: false,
            }),
          }),
        );
        expect(prisma.kidsParentAlert.updateMany).toHaveBeenCalled();
        expect(prisma.kidsParentAlert.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              session: { status: PrismaKidsSessionStatus.OPEN },
            }),
          }),
        );
      } finally {
        jest.useRealTimers();
      }
    });

    it('supports open-now (idempotent if OPEN, 409 if CLOSED) and extend (+30m shifting safety cap)', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-27T11:30:00.000Z'));
      const admin = makeActor({ role: ChurchRole.ADMIN });
      const rule = makeSchedule();

      try {
        prisma.kidsServiceSchedule.findFirst.mockResolvedValue(rule);
        prisma.kidsCheckinSession.findFirst.mockResolvedValue(null);
        prisma.kidsCheckinSession.create.mockResolvedValue(
          makeSession({
            scheduleId: SCHEDULE_ID,
            sessionDate: new Date('2026-12-27T00:00:00.000Z'),
            autoCloseTime: '12:00',
            scheduledCloseAt: new Date('2026-12-27T15:00:00.000Z'),
            safetyCloseAt: new Date('2026-12-27T17:00:00.000Z'),
            openedAutomatically: false,
          }),
        );

        const opened = await service.openScheduledSessionNow(admin, SCHEDULE_ID);
        expect(opened.scheduleId).toBe(SCHEDULE_ID);
        expect(opened.openedAutomatically).toBe(false);

        // Already CLOSED today -> 409
        prisma.kidsCheckinSession.findFirst.mockResolvedValue(
          makeSession({
            scheduleId: SCHEDULE_ID,
            status: PrismaKidsSessionStatus.CLOSED,
          }),
        );
        await expect(service.openScheduledSessionNow(admin, SCHEDULE_ID)).rejects.toMatchObject({
          status: HttpStatus.CONFLICT,
        });

        // Extend +30 min shifts both scheduledCloseAt and safetyCloseAt
        const openSession = makeSession({
          scheduledCloseAt: new Date('2026-12-27T15:00:00.000Z'),
          safetyCloseAt: new Date('2026-12-27T17:00:00.000Z'),
        });
        prisma.kidsCheckinSession.findFirst.mockResolvedValue(openSession);
        prisma.kidsCheckinSession.update.mockImplementation(async ({ data }) => ({
          ...openSession,
          ...data,
          extendedMinutesTotal: 30,
        }));
        prisma.kidsCheckin.findMany.mockResolvedValue([]);
        prisma.kidsRoom.findMany.mockResolvedValue([]);
        peopleService.findSummariesByIdsInChurch.mockResolvedValue([]);

        const extended = await service.extendSession(admin, SESSION_ID, { minutes: 30 });
        expect(extended.scheduledCloseAt).toBe('2026-12-27T15:30:00.000Z');
        expect(extended.safetyCloseAt).toBe('2026-12-27T17:30:00.000Z');
        expect(extended.extendedMinutesTotal).toBe(30);
      } finally {
        jest.useRealTimers();
      }
    });

    it('blocks open-now on non-service days and safely handles cancelSessionOpening', async () => {
      jest.useFakeTimers();
      // Saturday 2026-12-26 15:00 BRT (18:00 UTC) -> Sunday schedule is NOT today
      jest.setSystemTime(new Date('2026-12-26T18:00:00.000Z'));
      const admin = makeActor({ role: ChurchRole.ADMIN });
      const rule = makeSchedule();

      try {
        prisma.kidsServiceSchedule.findFirst.mockResolvedValue(rule);
        await expect(service.openScheduledSessionNow(admin, SCHEDULE_ID)).rejects.toMatchObject({
          status: HttpStatus.CONFLICT,
          message: expect.stringMatching(/apenas no dia do culto/i),
        });

        // Sunday 2026-12-27 08:30 BRT (11:30 UTC), before 09:00 openTime -> cancelSessionOpening allowed with 0 check-ins
        jest.setSystemTime(new Date('2026-12-27T11:30:00.000Z'));
        const earlySession = makeSession({
          scheduleId: SCHEDULE_ID,
          sessionDate: new Date('2026-12-27T00:00:00.000Z'),
          autoCloseTime: '12:00',
          scheduledCloseAt: new Date('2026-12-27T15:00:00.000Z'),
          safetyCloseAt: new Date('2026-12-27T17:00:00.000Z'),
        });
        prisma.kidsCheckinSession.findFirst.mockResolvedValue(earlySession);
        prisma.kidsCheckin.count.mockResolvedValueOnce(0);
        prisma.kidsServiceSchedule.findFirst.mockResolvedValue(rule);
        prisma.kidsCheckinSession.delete.mockResolvedValue(earlySession);

        await expect(service.cancelSessionOpening(admin, SESSION_ID)).resolves.toBeUndefined();
        expect(prisma.kidsCheckinSession.delete).toHaveBeenCalledWith({
          where: { id: SESSION_ID },
        });

        // Blocked when check-ins already exist
        prisma.kidsCheckin.count.mockResolvedValueOnce(1);
        prisma.kidsServiceSchedule.findFirst.mockResolvedValue(rule);
        await expect(service.cancelSessionOpening(admin, SESSION_ID)).rejects.toMatchObject({
          status: HttpStatus.CONFLICT,
          message: expect.stringMatching(/crianças registradas/i),
        });

        // Blocked when already past scheduled openTime (09:15 BRT >= 09:00 BRT)
        jest.setSystemTime(new Date('2026-12-27T12:15:00.000Z'));
        prisma.kidsCheckin.count.mockResolvedValueOnce(0);
        prisma.kidsServiceSchedule.findFirst.mockResolvedValue(rule);
        await expect(service.cancelSessionOpening(admin, SESSION_ID)).rejects.toMatchObject({
          status: HttpStatus.CONFLICT,
          message: expect.stringMatching(/abertura automática já iniciou/i),
        });

        // Manual session (no scheduleId) with 0 check-ins can always be cancelled
        prisma.kidsCheckinSession.findFirst.mockResolvedValue(makeSession({ scheduleId: null }));
        prisma.kidsCheckin.count.mockResolvedValueOnce(0);
        await expect(service.cancelSessionOpening(admin, SESSION_ID)).resolves.toBeUndefined();
      } finally {
        jest.useRealTimers();
      }
    });

    it('auto-closes session after last checkout past scheduledCloseAt', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-27T15:10:00.000Z'));
      const admin = makeActor({ role: ChurchRole.ADMIN });

      try {
        const checkin = makeCheckin();
        prisma.kidsCheckin.findFirst.mockResolvedValue(checkin);
        prisma.kidsCheckin.update.mockResolvedValue({
          ...checkin,
          status: PrismaKidsCheckinStatus.CHECKED_OUT,
          checkedOutAt: new Date('2026-12-27T15:10:00.000Z'),
        });
        prisma.kidsCheckinSession.findFirst.mockResolvedValue(
          makeSession({
            scheduleId: SCHEDULE_ID,
            scheduledCloseAt: new Date('2026-12-27T15:00:00.000Z'),
            safetyCloseAt: new Date('2026-12-27T17:00:00.000Z'),
          }),
        );
        // remainingActive = 0, validCount = 1
        prisma.kidsCheckin.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
        prisma.kidsCheckinSession.update.mockResolvedValue(
          makeSession({ status: PrismaKidsSessionStatus.CLOSED }),
        );
        peopleService.findSummaryByIdInChurch.mockResolvedValue(makeSummary());
        prisma.kidsRoom.findFirst.mockResolvedValue(makeRoom());
        prisma.kidsChildProfile.findUnique.mockResolvedValue(null);
        peopleService.listGuardiansForDependentsInChurch.mockResolvedValue([]);
        prisma.kidsParentAlert.findFirst.mockResolvedValue(null);

        await service.checkoutCheckin(admin, CHECKIN_ID, { checkedOutByName: 'Carlos' });

        expect(prisma.kidsCheckinSession.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              status: PrismaKidsSessionStatus.CLOSED,
              closeReason: PrismaKidsSessionCloseReason.AUTO_AFTER_LAST_CHECKOUT,
              isHiddenFromHistory: false,
            }),
          }),
        );
        expect(KidsSessionCloseReason.AUTO_AFTER_LAST_CHECKOUT).toBe('AUTO_AFTER_LAST_CHECKOUT');
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('kids-batch-checkin (BL-016)', () => {
    const CHILD_2_ID = '550e8400-e29b-41d4-a716-446655440022';

    it('seeds Juniores as ATTENDANCE and other default rooms as PICKUP_CODE', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsRoom.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
      prisma.kidsRoom.createMany.mockResolvedValueOnce({ count: 4 });

      await service.seedDefaultRooms(admin);

      expect(prisma.kidsRoom.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            slug: 'bercario',
            checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
          }),
          expect.objectContaining({
            slug: 'juniores',
            checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
          }),
        ]),
        skipDuplicates: true,
      });
    });

    it('rejects batch check-in for PICKUP_CODE rooms', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(
        makeRoom({ checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE }),
      );
      peopleService.findSummariesByIdsInChurch.mockResolvedValueOnce([makeSummary()]);

      await expect(
        service.batchCreateCheckins(admin, SESSION_ID, {
          roomId: ROOM_ID,
          childPersonIds: [CHILD_PERSON_ID],
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    });

    it('creates batch check-ins without incrementing nextPickupNumber and skips already checked-in', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      const child1 = makeSummary({ id: CHILD_PERSON_ID, fullName: 'Lucas Silva' });
      const child2 = makeSummary({ id: CHILD_2_ID, fullName: 'Pedro Souza' });
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(
        makeRoom({
          id: ROOM_2_ID,
          name: 'Juniores',
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
        }),
      );
      peopleService.findSummariesByIdsInChurch.mockResolvedValueOnce([child1, child2]);
      prisma.kidsCheckin.findMany.mockResolvedValueOnce([{ childPersonId: CHILD_PERSON_ID }]);
      prisma.kidsCheckin.create.mockResolvedValueOnce(
        makeCheckin({
          id: '550e8400-e29b-41d4-a716-446655440099',
          childPersonId: CHILD_2_ID,
          roomId: ROOM_2_ID,
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
          pickupNumber: null,
          pickupCode: null,
        }),
      );
      prisma.kidsChildProfile.findMany.mockResolvedValueOnce([]);
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([]);

      const result = await service.batchCreateCheckins(admin, SESSION_ID, {
        roomId: ROOM_2_ID,
        childPersonIds: [CHILD_PERSON_ID, CHILD_2_ID],
      });

      expect(prisma.kidsCheckinSession.update).not.toHaveBeenCalled();
      expect(result.skippedAlreadyCheckedInIds).toEqual([CHILD_PERSON_ID]);
      expect(result.created).toHaveLength(1);
      expect(result.created[0]?.checkinMode).toBe(KidsRoomCheckinMode.ATTENDANCE);
      expect(result.created[0]?.pickupCode).toBeNull();
      expect(result.created[0]?.pickupNumber).toBeNull();
    });

    it('throws CONFLICT if all children in batch are already checked in', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(
        makeRoom({
          id: ROOM_2_ID,
          name: 'Juniores',
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
        }),
      );
      peopleService.findSummariesByIdsInChurch.mockResolvedValueOnce([makeSummary()]);
      prisma.kidsCheckin.findMany.mockResolvedValueOnce([{ childPersonId: CHILD_PERSON_ID }]);

      await expect(
        service.batchCreateCheckins(admin, SESSION_ID, {
          roomId: ROOM_2_ID,
          childPersonIds: [CHILD_PERSON_ID],
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        status: HttpStatus.CONFLICT,
      });
    });

    it('allows quick visitor check-in without guardian for ATTENDANCE room and requires it for PICKUP_CODE', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });

      // PICKUP_CODE without guardian -> 422
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(
        makeRoom({ checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE }),
      );
      await expect(
        service.quickVisitorCheckin(admin, SESSION_ID, {
          childFullName: 'Visitante Menor',
          childApproximateAgeYears: 4,
          guardianFullName: null,
          roomId: ROOM_ID,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });

      // ATTENDANCE without guardian -> ok, no guardian created, no code
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(
        makeRoom({
          id: ROOM_2_ID,
          name: 'Juniores',
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
        }),
      );
      peopleService.createPersonForModule.mockResolvedValueOnce(
        makeSummary({
          id: CHILD_PERSON_ID,
          fullName: 'Visitante Maior',
          affiliation: PersonAffiliation.VISITOR,
        }),
      );
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(null);
      prisma.kidsCheckin.create.mockResolvedValueOnce(
        makeCheckin({
          roomId: ROOM_2_ID,
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
          pickupNumber: null,
          pickupCode: null,
          droppedOffByPersonId: null,
          droppedOffByName: null,
        }),
      );

      const created = await service.quickVisitorCheckin(admin, SESSION_ID, {
        childFullName: 'Visitante Maior',
        childApproximateAgeYears: 10,
        guardianFullName: null,
        roomId: ROOM_2_ID,
      });

      expect(peopleService.createPersonForModule).toHaveBeenCalledTimes(1);
      expect(peopleService.linkGuardianInChurch).not.toHaveBeenCalled();
      expect(created.guardians).toEqual([]);
      expect(created.pickupCode).toBeNull();
      expect(created.checkinMode).toBe(KidsRoomCheckinMode.ATTENDANCE);
    });

    it('generates pickupCode when moving a check-in from ATTENDANCE to PICKUP_CODE', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(
        makeCheckin({
          roomId: ROOM_2_ID,
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
          pickupNumber: null,
          pickupCode: null,
        }),
      );
      prisma.kidsRoom.findFirst
        .mockResolvedValueOnce(
          makeRoom({
            id: ROOM_ID,
            name: 'Primários',
            checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
          }),
        )
        .mockResolvedValueOnce(
          makeRoom({
            id: ROOM_ID,
            name: 'Primários',
            checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
          }),
        );
      prisma.kidsCheckinSession.update.mockResolvedValueOnce({ nextPickupNumber: 5 });
      prisma.kidsCheckin.update.mockResolvedValueOnce(
        makeCheckin({
          roomId: ROOM_ID,
          checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
          pickupNumber: 4,
          pickupCode: '04',
        }),
      );
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(makeSummary());
      prisma.kidsChildProfile.findUnique.mockResolvedValueOnce(null);
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([]);
      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(null);

      const moved = await service.changeCheckinRoom(admin, CHECKIN_ID, { roomId: ROOM_ID });

      expect(prisma.kidsCheckinSession.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { nextPickupNumber: { increment: 1 } } }),
      );
      expect(moved.pickupNumber).toBe(4);
      expect(moved.pickupCode).toBe('04');
      expect(moved.checkinMode).toBe(KidsRoomCheckinMode.PICKUP_CODE);
    });

    it('preserves historical pickupCode when moving from PICKUP_CODE to ATTENDANCE', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(
        makeCheckin({
          roomId: ROOM_ID,
          checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
          pickupNumber: 3,
          pickupCode: '03',
        }),
      );
      prisma.kidsRoom.findFirst
        .mockResolvedValueOnce(
          makeRoom({
            id: ROOM_2_ID,
            name: 'Juniores',
            checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
          }),
        )
        .mockResolvedValueOnce(
          makeRoom({
            id: ROOM_2_ID,
            name: 'Juniores',
            checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
          }),
        );
      prisma.kidsCheckin.update.mockResolvedValueOnce(
        makeCheckin({
          roomId: ROOM_2_ID,
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
          pickupNumber: 3,
          pickupCode: '03',
        }),
      );
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(makeSummary());
      prisma.kidsChildProfile.findUnique.mockResolvedValueOnce(null);
      peopleService.listGuardiansForDependentsInChurch.mockResolvedValueOnce([]);
      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(null);

      const moved = await service.changeCheckinRoom(admin, CHECKIN_ID, { roomId: ROOM_2_ID });

      expect(prisma.kidsCheckinSession.update).not.toHaveBeenCalled();
      expect(moved.pickupCode).toBe('03');
      expect(moved.checkinMode).toBe(KidsRoomCheckinMode.ATTENDANCE);
    });

    it('triggers alert using first name without code for ATTENDANCE check-ins', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckin.findFirst.mockResolvedValueOnce(
        makeCheckin({
          roomId: ROOM_2_ID,
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
          pickupNumber: null,
          pickupCode: null,
        }),
      );
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      prisma.kidsRoom.findFirst.mockResolvedValueOnce(
        makeRoom({
          id: ROOM_2_ID,
          name: 'Juniores',
          checkinMode: PrismaKidsRoomCheckinMode.ATTENDANCE,
        }),
      );
      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(
        makeSummary({ fullName: 'Pedro Henrique Silva' }),
      );
      prisma.kidsChurchSettings.findUnique.mockResolvedValueOnce(null); // defaults to CODE_ONLY
      prisma.kidsParentAlert.findFirst.mockResolvedValueOnce(null);
      prisma.kidsParentAlert.create.mockResolvedValueOnce(
        makeAlert({
          roomId: ROOM_2_ID,
          pickupCode: null,
          displayMessage:
            'Ministério Infantil (Juniores) — Responsável por Pedro, favor comparecer',
          room: { name: 'Juniores' },
        }),
      );

      const alert = await service.triggerAlert(admin, CHECKIN_ID, {});

      expect(alert.pickupCode).toBeNull();
      expect(alert.displayMessage).toBe(
        'Ministério Infantil (Juniores) — Responsável por Pedro, favor comparecer',
      );
    });

    it('does not block manual close when only ATTENDANCE check-ins remain active', async () => {
      const admin = makeActor({ role: ChurchRole.ADMIN });
      prisma.kidsCheckinSession.findFirst.mockResolvedValueOnce(makeSession());
      // pendingPickupCount = 0
      prisma.kidsCheckin.count.mockResolvedValueOnce(0).mockResolvedValueOnce(2);
      prisma.kidsCheckinSession.update.mockResolvedValueOnce(
        makeSession({
          status: PrismaKidsSessionStatus.CLOSED,
          closeReason: PrismaKidsSessionCloseReason.MANUAL,
        }),
      );
      prisma.kidsParentAlert.updateMany.mockResolvedValueOnce({ count: 0 });
      prisma.kidsCheckin.findMany.mockResolvedValueOnce([]);
      prisma.kidsRoom.findMany.mockResolvedValueOnce([]);
      prisma.kidsParentAlert.count.mockResolvedValueOnce(0);
      prisma.church.findUnique.mockResolvedValueOnce({ timezone: 'America/Sao_Paulo' });
      peopleService.findSummariesByIdsInChurch.mockResolvedValueOnce([]);

      const closed = await service.closeSession(admin, SESSION_ID, {
        forceCloseWithActiveCheckins: false,
      });

      expect(closed.status).toBe(KidsSessionStatus.CLOSED);
      expect(prisma.kidsCheckin.count).toHaveBeenNthCalledWith(1, {
        where: {
          churchId: CHURCH_ID,
          sessionId: SESSION_ID,
          status: PrismaKidsCheckinStatus.CHECKED_IN,
          checkinMode: PrismaKidsRoomCheckinMode.PICKUP_CODE,
        },
      });
    });
  });
});
