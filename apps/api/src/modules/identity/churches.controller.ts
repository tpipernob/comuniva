import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ChurchRole,
  UpdateChurchSchema,
  type ChurchDto,
  type UpdateChurchInput,
} from '@comuniva/shared';
import { ChurchId } from '../../common/decorators/church-id.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { IdentityService } from './identity.service';

@ApiTags('churches')
@ApiBearerAuth()
@Controller('churches')
export class ChurchesController {
  constructor(private readonly identityService: IdentityService) {}

  @Get('current')
  @ApiOperation({ summary: 'Retorna os dados da igreja atual do usuário autenticado' })
  @ApiResponse({ status: 200, description: 'Dados da igreja retornados com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  async getCurrent(@ChurchId() churchId: string): Promise<ChurchDto> {
    return this.identityService.getCurrentChurch(churchId);
  }

  @Patch('current')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({ summary: 'Atualiza nome ou fuso horário da igreja atual (ADMIN ou LEADER)' })
  @ApiResponse({ status: 200, description: 'Igreja atualizada com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 422, description: 'Dados de atualização inválidos' })
  async updateCurrent(
    @ChurchId() churchId: string,
    @Body(new ZodValidationPipe(UpdateChurchSchema)) input: UpdateChurchInput,
  ): Promise<ChurchDto> {
    return this.identityService.updateCurrentChurch(churchId, input);
  }
}
