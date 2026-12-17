import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  PersonGender,
  normalizeEmail,
  type CreateMyPersonProfileInput,
  type CreatePersonInput,
  type LinkableUserDto,
  type LinkableUsersQuery,
  type LinkableUsersResponseDto,
  type ListPeopleQuery,
  type MyPersonProfileDto,
  type MyPersonResponseDto,
  type PaginatedResponse,
  type PersonDto,
  type PersonSummary,
  type UpdateMyPersonProfileInput,
  type UpdatePersonInput,
} from '@comuniva/shared';
import {
  PersonGender as PrismaPersonGender,
  Prisma,
  type ChurchRole as PrismaChurchRole,
  type Person,
  type User,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';

type PersonWithUser = Person & { user: User | null };

@Injectable()
export class PeopleService {
  constructor(private readonly prisma: PrismaService) {}

  async list(churchId: string, query: ListPeopleQuery): Promise<PaginatedResponse<PersonDto>> {
    const { page, pageSize, search, gender, isActive, hasUser } = query;

    const where: Prisma.PersonWhereInput = {
      churchId,
      ...(gender !== undefined ? { gender: PrismaPersonGender[gender] } : {}),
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
    const email = input.email ?? null;
    let resolvedUserId: string | null = null;

    if (input.userId === undefined) {
      resolvedUserId = await this.resolveAutoLinkUserId(churchId, email);
    } else if (input.userId !== null) {
      await this.validateManualUserLink(churchId, input.userId);
      resolvedUserId = input.userId;
    }

    try {
      const created = await this.prisma.person.create({
        data: {
          churchId,
          userId: resolvedUserId,
          fullName: input.fullName,
          displayName: input.displayName ?? null,
          gender: input.gender ? PrismaPersonGender[input.gender] : null,
          email,
          phone: input.phone ?? null,
          notes: input.notes ?? null,
          isActive: true,
        },
        include: { user: true },
      });

      return this.toPersonDto(created);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  async update(churchId: string, id: string, input: UpdatePersonInput): Promise<PersonDto> {
    const existing = await this.prisma.person.findFirst({
      where: { id, churchId },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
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

    const updated = await this.prisma.person.update({
      where: { id: person.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.gender !== undefined
          ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
          : {}),
      },
    });

    return this.toMyPersonProfileDto(updated);
  }

  // --- Downstream facade methods for dependent modules (e.g. worship-team) ---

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

  async listActiveSummariesInChurch(churchId: string, search?: string): Promise<PersonSummary[]> {
    const trimmedSearch = search?.trim();
    const people = await this.prisma.person.findMany({
      where: {
        churchId,
        isActive: true,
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

  // --- Internal helpers ---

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
      email: person.email,
      phone: person.phone,
      isActive: person.isActive,
    };
  }
}
