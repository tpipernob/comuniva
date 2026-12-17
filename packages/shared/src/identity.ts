import { z } from 'zod';

export const ChurchRole = {
  ADMIN: 'ADMIN',
  LEADER: 'LEADER',
  MEMBER: 'MEMBER',
} as const;

export type ChurchRole = (typeof ChurchRole)[keyof typeof ChurchRole];

export const ChurchRoleSchema = z.enum([
  ChurchRole.ADMIN,
  ChurchRole.LEADER,
  ChurchRole.MEMBER,
]);

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidTimeZone(value: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const ChurchDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(80),
  timezone: z.string().min(1).max(64),
});

export type ChurchDto = z.infer<typeof ChurchDtoSchema>;

export const UpdateChurchSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome da igreja deve ter pelo menos 2 caracteres.')
      .max(120, 'O nome da igreja deve ter no máximo 120 caracteres.')
      .optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine(isValidTimeZone, 'Fuso horário IANA inválido.')
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.timezone !== undefined, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateChurchInput = z.infer<typeof UpdateChurchSchema>;

export const AuthUserDtoSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1).max(120),
  avatarUrl: z.string().url().nullable(),
});

export type AuthUserDto = z.infer<typeof AuthUserDtoSchema>;

export const AuthSessionDtoSchema = z.object({
  user: AuthUserDtoSchema,
  church: ChurchDtoSchema,
  role: ChurchRoleSchema,
});

export type AuthSessionDto = z.infer<typeof AuthSessionDtoSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  database: z.enum(['up', 'down']),
  timestamp: z.string().datetime(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
