import { normalizeEmail } from '@comuniva/shared';
import { ChurchRole, type PrismaClient } from '@prisma/client';
import { z } from 'zod';

const SeedIdentityInputSchema = z.object({
  churchName: z.string().trim().min(2).max(120).default('Igreja Local'),
  churchSlug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .transform((value) => value.toLowerCase()),
  churchTimezone: z.string().trim().min(1).max(64).default('America/Sao_Paulo'),
  adminEmail: z
    .string()
    .optional()
    .transform((value) => {
      if (!value) return undefined;
      const normalized = normalizeEmail(value);
      return normalized.length > 0 ? normalized : undefined;
    })
    .pipe(z.string().email().optional()),
  adminName: z.string().trim().min(1).max(120).default('Administrador'),
});

export type SeedIdentityInput = z.input<typeof SeedIdentityInputSchema>;

export interface SeedPrismaClient {
  church: Pick<PrismaClient['church'], 'upsert'>;
  user: Pick<PrismaClient['user'], 'upsert'>;
  churchMembership: Pick<PrismaClient['churchMembership'], 'upsert'>;
}

export interface SeedIdentityResult {
  church: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
  };
  adminUser: {
    id: string;
    email: string;
    name: string;
  } | null;
}

/**
 * Idempotently provisions the default church and optional initial ADMIN user.
 */
export async function seedIdentity(
  prisma: SeedPrismaClient,
  rawInput: SeedIdentityInput,
): Promise<SeedIdentityResult> {
  const input = SeedIdentityInputSchema.parse(rawInput);

  const church = await prisma.church.upsert({
    where: { slug: input.churchSlug },
    update: {
      name: input.churchName,
      timezone: input.churchTimezone,
    },
    create: {
      name: input.churchName,
      slug: input.churchSlug,
      timezone: input.churchTimezone,
    },
  });

  if (!input.adminEmail) {
    return {
      church: {
        id: church.id,
        name: church.name,
        slug: church.slug,
        timezone: church.timezone,
      },
      adminUser: null,
    };
  }

  const adminUser = await prisma.user.upsert({
    where: { email: input.adminEmail },
    update: {
      name: input.adminName,
      isActive: true,
    },
    create: {
      email: input.adminEmail,
      name: input.adminName,
      isActive: true,
    },
  });

  await prisma.churchMembership.upsert({
    where: {
      churchId_userId: {
        churchId: church.id,
        userId: adminUser.id,
      },
    },
    update: {
      role: ChurchRole.ADMIN,
    },
    create: {
      churchId: church.id,
      userId: adminUser.id,
      role: ChurchRole.ADMIN,
    },
  });

  return {
    church: {
      id: church.id,
      name: church.name,
      slug: church.slug,
      timezone: church.timezone,
    },
    adminUser: {
      id: adminUser.id,
      email: adminUser.email,
      name: adminUser.name,
    },
  };
}
