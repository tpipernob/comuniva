import { PrismaClient } from '@prisma/client';
import { seedIdentity } from '../src/modules/identity/identity-seed';

async function main(): Promise<void> {
  const prisma = new PrismaClient();

  try {
    const result = await seedIdentity(prisma, {
      churchName: process.env.DEFAULT_CHURCH_NAME ?? 'Igreja Local',
      churchSlug: process.env.DEFAULT_CHURCH_SLUG ?? 'igreja-local',
      churchTimezone: process.env.DEFAULT_CHURCH_TIMEZONE ?? 'America/Sao_Paulo',
      adminEmail: process.env.SEED_ADMIN_EMAIL,
      adminName: process.env.SEED_ADMIN_NAME ?? 'Administrador',
    });

    console.info(
      `Seed concluído: igreja="${result.church.slug}"` +
        (result.adminUser ? `, admin="${result.adminUser.email}"` : ' (sem SEED_ADMIN_EMAIL)'),
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error('Erro ao executar seed:', error);
  process.exit(1);
});
