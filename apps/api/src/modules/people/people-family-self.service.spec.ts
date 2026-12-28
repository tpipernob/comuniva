import { HttpStatus } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  FamilyInvitationKind,
  FamilyInvitationStatus,
  FamilyMemberRole,
  GuardianRelationship,
  DependentLinkRequestStatus,
} from '@comuniva/shared';
import {
  DependentLinkRequestStatus as PrismaDependentLinkRequestStatus,
  FamilyInvitationKind as PrismaFamilyInvitationKind,
  FamilyInvitationStatus as PrismaFamilyInvitationStatus,
  FamilyMemberRole as PrismaFamilyMemberRole,
  GuardianRelationship as PrismaGuardianRelationship,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonMembershipStatus as PrismaPersonMembershipStatus,
  type Family,
  type Person,
} from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleFamilySelfService } from './people-family-self.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_A = '550e8400-e29b-41d4-a716-446655440010';
const PERSON_B = '550e8400-e29b-41d4-a716-446655440011';
const PERSON_C = '550e8400-e29b-41d4-a716-446655440012';
const CHILD_1 = '550e8400-e29b-41d4-a716-446655440013';
const FAMILY_1 = '550e8400-e29b-41d4-a716-446655440020';
const FAMILY_2 = '550e8400-e29b-41d4-a716-446655440021';
const INVITE_1 = '550e8400-e29b-41d4-a716-446655440030';
const LINK_1 = '550e8400-e29b-41d4-a716-446655440040';
const REQ_1 = '550e8400-e29b-41d4-a716-446655440050';
const USER_1 = '550e8400-e29b-41d4-a716-446655440060';

const ACTOR: AuthenticatedContext = {
  userId: USER_1,
  authUserId: 'sub-user',
  email: 'pai@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

function makePerson(id: string, fullName: string, overrides: Partial<Person> = {}): Person {
  const now = new Date('2026-12-28T12:00:00.000Z');
  return {
    id,
    churchId: CHURCH_ID,
    userId: null,
    fullName,
    displayName: null,
    gender: null,
    birthDate: null,
    birthMonth: null,
    affiliation: PrismaPersonAffiliation.CHURCH,
    membershipStatus: PrismaPersonMembershipStatus.ATTENDEE,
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
    email: null,
    phone: null,
    notes: null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeFamily(id: string, name: string): Family {
  const now = new Date('2026-12-28T12:00:00.000Z');
  return { id, churchId: CHURCH_ID, name, notes: null, createdAt: now, updatedAt: now };
}

function createPrismaMock() {
  const mock = {
    $transaction: jest.fn(),
    person: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    personGuardian: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      delete: jest.fn(),
    },
    family: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findFirst: jest.fn(),
      findFirstOrThrow: jest.fn(),
    },
    familyMember: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      delete: jest.fn(),
    },
    familyInvitation: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    dependentLinkRequest: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  mock.$transaction.mockImplementation(async (cb: (tx: typeof mock) => Promise<unknown>) =>
    cb(mock),
  );
  return mock;
}

describe('PeopleFamilySelfService', () => {
  it('returns empty hub when actor has no Person', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);

    const hub = await service.getMyFamilyHub(ACTOR, null);
    expect(hub).toEqual({
      family: null,
      pendingInvitationsReceived: [],
      pendingInvitationsSent: [],
      pendingLinkRequestsReceived: [],
      pendingLinkRequestsSent: [],
    });
  });

  it('creates family and attaches ungrouped active dependents automatically', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    const dad = makePerson(PERSON_A, 'João Silva');
    const child = makePerson(CHILD_1, 'Pedro Silva');

    prisma.familyMember.findFirst.mockResolvedValue(null);
    prisma.family.create.mockResolvedValue(makeFamily(FAMILY_1, 'Família Silva'));
    prisma.personGuardian.findMany.mockResolvedValue([{ dependentPersonId: CHILD_1 }]);
    prisma.family.findFirstOrThrow.mockResolvedValue({
      ...makeFamily(FAMILY_1, 'Família Silva'),
      members: [
        {
          id: 'fm-1',
          churchId: CHURCH_ID,
          familyId: FAMILY_1,
          personId: PERSON_A,
          role: PrismaFamilyMemberRole.RESPONSIBLE,
          createdAt: new Date(),
          updatedAt: new Date(),
          person: dad,
        },
        {
          id: 'fm-2',
          churchId: CHURCH_ID,
          familyId: FAMILY_1,
          personId: CHILD_1,
          role: PrismaFamilyMemberRole.CHILD,
          createdAt: new Date(),
          updatedAt: new Date(),
          person: child,
        },
      ],
    });

    const result = await service.createMyFamily(ACTOR, dad, {});
    expect(result.name).toBe('Família Silva');
    expect(result.myRole).toBe(FamilyMemberRole.RESPONSIBLE);
    expect(prisma.familyMember.createMany).toHaveBeenCalledWith({
      data: [
        {
          churchId: CHURCH_ID,
          familyId: FAMILY_1,
          personId: CHILD_1,
          role: PrismaFamilyMemberRole.CHILD,
        },
      ],
      skipDuplicates: true,
    });
  });

  it('rejects createMyFamily when person already belongs to a family', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    prisma.familyMember.findFirst.mockResolvedValue({ id: 'fm-1' });

    await expect(
      service.createMyFamily(ACTOR, makePerson(PERSON_A, 'João'), {}),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
    });
  });

  it('forbids CHILD/OTHER from renaming family and from creating family invitations', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    const other = makePerson(PERSON_A, 'Tio João');

    prisma.familyMember.findFirst.mockResolvedValue({
      familyId: FAMILY_1,
      role: PrismaFamilyMemberRole.OTHER,
    });

    await expect(
      service.updateMyFamily(ACTOR, other, { name: 'Novo Nome' }),
    ).rejects.toBeInstanceOf(AppException);

    await expect(
      service.createInvitation(ACTOR, other, {
        kind: FamilyInvitationKind.FAMILY_MEMBER,
        familyRole: FamilyMemberRole.RESPONSIBLE,
        generateCode: true,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
  });

  it('leaves family without deleting person_guardians and removes empty family', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    prisma.familyMember.findFirst.mockResolvedValue({ id: 'fm-1', familyId: FAMILY_1 });
    prisma.familyMember.count.mockResolvedValue(0);

    await service.leaveMyFamily(ACTOR, makePerson(PERSON_A, 'João Silva'));

    expect(prisma.familyMember.delete).toHaveBeenCalledWith({ where: { id: 'fm-1' } });
    expect(prisma.family.delete).toHaveBeenCalledWith({ where: { id: FAMILY_1 } });
    expect(prisma.personGuardian.delete).not.toHaveBeenCalled();
  });

  it('auto-merges solo family with children when accepting SPOUSE invitation and syncs guardians', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    const mom = makePerson(PERSON_B, 'Maria Silva');
    const dad = makePerson(PERSON_A, 'João Silva');
    const now = new Date();
    const expiresAt = new Date(Date.now() + 86_400_000);

    prisma.familyInvitation.findFirst.mockResolvedValue({
      id: INVITE_1,
      churchId: CHURCH_ID,
      kind: PrismaFamilyInvitationKind.FAMILY_MEMBER,
      familyId: FAMILY_1,
      dependentPersonId: null,
      inviterPersonId: PERSON_A,
      inviteePersonId: PERSON_B,
      familyRole: PrismaFamilyMemberRole.SPOUSE,
      guardianRelationship: null,
      canPickup: true,
      code: null,
      status: PrismaFamilyInvitationStatus.PENDING,
      expiresAt,
      acceptedByPersonId: null,
      respondedAt: null,
      createdAt: now,
      updatedAt: now,
      family: makeFamily(FAMILY_1, 'Família Silva'),
      dependentPerson: null,
      inviterPerson: dad,
      inviteePerson: mom,
    });

    prisma.familyMember.findFirst.mockResolvedValue({ id: 'old-fm', familyId: FAMILY_2 });
    prisma.familyMember.findMany
      .mockResolvedValueOnce([{ personId: PERSON_A, role: PrismaFamilyMemberRole.SPOUSE }]) // targetMembers
      .mockResolvedValueOnce([
        { personId: PERSON_B, role: PrismaFamilyMemberRole.RESPONSIBLE },
        { personId: CHILD_1, role: PrismaFamilyMemberRole.CHILD },
      ]) // oldMembers (solo adult + child)
      .mockResolvedValueOnce([
        { personId: PERSON_A, role: PrismaFamilyMemberRole.SPOUSE },
        { personId: PERSON_B, role: PrismaFamilyMemberRole.SPOUSE },
        { personId: CHILD_1, role: PrismaFamilyMemberRole.CHILD },
      ]); // syncFamilyGuardiansTx

    prisma.personGuardian.findMany.mockResolvedValue([]);
    prisma.family.findFirst.mockResolvedValue({
      ...makeFamily(FAMILY_1, 'Família Silva'),
      members: [],
    });
    prisma.familyInvitation.update.mockResolvedValue({
      id: INVITE_1,
      churchId: CHURCH_ID,
      kind: PrismaFamilyInvitationKind.FAMILY_MEMBER,
      familyId: FAMILY_1,
      dependentPersonId: null,
      inviterPersonId: PERSON_A,
      inviteePersonId: PERSON_B,
      familyRole: PrismaFamilyMemberRole.SPOUSE,
      guardianRelationship: null,
      canPickup: true,
      code: null,
      status: PrismaFamilyInvitationStatus.ACCEPTED,
      expiresAt,
      acceptedByPersonId: PERSON_B,
      respondedAt: now,
      createdAt: now,
      updatedAt: now,
      family: makeFamily(FAMILY_1, 'Família Silva'),
      dependentPerson: null,
      inviterPerson: dad,
      inviteePerson: mom,
    });

    const result = await service.acceptInvitationById(ACTOR, mom, INVITE_1);
    expect(result.mergedFromPreviousFamily).toBe(true);
    expect(result.invitation.status).toBe(FamilyInvitationStatus.ACCEPTED);
    expect(prisma.family.delete).toHaveBeenCalledWith({ where: { id: FAMILY_2 } });
    expect(prisma.personGuardian.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skipDuplicates: true,
        data: expect.arrayContaining([
          expect.objectContaining({ dependentPersonId: CHILD_1, guardianPersonId: PERSON_A }),
          expect.objectContaining({ dependentPersonId: CHILD_1, guardianPersonId: PERSON_B }),
        ]),
      }),
    );
  });

  it('blocks accepting invite when joining person has another family with another adult', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    const mom = makePerson(PERSON_B, 'Maria Silva');
    const dad = makePerson(PERSON_A, 'João Silva');
    const now = new Date();
    const expiresAt = new Date(Date.now() + 86_400_000);

    prisma.familyInvitation.findFirst.mockResolvedValue({
      id: INVITE_1,
      churchId: CHURCH_ID,
      kind: PrismaFamilyInvitationKind.FAMILY_MEMBER,
      familyId: FAMILY_1,
      dependentPersonId: null,
      inviterPersonId: PERSON_A,
      inviteePersonId: PERSON_B,
      familyRole: PrismaFamilyMemberRole.SPOUSE,
      guardianRelationship: null,
      canPickup: true,
      code: null,
      status: PrismaFamilyInvitationStatus.PENDING,
      expiresAt,
      acceptedByPersonId: null,
      respondedAt: null,
      createdAt: now,
      updatedAt: now,
      family: makeFamily(FAMILY_1, 'Família Silva'),
      dependentPerson: null,
      inviterPerson: dad,
      inviteePerson: mom,
    });

    prisma.familyMember.findFirst.mockResolvedValue({ id: 'old-fm', familyId: FAMILY_2 });
    prisma.familyMember.findMany
      .mockResolvedValueOnce([{ personId: PERSON_A, role: PrismaFamilyMemberRole.SPOUSE }])
      .mockResolvedValueOnce([
        { personId: PERSON_B, role: PrismaFamilyMemberRole.SPOUSE },
        { personId: PERSON_C, role: PrismaFamilyMemberRole.SPOUSE },
      ]);

    await expect(service.acceptInvitationById(ACTOR, mom, INVITE_1)).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
    });
  });

  it('allows revoking external guardian but forbids revoking another PARENT', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    const dad = makePerson(PERSON_A, 'João Silva');

    prisma.personGuardian.findFirst
      .mockResolvedValueOnce({ id: 'actor-link' })
      .mockResolvedValueOnce({
        id: LINK_1,
        guardianPersonId: PERSON_B,
        relationship: PrismaGuardianRelationship.PARENT,
      });

    await expect(
      service.revokeMyDependentExternalGuardian(ACTOR, dad, CHILD_1, LINK_1),
    ).rejects.toMatchObject({ status: HttpStatus.FORBIDDEN });

    prisma.personGuardian.findFirst
      .mockResolvedValueOnce({ id: 'actor-link' })
      .mockResolvedValueOnce({
        id: LINK_1,
        guardianPersonId: PERSON_C,
        relationship: PrismaGuardianRelationship.GRANDPARENT,
      });

    await service.revokeMyDependentExternalGuardian(ACTOR, dad, CHILD_1, LINK_1);
    expect(prisma.personGuardian.delete).toHaveBeenCalledWith({ where: { id: LINK_1 } });
  });

  it('creates dependent link requests without leaking stored child or guardian data', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    const requester = makePerson(PERSON_B, 'Maria Silva');

    prisma.person.findMany.mockResolvedValue([
      { ...makePerson(CHILD_1, 'Pedro Henrique Silva'), guardianLinks: [] },
    ]);
    prisma.dependentLinkRequest.create.mockResolvedValue({ id: REQ_1 });

    const response = await service.createMyDependentLinkRequest(ACTOR, requester, {
      fullName: 'Pedro Silva',
      birthDate: '2020-05-10',
      relationship: GuardianRelationship.PARENT,
    });

    expect(response.createdCount).toBe(1);
    expect(JSON.stringify(response)).not.toContain(CHILD_1);
    expect(JSON.stringify(response)).not.toContain('Pedro Henrique Silva');
  });

  it('approves link request gracefully when requester belongs to another family with another adult', async () => {
    const prisma = createPrismaMock();
    const service = new PeopleFamilySelfService(prisma as unknown as PrismaService);
    const approver = makePerson(PERSON_A, 'João Silva');
    const requester = makePerson(PERSON_B, 'Maria Silva');
    const child = makePerson(CHILD_1, 'Pedro Silva');
    const now = new Date();

    const requestRow = {
      id: REQ_1,
      churchId: CHURCH_ID,
      dependentPersonId: CHILD_1,
      requesterPersonId: PERSON_B,
      requestedChildName: 'Pedro Silva',
      relationship: PrismaGuardianRelationship.PARENT,
      status: PrismaDependentLinkRequestStatus.PENDING,
      resolvedByPersonId: null,
      resolvedByUserId: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
      dependentPerson: {
        ...child,
        guardianLinks: [
          {
            guardianPersonId: PERSON_A,
            isPrimary: true,
            relationship: PrismaGuardianRelationship.PARENT,
            guardianPerson: { userId: USER_1, isActive: true },
          },
        ],
      },
      requesterPerson: requester,
    };

    prisma.dependentLinkRequest.findFirst.mockResolvedValue(requestRow);
    prisma.personGuardian.findUnique.mockResolvedValue(null);
    prisma.personGuardian.create.mockResolvedValue({
      id: LINK_1,
      churchId: CHURCH_ID,
      dependentPersonId: CHILD_1,
      guardianPersonId: PERSON_B,
      relationship: PrismaGuardianRelationship.PARENT,
      isPrimary: true,
      canPickup: true,
      notes: null,
      dependentPerson: child,
      guardianPerson: requester,
      createdAt: now,
      updatedAt: now,
    });
    // Approver already in FAMILY_1; requester in FAMILY_2 with another adult
    prisma.familyMember.findFirst
      .mockResolvedValueOnce({ familyId: FAMILY_1, role: PrismaFamilyMemberRole.SPOUSE }) // ensureFamilyForPersonTx
      .mockResolvedValueOnce({ familyId: FAMILY_2 }) // reqMembership check
      .mockResolvedValueOnce({ id: 'old-fm', familyId: FAMILY_2 }); // joinOrMergeIntoFamilyTx
    prisma.familyMember.findMany
      .mockResolvedValueOnce([{ personId: PERSON_A, role: PrismaFamilyMemberRole.SPOUSE }]) // targetMembers
      .mockResolvedValueOnce([
        { personId: PERSON_B, role: PrismaFamilyMemberRole.SPOUSE },
        { personId: PERSON_C, role: PrismaFamilyMemberRole.SPOUSE },
      ]); // oldMembers
    prisma.dependentLinkRequest.update.mockResolvedValue({
      ...requestRow,
      status: PrismaDependentLinkRequestStatus.APPROVED,
    });

    const result = await service.approveMyDependentLinkRequest(ACTOR, approver, REQ_1, {
      alsoAddToMyFamily: true,
      familyRole: FamilyMemberRole.SPOUSE,
    });

    expect(result.request.status).toBe(DependentLinkRequestStatus.APPROVED);
    expect(result.addedToFamily).toBe(false);
    expect(result.familyMergeSkippedReason).toContain('outros adultos');
  });
});
