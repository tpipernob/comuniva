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
  ChurchRole,
  CreateMyPersonProfileSchema,
  CreatePersonSchema,
  LinkableUsersQuerySchema,
  ListPeopleQuerySchema,
  UpdateMyPersonProfileSchema,
  UpdatePersonSchema,
  UuidParamSchema,
  type CreateMyPersonProfileInput,
  type CreatePersonInput,
  type LinkableUsersQuery,
  type LinkableUsersResponseDto,
  type ListPeopleQuery,
  type MyPersonProfileDto,
  type MyPersonResponseDto,
  type PaginatedResponse,
  type PersonDto,
  type UpdateMyPersonProfileInput,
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
