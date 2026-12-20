import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  isBirthDateNotInFuture,
  isLikelySamePersonName,
  normalizeEmail,
  type CreateMyDependentInput,
  type CreateMyPersonProfileInput,
  type CreatePersonGuardianInput,
  type CreatePersonInput,
  type GuardianLinkPersonSummaryDto,
  type LinkableUserDto,
  type LinkableUsersQuery,
  type LinkableUsersResponseDto,
  type ListPeopleQuery,
  type MyDependentDto,
  type MyDependentGuardianDto,
  type MyDependentsResponseDto,
  type MyPersonProfileDto,
  type MyPersonResponseDto,
  type PaginatedResponse,
  type PersonDto,
  type PersonGuardianDto,
  type PersonGuardianSummary,
  type PersonGuardiansResponseDto,
  type PersonSummary,
  type UpdateMyDependentInput,
  type UpdateMyPersonProfileInput,
  type UpdatePersonBasicInput,
  type UpdatePersonGuardianInput,
  type UpdatePersonInput,
} from '@comuniva/shared';
import {
  GuardianRelationship as PrismaGuardianRelationship,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  Prisma,
  type ChurchRole as PrismaChurchRole,
  type Person,
  type PersonGuardian,
  type User,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';

type PersonWithUser = Person & { user: User | null };
type GuardianLinkWithPeople = PersonGuardian & {
  dependentPerson: Person;
  guardianPerson: Person;
};
type GuardianLinkWithGuardian = PersonGuardian & {
  guardianPerson: Person;
};

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

@Injectable()
export class PeopleService {
  constructor(private readonly prisma: PrismaService) {}

  async list(churchId: string, query: ListPeopleQuery): Promise<PaginatedResponse<PersonDto>> {
    const { page, pageSize, search, gender, affiliation, isActive, hasUser } = query;

    const where: Prisma.PersonWhereInput = {
      churchId,
      ...(gender !== undefined ? { gender: PrismaPersonGender[gender] } : {}),
      ...(affiliation !== undefined ? { affiliation: PrismaPersonAffiliation[affiliation] } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
      ...(hasUser !== undefined ? { userId: hasUser ? { not: null } : null } : {}),
      ...(search !== undefined
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { displayName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.person.findMany({
        where,
        include: { user: true },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.person.count({ where }),
    ]);

    return {
      data: items.map((person) => this.toPersonDto(person)),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize),
      },
    };
  }

  async getById(churchId: string, id: string): Promise<PersonDto> {
    const person = await this.prisma.person.findFirst({
      where: { id, churchId },
      include: { user: true },
    });

    if (!person) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    return this.toPersonDto(person);
  }

  async create(churchId: string, input: CreatePersonInput): Promise<PersonDto> {
    const created = await this.createPersonRecord(churchId, input);
    return this.toPersonDto(created);
  }

  async update(churchId: string, id: string, input: UpdatePersonInput): Promise<PersonDto> {
    const existing = await this.prisma.person.findFirst({
      where: { id, churchId },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    if (input.birthDate !== undefined) {
      await this.assertBirthDateNotInFuture(churchId, input.birthDate);
    }

    let nextUserId: string | null | undefined;
    if (input.userId === null) {
      nextUserId = null;
    } else if (input.userId !== undefined) {
      await this.validateManualUserLink(churchId, input.userId, existing.id);
      nextUserId = input.userId;
    } else if (
      existing.userId === null &&
      input.email !== undefined &&
      input.email !== null &&
      input.email !== existing.email
    ) {
      nextUserId = await this.resolveAutoLinkUserId(churchId, input.email);
    }

    try {
      const updated = await this.prisma.person.update({
        where: { id: existing.id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.gender !== undefined
            ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
            : {}),
          ...(input.birthDate !== undefined
            ? { birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null }
            : {}),
          ...(input.affiliation !== undefined
            ? { affiliation: PrismaPersonAffiliation[input.affiliation] }
            : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(nextUserId !== undefined ? { userId: nextUserId } : {}),
        },
        include: { user: true },
      });

      return this.toPersonDto(updated);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  async listLinkableUsers(
    churchId: string,
    query: LinkableUsersQuery,
  ): Promise<LinkableUsersResponseDto> {
    const search = query.search;

    const [memberships, linkedPeople] = await Promise.all([
      this.prisma.churchMembership.findMany({
        where: {
          churchId,
          user: {
            isActive: true,
            ...(search !== undefined
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
        },
        include: { user: true },
        orderBy: { user: { name: 'asc' } },
      }),
      this.prisma.person.findMany({
        where: {
          churchId,
          userId: { not: null },
        },
        select: { userId: true },
      }),
    ]);

    const linkedUserIds = new Set(
      linkedPeople.map((person) => person.userId).filter((uid): uid is string => uid !== null),
    );

    const data: LinkableUserDto[] = memberships
      .filter(
        (membership) =>
          !linkedUserIds.has(membership.userId) || membership.userId === query.includeUserId,
      )
      .map((membership) => ({
        id: membership.user.id,
        email: membership.user.email,
        name: membership.user.name,
        avatarUrl: membership.user.avatarUrl,
        role: this.toSharedRole(membership.role),
      }));

    return { data };
  }

  async getMyProfile(actor: AuthenticatedContext): Promise<MyPersonResponseDto> {
    const person = await this.findOrAutoLinkPersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    return {
      person: person ? this.toMyPersonProfileDto(person) : null,
    };
  }

  async createMyProfile(
    actor: AuthenticatedContext,
    input: CreateMyPersonProfileInput,
  ): Promise<MyPersonProfileDto> {
    if (input.birthDate !== undefined) {
      await this.assertBirthDateNotInFuture(actor.churchId, input.birthDate);
    }

    const existingByUser = await this.prisma.person.findUnique({
      where: {
        churchId_userId: {
          churchId: actor.churchId,
          userId: actor.userId,
        },
      },
    });

    if (existingByUser) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Você já possui um cadastro vinculado nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    const normalizedEmail = normalizeEmail(actor.email);
    const existingByEmail = await this.prisma.person.findUnique({
      where: {
        churchId_email: {
          churchId: actor.churchId,
          email: normalizedEmail,
        },
      },
    });

    if (existingByEmail) {
      if (!existingByEmail.isActive) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe um cadastro inativo com este e-mail. Procure a liderança para reativá-lo.',
          HttpStatus.CONFLICT,
        );
      }

      if (existingByEmail.userId !== null) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Este e-mail já está vinculado a outra conta nesta igreja.',
          HttpStatus.CONFLICT,
        );
      }

      const claimed = await this.claimUnlinkedPersonAndUpdate(
        existingByEmail.id,
        actor.churchId,
        actor.userId,
        input,
      );

      if (!claimed) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Não foi possível concluir seu cadastro. Tente novamente.',
          HttpStatus.CONFLICT,
        );
      }

      return this.toMyPersonProfileDto(claimed);
    }

    try {
      const created = await this.prisma.person.create({
        data: {
          churchId: actor.churchId,
          userId: actor.userId,
          fullName: input.fullName,
          displayName: input.displayName ?? null,
          phone: input.phone ?? null,
          gender: input.gender ? PrismaPersonGender[input.gender] : null,
          birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null,
          affiliation: PrismaPersonAffiliation.CHURCH,
          email: normalizedEmail,
          isActive: true,
        },
      });

      return this.toMyPersonProfileDto(created);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  async updateMyProfile(
    actor: AuthenticatedContext,
    input: UpdateMyPersonProfileInput,
  ): Promise<MyPersonProfileDto> {
    const person = await this.findOrAutoLinkPersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!person) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Cadastro de pessoa não encontrado para esta conta.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!person.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (input.birthDate !== undefined) {
      await this.assertBirthDateNotInFuture(actor.churchId, input.birthDate);
    }

    const updated = await this.prisma.person.update({
      where: { id: person.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.gender !== undefined
          ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
          : {}),
        ...(input.birthDate !== undefined
          ? { birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null }
          : {}),
      },
    });

    return this.toMyPersonProfileDto(updated);
  }

  // --- Self-service dependents (/me/dependents) ---

  async listMyDependents(actor: AuthenticatedContext): Promise<MyDependentsResponseDto> {
    const actorPerson = await this.findOrAutoLinkPersonForUser(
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

    const links = await this.prisma.personGuardian.findMany({
      where: {
        churchId: actor.churchId,
        guardianPersonId: actorPerson.id,
      },
      include: {
        dependentPerson: {
          include: {
            guardianLinks: {
              where: { churchId: actor.churchId },
              include: { guardianPerson: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
      orderBy: [{ dependentPerson: { fullName: 'asc' } }, { createdAt: 'asc' }],
    });

    return {
      data: links.map((link) => {
        const coGuardians = link.dependentPerson.guardianLinks.filter(
          (candidate) => candidate.guardianPersonId !== actorPerson.id,
        );
        return this.toMyDependentDto(link, link.dependentPerson, coGuardians);
      }),
    };
  }

  async createMyDependent(
    actor: AuthenticatedContext,
    input: CreateMyDependentInput,
  ): Promise<MyDependentDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    await this.assertBirthDateNotInFuture(actor.churchId, input.birthDate);

    const parsedBirthDate = this.parseDateOnlyToUtc(input.birthDate);

    const candidates = await this.prisma.person.findMany({
      where: {
        churchId: actor.churchId,
        isActive: true,
        birthDate: parsedBirthDate,
      },
      include: {
        guardianLinks: {
          where: {
            churchId: actor.churchId,
            guardianPersonId: actorPerson.id,
          },
          select: { id: true },
        },
      },
    });

    const matches = candidates.filter((candidate) =>
      isLikelySamePersonName(candidate.fullName, input.fullName),
    );

    if (matches.some((candidate) => candidate.guardianLinks.length > 0)) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Este dependente já está vinculado ao seu perfil.',
        HttpStatus.CONFLICT,
        { reason: 'ALREADY_LINKED_DEPENDENT' },
      );
    }

    if (matches.length > 0 && input.confirmNotDuplicate !== true) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Encontramos um cadastro com a mesma data de nascimento e nome semelhante nesta igreja. Se for a mesma criança (ex.: cadastrada pelo outro responsável), peça à equipe do infantil ou liderança para vincular sua conta como 2º responsável. Caso seja outra criança, confirme para cadastrar mesmo assim.',
        HttpStatus.CONFLICT,
        { reason: 'POSSIBLE_DUPLICATE_DEPENDENT' },
      );
    }

    const relationship = input.relationship
      ? PrismaGuardianRelationship[input.relationship]
      : PrismaGuardianRelationship.PARENT;

    const { child, link } = await this.prisma.$transaction(async (tx) => {
      const createdChild = await tx.person.create({
        data: {
          churchId: actor.churchId,
          userId: null,
          fullName: input.fullName,
          displayName: input.displayName ?? null,
          birthDate: parsedBirthDate,
          gender: input.gender ? PrismaPersonGender[input.gender] : null,
          affiliation: PrismaPersonAffiliation.CHURCH,
          isActive: true,
        },
      });

      const createdLink = await tx.personGuardian.create({
        data: {
          churchId: actor.churchId,
          dependentPersonId: createdChild.id,
          guardianPersonId: actorPerson.id,
          relationship,
          isPrimary: true,
          canPickup: true,
          notes: null,
        },
      });

      return { child: createdChild, link: createdLink };
    });

    return this.toMyDependentDto(link, child, []);
  }

  async updateMyDependent(
    actor: AuthenticatedContext,
    dependentId: string,
    input: UpdateMyDependentInput,
  ): Promise<MyDependentDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);

    const existingLink = await this.prisma.personGuardian.findFirst({
      where: {
        churchId: actor.churchId,
        dependentPersonId: dependentId,
        guardianPersonId: actorPerson.id,
      },
      include: {
        dependentPerson: true,
      },
    });

    if (!existingLink) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Dependente não encontrado no seu perfil.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!existingLink.dependentPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'O cadastro deste dependente está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (input.birthDate !== undefined) {
      await this.assertBirthDateNotInFuture(actor.churchId, input.birthDate);
    }

    const hasPersonChanges =
      input.fullName !== undefined ||
      input.displayName !== undefined ||
      input.birthDate !== undefined ||
      input.gender !== undefined;

    const { updatedChild, updatedLink } = await this.prisma.$transaction(async (tx) => {
      const nextChild = hasPersonChanges
        ? await tx.person.update({
            where: { id: existingLink.dependentPersonId },
            data: {
              ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
              ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
              ...(input.birthDate !== undefined
                ? { birthDate: this.parseDateOnlyToUtc(input.birthDate) }
                : {}),
              ...(input.gender !== undefined
                ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
                : {}),
            },
          })
        : existingLink.dependentPerson;

      const nextLink =
        input.relationship !== undefined
          ? await tx.personGuardian.update({
              where: { id: existingLink.id },
              data: {
                relationship: PrismaGuardianRelationship[input.relationship],
              },
            })
          : existingLink;

      return { updatedChild: nextChild, updatedLink: nextLink };
    });

    const coGuardians = await this.prisma.personGuardian.findMany({
      where: {
        churchId: actor.churchId,
        dependentPersonId: dependentId,
        guardianPersonId: { not: actorPerson.id },
      },
      include: { guardianPerson: true },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return this.toMyDependentDto(updatedLink, updatedChild, coGuardians);
  }

  // --- Leadership guardian management (/:id/guardians) ---

  async listPersonGuardians(
    churchId: string,
    personId: string,
  ): Promise<PersonGuardiansResponseDto> {
    const person = await this.prisma.person.findFirst({
      where: { id: personId, churchId },
      select: { id: true },
    });

    if (!person) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    const [guardianLinks, dependentLinks] = await Promise.all([
      this.prisma.personGuardian.findMany({
        where: { churchId, dependentPersonId: personId },
        include: { dependentPerson: true, guardianPerson: true },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.personGuardian.findMany({
        where: { churchId, guardianPersonId: personId },
        include: { dependentPerson: true, guardianPerson: true },
        orderBy: [{ dependentPerson: { fullName: 'asc' } }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
    ]);

    return {
      guardians: guardianLinks.map((link) => this.toPersonGuardianDto(link)),
      dependents: dependentLinks.map((link) => this.toPersonGuardianDto(link)),
    };
  }

  async linkGuardian(
    churchId: string,
    dependentPersonId: string,
    input: CreatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    if (dependentPersonId === input.guardianPersonId) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Uma pessoa não pode ser responsável por si mesma.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const [dependent, guardian] = await Promise.all([
      this.prisma.person.findFirst({
        where: { id: dependentPersonId, churchId },
        select: { id: true },
      }),
      this.prisma.person.findFirst({
        where: { id: input.guardianPersonId, churchId },
        select: { id: true },
      }),
    ]);

    if (!dependent || !guardian) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Pessoa dependente ou responsável não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    try {
      const created = await this.prisma.personGuardian.create({
        data: {
          churchId,
          dependentPersonId,
          guardianPersonId: input.guardianPersonId,
          relationship: input.relationship
            ? PrismaGuardianRelationship[input.relationship]
            : PrismaGuardianRelationship.PARENT,
          isPrimary: input.isPrimary ?? false,
          canPickup: input.canPickup ?? true,
          notes: input.notes ?? null,
        },
        include: { dependentPerson: true, guardianPerson: true },
      });

      return this.toPersonGuardianDto(created);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Este responsável já está vinculado a esta pessoa.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async updateGuardianLink(
    churchId: string,
    dependentPersonId: string,
    linkId: string,
    input: UpdatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    const existing = await this.prisma.personGuardian.findFirst({
      where: {
        id: linkId,
        churchId,
        dependentPersonId,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Vínculo familiar não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const updated = await this.prisma.personGuardian.update({
      where: { id: existing.id },
      data: {
        ...(input.relationship !== undefined
          ? { relationship: PrismaGuardianRelationship[input.relationship] }
          : {}),
        ...(input.isPrimary !== undefined ? { isPrimary: input.isPrimary } : {}),
        ...(input.canPickup !== undefined ? { canPickup: input.canPickup } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: { dependentPerson: true, guardianPerson: true },
    });

    return this.toPersonGuardianDto(updated);
  }

  async unlinkGuardian(churchId: string, dependentPersonId: string, linkId: string): Promise<void> {
    const deleted = await this.prisma.personGuardian.deleteMany({
      where: {
        id: linkId,
        churchId,
        dependentPersonId,
      },
    });

    if (deleted.count === 0) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Vínculo familiar não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  // --- Downstream facade methods for dependent modules (e.g. worship-team, kids-checkin) ---

  async findSummaryByIdInChurch(churchId: string, personId: string): Promise<PersonSummary | null> {
    const person = await this.prisma.person.findFirst({
      where: { id: personId, churchId },
    });
    return person ? this.toPersonSummary(person) : null;
  }

  async findSummariesByIdsInChurch(
    churchId: string,
    personIds: string[],
  ): Promise<PersonSummary[]> {
    if (personIds.length === 0) {
      return [];
    }

    const people = await this.prisma.person.findMany({
      where: {
        churchId,
        id: { in: personIds },
      },
    });

    return people.map((person) => this.toPersonSummary(person));
  }

  async listActiveSummariesInChurch(
    churchId: string,
    search?: string,
    affiliation?: PersonAffiliation,
  ): Promise<PersonSummary[]> {
    const trimmedSearch = search?.trim();
    const people = await this.prisma.person.findMany({
      where: {
        churchId,
        isActive: true,
        ...(affiliation !== undefined ? { affiliation: PrismaPersonAffiliation[affiliation] } : {}),
        ...(trimmedSearch
          ? {
              OR: [
                { fullName: { contains: trimmedSearch, mode: 'insensitive' } },
                { displayName: { contains: trimmedSearch, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });

    return people.map((person) => this.toPersonSummary(person));
  }

  async resolvePersonForUser(
    churchId: string,
    userId: string,
    email: string,
  ): Promise<PersonSummary | null> {
    const person = await this.findOrAutoLinkPersonForUser(churchId, userId, email);
    return person ? this.toPersonSummary(person) : null;
  }

  async createPersonForModule(churchId: string, input: CreatePersonInput): Promise<PersonSummary> {
    const created = await this.createPersonRecord(churchId, input);
    return this.toPersonSummary(created);
  }

  async updatePersonBasicForModule(
    churchId: string,
    personId: string,
    input: UpdatePersonBasicInput,
  ): Promise<PersonSummary> {
    const existing = await this.prisma.person.findFirst({
      where: { id: personId, churchId },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    if (input.birthDate !== undefined) {
      await this.assertBirthDateNotInFuture(churchId, input.birthDate);
    }

    try {
      const updated = await this.prisma.person.update({
        where: { id: existing.id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.gender !== undefined
            ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
            : {}),
          ...(input.birthDate !== undefined
            ? { birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null }
            : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.affiliation !== undefined
            ? { affiliation: PrismaPersonAffiliation[input.affiliation] }
            : {}),
        },
      });

      return this.toPersonSummary(updated);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  async listGuardiansForDependentsInChurch(
    churchId: string,
    dependentPersonIds: string[],
  ): Promise<PersonGuardianSummary[]> {
    if (dependentPersonIds.length === 0) {
      return [];
    }

    const links = await this.prisma.personGuardian.findMany({
      where: {
        churchId,
        dependentPersonId: { in: dependentPersonIds },
      },
      include: { dependentPerson: true, guardianPerson: true },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return links.map((link) => this.toPersonGuardianSummary(link));
  }

  async listDependentsForGuardianInChurch(
    churchId: string,
    guardianPersonId: string,
  ): Promise<PersonGuardianSummary[]> {
    const links = await this.prisma.personGuardian.findMany({
      where: {
        churchId,
        guardianPersonId,
      },
      include: { dependentPerson: true, guardianPerson: true },
      orderBy: [{ dependentPerson: { fullName: 'asc' } }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return links.map((link) => this.toPersonGuardianSummary(link));
  }

  async linkGuardianInChurch(
    churchId: string,
    dependentPersonId: string,
    input: CreatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    return this.linkGuardian(churchId, dependentPersonId, input);
  }

  async unlinkGuardianInChurch(
    churchId: string,
    dependentPersonId: string,
    linkId: string,
  ): Promise<void> {
    return this.unlinkGuardian(churchId, dependentPersonId, linkId);
  }

  // --- Internal helpers ---

  private async createPersonRecord(
    churchId: string,
    input: CreatePersonInput,
  ): Promise<PersonWithUser> {
    if (input.birthDate !== undefined) {
      await this.assertBirthDateNotInFuture(churchId, input.birthDate);
    }

    const email = input.email ?? null;
    let resolvedUserId: string | null = null;

    if (input.userId === undefined) {
      resolvedUserId = await this.resolveAutoLinkUserId(churchId, email);
    } else if (input.userId !== null) {
      await this.validateManualUserLink(churchId, input.userId);
      resolvedUserId = input.userId;
    }

    try {
      return await this.prisma.person.create({
        data: {
          churchId,
          userId: resolvedUserId,
          fullName: input.fullName,
          displayName: input.displayName ?? null,
          gender: input.gender ? PrismaPersonGender[input.gender] : null,
          birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null,
          affiliation: input.affiliation
            ? PrismaPersonAffiliation[input.affiliation]
            : PrismaPersonAffiliation.CHURCH,
          email,
          phone: input.phone ?? null,
          notes: input.notes ?? null,
          isActive: true,
        },
        include: { user: true },
      });
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  private async requireActiveActorPerson(actor: AuthenticatedContext): Promise<Person> {
    const actorPerson = await this.findOrAutoLinkPersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!actorPerson) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Complete seu cadastro em Meu Perfil antes de gerenciar dependentes.',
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

    return actorPerson;
  }

  private async assertBirthDateNotInFuture(
    churchId: string,
    birthDate: string | null | undefined,
  ): Promise<void> {
    if (!birthDate) {
      return;
    }

    const church = await this.prisma.church?.findUnique({
      where: { id: churchId },
      select: { timezone: true },
    });

    const todayIso = this.formatDateInTimezone(new Date(), church?.timezone ?? DEFAULT_TIMEZONE);
    if (!isBirthDateNotInFuture(birthDate, todayIso)) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'A data de nascimento não pode estar no futuro.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
  }

  private formatDateInTimezone(date: Date, timeZone: string): string {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
    } catch {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: DEFAULT_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
    }
  }

  private parseDateOnlyToUtc(dateStr: string): Date {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(year ?? 1900, (month ?? 1) - 1, day ?? 1));
  }

  private formatUtcDateToIso(date: Date | null | undefined): string | null {
    if (!date) {
      return null;
    }
    return date.toISOString().slice(0, 10);
  }

  private async findOrAutoLinkPersonForUser(
    churchId: string,
    userId: string,
    email: string,
  ): Promise<Person | null> {
    const existingByUser = await this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
    });

    if (existingByUser) {
      return existingByUser;
    }

    const normalizedEmail = normalizeEmail(email);
    const candidateByEmail = await this.prisma.person.findUnique({
      where: {
        churchId_email: { churchId, email: normalizedEmail },
      },
    });

    if (!candidateByEmail || !candidateByEmail.isActive || candidateByEmail.userId !== null) {
      return null;
    }

    try {
      await this.prisma.person.updateMany({
        where: {
          id: candidateByEmail.id,
          churchId,
          userId: null,
          isActive: true,
        },
        data: { userId },
      });
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
      // Concurrent request already linked this user/person; re-fetch below.
    }

    return this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
    });
  }

  private async claimUnlinkedPersonAndUpdate(
    personId: string,
    churchId: string,
    userId: string,
    input: CreateMyPersonProfileInput,
  ): Promise<Person | null> {
    try {
      const result = await this.prisma.person.updateMany({
        where: {
          id: personId,
          churchId,
          userId: null,
          isActive: true,
        },
        data: {
          userId,
          fullName: input.fullName,
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.gender !== undefined
            ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
            : {}),
          ...(input.birthDate !== undefined
            ? { birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null }
            : {}),
        },
      });

      if (result.count === 0) {
        return null;
      }
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
      return null;
    }

    return this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
    });
  }

  private async resolveAutoLinkUserId(
    churchId: string,
    email: string | null,
  ): Promise<string | null> {
    if (!email) {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
    });

    if (!user || !user.isActive) {
      return null;
    }

    const membership = await this.prisma.churchMembership.findUnique({
      where: {
        churchId_userId: { churchId, userId: user.id },
      },
    });

    if (!membership) {
      return null;
    }

    const alreadyLinked = await this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId: user.id },
      },
    });

    return alreadyLinked ? null : user.id;
  }

  private async validateManualUserLink(
    churchId: string,
    userId: string,
    excludePersonId?: string,
  ): Promise<void> {
    const membership = await this.prisma.churchMembership.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
      include: { user: true },
    });

    if (!membership || !membership.user.isActive) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Conta de usuário não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const existingPerson = await this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
    });

    if (existingPerson && existingPerson.id !== excludePersonId) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Esta conta de usuário já está vinculada a outra pessoa nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }
  }

  private rethrowConflictIfUniqueViolation(error: unknown): void {
    if (!this.isUniqueConstraintError(error)) {
      return;
    }

    const targets = Array.isArray(error.meta?.target)
      ? error.meta.target.map((item) => String(item))
      : typeof error.meta?.target === 'string'
        ? [error.meta.target]
        : [];

    if (targets.some((target) => target.includes('email'))) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Já existe uma pessoa cadastrada com este e-mail nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    if (targets.some((target) => target.includes('user_id') || target.includes('userId'))) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Esta conta de usuário já está vinculada a outra pessoa nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    throw new AppException(
      ErrorCode.CONFLICT,
      'Já existe um cadastro conflitante nesta igreja.',
      HttpStatus.CONFLICT,
    );
  }

  private isUniqueConstraintError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private toSharedGender(gender: PrismaPersonGender | null): PersonGender | null {
    return gender ? PersonGender[gender] : null;
  }

  private toSharedAffiliation(affiliation: PrismaPersonAffiliation): PersonAffiliation {
    return PersonAffiliation[affiliation];
  }

  private toSharedRelationship(relationship: PrismaGuardianRelationship): GuardianRelationship {
    return GuardianRelationship[relationship];
  }

  private toSharedRole(role: PrismaChurchRole): ChurchRole {
    return ChurchRole[role];
  }

  private toPersonDto(person: PersonWithUser): PersonDto {
    return {
      id: person.id,
      churchId: person.churchId,
      userId: person.userId,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: this.toSharedGender(person.gender),
      birthDate: this.formatUtcDateToIso(person.birthDate),
      affiliation: this.toSharedAffiliation(person.affiliation),
      email: person.email,
      phone: person.phone,
      notes: person.notes,
      isActive: person.isActive,
      linkedUser: person.user
        ? {
            id: person.user.id,
            email: person.user.email,
            name: person.user.name,
            avatarUrl: person.user.avatarUrl,
            isActive: person.user.isActive,
          }
        : null,
      createdAt: person.createdAt.toISOString(),
      updatedAt: person.updatedAt.toISOString(),
    };
  }

  private toMyPersonProfileDto(person: Person): MyPersonProfileDto {
    if (!person.userId) {
      throw new AppException(
        ErrorCode.INTERNAL_ERROR,
        'Pessoa sem vínculo de usuário para perfil próprio.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return {
      id: person.id,
      churchId: person.churchId,
      userId: person.userId,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: this.toSharedGender(person.gender),
      birthDate: this.formatUtcDateToIso(person.birthDate),
      affiliation: this.toSharedAffiliation(person.affiliation),
      email: person.email,
      phone: person.phone,
      isActive: person.isActive,
    };
  }

  private toPersonSummary(person: Person): PersonSummary {
    return {
      id: person.id,
      churchId: person.churchId,
      userId: person.userId,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: this.toSharedGender(person.gender),
      birthDate: this.formatUtcDateToIso(person.birthDate),
      affiliation: this.toSharedAffiliation(person.affiliation),
      email: person.email,
      phone: person.phone,
      isActive: person.isActive,
    };
  }

  private toGuardianLinkPersonSummary(person: Person): GuardianLinkPersonSummaryDto {
    return {
      id: person.id,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: this.toSharedGender(person.gender),
      birthDate: this.formatUtcDateToIso(person.birthDate),
      phone: person.phone,
      affiliation: this.toSharedAffiliation(person.affiliation),
      isActive: person.isActive,
    };
  }

  private toPersonGuardianDto(link: GuardianLinkWithPeople): PersonGuardianDto {
    return {
      id: link.id,
      churchId: link.churchId,
      dependentPersonId: link.dependentPersonId,
      guardianPersonId: link.guardianPersonId,
      relationship: this.toSharedRelationship(link.relationship),
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
      notes: link.notes,
      dependent: this.toGuardianLinkPersonSummary(link.dependentPerson),
      guardian: this.toGuardianLinkPersonSummary(link.guardianPerson),
      createdAt: link.createdAt.toISOString(),
      updatedAt: link.updatedAt.toISOString(),
    };
  }

  private toPersonGuardianSummary(link: GuardianLinkWithPeople): PersonGuardianSummary {
    return {
      id: link.id,
      churchId: link.churchId,
      dependentPersonId: link.dependentPersonId,
      guardianPersonId: link.guardianPersonId,
      relationship: this.toSharedRelationship(link.relationship),
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
      dependent: this.toGuardianLinkPersonSummary(link.dependentPerson),
      guardian: this.toGuardianLinkPersonSummary(link.guardianPerson),
    };
  }

  private toMyDependentGuardianDto(link: GuardianLinkWithGuardian): MyDependentGuardianDto {
    return {
      linkId: link.id,
      guardianPersonId: link.guardianPersonId,
      fullName: link.guardianPerson.fullName,
      displayName: link.guardianPerson.displayName,
      phone: link.guardianPerson.phone,
      relationship: this.toSharedRelationship(link.relationship),
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
    };
  }

  private toMyDependentDto(
    link: PersonGuardian,
    dependent: Person,
    coGuardians: GuardianLinkWithGuardian[],
  ): MyDependentDto {
    return {
      linkId: link.id,
      dependentPersonId: dependent.id,
      fullName: dependent.fullName,
      displayName: dependent.displayName,
      birthDate: this.formatUtcDateToIso(dependent.birthDate),
      gender: this.toSharedGender(dependent.gender),
      affiliation: this.toSharedAffiliation(dependent.affiliation),
      isActive: dependent.isActive,
      relationship: this.toSharedRelationship(link.relationship),
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
      coGuardians: coGuardians.map((item) => this.toMyDependentGuardianDto(item)),
    };
  }
}
