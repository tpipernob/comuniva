import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  BridgeAckInputSchema,
  BridgePollInputSchema,
  ChurchRole,
  CreateBridgeTestAlertSchema,
  CreateHolyricsBridgeSchema,
  UpdateHolyricsBridgeSchema,
  UuidParamSchema,
  type BridgeAckInput,
  type BridgeAckResponseDto,
  type BridgePollInput,
  type BridgePollResponseDto,
  type CreateBridgeTestAlertInput,
  type CreateHolyricsBridgeInput,
  type HolyricsBridgeDto,
  type HolyricsBridgeStatusResponseDto,
  type HolyricsBridgeTestAlertDto,
  type HolyricsBridgeWithTokenDto,
  type HolyricsBridgesListResponseDto,
  type UpdateHolyricsBridgeInput,
} from '@comuniva/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { CurrentBridge, type AuthenticatedBridgeContext } from './bridge-context.decorator';
import { BridgeTokenGuard } from './bridge-token.guard';
import { HolyricsBridgeService } from './holyrics-bridge.service';

@ApiTags('holyrics-bridge')
@Controller('holyrics-bridge')
export class HolyricsBridgeController {
  constructor(private readonly holyricsBridgeService: HolyricsBridgeService) {}

  // --- Static routes MUST come before :id ---

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Resumo de saúde das pontes Holyrics ativas da igreja' })
  @ApiResponse({ status: 200 })
  @Get('status')
  async getStatus(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<HolyricsBridgeStatusResponseDto> {
    return this.holyricsBridgeService.getStatus(actor);
  }

  @ApiOperation({ summary: 'Polling outbound do micro-agente local Holyrics' })
  @ApiResponse({ status: 200 })
  @Public()
  @UseGuards(BridgeTokenGuard)
  @Post('agent/poll')
  @HttpCode(HttpStatus.OK)
  async poll(
    @CurrentBridge() bridge: AuthenticatedBridgeContext,
    @Body(new ZodValidationPipe(BridgePollInputSchema)) input: BridgePollInput,
  ): Promise<BridgePollResponseDto> {
    return this.holyricsBridgeService.poll(bridge, input);
  }

  @ApiOperation({ summary: 'Confirmação idempotente de exibição de aviso no Holyrics' })
  @ApiResponse({ status: 200 })
  @Public()
  @UseGuards(BridgeTokenGuard)
  @Post('agent/alerts/:alertId/ack')
  @HttpCode(HttpStatus.OK)
  async ackAlert(
    @CurrentBridge() bridge: AuthenticatedBridgeContext,
    @Param('alertId', new ZodValidationPipe(UuidParamSchema)) alertId: string,
    @Body(new ZodValidationPipe(BridgeAckInputSchema)) input: BridgeAckInput,
  ): Promise<BridgeAckResponseDto> {
    return this.holyricsBridgeService.ackAlert(bridge, alertId, input);
  }

  // --- Admin management routes ---

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista todas as pontes Holyrics da igreja (ADMIN)' })
  @ApiResponse({ status: 200 })
  @Roles(ChurchRole.ADMIN)
  @Get()
  async listBridges(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<HolyricsBridgesListResponseDto> {
    return this.holyricsBridgeService.listBridges(actor);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria uma nova ponte Holyrics e retorna o token uma única vez' })
  @ApiResponse({ status: 201 })
  @Roles(ChurchRole.ADMIN)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createBridge(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateHolyricsBridgeSchema)) input: CreateHolyricsBridgeInput,
  ): Promise<HolyricsBridgeWithTokenDto> {
    return this.holyricsBridgeService.createBridge(actor, input);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza nome ou status ativo/revogado da ponte (ADMIN)' })
  @ApiResponse({ status: 200 })
  @Roles(ChurchRole.ADMIN)
  @Patch(':id')
  async updateBridge(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateHolyricsBridgeSchema)) input: UpdateHolyricsBridgeInput,
  ): Promise<HolyricsBridgeDto> {
    return this.holyricsBridgeService.updateBridge(actor, id, input);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Rotaciona o token da ponte invalidando o anterior (ADMIN)' })
  @ApiResponse({ status: 200 })
  @Roles(ChurchRole.ADMIN)
  @Post(':id/rotate-token')
  @HttpCode(HttpStatus.OK)
  async rotateToken(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<HolyricsBridgeWithTokenDto> {
    return this.holyricsBridgeService.rotateToken(actor, id);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enfileira aviso de teste com expiração automática de 2 minutos' })
  @ApiResponse({ status: 201 })
  @Post(':id/test-alert')
  @HttpCode(HttpStatus.CREATED)
  async enqueueTestAlert(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(CreateBridgeTestAlertSchema)) input: CreateBridgeTestAlertInput,
  ): Promise<HolyricsBridgeTestAlertDto> {
    return this.holyricsBridgeService.enqueueTestAlert(actor, id, input);
  }
}
