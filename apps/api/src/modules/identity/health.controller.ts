import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@comuniva/shared';
import type { Response } from 'express';
import { PrismaService } from '../../common/database/prisma.service';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Verifica saúde da API e conectividade com o banco de dados' })
  @ApiResponse({ status: 200, description: 'API e banco operacionais' })
  @ApiResponse({ status: 503, description: 'Banco de dados indisponível' })
  async check(@Res({ passthrough: true }) response: Response): Promise<HealthResponse> {
    const isDatabaseUp = await this.prisma.checkHealth();
    response.status(isDatabaseUp ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return {
      status: isDatabaseUp ? 'ok' : 'error',
      database: isDatabaseUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }
}
