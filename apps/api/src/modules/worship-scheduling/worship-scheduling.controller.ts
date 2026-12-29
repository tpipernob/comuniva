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
  ApplyDefaultSlotsSchema,
  BatchCreateWorshipConstraintsSchema,
  BatchCreateWorshipServicesSchema,
  CreateServiceAssignmentSchema,
  CreateWorshipConstraintSchema,
  CreateWorshipScheduleSchema,
  CreateWorshipServiceSchema,
  ListWorshipConstraintsQuerySchema,
  ListWorshipSchedulesQuerySchema,
  ReplaceDefaultSlotsSchema,
  ReplaceScheduleAssignmentsSchema,
  UpdateServiceAssignmentSchema,
  UpdateWorshipConstraintSchema,
  UpdateWorshipScheduleSchema,
  UpdateWorshipServiceSchema,
  UuidParamSchema,
  type ApplyDefaultSlotsInput,
  type BatchCreateWorshipConstraintsInput,
  type BatchCreateWorshipServicesInput,
  type CreateServiceAssignmentInput,
  type CreateWorshipConstraintInput,
  type CreateWorshipScheduleInput,
  type CreateWorshipServiceInput,
  type DeleteWorshipConstraintResponseDto,
  type DeleteWorshipScheduleResponseDto,
  type DeleteWorshipServiceResponseDto,
  type GenerateWorshipScheduleResponseDto,
  type ListWorshipConstraintsQuery,
  type ListWorshipSchedulesQuery,
  type ReplaceDefaultSlotsInput,
  type ReplaceScheduleAssignmentsInput,
  type UpdateServiceAssignmentInput,
  type UpdateWorshipConstraintInput,
  type UpdateWorshipScheduleInput,
  type UpdateWorshipServiceInput,
  type WorshipConstraintDto,
  type WorshipConstraintsResponseDto,
  type WorshipDefaultSlotsResponseDto,
  type WorshipScheduleDetailDto,
  type WorshipSchedulesListResponseDto,
  type WorshipServiceMutationResponseDto,
} from '@comuniva/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipSchedulingService } from './worship-scheduling.service';

@ApiTags('worship-scheduling')
@ApiBearerAuth()
@Controller('worship-scheduling')
export class WorshipSchedulingController {
  constructor(private readonly worshipSchedulingService: WorshipSchedulingService) {}

  @Get('default-slots')
  @ApiOperation({ summary: 'Lista as vagas padrão do ministério de louvor na igreja' })
  @ApiResponse({ status: 200, description: 'Vagas padrão retornadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  async getDefaultSlots(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<WorshipDefaultSlotsResponseDto> {
    return this.worshipSchedulingService.getDefaultSlots(actor);
  }

  @Put('default-slots')
  @ApiOperation({ summary: 'Substitui atomicamente as vagas padrão da igreja' })
  @ApiResponse({ status: 200, description: 'Vagas padrão atualizadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 422, description: 'Configuração de vagas inválida' })
  async replaceDefaultSlots(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(ReplaceDefaultSlotsSchema)) input: ReplaceDefaultSlotsInput,
  ): Promise<WorshipDefaultSlotsResponseDto> {
    return this.worshipSchedulingService.replaceDefaultSlots(actor, input);
  }

  @Get('schedules')
  @ApiOperation({ summary: 'Lista as escalas mensais do ministério de louvor' })
  @ApiResponse({ status: 200, description: 'Escalas listadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  async listSchedules(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(ListWorshipSchedulesQuerySchema)) query: ListWorshipSchedulesQuery,
  ): Promise<WorshipSchedulesListResponseDto> {
    return this.worshipSchedulingService.listSchedules(actor, query);
  }

  @Post('schedules')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria uma escala mensal com cultos iniciais e vagas opcionais' })
  @ApiResponse({ status: 201, description: 'Escala mensal criada com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 409, description: 'Já existe escala cadastrada para este mês/ano' })
  @ApiResponse({ status: 422, description: 'Dados de entrada inválidos' })
  async createSchedule(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateWorshipScheduleSchema)) input: CreateWorshipScheduleInput,
  ): Promise<WorshipScheduleDetailDto> {
    return this.worshipSchedulingService.createSchedule(actor, input);
  }

  @Get('schedules/:id')
  @ApiOperation({
    summary: 'Retorna detalhes, cultos, restrições visíveis e diagnósticos da escala',
  })
  @ApiResponse({ status: 200, description: 'Detalhes retornados com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Escala mensal não encontrada' })
  async getScheduleDetail(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<WorshipScheduleDetailDto> {
    return this.worshipSchedulingService.getScheduleDetail(actor, id);
  }

  @Patch('schedules/:id')
  @ApiOperation({ summary: 'Atualiza status (coleta/publicada), prazo visual ou notas da escala' })
  @ApiResponse({ status: 200, description: 'Escala atualizada com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala mensal não encontrada' })
  async updateSchedule(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateWorshipScheduleSchema)) input: UpdateWorshipScheduleInput,
  ): Promise<WorshipScheduleDetailDto> {
    return this.worshipSchedulingService.updateSchedule(actor, id, input);
  }

  @Delete('schedules/:id')
  @ApiOperation({ summary: 'Exclui uma escala mensal em coleta' })
  @ApiResponse({ status: 200, description: 'Escala excluída com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala mensal não encontrada' })
  @ApiResponse({ status: 409, description: 'Escala publicada não pode ser excluída diretamente' })
  async deleteSchedule(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<DeleteWorshipScheduleResponseDto> {
    return this.worshipSchedulingService.deleteSchedule(actor, id);
  }

  @Post('schedules/:id/services/batch')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Gera cultos em lote no mês por regras de recorrência semanal' })
  @ApiResponse({ status: 201, description: 'Cultos gerados em lote com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala mensal não encontrada' })
  async batchCreateServices(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(BatchCreateWorshipServicesSchema))
    input: BatchCreateWorshipServicesInput,
  ): Promise<WorshipScheduleDetailDto> {
    return this.worshipSchedulingService.batchCreateServices(actor, id, input);
  }

  @Post('schedules/:id/services')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Adiciona um culto avulso à escala mensal' })
  @ApiResponse({ status: 201, description: 'Culto adicionado com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala mensal não encontrada' })
  @ApiResponse({ status: 422, description: 'Data fora do mês ou vagas inválidas' })
  async createService(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(CreateWorshipServiceSchema)) input: CreateWorshipServiceInput,
  ): Promise<WorshipServiceMutationResponseDto> {
    return this.worshipSchedulingService.createService(actor, id, input);
  }

  @Patch('schedules/:id/services/:serviceId')
  @ApiOperation({ summary: 'Atualiza dados, observações ou vagas de um culto da escala' })
  @ApiResponse({ status: 200, description: 'Culto atualizado com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala ou culto não encontrado' })
  async updateService(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('serviceId', new ZodValidationPipe(UuidParamSchema)) serviceId: string,
    @Body(new ZodValidationPipe(UpdateWorshipServiceSchema)) input: UpdateWorshipServiceInput,
  ): Promise<WorshipServiceMutationResponseDto> {
    return this.worshipSchedulingService.updateService(actor, id, serviceId, input);
  }

  @Delete('schedules/:id/services/:serviceId')
  @ApiOperation({ summary: 'Remove um culto da escala mensal' })
  @ApiResponse({ status: 200, description: 'Culto removido com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala ou culto não encontrado' })
  async deleteService(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('serviceId', new ZodValidationPipe(UuidParamSchema)) serviceId: string,
  ): Promise<DeleteWorshipServiceResponseDto> {
    return this.worshipSchedulingService.deleteService(actor, id, serviceId);
  }

  @Post('schedules/:id/apply-default-slots')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Aplica vagas padrão da igreja ou de outra escala aos cultos do mês',
  })
  @ApiResponse({ status: 200, description: 'Vagas aplicadas aos cultos selecionados' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala ou culto não encontrado' })
  async applyDefaultSlots(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(ApplyDefaultSlotsSchema)) input: ApplyDefaultSlotsInput,
  ): Promise<WorshipScheduleDetailDto> {
    return this.worshipSchedulingService.applyDefaultSlots(actor, id, input);
  }

  @Get('schedules/:id/constraints')
  @ApiOperation({ summary: 'Lista restrições/preferências da escala mensal' })
  @ApiResponse({ status: 200, description: 'Restrições listadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Acesso negado às restrições informadas' })
  @ApiResponse({ status: 404, description: 'Escala mensal não encontrada' })
  async listConstraints(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Query(new ZodValidationPipe(ListWorshipConstraintsQuerySchema))
    query: ListWorshipConstraintsQuery,
  ): Promise<WorshipConstraintsResponseDto> {
    return this.worshipSchedulingService.listConstraints(actor, id, query);
  }

  @Post('schedules/:id/constraints/batch')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Cadastra indisponibilidades em lote para múltiplos cultos (próprias ou em nome de membro)',
  })
  @ApiResponse({ status: 201, description: 'Indisponibilidades cadastradas com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para este membro' })
  @ApiResponse({ status: 404, description: 'Escala, membro ou culto não encontrado' })
  @ApiResponse({ status: 409, description: 'Um ou mais cultos já possuem indisponibilidade' })
  @ApiResponse({ status: 422, description: 'Dados de restrição inválidos' })
  async batchCreateConstraints(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(BatchCreateWorshipConstraintsSchema))
    input: BatchCreateWorshipConstraintsInput,
  ): Promise<WorshipConstraintsResponseDto> {
    return this.worshipSchedulingService.batchCreateUnavailableConstraints(actor, id, input);
  }

  @Post('schedules/:id/constraints')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cadastra restrição/preferência própria ou em nome de membro (líder)' })
  @ApiResponse({ status: 201, description: 'Restrição cadastrada com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para este membro' })
  @ApiResponse({ status: 404, description: 'Escala, membro ou culto não encontrado' })
  @ApiResponse({ status: 409, description: 'Restrição duplicada nesta escala' })
  @ApiResponse({ status: 422, description: 'Dados de restrição inválidos' })
  async createConstraint(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(CreateWorshipConstraintSchema))
    input: CreateWorshipConstraintInput,
  ): Promise<WorshipConstraintDto> {
    return this.worshipSchedulingService.createConstraint(actor, id, input);
  }

  @Patch('schedules/:id/constraints/:constraintId')
  @ApiOperation({ summary: 'Atualiza restrição/preferência da escala mensal' })
  @ApiResponse({ status: 200, description: 'Restrição atualizada com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para editar esta restrição' })
  @ApiResponse({ status: 404, description: 'Escala ou restrição não encontrada' })
  @ApiResponse({ status: 409, description: 'Conflito com restrição existente' })
  async updateConstraint(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('constraintId', new ZodValidationPipe(UuidParamSchema)) constraintId: string,
    @Body(new ZodValidationPipe(UpdateWorshipConstraintSchema))
    input: UpdateWorshipConstraintInput,
  ): Promise<WorshipConstraintDto> {
    return this.worshipSchedulingService.updateConstraint(actor, id, constraintId, input);
  }

  @Delete('schedules/:id/constraints/:constraintId')
  @ApiOperation({ summary: 'Remove restrição/preferência da escala mensal' })
  @ApiResponse({ status: 200, description: 'Restrição removida com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para excluir esta restrição' })
  @ApiResponse({ status: 404, description: 'Escala ou restrição não encontrada' })
  async deleteConstraint(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('constraintId', new ZodValidationPipe(UuidParamSchema)) constraintId: string,
  ): Promise<DeleteWorshipConstraintResponseDto> {
    return this.worshipSchedulingService.deleteConstraint(actor, id, constraintId);
  }

  @Post('schedules/:id/generate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Executa o solver determinístico retornando até 3 opções (A/B/C)' })
  @ApiResponse({ status: 200, description: 'Opções geradas com explicação de conflitos' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala mensal não encontrada' })
  async generateOptions(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<GenerateWorshipScheduleResponseDto> {
    return this.worshipSchedulingService.generateOptions(actor, id);
  }

  @Put('schedules/:id/assignments')
  @ApiOperation({
    summary: 'Substitui atomicamente as atribuições da escala mensal e retorna diagnósticos',
  })
  @ApiResponse({ status: 200, description: 'Atribuições salvas com diagnósticos atualizados' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala, culto, função ou membro não encontrado' })
  async replaceAssignments(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(ReplaceScheduleAssignmentsSchema))
    input: ReplaceScheduleAssignmentsInput,
  ): Promise<WorshipScheduleDetailDto> {
    return this.worshipSchedulingService.replaceAssignments(actor, id, input);
  }

  @Post('schedules/:id/services/:serviceId/assignments')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Adiciona manualmente uma atribuição em um culto (edição livre)' })
  @ApiResponse({ status: 201, description: 'Atribuição adicionada com alertas não-bloqueantes' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala, culto, função ou membro não encontrado' })
  @ApiResponse({ status: 409, description: 'Membro já escalado nesta função neste culto' })
  async addServiceAssignment(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('serviceId', new ZodValidationPipe(UuidParamSchema)) serviceId: string,
    @Body(new ZodValidationPipe(CreateServiceAssignmentSchema))
    input: CreateServiceAssignmentInput,
  ): Promise<WorshipServiceMutationResponseDto> {
    return this.worshipSchedulingService.addServiceAssignment(actor, id, serviceId, input);
  }

  @Patch('schedules/:id/services/:serviceId/assignments/:assignmentId')
  @ApiOperation({ summary: 'Troca o membro de uma atribuição existente em um culto (edição livre)' })
  @ApiResponse({ status: 200, description: 'Atribuição atualizada com alertas não-bloqueantes' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala, culto, atribuição ou membro não encontrado' })
  @ApiResponse({ status: 409, description: 'Membro já escalado nesta função neste culto' })
  async updateServiceAssignment(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('serviceId', new ZodValidationPipe(UuidParamSchema)) serviceId: string,
    @Param('assignmentId', new ZodValidationPipe(UuidParamSchema)) assignmentId: string,
    @Body(new ZodValidationPipe(UpdateServiceAssignmentSchema))
    input: UpdateServiceAssignmentInput,
  ): Promise<WorshipServiceMutationResponseDto> {
    return this.worshipSchedulingService.updateServiceAssignment(
      actor,
      id,
      serviceId,
      assignmentId,
      input,
    );
  }

  @Delete('schedules/:id/services/:serviceId/assignments/:assignmentId')
  @ApiOperation({ summary: 'Remove manualmente uma atribuição de um culto' })
  @ApiResponse({ status: 200, description: 'Atribuição removida com diagnósticos atualizados' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar escalas' })
  @ApiResponse({ status: 404, description: 'Escala, culto ou atribuição não encontrada' })
  async removeServiceAssignment(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('serviceId', new ZodValidationPipe(UuidParamSchema)) serviceId: string,
    @Param('assignmentId', new ZodValidationPipe(UuidParamSchema)) assignmentId: string,
  ): Promise<WorshipServiceMutationResponseDto> {
    return this.worshipSchedulingService.removeServiceAssignment(
      actor,
      id,
      serviceId,
      assignmentId,
    );
  }
}
