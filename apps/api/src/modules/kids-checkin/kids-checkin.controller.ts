import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  BatchCreateKidsCheckinSchema,
  ChangeCheckinRoomSchema,
  CheckoutKidsCheckinSchema,
  ChurchRole,
  CloseKidsSessionSchema,
  CreateKidsAlertSchema,
  CreateKidsCheckinSchema,
  CreateKidsRoomSchema,
  CreateKidsServiceScheduleSchema,
  CreateKidsSessionSchema,
  CreateKidsTeamMemberSchema,
  CreatePersonGuardianSchema,
  ExtendKidsSessionSchema,
  KidsGuardianCandidatesQuerySchema,
  ListKidsAlertsQuerySchema,
  ListKidsSessionsQuerySchema,
  QuickVisitorCheckinSchema,
  SearchKidsChildrenQuerySchema,
  UpdateKidsChurchSettingsSchema,
  UpdateKidsRoomSchema,
  UpdateKidsServiceScheduleSchema,
  UpdateKidsTeamMemberSchema,
  UpdateVisitorCheckinSchema,
  UpsertKidsChildProfileSchema,
  UpsertMyChildCareSchema,
  UuidParamSchema,
  type ApproveDependentLinkRequestResponseDto,
  type BatchCreateKidsCheckinInput,
  type BatchCreateKidsCheckinResponseDto,
  type ChangeCheckinRoomInput,
  type CheckoutKidsCheckinInput,
  type CloseKidsSessionInput,
  type CreateKidsAlertInput,
  type CreateKidsCheckinInput,
  type CreateKidsRoomInput,
  type CreateKidsServiceScheduleInput,
  type CreateKidsSessionInput,
  type CreateKidsTeamMemberInput,
  type CreatePersonGuardianInput,
  type ExtendKidsSessionInput,
  type KidsActorAccessDto,
  type KidsAlertDto,
  type KidsAlertsResponseDto,
  type KidsCheckinDto,
  type KidsChildProfileDto,
  type KidsChildrenSearchResponseDto,
  type KidsChurchSettingsDto,
  type KidsGuardianCandidatesQuery,
  type KidsGuardianCandidatesResponseDto,
  type KidsRoomDto,
  type KidsRoomsResponseDto,
  type KidsServiceScheduleDto,
  type KidsServiceSchedulesResponseDto,
  type KidsSessionDetailDto,
  type KidsSessionSummaryDto,
  type KidsSessionsListResponseDto,
  type KidsTeamMemberDto,
  type KidsTeamResponseDto,
  type ListKidsAlertsQuery,
  type ListKidsSessionsQuery,
  type MyChildCareItemDto,
  type MyChildrenCareResponseDto,
  type MyKidsCheckinsResponseDto,
  type PendingDependentLinkRequestsResponseDto,
  type PersonGuardianDto,
  type QuickVisitorCheckinInput,
  type SearchKidsChildrenQuery,
  type SeedKidsRoomsResponseDto,
  type UpdateKidsChurchSettingsInput,
  type UpdateKidsRoomInput,
  type UpdateKidsServiceScheduleInput,
  type UpdateKidsTeamMemberInput,
  type UpdateVisitorCheckinInput,
  type UpsertKidsChildProfileInput,
  type UpsertMyChildCareInput,
} from '@comuniva/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { KidsCheckinService } from './kids-checkin.service';

@ApiTags('kids-checkin')
@ApiBearerAuth()
@Controller('kids')
export class KidsCheckinController {
  constructor(private readonly kidsService: KidsCheckinService) {}

  @Get('me/access')
  @ApiOperation({ summary: 'Retorna permissões efetivas do ator no Ministério Infantil' })
  @ApiResponse({ status: 200, description: 'Permissões retornadas' })
  async getMyAccess(@CurrentUser() actor: AuthenticatedContext): Promise<KidsActorAccessDto> {
    return this.kidsService.resolveActorAccess(actor);
  }

  @Get('me/checkins')
  @ApiOperation({
    summary: 'Lista check-ins ativos, retiradas recentes e cuidados dos filhos do responsável',
  })
  async listMyChildrenCheckins(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<MyKidsCheckinsResponseDto> {
    return this.kidsService.listMyChildrenCheckins(actor);
  }

  @Get('me/children/care')
  @ApiOperation({ summary: 'Lista alergias e cuidados dos próprios filhos (sem notas internas)' })
  async listMyChildrenCare(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<MyChildrenCareResponseDto> {
    return this.kidsService.listMyChildrenCare(actor);
  }

  @Put('me/children/:childPersonId/care')
  @ApiOperation({ summary: 'Atualiza alergias/cuidados de um próprio filho vinculado' })
  async upsertMyChildCare(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('childPersonId', new ZodValidationPipe(UuidParamSchema)) childPersonId: string,
    @Body(new ZodValidationPipe(UpsertMyChildCareSchema)) input: UpsertMyChildCareInput,
  ): Promise<MyChildCareItemDto> {
    return this.kidsService.upsertMyChildCare(actor, childPersonId, input);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Retorna configuração de privacidade do telão do infantil' })
  async getSettings(@CurrentUser() actor: AuthenticatedContext): Promise<KidsChurchSettingsDto> {
    return this.kidsService.getSettings(actor);
  }

  @Patch('settings')
  @Roles(ChurchRole.ADMIN)
  @ApiOperation({ summary: 'Atualiza configuração de privacidade do telão (apenas ADMIN)' })
  async updateSettings(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(UpdateKidsChurchSettingsSchema))
    input: UpdateKidsChurchSettingsInput,
  ): Promise<KidsChurchSettingsDto> {
    return this.kidsService.updateSettings(actor, input);
  }

  @Get('team')
  @ApiOperation({ summary: 'Lista equipe do Ministério Infantil e pessoas vinculáveis' })
  async listTeam(@CurrentUser() actor: AuthenticatedContext): Promise<KidsTeamResponseDto> {
    return this.kidsService.listTeam(actor);
  }

  @Post('team')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Adiciona pessoa à equipe do Ministério Infantil' })
  async addTeamMember(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateKidsTeamMemberSchema)) input: CreateKidsTeamMemberInput,
  ): Promise<KidsTeamMemberDto> {
    return this.kidsService.addTeamMember(actor, input);
  }

  @Patch('team/:id')
  @ApiOperation({ summary: 'Atualiza papel, status ou notas de integrante da equipe' })
  async updateTeamMember(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateKidsTeamMemberSchema)) input: UpdateKidsTeamMemberInput,
  ): Promise<KidsTeamMemberDto> {
    return this.kidsService.updateTeamMember(actor, id, input);
  }

  @Get('rooms')
  @ApiOperation({ summary: 'Lista salas configuradas do Ministério Infantil' })
  async listRooms(@CurrentUser() actor: AuthenticatedContext): Promise<KidsRoomsResponseDto> {
    return this.kidsService.listRooms(actor);
  }

  @Post('rooms/seed-defaults')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Carrega idempotentemente as 4 salas padrão do infantil' })
  async seedDefaultRooms(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<SeedKidsRoomsResponseDto> {
    return this.kidsService.seedDefaultRooms(actor);
  }

  @Post('rooms')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria uma sala configurável por faixa etária' })
  async createRoom(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateKidsRoomSchema)) input: CreateKidsRoomInput,
  ): Promise<KidsRoomDto> {
    return this.kidsService.createRoom(actor, input);
  }

  @Patch('rooms/:id')
  @ApiOperation({ summary: 'Edita uma sala configurável do infantil' })
  async updateRoom(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateKidsRoomSchema)) input: UpdateKidsRoomInput,
  ): Promise<KidsRoomDto> {
    return this.kidsService.updateRoom(actor, id, input);
  }

  @Get('children')
  @ApiOperation({ summary: 'Busca crianças/famílias com responsáveis, cuidados e sala sugerida' })
  async searchChildren(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(SearchKidsChildrenQuerySchema)) query: SearchKidsChildrenQuery,
  ): Promise<KidsChildrenSearchResponseDto> {
    return this.kidsService.searchChildren(actor, query);
  }

  @Put('children/:childPersonId/profile')
  @ApiOperation({ summary: 'Cria ou atualiza perfil completo de cuidados da criança' })
  async upsertChildProfile(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('childPersonId', new ZodValidationPipe(UuidParamSchema)) childPersonId: string,
    @Body(new ZodValidationPipe(UpsertKidsChildProfileSchema)) input: UpsertKidsChildProfileInput,
  ): Promise<KidsChildProfileDto> {
    return this.kidsService.upsertChildProfile(actor, childPersonId, input);
  }

  @Post('children/:childPersonId/guardians')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Vincula 2º responsável via fachada de PeopleService' })
  async linkChildGuardian(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('childPersonId', new ZodValidationPipe(UuidParamSchema)) childPersonId: string,
    @Body(new ZodValidationPipe(CreatePersonGuardianSchema)) input: CreatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    return this.kidsService.linkChildGuardian(actor, childPersonId, input);
  }

  @Get('guardian-candidates')
  @ApiOperation({
    summary: 'Busca pessoas ativas da igreja para vincular como responsável no Infantil',
  })
  async searchGuardianCandidates(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(KidsGuardianCandidatesQuerySchema))
    query: KidsGuardianCandidatesQuery = {},
  ): Promise<KidsGuardianCandidatesResponseDto> {
    return this.kidsService.searchGuardianCandidates(actor, query);
  }

  @Get('dependent-link-requests')
  @ApiOperation({
    summary: 'Lista solicitações pendentes de vínculo de dependentes (ADMIN/LEADER)',
  })
  async listDependentLinkRequests(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<PendingDependentLinkRequestsResponseDto> {
    return this.kidsService.listDependentLinkRequests(actor);
  }

  @Post('dependent-link-requests/:requestId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Aprova solicitação de vínculo de dependente (ADMIN/LEADER)' })
  async approveDependentLinkRequest(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('requestId', new ZodValidationPipe(UuidParamSchema)) requestId: string,
  ): Promise<ApproveDependentLinkRequestResponseDto> {
    return this.kidsService.approveDependentLinkRequest(actor, requestId);
  }

  @Post('dependent-link-requests/:requestId/reject')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Recusa solicitação de vínculo de dependente (ADMIN/LEADER)' })
  async rejectDependentLinkRequest(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('requestId', new ZodValidationPipe(UuidParamSchema)) requestId: string,
  ): Promise<void> {
    return this.kidsService.rejectDependentLinkRequest(actor, requestId);
  }

  @Get('schedules')
  @ApiOperation({ summary: 'Lista horários automáticos semanais e próximo culto programado' })
  async listSchedules(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<KidsServiceSchedulesResponseDto> {
    return this.kidsService.listSchedules(actor);
  }

  @Post('schedules')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria horário automático semanal de culto do infantil' })
  async createSchedule(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateKidsServiceScheduleSchema))
    input: CreateKidsServiceScheduleInput,
  ): Promise<KidsServiceScheduleDto> {
    return this.kidsService.createSchedule(actor, input);
  }

  @Post('schedules/:id/open-now')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Antecipa abertura da próxima ocorrência de um horário automático' })
  async openScheduledSessionNow(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<KidsSessionSummaryDto> {
    return this.kidsService.openScheduledSessionNow(actor, id);
  }

  @Patch('schedules/:id')
  @ApiOperation({ summary: 'Edita ou ativa/pausa um horário automático semanal' })
  async updateSchedule(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateKidsServiceScheduleSchema))
    input: UpdateKidsServiceScheduleInput,
  ): Promise<KidsServiceScheduleDto> {
    return this.kidsService.updateSchedule(actor, id, input);
  }

  @Delete('schedules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove um horário automático semanal' })
  async deleteSchedule(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<void> {
    return this.kidsService.deleteSchedule(actor, id);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Lista sessões de culto do infantil com resumos' })
  async listSessions(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(ListKidsSessionsQuerySchema)) query: ListKidsSessionsQuery = {},
  ): Promise<KidsSessionsListResponseDto> {
    return this.kidsService.listSessions(actor, query);
  }

  @Post('sessions')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Abre nova sessão de culto do infantil' })
  async openSession(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateKidsSessionSchema)) input: CreateKidsSessionInput,
  ): Promise<KidsSessionSummaryDto> {
    return this.kidsService.openSession(actor, input);
  }

  @Get('sessions/:sessionId')
  @ApiOperation({ summary: 'Detalhe completo da sessão (restrito a canOperateKids)' })
  async getSessionDetail(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('sessionId', new ZodValidationPipe(UuidParamSchema)) sessionId: string,
  ): Promise<KidsSessionDetailDto> {
    return this.kidsService.getSessionDetail(actor, sessionId);
  }

  @Post('sessions/:sessionId/extend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Prorroga encerramento automático de uma sessão aberta' })
  async extendSession(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('sessionId', new ZodValidationPipe(UuidParamSchema)) sessionId: string,
    @Body(new ZodValidationPipe(ExtendKidsSessionSchema)) input: ExtendKidsSessionInput,
  ): Promise<KidsSessionSummaryDto> {
    return this.kidsService.extendSession(actor, sessionId, input);
  }

  @Patch('sessions/:sessionId/close')
  @ApiOperation({ summary: 'Encerra uma sessão de culto do infantil' })
  async closeSession(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('sessionId', new ZodValidationPipe(UuidParamSchema)) sessionId: string,
    @Body(new ZodValidationPipe(CloseKidsSessionSchema)) input: CloseKidsSessionInput,
  ): Promise<KidsSessionSummaryDto> {
    return this.kidsService.closeSession(actor, sessionId, input);
  }

  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cancela abertura acidental de sessão sem check-ins (libera culto automático)',
  })
  async cancelSessionOpening(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('sessionId', new ZodValidationPipe(UuidParamSchema)) sessionId: string,
  ): Promise<void> {
    return this.kidsService.cancelSessionOpening(actor, sessionId);
  }

  @Post('sessions/:sessionId/checkins')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Check-in de criança cadastrada com código sequencial atômico' })
  async createCheckin(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('sessionId', new ZodValidationPipe(UuidParamSchema)) sessionId: string,
    @Body(new ZodValidationPipe(CreateKidsCheckinSchema)) input: CreateKidsCheckinInput,
  ): Promise<KidsCheckinDto> {
    return this.kidsService.createCheckin(actor, sessionId, input);
  }

  @Post('sessions/:sessionId/checkins/batch')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Check-in em lote para sala em modo Chamada (sem código)' })
  async batchCreateCheckins(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('sessionId', new ZodValidationPipe(UuidParamSchema)) sessionId: string,
    @Body(new ZodValidationPipe(BatchCreateKidsCheckinSchema)) input: BatchCreateKidsCheckinInput,
  ): Promise<BatchCreateKidsCheckinResponseDto> {
    return this.kidsService.batchCreateCheckins(actor, sessionId, input);
  }

  @Post('sessions/:sessionId/quick-visitor-checkin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cadastro expresso de visitante + check-in' })
  async quickVisitorCheckin(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('sessionId', new ZodValidationPipe(UuidParamSchema)) sessionId: string,
    @Body(new ZodValidationPipe(QuickVisitorCheckinSchema)) input: QuickVisitorCheckinInput,
  ): Promise<KidsCheckinDto> {
    return this.kidsService.quickVisitorCheckin(actor, sessionId, input);
  }

  @Patch('checkins/:checkinId/room')
  @ApiOperation({ summary: 'Troca criança presente de sala' })
  async changeCheckinRoom(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('checkinId', new ZodValidationPipe(UuidParamSchema)) checkinId: string,
    @Body(new ZodValidationPipe(ChangeCheckinRoomSchema)) input: ChangeCheckinRoomInput,
  ): Promise<KidsCheckinDto> {
    return this.kidsService.changeCheckinRoom(actor, checkinId, input);
  }

  @Patch('checkins/:checkinId/visitor')
  @ApiOperation({ summary: 'Edita dados de check-in de criança visitante (restrito a VISITOR)' })
  async updateVisitorCheckin(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('checkinId', new ZodValidationPipe(UuidParamSchema)) checkinId: string,
    @Body(new ZodValidationPipe(UpdateVisitorCheckinSchema)) input: UpdateVisitorCheckinInput,
  ): Promise<KidsCheckinDto> {
    return this.kidsService.updateVisitorCheckin(actor, checkinId, input);
  }

  @Post('checkins/:checkinId/checkout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Registra retirada segura e resolve alertas ativos' })
  async checkoutCheckin(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('checkinId', new ZodValidationPipe(UuidParamSchema)) checkinId: string,
    @Body(new ZodValidationPipe(CheckoutKidsCheckinSchema)) input: CheckoutKidsCheckinInput,
  ): Promise<KidsCheckinDto> {
    return this.kidsService.checkoutCheckin(actor, checkinId, input);
  }

  @Post('checkins/:checkinId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancela check-in equivocado e cancela alertas ativos' })
  async cancelCheckin(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('checkinId', new ZodValidationPipe(UuidParamSchema)) checkinId: string,
  ): Promise<KidsCheckinDto> {
    return this.kidsService.cancelCheckin(actor, checkinId);
  }

  @Post('checkins/:checkinId/alerts')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Dispara aviso discreto para os pais (cooldown 30s)' })
  async triggerAlert(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('checkinId', new ZodValidationPipe(UuidParamSchema)) checkinId: string,
    @Body(new ZodValidationPipe(CreateKidsAlertSchema)) input: CreateKidsAlertInput,
  ): Promise<KidsAlertDto> {
    return this.kidsService.triggerAlert(actor, checkinId, input);
  }

  @Get('alerts')
  @ApiOperation({ summary: 'Lista avisos da Central de Avisos (redacionado para MEDIA)' })
  async listAlerts(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(ListKidsAlertsQuerySchema)) query: ListKidsAlertsQuery,
  ): Promise<KidsAlertsResponseDto> {
    return this.kidsService.listAlerts(actor, query);
  }

  @Patch('alerts/:alertId/display')
  @ApiOperation({ summary: 'Marca aviso como exibido pelo operador web' })
  async markAlertDisplayed(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('alertId', new ZodValidationPipe(UuidParamSchema)) alertId: string,
  ): Promise<KidsAlertDto> {
    return this.kidsService.markAlertDisplayed(actor, alertId);
  }

  @Patch('alerts/:alertId/resolve')
  @ApiOperation({ summary: 'Marca aviso como atendido' })
  async resolveAlert(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('alertId', new ZodValidationPipe(UuidParamSchema)) alertId: string,
  ): Promise<KidsAlertDto> {
    return this.kidsService.resolveAlert(actor, alertId);
  }

  @Patch('alerts/:alertId/cancel')
  @ApiOperation({ summary: 'Cancela aviso pendente/exibido' })
  async cancelAlert(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('alertId', new ZodValidationPipe(UuidParamSchema)) alertId: string,
  ): Promise<KidsAlertDto> {
    return this.kidsService.cancelAlert(actor, alertId);
  }
}
