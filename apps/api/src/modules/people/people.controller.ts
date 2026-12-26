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
  AddFamilyMemberSchema,
  ChurchRole,
  CreateFamilySchema,
  CreateMyDependentSchema,
  CreateMyPersonProfileSchema,
  CreatePersonGuardianSchema,
  CreatePersonRelationshipSchema,
  CreatePersonSchema,
  LinkableUsersQuerySchema,
  ListFamiliesQuerySchema,
  ListPeopleQuerySchema,
  RelationshipCandidatesQuerySchema,
  UpdateFamilyMemberSchema,
  UpdateFamilySchema,
  UpdateMyDependentSchema,
  UpdateMyPersonProfileSchema,
  UpdatePersonGuardianSchema,
  UpdatePersonSchema,
  UuidParamSchema,
  type AddFamilyMemberInput,
  type CreateFamilyInput,
  type CreateMyDependentInput,
  type CreateMyPersonProfileInput,
  type CreatePersonGuardianInput,
  type CreatePersonInput,
  type CreatePersonRelationshipInput,
  type FamilyDto,
  type LinkableUsersQuery,
  type LinkableUsersResponseDto,
  type ListFamiliesQuery,
  type ListPeopleQuery,
  type MyDependentDto,
  type MyDependentsResponseDto,
  type MyPersonProfileDto,
  type MyPersonResponseDto,
  type PaginatedResponse,
  type PersonDto,
  type PersonFamilyDetailResponseDto,
  type PersonGuardianDto,
  type PersonGuardiansResponseDto,
  type PersonRelationshipDto,
  type PersonRelationshipsResponseDto,
  type RelationshipCandidatesQuery,
  type RelationshipCandidatesResponseDto,
  type UpdateFamilyInput,
  type UpdateFamilyMemberInput,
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

  @Get('me/relationships')
  @ApiOperation({ summary: 'Lista os parentescos do próprio usuário (com inverso automático)' })
  @ApiResponse({ status: 200, description: 'Parentescos listados com sucesso' })
  @ApiResponse({ status: 403, description: 'Cadastro de pessoa inativo' })
  async listMyRelationships(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<PersonRelationshipsResponseDto> {
    return this.peopleService.listMyRelationships(actor);
  }

  @Get('me/relationship-candidates')
  @ApiOperation({
    summary: 'Busca mínima de pessoas ativas da igreja para vincular parentesco (mín. 3 letras)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista mínima (apenas id, fullName e displayName)',
  })
  @ApiResponse({ status: 403, description: 'Cadastro de pessoa inativo' })
  @ApiResponse({ status: 422, description: 'Termo de busca com menos de 3 caracteres' })
  async searchMyRelationshipCandidates(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(RelationshipCandidatesQuerySchema))
    query: RelationshipCandidatesQuery,
  ): Promise<RelationshipCandidatesResponseDto> {
    return this.peopleService.searchMyRelationshipCandidates(actor, query);
  }

  @Post('me/relationships')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria vínculo de parentesco imediato para o próprio usuário' })
  @ApiResponse({ status: 201, description: 'Parentesco adicionado com sucesso' })
  @ApiResponse({ status: 404, description: 'Pessoa não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Vínculo já existente entre estas pessoas' })
  @ApiResponse({ status: 422, description: 'Auto-vínculo ou dados inválidos' })
  async createMyRelationship(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreatePersonRelationshipSchema))
    input: CreatePersonRelationshipInput,
  ): Promise<PersonRelationshipDto> {
    return this.peopleService.createMyRelationship(actor, input);
  }

  @Delete('me/relationships/:relationshipId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove vínculo de parentesco em que o ator é uma das pontas' })
  @ApiResponse({ status: 204, description: 'Parentesco removido com sucesso' })
  @ApiResponse({ status: 404, description: 'Vínculo não encontrado' })
  async deleteMyRelationship(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('relationshipId', new ZodValidationPipe(UuidParamSchema)) relationshipId: string,
  ): Promise<void> {
    return this.peopleService.deleteMyRelationship(actor, relationshipId);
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

  @Get('families')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({ summary: 'Lista paginada de núcleos familiares da igreja (ADMIN ou LEADER)' })
  @ApiResponse({ status: 200, description: 'Famílias listadas com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente (apenas ADMIN ou LEADER)' })
  async listFamilies(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(ListFamiliesQuerySchema)) query: ListFamiliesQuery,
  ): Promise<PaginatedResponse<FamilyDto>> {
    return this.peopleService.listFamilies(churchId, query);
  }

  @Post('families')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria um novo núcleo familiar na igreja (ADMIN ou LEADER)' })
  @ApiResponse({ status: 201, description: 'Família criada com sucesso' })
  @ApiResponse({ status: 404, description: 'Pessoa não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Pessoa já em outra família ou limite de cônjuges' })
  @ApiResponse({ status: 422, description: 'Dados de entrada inválidos' })
  async createFamily(
    @ChurchId() churchId: string,
    @Body(new ZodValidationPipe(CreateFamilySchema)) input: CreateFamilyInput,
  ): Promise<FamilyDto> {
    return this.peopleService.createFamily(churchId, input);
  }

  @Get('families/:familyId')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({ summary: 'Retorna detalhes de um núcleo familiar (ADMIN ou LEADER)' })
  @ApiResponse({ status: 200, description: 'Família encontrada' })
  @ApiResponse({ status: 404, description: 'Família não encontrada nesta igreja' })
  async getFamilyById(
    @ChurchId() churchId: string,
    @Param('familyId', new ZodValidationPipe(UuidParamSchema)) familyId: string,
  ): Promise<FamilyDto> {
    return this.peopleService.getFamilyById(churchId, familyId);
  }

  @Patch('families/:familyId')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({ summary: 'Atualiza nome ou observações de uma família (ADMIN ou LEADER)' })
  @ApiResponse({ status: 200, description: 'Família atualizada com sucesso' })
  @ApiResponse({ status: 404, description: 'Família não encontrada nesta igreja' })
  async updateFamily(
    @ChurchId() churchId: string,
    @Param('familyId', new ZodValidationPipe(UuidParamSchema)) familyId: string,
    @Body(new ZodValidationPipe(UpdateFamilySchema)) input: UpdateFamilyInput,
  ): Promise<FamilyDto> {
    return this.peopleService.updateFamily(churchId, familyId, input);
  }

  @Delete('families/:familyId')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove um agrupamento familiar sem apagar pessoas (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 204, description: 'Família removida com sucesso' })
  @ApiResponse({ status: 404, description: 'Família não encontrada nesta igreja' })
  async deleteFamily(
    @ChurchId() churchId: string,
    @Param('familyId', new ZodValidationPipe(UuidParamSchema)) familyId: string,
  ): Promise<void> {
    return this.peopleService.deleteFamily(churchId, familyId);
  }

  @Post('families/:familyId/members')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Adiciona integrante a uma família (ADMIN ou LEADER)' })
  @ApiResponse({ status: 201, description: 'Integrante adicionado com sucesso' })
  @ApiResponse({ status: 404, description: 'Família ou pessoa não encontrada' })
  @ApiResponse({ status: 409, description: 'Pessoa já em família ou limite de cônjuges' })
  async addFamilyMember(
    @ChurchId() churchId: string,
    @Param('familyId', new ZodValidationPipe(UuidParamSchema)) familyId: string,
    @Body(new ZodValidationPipe(AddFamilyMemberSchema)) input: AddFamilyMemberInput,
  ): Promise<FamilyDto> {
    return this.peopleService.addFamilyMember(churchId, familyId, input);
  }

  @Patch('families/:familyId/members/:personId')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({ summary: 'Atualiza o papel de um integrante na família (ADMIN ou LEADER)' })
  @ApiResponse({ status: 200, description: 'Papel atualizado com sucesso' })
  @ApiResponse({ status: 404, description: 'Família ou integrante não encontrado' })
  @ApiResponse({ status: 409, description: 'Limite de cônjuges atingido' })
  async updateFamilyMember(
    @ChurchId() churchId: string,
    @Param('familyId', new ZodValidationPipe(UuidParamSchema)) familyId: string,
    @Param('personId', new ZodValidationPipe(UuidParamSchema)) personId: string,
    @Body(new ZodValidationPipe(UpdateFamilyMemberSchema)) input: UpdateFamilyMemberInput,
  ): Promise<FamilyDto> {
    return this.peopleService.updateFamilyMember(churchId, familyId, personId, input);
  }

  @Delete('families/:familyId/members/:personId')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove integrante da família sem apagar pessoa (ADMIN ou LEADER)' })
  @ApiResponse({ status: 204, description: 'Integrante removido com sucesso' })
  @ApiResponse({ status: 404, description: 'Integrante não encontrado nesta família' })
  async removeFamilyMember(
    @ChurchId() churchId: string,
    @Param('familyId', new ZodValidationPipe(UuidParamSchema)) familyId: string,
    @Param('personId', new ZodValidationPipe(UuidParamSchema)) personId: string,
  ): Promise<void> {
    return this.peopleService.removeFamilyMember(churchId, familyId, personId);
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

  @Get(':id/family')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @ApiOperation({
    summary:
      'Retorna núcleo familiar, responsáveis e dependentes de uma pessoa em uma chamada (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 200, description: 'Visão familiar retornada com sucesso' })
  @ApiResponse({ status: 404, description: 'Pessoa não encontrada nesta igreja' })
  async getPersonFamily(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<PersonFamilyDetailResponseDto> {
    return this.peopleService.getPersonFamily(churchId, id);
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

  @Post(':id/relationships')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Cria vínculo de parentesco para uma pessoa da igreja (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 201, description: 'Parentesco criado com sucesso' })
  @ApiResponse({ status: 404, description: 'Pessoa não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Vínculo já existente entre estas pessoas' })
  @ApiResponse({ status: 422, description: 'Auto-vínculo ou dados inválidos' })
  async createPersonRelationship(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(CreatePersonRelationshipSchema))
    input: CreatePersonRelationshipInput,
  ): Promise<PersonRelationshipDto> {
    return this.peopleService.createPersonRelationship(churchId, id, input);
  }

  @Delete(':id/relationships/:relationshipId')
  @Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove vínculo de parentesco de uma pessoa da igreja (ADMIN ou LEADER)',
  })
  @ApiResponse({ status: 204, description: 'Parentesco removido com sucesso' })
  @ApiResponse({ status: 404, description: 'Vínculo não encontrado nesta igreja' })
  async deletePersonRelationship(
    @ChurchId() churchId: string,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('relationshipId', new ZodValidationPipe(UuidParamSchema)) relationshipId: string,
  ): Promise<void> {
    return this.peopleService.deletePersonRelationship(churchId, id, relationshipId);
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
