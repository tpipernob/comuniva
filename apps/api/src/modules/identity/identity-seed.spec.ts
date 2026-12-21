import { ChurchRole } from '@prisma/client';
import { seedIdentity, type SeedPrismaClient } from './identity-seed';

function createMockSeedPrisma(): {
  prisma: SeedPrismaClient;
  churchUpsert: jest.Mock;
  userUpsert: jest.Mock;
  membershipUpsert: jest.Mock;
} {
  const churchUpsert = jest.fn().mockResolvedValue({
    id: '550e8400-e29b-41d4-a716-446655440000',
    name: 'Igreja Local',
    slug: 'igreja-local',
    timezone: 'America/Sao_Paulo',
  });
  const userUpsert = jest.fn().mockResolvedValue({
    id: '550e8400-e29b-41d4-a716-446655440001',
    email: 'admin@igreja.com',
    name: 'Administrador',
    isActive: true,
  });
  const membershipUpsert = jest.fn().mockResolvedValue({
    id: '550e8400-e29b-41d4-a716-446655440002',
    churchId: '550e8400-e29b-41d4-a716-446655440000',
    userId: '550e8400-e29b-41d4-a716-446655440001',
    role: ChurchRole.ADMIN,
  });

  const prisma: SeedPrismaClient = {
    church: { upsert: churchUpsert } as unknown as SeedPrismaClient['church'],
    user: { upsert: userUpsert } as unknown as SeedPrismaClient['user'],
    churchMembership: {
      upsert: membershipUpsert,
    } as unknown as SeedPrismaClient['churchMembership'],
  };

  return { prisma, churchUpsert, userUpsert, membershipUpsert };
}

describe('seedIdentity', () => {
  it('upserts default church with normalized slug and upserts ADMIN user and membership', async () => {
    const { prisma, churchUpsert, userUpsert, membershipUpsert } = createMockSeedPrisma();

    const result = await seedIdentity(prisma, {
      churchName: '  Igreja Local  ',
      churchSlug: '  Igreja-Local  ',
      churchTimezone: 'America/Sao_Paulo',
      adminEmail: '  ADMIN@Igreja.COM  ',
      adminName: '  Administrador  ',
    });

    expect(churchUpsert).toHaveBeenCalledWith({
      where: { slug: 'igreja-local' },
      update: { name: 'Igreja Local', timezone: 'America/Sao_Paulo' },
      create: {
        name: 'Igreja Local',
        slug: 'igreja-local',
        timezone: 'America/Sao_Paulo',
      },
    });
    expect(userUpsert).toHaveBeenCalledWith({
      where: { email: 'admin@igreja.com' },
      update: { name: 'Administrador', isActive: true },
      create: {
        email: 'admin@igreja.com',
        name: 'Administrador',
        isActive: true,
      },
    });
    expect(membershipUpsert).toHaveBeenCalledWith({
      where: {
        churchId_userId: {
          churchId: '550e8400-e29b-41d4-a716-446655440000',
          userId: '550e8400-e29b-41d4-a716-446655440001',
        },
      },
      update: { role: ChurchRole.ADMIN },
      create: {
        churchId: '550e8400-e29b-41d4-a716-446655440000',
        userId: '550e8400-e29b-41d4-a716-446655440001',
        role: ChurchRole.ADMIN,
      },
    });
    expect(result.church.slug).toBe('igreja-local');
    expect(result.adminUser?.email).toBe('admin@igreja.com');
  });

  it('upserts only church and skips user/membership when adminEmail is omitted', async () => {
    const { prisma, churchUpsert, userUpsert, membershipUpsert } = createMockSeedPrisma();

    const result = await seedIdentity(prisma, {
      churchName: 'Igreja Local',
      churchSlug: 'igreja-local',
      churchTimezone: 'America/Sao_Paulo',
      adminEmail: '   ',
      adminName: 'Administrador',
    });

    expect(churchUpsert).toHaveBeenCalledTimes(1);
    expect(userUpsert).not.toHaveBeenCalled();
    expect(membershipUpsert).not.toHaveBeenCalled();
    expect(result.adminUser).toBeNull();
  });

  it('rejects invalid churchSlug or invalid adminEmail', async () => {
    const { prisma } = createMockSeedPrisma();

    await expect(
      seedIdentity(prisma, {
        churchName: 'Igreja',
        churchSlug: 'a',
        churchTimezone: 'America/Sao_Paulo',
      }),
    ).rejects.toThrow();

    await expect(
      seedIdentity(prisma, {
        churchName: 'Igreja',
        churchSlug: 'igreja-local',
        churchTimezone: 'America/Sao_Paulo',
        adminEmail: 'not-an-email',
      }),
    ).rejects.toThrow();
  });
});
