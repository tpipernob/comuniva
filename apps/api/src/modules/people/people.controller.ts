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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ChurchRole,
  CreateMyDependentSchema,
  CreateMyPersonProfileSchema,
  CreatePersonGuardianSchema,
  CreatePersonSchema,
  LinkableUsersQuerySchema,
  ListPeopleQuerySchema,
  UpdateMyDependentSchema,
  UpdateMyPersonProfileSchema,
  UpdatePersonGuardianSchema,
  UpdatePersonSchema,
  UuidParamSchema,
  type CreateMyDependentInput,
  type CreateMyPersonProfileInput,
  type CreatePersonGuardianInput,
  type CreatePersonInput,
  type LinkableUsersQuery,
  type LinkableUsersResponseDto,
  type ListPeopleQuery,
  type MyDependentDto,
  type MyDependentsResponseDto,
  type MyPersonProfileDto,
  type MyPersonResponseDto,
  type PaginatedResponse,
  type PersonDto,
  type PersonGuardianDto,
  type PersonGuardiansResponseDto,
  type UpdateMyDependentInput,
  type UpdateMyPersonProfileInput,
  type UpdatePersonGuardianInput,
  type UpdatePersonInput,
} from '@comuniva/shared';
import { ChurchId } from '../../common/decorators/church-id.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleService } from './people.service';

@ApiTags('people')
@ApiBearerAuth()
@Controller('people')
export class PeopleController {
  constructor(private readonly peopleService: PeopleService) {}

  @Get('me')
  @ApiOperation({ summary: 'Retorna o perfil de pessoa vinculado à conta autenticada na igreja' })
  @ApiResponse({ status: 200, description: 'Perfil retornado (ou null caso não vinculado)' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  async getMyProfile(@CurrentUser() actor: AuthenticatedContext): Promise<MyPersonResponseDto> {
    return this.peopleService.getMyProfile(actor);
  }

  @Post('me')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Cria o próprio cadastro básico de pessoa vinculado à conta autenticada',
  })
  @ApiResponse({ status: 201, description: 'Cadastro criado ou vinculado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({
    status: 409,
    description: 'Conta já possui pessoa vinculada ou e-mail pertence a cadastro inativo',
  })
  @ApiResponse({ status: 422, description: 'Dados de entrada inválidos' })
  async createMyProfile(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateMyPersonProfileSchema)) input: CreateMyPersonProfileInput,
  ): Promise<MyPersonProfileDto> {
    return this.peopleService.createMyProfile(actor, input);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Atualiza dados básicos do próprio perfil de pessoa vinculado' })
  @ApiResponse({ status: 200, description: 'Perfil atualizado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Cadastro de pessoa inativo' })
  @ApiResponse({ status: 404, description: 'Cadastro de pessoa ainda não vinculado' })
  @ApiResponse({ status: 422, description: 'Dados de entrada inválidos' })
  async updateMyProfile(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(UpdateMyPersonProfileSchema)) input: UpdateMyPersonProfileInput,
  ): Promise<MyPersonProfileDto> {
    return this.peopleService.updateMyProfile(actor, input);
  }

  @Get('me/dependents')
  @ApiOperation({ summary: 'Lista os filhos e dependentes vinculados à conta autenticada' })
  @ApiResponse({ status: 200, description: 'Dependentes listados com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Cadastro de pessoa inativo' })
  async listMyDependents(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<MyDependentsResponseDto> {
    return this.peopleService.listMyDependents(actor);
  }

  @Post('me/dependents')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Cadastra um filho/dependente vinculado ao perfil autenticado com alerta anti-duplicidade',
  })
  @ApiResponse({ status: 201, description: 'Dependente cadastrado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Cadastro de pessoa inativo' })
  @ApiResponse({ status: 404, description: 'Cadastro próprio ainda não concluído em /profile' })
  @ApiResponse({ status: 409, description: 'Dependente já vinculado ou possível duplicidade' })
  @ApiResponse({ status: 422, description: 'Dados de entrada inválidos' })
  async createMyDependent(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateMyDependentSchema)) input: CreateMyDependentInput,
  ): Promise<MyDependentDto> {
    return this.peopleService.createMyDependent(actor, input);
  }

  @Patch('me/dependents/:dependentId')
  @ApiOperation({ summary: 'Atualiza dados básicos de um dependente vinculado ao ator' })
  @ApiResponse({ status: 200, description: 'Dependente atualizado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Ator ou dependente inativo' })
  @ApiResponse({ status: 404, description: 'Dependente não vinculado ao ator' })
  @ApiResponse({ status: 422, description: 'Dados de entrada ou UUID inválidos' })
  async updateMyDependent(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('dependentId', new ZodValidationPipe(UuidParamSchema)) dependentId: string,
    @Body(new ZodValidationPipe(UpdateMyDependentSchema)) input: UpdateMyDependentInput,
  ): Promise<MyDependentDto> {
    return this.peopleService.updateMyDependent(actor, dependentId, input);
  }

  @Get('linkable-users')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({
    summary: 'Lista contas ativas da igreja disponíveis para vínculo manual (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 200, description: 'Contas listadas com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 422, description: 'Parâmetros de consulta inválidos' })
  async listLinkableUsers(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(LinkableUsersQuerySchema)) query: LinkableUsersQuery,
  ): Promise<LinkableUsersResponseDto> {
    return this.peopleService.listLinkableUsers(churchId, query);
  }

  @Get()
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({ summary: 'Lista paginada de pessoas da igreja atual (ADMIN ou LEADER)' })
  @ApiResponse({ status: 200, description: 'Lista paginada retornada com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 422, description: 'Parâmetros de consulta inválidos' })
  async list(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(ListPeopleQuerySchema)) query: ListPeopleQuery,
  ): Promise<PaginatedResponse<PersonDto>> {
    return this.peopleService.list(churchId, query);
  }

  @Post()
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cadastra nova pessoa na igreja atual (ADMIN ou LEADER)' })
  @ApiResponse({ status: 201, description: 'Pessoa cadastrada com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 404, description: 'Conta de usuário informada não pertence à igreja' })
  @ApiResponse({ status: 409, description: 'E-mail duplicado ou conta já vinculada' })
  @ApiResponse({ status: 422, description: 'Dados de entrada inválidos' })
  async create(
    @ChurchId() churchId: string,
    @Body(new ZodValidationPipe(CreatePersonSchema)) input: CreatePersonInput,
  ): Promise<PersonDto> {
    return this.peopleService.create(churchId, input);
  }

  @Get(':id/guardians')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({
    summary: 'Lista responsáveis e dependentes vinculados a uma pessoa (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 200, description: 'Vínculos familiares retornados com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 404, description: 'Pessoa não encontrada nesta igreja' })
  @ApiResponse({ status: 422, description: 'Identificador UUID inválido' })
  async listPersonGuardians(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<PersonGuardiansResponseDto> {
    return this.peopleService.listPersonGuardians(churchId, id);
  }

  @Post(':id/guardians')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Vincula um responsável existente a uma pessoa dependente (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 201, description: 'Vínculo familiar criado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 404, description: 'Pessoa dependente ou responsável não encontrada' })
  @ApiResponse({ status: 409, description: 'Vínculo já existente' })
  @ApiResponse({ status: 422, description: 'Auto-vínculo ou dados inválidos' })
  async linkGuardian(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(CreatePersonGuardianSchema)) input: CreatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    return this.peopleService.linkGuardian(churchId, id, input);
  }

  @Patch(':id/guardians/:linkId')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({
    summary: 'Atualiza atributos de um vínculo familiar (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 200, description: 'Vínculo atualizado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 404, description: 'Vínculo não encontrado nesta igreja' })
  @ApiResponse({ status: 422, description: 'Dados de entrada ou UUID inválidos' })
  async updateGuardianLink(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('linkId', new ZodValidationPipe(UuidParamSchema)) linkId: string,
    @Body(new ZodValidationPipe(UpdatePersonGuardianSchema)) input: UpdatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    return this.peopleService.updateGuardianLink(churchId, id, linkId, input);
  }

  @Delete(':id/guardians/:linkId')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove um vínculo familiar sem apagar as pessoas (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 204, description: 'Vínculo removido com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 404, description: 'Vínculo não encontrado nesta igreja' })
  @ApiResponse({ status: 422, description: 'Identificador UUID inválido' })
  async unlinkGuardian(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('linkId', new ZodValidationPipe(UuidParamSchema)) linkId: string,
  ): Promise<void> {
    return this.peopleService.unlinkGuardian(churchId, id, linkId);
  }

  @Get(':id')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({ summary: 'Retorna detalhes de uma pessoa da igreja atual (ADMIN ou LEADER)' })
  @ApiResponse({ status: 200, description: 'Pessoa encontrada' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 404, description: 'Pessoa não encontrada nesta igreja' })
  @ApiResponse({ status: 422, description: 'Identificador UUID inválido' })
  async getById(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<PersonDto> {
    return this.peopleService.getById(churchId, id);
  }

  @Patch(':id')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({ summary: 'Atualiza cadastro de uma pessoa da igreja atual (ADMIN ou LEADER)' })
  @ApiResponse({ status: 200, description: 'Pessoa atualizada com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  @ApiResponse({ status: 404, description: 'Pessoa ou conta de usuário não encontrada na igreja' })
  @ApiResponse({ status: 409, description: 'E-mail duplicado ou conta já vinculada' })
  @ApiResponse({ status: 422, description: 'Dados de entrada ou UUID inválidos' })
  async update(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdatePersonSchema)) input: UpdatePersonInput,
  ): Promise<PersonDto> {
    return this.peopleService.update(churchId, id, input);
  }
}
