import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import type { PrismaService } from '../../common/database/prisma.service';
import { HealthController } from './health.controller';

function createMockResponse(): { res: Response; status: jest.Mock } {
  const status = jest.fn();
  const res = { status } as unknown as Response;
  return { res, status };
}

describe('HealthController', () => {
  it('returns 200 ok with database up when Postgres check succeeds', async () => {
    const prisma = { checkHealth: jest.fn().mockResolvedValue(true) } as unknown as PrismaService;
    const controller = new HealthController(prisma);
    const { res, status } = createMockResponse();

    const body = await controller.check(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(body.status).toBe('ok');
    expect(body.database).toBe('up');
    expect(() => new Date(body.timestamp).toISOString()).not.toThrow();
  });

  it('returns 503 error with database down when Postgres check fails', async () => {
    const prisma = { checkHealth: jest.fn().mockResolvedValue(false) } as unknown as PrismaService;
    const controller = new HealthController(prisma);
    const { res, status } = createMockResponse();

    const body = await controller.check(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(body.status).toBe('error');
    expect(body.database).toBe('down');
  });
});
