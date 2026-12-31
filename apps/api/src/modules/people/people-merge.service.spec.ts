import { HttpStatus } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  MergePeopleDiscardedAccountAction,
  PersonMergeConflictField,
  PersonMergeNotesChoice,
  PersonMergeSide,
} from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaChurchAccessAuditAction,
  ChurchRole as PrismaChurchRole,
  FamilyMemberRole as PrismaFamilyMemberRole,
  KidsTeamRole as PrismaKidsTeamRole,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  PersonMembershipStatus as PrismaPersonMembershipStatus,
  PersonRelationshipType as PrismaPersonRelationshipType,
  WorshipSkillPriority as PrismaWorshipSkillPriority,
  WorshipTeamRole as PrismaWorshipTeamRole,
} from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleMergeService } from './people-merge.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const ADMIN_USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const TARGET_ID = '550e8400-e29b-41d4-a716-446655440010';
const SOURCE_ID = '550e8400-e29b-41d4-a716-446655440020';
const OTHER_PERSON_ID = '550e8400-e29b-41d4-a716-446655440030';
const USER_A_ID = '550e8400-e29b-41d4-a716-446655440041';
const USER_B_ID = '550e8400-e29b-41d4-a716-446655440042';
const FAMILY_A_ID = '550e8400-e29b-41d4-a716-446655440051';
const FAMILY_B_ID = '550e8400-e29b-41d4-a716-446655440052';
const WTM_A_ID = '550e8400-e29b-41d4-a716-446655440061';
const WTM_B_ID = '550e8400-e29b-41d4-a716-446655440062';
const KTM_A_ID = '550e8400-e29b-41d4-a716-446655440071';
const KTM_B_ID = '550e8400-e29b-41d4-a716-446655440072';

const ADMIN_ACTOR: AuthenticatedContext = {
  userId: ADMIN_USER_ID,
  authUserId: 'auth-admin',
  email: 'admin@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.ADMIN,
  userProfile: { name: 'Tiago Admin', avatarUrl: null },
};

function makePersonRow(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-12-30T10:00:00.000Z');
  return {
    id: TARGET_ID,
    churchId: CHURCH_ID,
    userId: null,
    fullName: 'Érica',
    displayName: null,
    gender: PrismaPersonGender.FEMALE,
    birthDate: null,
    birthMonth: null,
    affiliation: PrismaPersonAffiliation.CHURCH,
    membershipStatus: PrismaPersonMembershipStatus.MEMBER,
    maritalStatus: null,
    isBaptized: null,
    baptismDate: null,
    joinedChurchAt: null,
    addressZipCode: null,
    addressStreet: null,
    addressNumber: null,
    addressComplement: null,
    addressNeighborhood: null,
    addressCity: null,
    addressState: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    email: 'junioraraujoerica+erica@gmail.com',
    phone: null,
    notes: null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    user: null,
    familyMembership: null,
    worshipTeamMembers: [],
    kidsTeamMembers: [],
    kidsChildProfiles: [],
    ...overrides,
  };
}

function createPrismaMock() {
  const tx = {
    person: {
      findMany: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
      findUniqueOrThrow: jest.fn(),
    },
    churchMembership: {
      count: jest.fn().mockResolvedValue(2),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    user: {
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    churchAccessAuditLog: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({}),
    },
    familyMember: {
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    personGuardian: {
      count: jest.fn().mockResolvedValue(0),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    personRelationship: {
      count: jest.fn().mockResolvedValue(0),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    familyInvitation: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    dependentLinkRequest: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    worshipTeamMember: {
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    worshipMemberSkill: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    worshipMemberAllowedCombination: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    worshipScheduleConstraint: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    worshipServiceAssignment: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    worshipSongMinisterKey: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    worshipServiceRepertoireItem: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    kidsTeamMember: {
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    kidsRotationTeamMember: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    kidsChildProfile: {
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    kidsCheckin: {
      count: jest.fn().mockResolvedValue(0),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  };

  const prisma = {
    ...tx,
    $transaction: jest.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  };

  return { prisma: prisma as unknown as PrismaService, tx };
}

describe('PeopleMergeService', () => {
  it('computes smart defaults in getMergePreview for the Érica duplicate-email scenario', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      fullName: 'Érica',
      membershipStatus: PrismaPersonMembershipStatus.MEMBER,
      email: 'junioraraujoerica+erica@gmail.com',
      worshipTeamMembers: [
        {
          id: WTM_A_ID,
          churchId: CHURCH_ID,
          personId: TARGET_ID,
          role: PrismaWorshipTeamRole.MEMBER,
          isActive: true,
          notes: null,
        },
      ],
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      userId: USER_B_ID,
      fullName: 'Érica Soares Araújo',
      displayName: 'Érica',
      birthDate: new Date('1991-02-03T00:00:00.000Z'),
      membershipStatus: PrismaPersonMembershipStatus.ATTENDEE,
      email: 'ericasoaresaraujo3@gmail.com',
      phone: '44991188413',
      user: {
        id: USER_B_ID,
        authUserId: 'auth-erica',
        email: 'ericasoaresaraujo3@gmail.com',
        name: 'Érica Soares Araújo',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-b', churchId: CHURCH_ID, userId: USER_B_ID, role: PrismaChurchRole.MEMBER }],
      },
    });

    tx.person.findMany.mockResolvedValue([target, source]);

    const preview = await service.getMergePreview(ADMIN_ACTOR, {
      targetPersonId: TARGET_ID,
      sourcePersonId: SOURCE_ID,
    });

    expect(preview.accountConflict.requiresChoice).toBe(false);
    expect(preview.accountConflict.defaultKeep).toBe(PersonMergeSide.SOURCE);
    expect(preview.familyConflict.requiresChoice).toBe(false);

    // Smart defaults: fuller name from SOURCE, MEMBER status from TARGET, linked account's email from SOURCE
    const fullNameConflict = preview.fieldConflicts.find(
      (c) => c.field === PersonMergeConflictField.FULL_NAME,
    );
    expect(fullNameConflict?.defaultChoice).toBe(PersonMergeNotesChoice.SOURCE);

    const statusConflict = preview.fieldConflicts.find(
      (c) => c.field === PersonMergeConflictField.MEMBERSHIP_STATUS,
    );
    expect(statusConflict?.defaultChoice).toBe(PersonMergeNotesChoice.TARGET);

    const emailConflict = preview.fieldConflicts.find(
      (c) => c.field === PersonMergeConflictField.EMAIL,
    );
    expect(emailConflict?.defaultChoice).toBe(PersonMergeNotesChoice.SOURCE);

    // Blank fields on target are auto-filled from source
    expect(preview.autoFilledFields.map((f) => f.field)).toEqual(
      expect.arrayContaining([
        PersonMergeConflictField.DISPLAY_NAME,
        PersonMergeConflictField.BIRTH_DATE,
        PersonMergeConflictField.PHONE,
      ]),
    );

    expect(preview.transferSummary.resultingWorshipRole).toBe('MEMBER');
  });

  it('merges Érica duplicate cleanly: frees source unique fields, transfers account, writes audit log, and hard-deletes source', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      fullName: 'Érica',
      membershipStatus: PrismaPersonMembershipStatus.MEMBER,
      email: 'junioraraujoerica+erica@gmail.com',
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      userId: USER_B_ID,
      fullName: 'Érica Soares Araújo',
      displayName: 'Érica',
      birthDate: new Date('1991-02-03T00:00:00.000Z'),
      membershipStatus: PrismaPersonMembershipStatus.ATTENDEE,
      email: 'ericasoaresaraujo3@gmail.com',
      phone: '44991188413',
      user: {
        id: USER_B_ID,
        authUserId: 'auth-erica',
        email: 'ericasoaresaraujo3@gmail.com',
        name: 'Érica Soares Araújo',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-b', churchId: CHURCH_ID, userId: USER_B_ID, role: PrismaChurchRole.MEMBER }],
      },
    });

    tx.person.findMany.mockResolvedValue([target, source]);
    tx.person.findUniqueOrThrow.mockResolvedValue({
      ...target,
      userId: USER_B_ID,
      fullName: 'Érica Soares Araújo',
      displayName: 'Érica',
      birthDate: new Date('1991-02-03T00:00:00.000Z'),
      email: 'ericasoaresaraujo3@gmail.com',
      phone: '44991188413',
      user: source.user,
    });

    const result = await service.mergePeople(ADMIN_ACTOR, {
      targetPersonId: TARGET_ID,
      sourcePersonId: SOURCE_ID,
      fieldChoices: {
        fullName: PersonMergeSide.SOURCE,
        membershipStatus: PersonMergeSide.TARGET,
        email: PersonMergeSide.SOURCE,
      },
    });

    // First update clears source's userId and email before target update
    expect(tx.person.update).toHaveBeenNthCalledWith(1, {
      where: { id: SOURCE_ID },
      data: { userId: null, email: null },
    });

    expect(tx.person.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: TARGET_ID },
        data: expect.objectContaining({
          fullName: 'Érica Soares Araújo',
          displayName: 'Érica',
          membershipStatus: PrismaPersonMembershipStatus.MEMBER,
          email: 'ericasoaresaraujo3@gmail.com',
          phone: '44991188413',
          birthMonth: 2,
          userId: USER_B_ID,
        }),
      }),
    );

    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.PERSON_MERGED,
          targetPersonId: TARGET_ID,
          targetUserId: USER_B_ID,
        }),
      }),
    );
    expect(tx.person.delete).toHaveBeenCalledWith({ where: { id: SOURCE_ID } });
    expect(result.discardedAccountAction).toBe(MergePeopleDiscardedAccountAction.NONE);
    expect(result.mergedSourcePersonId).toBe(SOURCE_ID);
  });

  it('cancels pre-registration automatically when both have accounts and pre-registered account is discarded', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      userId: USER_A_ID,
      email: 'old@igreja.com',
      user: {
        id: USER_A_ID,
        authUserId: null, // pre-registration!
        email: 'old@igreja.com',
        name: 'Érica Antiga',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-a', churchId: CHURCH_ID, userId: USER_A_ID, role: PrismaChurchRole.MEMBER }],
      },
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      userId: USER_B_ID,
      email: 'nova@igreja.com',
      user: {
        id: USER_B_ID,
        authUserId: 'auth-nova',
        email: 'nova@igreja.com',
        name: 'Érica Nova',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-b', churchId: CHURCH_ID, userId: USER_B_ID, role: PrismaChurchRole.MEMBER }],
      },
    });

    tx.person.findMany.mockResolvedValue([target, source]);
    tx.churchMembership.count
      .mockResolvedValueOnce(2) // active admins
      .mockResolvedValueOnce(0); // other church memberships for discarded user
    tx.person.findUniqueOrThrow.mockResolvedValue({ ...target, userId: USER_B_ID, user: source.user });

    const result = await service.mergePeople(ADMIN_ACTOR, {
      targetPersonId: TARGET_ID,
      sourcePersonId: SOURCE_ID,
      fieldChoices: {},
      accountChoice: PersonMergeSide.SOURCE,
    });

    expect(tx.user.delete).toHaveBeenCalledWith({ where: { id: USER_A_ID } });
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED,
          targetEmail: 'old@igreja.com',
        }),
      }),
    );
    expect(result.discardedAccountAction).toBe(
      MergePeopleDiscardedAccountAction.CANCELLED_PRE_REGISTRATION,
    );
    expect(result.discardedAccountEmail).toBe('old@igreja.com');
  });

  it('deactivates and downgrades discarded logged-in account when both have logged-in accounts', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      userId: USER_A_ID,
      user: {
        id: USER_A_ID,
        authUserId: 'auth-a',
        email: 'a@igreja.com',
        name: 'Conta A',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-a', churchId: CHURCH_ID, userId: USER_A_ID, role: PrismaChurchRole.MEMBER }],
      },
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      userId: USER_B_ID,
      user: {
        id: USER_B_ID,
        authUserId: 'auth-b',
        email: 'b@igreja.com',
        name: 'Conta B',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-b', churchId: CHURCH_ID, userId: USER_B_ID, role: PrismaChurchRole.ADMIN }],
      },
    });

    tx.person.findMany.mockResolvedValue([target, source]);
    tx.churchMembership.count.mockResolvedValue(2); // 2 active admins
    tx.person.findUniqueOrThrow.mockResolvedValue(target);

    const result = await service.mergePeople(ADMIN_ACTOR, {
      targetPersonId: TARGET_ID,
      sourcePersonId: SOURCE_ID,
      fieldChoices: {},
      accountChoice: PersonMergeSide.TARGET,
    });

    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: USER_B_ID },
      data: { isActive: false },
    });
    expect(tx.churchMembership.update).toHaveBeenCalledWith({
      where: { id: 'mem-b' },
      data: { role: PrismaChurchRole.MEMBER },
    });
    expect(result.discardedAccountAction).toBe(MergePeopleDiscardedAccountAction.DEACTIVATED);
  });

  it('forbids discarding the actor own account', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      userId: ADMIN_USER_ID,
      user: {
        id: ADMIN_USER_ID,
        authUserId: 'auth-admin',
        email: 'admin@igreja.com',
        name: 'Tiago Admin',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-adm', churchId: CHURCH_ID, userId: ADMIN_USER_ID, role: PrismaChurchRole.ADMIN }],
      },
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      userId: USER_B_ID,
      user: {
        id: USER_B_ID,
        authUserId: 'auth-b',
        email: 'b@igreja.com',
        name: 'Outro',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-b', churchId: CHURCH_ID, userId: USER_B_ID, role: PrismaChurchRole.MEMBER }],
      },
    });

    tx.person.findMany.mockResolvedValue([target, source]);

    const actorError = await service
      .mergePeople(ADMIN_ACTOR, {
        targetPersonId: TARGET_ID,
        sourcePersonId: SOURCE_ID,
        fieldChoices: {},
        accountChoice: PersonMergeSide.SOURCE,
      })
      .catch((error: unknown) => error);

    expect(actorError).toBeInstanceOf(AppException);
    expect((actorError as AppException).code).toBe(ErrorCode.FORBIDDEN);
    expect((actorError as AppException).getStatus()).toBe(HttpStatus.FORBIDDEN);
  });

  it('forbids discarding the last active church ADMIN account', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      userId: USER_A_ID,
      user: {
        id: USER_A_ID,
        authUserId: 'auth-a',
        email: 'only-admin@igreja.com',
        name: 'Único Admin',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-a', churchId: CHURCH_ID, userId: USER_A_ID, role: PrismaChurchRole.ADMIN }],
      },
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      userId: USER_B_ID,
      user: {
        id: USER_B_ID,
        authUserId: 'auth-b',
        email: 'membro@igreja.com',
        name: 'Membro',
        avatarUrl: null,
        isActive: true,
        memberships: [{ id: 'mem-b', churchId: CHURCH_ID, userId: USER_B_ID, role: PrismaChurchRole.MEMBER }],
      },
    });

    tx.person.findMany.mockResolvedValue([target, source]);
    tx.churchMembership.count.mockResolvedValue(1); // only 1 active ADMIN!

    const adminError = await service
      .mergePeople(ADMIN_ACTOR, {
        targetPersonId: TARGET_ID,
        sourcePersonId: SOURCE_ID,
        fieldChoices: {},
        accountChoice: PersonMergeSide.SOURCE,
      })
      .catch((error: unknown) => error);

    expect(adminError).toBeInstanceOf(AppException);
    expect((adminError as AppException).code).toBe(ErrorCode.CONFLICT);
    expect((adminError as AppException).getStatus()).toBe(HttpStatus.CONFLICT);
  });

  it('requires familyChoice when both belong to different families and moves chosen family', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      familyMembership: {
        id: 'fm-a',
        churchId: CHURCH_ID,
        familyId: FAMILY_A_ID,
        personId: TARGET_ID,
        role: PrismaFamilyMemberRole.SPOUSE,
        family: {
          id: FAMILY_A_ID,
          name: 'Família A',
          members: [{ person: { id: TARGET_ID, fullName: 'Érica' }, role: PrismaFamilyMemberRole.SPOUSE }],
        },
      },
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      familyMembership: {
        id: 'fm-b',
        churchId: CHURCH_ID,
        familyId: FAMILY_B_ID,
        personId: SOURCE_ID,
        role: PrismaFamilyMemberRole.RESPONSIBLE,
        family: {
          id: FAMILY_B_ID,
          name: 'Família B',
          members: [{ person: { id: SOURCE_ID, fullName: 'Érica Soares' }, role: PrismaFamilyMemberRole.RESPONSIBLE }],
        },
      },
    });

    tx.person.findMany.mockResolvedValue([target, source]);

    const missingChoiceError = await service
      .mergePeople(ADMIN_ACTOR, {
        targetPersonId: TARGET_ID,
        sourcePersonId: SOURCE_ID,
        fieldChoices: {},
      })
      .catch((error: unknown) => error);

    expect(missingChoiceError).toBeInstanceOf(AppException);
    expect((missingChoiceError as AppException).code).toBe(ErrorCode.VALIDATION_ERROR);
    expect((missingChoiceError as AppException).getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);

    tx.person.findUniqueOrThrow.mockResolvedValue(target);

    await service.mergePeople(ADMIN_ACTOR, {
      targetPersonId: TARGET_ID,
      sourcePersonId: SOURCE_ID,
      fieldChoices: {},
      familyChoice: PersonMergeSide.SOURCE,
    });

    expect(tx.familyMember.delete).toHaveBeenCalledWith({ where: { id: 'fm-a' } });
    expect(tx.familyMember.update).toHaveBeenCalledWith({
      where: { id: 'fm-b' },
      data: { personId: TARGET_ID },
    });
  });

  it('unifies worship team, kids team, guardians, relationships, and kids check-ins without duplicates or self-links', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      notes: 'Nota 1',
      worshipTeamMembers: [
        {
          id: WTM_A_ID,
          churchId: CHURCH_ID,
          personId: TARGET_ID,
          role: PrismaWorshipTeamRole.MEMBER,
          isActive: true,
          notes: 'Vocal',
        },
      ],
      kidsTeamMembers: [
        {
          id: KTM_A_ID,
          churchId: CHURCH_ID,
          personId: TARGET_ID,
          role: PrismaKidsTeamRole.VOLUNTEER,
          isActive: true,
          notes: null,
        },
      ],
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      notes: 'Nota 2',
      worshipTeamMembers: [
        {
          id: WTM_B_ID,
          churchId: CHURCH_ID,
          personId: SOURCE_ID,
          role: PrismaWorshipTeamRole.LEADER,
          isActive: true,
          notes: 'Teclado',
        },
      ],
      kidsTeamMembers: [
        {
          id: KTM_B_ID,
          churchId: CHURCH_ID,
          personId: SOURCE_ID,
          role: PrismaKidsTeamRole.LEADER,
          isActive: true,
          notes: null,
        },
      ],
    });

    tx.person.findMany.mockResolvedValue([target, source]);
    tx.person.findUniqueOrThrow.mockResolvedValue(target);

    // Duplicate worship skill -> upgrade to PRIMARY & delete source row
    tx.worshipMemberSkill.findMany.mockResolvedValue([
      { id: 'sk-src', teamMemberId: WTM_B_ID, functionId: 'fn-1', priority: PrismaWorshipSkillPriority.PRIMARY },
    ]);
    tx.worshipMemberSkill.findUnique.mockResolvedValue({
      id: 'sk-tgt',
      teamMemberId: WTM_A_ID,
      functionId: 'fn-1',
      priority: PrismaWorshipSkillPriority.SECONDARY,
    });

    // Symmetric SIBLING relationship where UUID ordering flips
    tx.personRelationship.findMany.mockResolvedValue([
      {
        id: 'rel-1',
        churchId: CHURCH_ID,
        sourcePersonId: SOURCE_ID,
        targetPersonId: OTHER_PERSON_ID,
        type: PrismaPersonRelationshipType.SIBLING,
      },
    ]);

    await service.mergePeople(ADMIN_ACTOR, {
      targetPersonId: TARGET_ID,
      sourcePersonId: SOURCE_ID,
      fieldChoices: { notes: PersonMergeNotesChoice.COMBINE },
    });

    // Worship role upgraded to LEADER and notes combined
    expect(tx.worshipTeamMember.update).toHaveBeenCalledWith({
      where: { id: WTM_A_ID },
      data: {
        role: PrismaWorshipTeamRole.LEADER,
        isActive: true,
        notes: 'Vocal\n\nTeclado',
      },
    });
    expect(tx.worshipMemberSkill.update).toHaveBeenCalledWith({
      where: { id: 'sk-tgt' },
      data: { priority: PrismaWorshipSkillPriority.PRIMARY },
    });
    expect(tx.worshipMemberSkill.delete).toHaveBeenCalledWith({ where: { id: 'sk-src' } });
    expect(tx.worshipTeamMember.delete).toHaveBeenCalledWith({ where: { id: WTM_B_ID } });

    // Kids role upgraded to LEADER
    expect(tx.kidsTeamMember.update).toHaveBeenCalledWith({
      where: { id: KTM_A_ID },
      data: {
        role: PrismaKidsTeamRole.LEADER,
        isActive: true,
        notes: null,
      },
    });
    expect(tx.kidsTeamMember.delete).toHaveBeenCalledWith({ where: { id: KTM_B_ID } });

    // Relationships re-pointed with canonical ordering (TARGET_ID < OTHER_PERSON_ID)
    expect(tx.personRelationship.update).toHaveBeenCalledWith({
      where: { id: 'rel-1' },
      data: {
        sourcePersonId: TARGET_ID,
        targetPersonId: OTHER_PERSON_ID,
      },
    });

    // Kids check-ins transferred across all 3 FK columns
    expect(tx.kidsCheckin.updateMany).toHaveBeenCalledTimes(3);

    // Notes combined on person
    expect(tx.person.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: TARGET_ID },
        data: expect.objectContaining({ notes: 'Nota 1\n\nNota 2' }),
      }),
    );
  });

  it('syncs kept user name with merged fullName when they diverge', async () => {
    const { prisma, tx } = createPrismaMock();
    const service = new PeopleMergeService(prisma);

    const target = makePersonRow({
      id: TARGET_ID,
      fullName: 'Marjorie Teixeira Franco',
      userId: USER_A_ID,
      user: {
        id: USER_A_ID,
        email: 'marjorietfj@gmail.com',
        name: 'Marjorie Este Ano',
        avatarUrl: null,
        isActive: true,
        authUserId: 'auth-marjorie',
        memberships: [{ id: 'mem-a', churchId: CHURCH_ID, userId: USER_A_ID, role: PrismaChurchRole.MEMBER }],
      },
    });
    const source = makePersonRow({
      id: SOURCE_ID,
      fullName: 'Marjorie',
      userId: null,
      user: null,
    });

    tx.person.findMany.mockResolvedValue([target, source]);
    tx.person.findUniqueOrThrow.mockResolvedValue(target);

    await service.mergePeople(ADMIN_ACTOR, {
      targetPersonId: TARGET_ID,
      sourcePersonId: SOURCE_ID,
      fieldChoices: { fullName: PersonMergeSide.TARGET },
    });

    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: USER_A_ID },
      data: { name: 'Marjorie Teixeira Franco' },
    });
  });
});
