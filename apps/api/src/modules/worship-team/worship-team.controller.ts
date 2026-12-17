import {
  Body,
  Controller,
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
  CreateWorshipFunctionSchema,
  CreateWorshipTeamMemberSchema,
  EligibleWorshipPeopleQuerySchema,
  ListWorshipFunctionsQuerySchema,
  ListWorshipTeamMembersQuerySchema,
  UpdateMyWorshipSkillsSchema,
  UpdateWorshipFunctionSchema,
  UpdateWorshipTeamMemberSchema,
  UuidParamSchema,
  type CreateWorshipFunctionInput,
  type CreateWorshipTeamMemberInput,
  type EligibleWorshipPeopleQuery,
  type EligibleWorshipPeopleResponseDto,
  type ListWorshipFunctionsQuery,
  type ListWorshipTeamMembersQuery,
  type MyWorshipTeamResponseDto,
  type SeedDefaultWorshipFunctionsResponseDto,
  type UpdateMyWorshipSkillsInput,
  type UpdateWorshipFunctionInput,
  type UpdateWorshipTeamMemberInput,
  type WorshipFunctionDto,
  type WorshipFunctionsResponseDto,
  type WorshipTeamMemberDto,
  type WorshipTeamMemberPublicDto,
  type WorshipTeamMembersPublicResponseDto,
  type WorshipTeamMembersResponseDto,
} from '@comuniva/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipTeamService } from './worship-team.service';

@ApiTags('worship-team')
@ApiBearerAuth()
@Controller('worship-team')
export class WorshipTeamController {
  constructor(private readonly worshipTeamService: WorshipTeamService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Retorna o vínculo do usuário autenticado na equipe de louvor e se pode gerenciar',
  })
  @ApiResponse({ status: 200, description: 'Vínculo retornado (ou membership: null)' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  async getMyTeamStatus(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<MyWorshipTeamResponseDto> {
    return this.worshipTeamService.getMyTeamStatus(actor);
  }

  @Patch('me')
  @ApiOperation({
    summary: 'Atualiza as próprias habilidades e combinações simultâneas do membro ativo',
  })
  @ApiResponse({ status: 200, description: 'Habilidades atualizadas com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Usuário não é membro ativo da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Função informada não encontrada na igreja' })
  @ApiResponse({ status: 422, description: 'Habilidades ou combinações inválidas' })
  async updateMySkills(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(UpdateMyWorshipSkillsSchema)) input: UpdateMyWorshipSkillsInput,
  ): Promise<WorshipTeamMemberPublicDto> {
    return this.worshipTeamService.updateMySkills(actor, input);
  }

  @Get('functions')
  @ApiOperation({ summary: 'Lista funções e instrumentos do ministério de louvor da igreja' })
  @ApiResponse({ status: 200, description: 'Funções listadas com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 422, description: 'Parâmetros de consulta inválidos' })
  async listFunctions(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(ListWorshipFunctionsQuerySchema))
    query: ListWorshipFunctionsQuery,
  ): Promise<WorshipFunctionsResponseDto> {
    return this.worshipTeamService.listFunctions(actor, query);
  }

  @Post('functions/seed-defaults')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Carrega de forma idempotente as 8 funções padrão recomendadas na igreja',
  })
  @ApiResponse({ status: 200, description: 'Funções padrão processadas com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar o louvor' })
  async seedDefaultFunctions(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<SeedDefaultWorshipFunctionsResponseDto> {
    return this.worshipTeamService.seedDefaultFunctions(actor);
  }

  @Post('functions')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria uma nova função ou instrumento no ministério de louvor' })
  @ApiResponse({ status: 201, description: 'Função criada com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar o louvor' })
  @ApiResponse({ status: 409, description: 'Função com mesmo nome já cadastrada nesta igreja' })
  @ApiResponse({ status: 422, description: 'Dados de entrada inválidos' })
  async createFunction(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateWorshipFunctionSchema)) input: CreateWorshipFunctionInput,
  ): Promise<WorshipFunctionDto> {
    return this.worshipTeamService.createFunction(actor, input);
  }

  @Patch('functions/:id')
  @ApiOperation({ summary: 'Atualiza função ou instrumento do ministério de louvor' })
  @ApiResponse({ status: 200, description: 'Função atualizada com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar o louvor' })
  @ApiResponse({ status: 404, description: 'Função não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Função com mesmo nome já cadastrada nesta igreja' })
  @ApiResponse({ status: 422, description: 'Dados de entrada ou UUID inválidos' })
  async updateFunction(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateWorshipFunctionSchema)) input: UpdateWorshipFunctionInput,
  ): Promise<WorshipFunctionDto> {
    return this.worshipTeamService.updateFunction(actor, id, input);
  }

  @Get('eligible-people')
  @ApiOperation({
    summary: 'Lista pessoas ativas da igreja ainda não adicionadas à equipe de louvor',
  })
  @ApiResponse({ status: 200, description: 'Pessoas elegíveis listadas com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar o louvor' })
  @ApiResponse({ status: 422, description: 'Parâmetros de consulta inválidos' })
  async listEligiblePeople(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(EligibleWorshipPeopleQuerySchema))
    query: EligibleWorshipPeopleQuery,
  ): Promise<EligibleWorshipPeopleResponseDto> {
    return this.worshipTeamService.listEligiblePeople(actor, query);
  }

  @Get('members')
  @ApiOperation({ summary: 'Lista membros da equipe de louvor com habilidades e combinações' })
  @ApiResponse({ status: 200, description: 'Membros listados com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 422, description: 'Parâmetros de consulta inválidos' })
  async listMembers(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(ListWorshipTeamMembersQuerySchema))
    query: ListWorshipTeamMembersQuery,
  ): Promise<WorshipTeamMembersResponseDto | WorshipTeamMembersPublicResponseDto> {
    return this.worshipTeamService.listMembers(actor, query);
  }

  @Post('members')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Adiciona uma pessoa ativa da igreja à equipe de louvor' })
  @ApiResponse({ status: 201, description: 'Membro adicionado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar o louvor' })
  @ApiResponse({ status: 404, description: 'Pessoa ou função não encontrada na igreja' })
  @ApiResponse({ status: 409, description: 'Pessoa já pertence à equipe de louvor' })
  @ApiResponse({ status: 422, description: 'Dados, habilidades ou combinações inválidos' })
  async createMember(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateWorshipTeamMemberSchema))
    input: CreateWorshipTeamMemberInput,
  ): Promise<WorshipTeamMemberDto> {
    return this.worshipTeamService.createMember(actor, input);
  }

  @Get('members/:id')
  @ApiOperation({ summary: 'Retorna detalhes completos de um membro da equipe de louvor' })
  @ApiResponse({ status: 200, description: 'Membro encontrado' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar o louvor' })
  @ApiResponse({ status: 404, description: 'Membro não encontrado nesta igreja' })
  @ApiResponse({ status: 422, description: 'Identificador UUID inválido' })
  async getMemberById(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<WorshipTeamMemberDto> {
    return this.worshipTeamService.getMemberById(actor, id);
  }

  @Patch('members/:id')
  @ApiOperation({
    summary: 'Atualiza papel, status, notas, habilidades e combinações de um membro do louvor',
  })
  @ApiResponse({ status: 200, description: 'Membro atualizado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para gerenciar o louvor' })
  @ApiResponse({ status: 404, description: 'Membro ou função não encontrado na igreja' })
  @ApiResponse({ status: 422, description: 'Dados, habilidades, combinações ou UUID inválidos' })
  async updateMember(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateWorshipTeamMemberSchema))
    input: UpdateWorshipTeamMemberInput,
  ): Promise<WorshipTeamMemberDto> {
    return this.worshipTeamService.updateMember(actor, id, input);
  }
}
