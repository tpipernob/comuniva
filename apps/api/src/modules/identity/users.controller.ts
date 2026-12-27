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
  ChurchRole,
  ListChurchAccessAuditLogsQuerySchema,
  ListChurchUsersQuerySchema,
  PreRegisterChurchUserSchema,
  UpdateChurchUserRoleSchema,
  UpdateChurchUserStatusSchema,
  UpdateMinistriesAssignmentSchema,
  UuidParamSchema,
  type ChurchUserDto,
  type ListChurchAccessAuditLogsQuery,
  type ListChurchUsersQuery,
  type PaginatedChurchAccessAuditLogsResponse,
  type PaginatedChurchUsersResponse,
  type PreRegisterChurchUserInput,
  type UpdateChurchUserRoleInput,
  type UpdateChurchUserStatusInput,
  type UpdateMinistriesAssignmentInput,
} from '@comuniva/shared';
import { ChurchId } from '../../common/decorators/church-id.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { UsersAccessService } from './users-access.service';

@ApiTags('users')
@ApiBearerAuth()
@Roles(ChurchRole.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly usersAccessService: UsersAccessService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista paginada de contas e resumo de papéis da igreja (apenas ADMIN)',
  })
  @ApiResponse({ status: 200, description: 'Contas listadas com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN)' })
  async listUsers(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(ListChurchUsersQuerySchema)) query: ListChurchUsersQuery,
  ): Promise<PaginatedChurchUsersResponse> {
    return this.usersAccessService.listUsers(churchId, query);
  }

  @Get('audit-logs')
  @ApiOperation({
    summary: 'Lista o histórico de auditoria de acessos da igreja (apenas ADMIN)',
  })
  @ApiResponse({ status: 200, description: 'Logs retornados com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN)' })
  async listAuditLogs(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(ListChurchAccessAuditLogsQuerySchema))
    query: ListChurchAccessAuditLogsQuery,
  ): Promise<PaginatedChurchAccessAuditLogsResponse> {
    return this.usersAccessService.listAuditLogs(churchId, query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Pré-cadastra um acesso antes do primeiro login (apenas ADMIN)',
  })
  @ApiResponse({ status: 201, description: 'Acesso pré-cadastrado com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN)' })
  @ApiResponse({ status: 409, description: 'E-mail já cadastrado ou conta desativada' })
  @ApiResponse({ status: 422, description: 'Dados de entrada inválidos' })
  async preRegisterUser(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(PreRegisterChurchUserSchema)) input: PreRegisterChurchUserInput,
  ): Promise<ChurchUserDto> {
    return this.usersAccessService.preRegisterUser(actor, input);
  }

  @Patch(':userId/role')
  @ApiOperation({
    summary: 'Altera o papel global de outra conta ativa da igreja (apenas ADMIN)',
  })
  @ApiResponse({ status: 200, description: 'Papel atualizado com sucesso' })
  @ApiResponse({ status: 403, description: 'Auto-alteração proibida ou permissão insuficiente' })
  @ApiResponse({ status: 404, description: 'Conta não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Último ADMIN ativo ou conta desativada' })
  async updateUserRole(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('userId', new ZodValidationPipe(UuidParamSchema)) userId: string,
    @Body(new ZodValidationPipe(UpdateChurchUserRoleSchema)) input: UpdateChurchUserRoleInput,
  ): Promise<ChurchUserDto> {
    return this.usersAccessService.updateUserRole(actor, userId, input);
  }

  @Patch(':userId/status')
  @ApiOperation({
    summary: 'Desativa (rebaixando para MEMBER) ou reativa outra conta (apenas ADMIN)',
  })
  @ApiResponse({ status: 200, description: 'Status atualizado com sucesso' })
  @ApiResponse({ status: 403, description: 'Auto-alteração proibida ou permissão insuficiente' })
  @ApiResponse({ status: 404, description: 'Conta não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Último ADMIN ativo' })
  async updateUserStatus(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('userId', new ZodValidationPipe(UuidParamSchema)) userId: string,
    @Body(new ZodValidationPipe(UpdateChurchUserStatusSchema)) input: UpdateChurchUserStatusInput,
  ): Promise<ChurchUserDto> {
    return this.usersAccessService.updateUserStatus(actor, userId, input);
  }

  @Put(':userId/ministries')
  @ApiOperation({
    summary: 'Define participação e papel do usuário nos ministérios de Louvor e Infantil',
  })
  @ApiResponse({ status: 200, description: 'Ministérios atualizados com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN)' })
  @ApiResponse({ status: 404, description: 'Conta não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Conta ou pessoa inativa' })
  async updateUserMinistries(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('userId', new ZodValidationPipe(UuidParamSchema)) userId: string,
    @Body(new ZodValidationPipe(UpdateMinistriesAssignmentSchema))
    input: UpdateMinistriesAssignmentInput,
  ): Promise<ChurchUserDto> {
    return this.usersAccessService.updateUserMinistries(actor, userId, input);
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cancela pré-cadastro que ainda não fez o primeiro login (apenas ADMIN)',
  })
  @ApiResponse({ status: 204, description: 'Pré-cadastro cancelado com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente ou auto-exclusão proibida' })
  @ApiResponse({ status: 404, description: 'Conta não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Conta já fez login ou é o último ADMIN ativo' })
  async cancelPreRegistration(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('userId', new ZodValidationPipe(UuidParamSchema)) userId: string,
  ): Promise<void> {
    return this.usersAccessService.cancelPreRegistration(actor, userId);
  }
}
