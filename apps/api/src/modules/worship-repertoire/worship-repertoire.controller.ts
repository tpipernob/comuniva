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
  AddRepertoireItemSchema,
  AddRepertoireItemsBatchSchema,
  CreateWorshipSongSchema,
  CreateWorshipSongTagSchema,
  ListRepertoireServicesQuerySchema,
  ListWorshipSongsQuerySchema,
  ReorderRepertoireItemsSchema,
  RepertoireServiceIdParamSchema,
  RepertoireServiceItemParamSchema,
  UpdateRepertoireItemSchema,
  UpdateWorshipSongSchema,
  UpdateWorshipSongTagSchema,
  UuidParamSchema,
  type AddRepertoireItemInput,
  type AddRepertoireItemsBatchInput,
  type CreateWorshipSongInput,
  type CreateWorshipSongTagInput,
  type DeleteWorshipTagResponseDto,
  type ListRepertoireServicesQuery,
  type ListWorshipSongsQuery,
  type ReorderRepertoireItemsInput,
  type SeedDefaultWorshipTagsResponseDto,
  type UpdateRepertoireItemInput,
  type UpdateWorshipSongInput,
  type UpdateWorshipSongTagInput,
  type WorshipServiceRepertoireDetailDto,
  type WorshipServiceRepertoireListResponseDto,
  type WorshipSongDto,
  type WorshipSongTagDto,
  type WorshipSongTagsResponseDto,
  type WorshipSongsResponseDto,
} from '@comuniva/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipRepertoireService } from './worship-repertoire.service';

@ApiTags('worship-repertoire')
@ApiBearerAuth()
@Controller('worship-repertoire')
export class WorshipRepertoireController {
  constructor(private readonly worshipRepertoireService: WorshipRepertoireService) {}

  @Get('tags')
  @ApiOperation({ summary: 'Lista as tags temáticas de músicas da igreja' })
  @ApiResponse({ status: 200, description: 'Tags retornadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  async listTags(@CurrentUser() actor: AuthenticatedContext): Promise<WorshipSongTagsResponseDto> {
    return this.worshipRepertoireService.listTags(actor);
  }

  @Post('tags/seed-defaults')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Carrega de forma idempotente as 6 tags temáticas padrão' })
  @ApiResponse({ status: 200, description: 'Tags padrão carregadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Apenas líderes podem carregar presets de tags' })
  async seedDefaultTags(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<SeedDefaultWorshipTagsResponseDto> {
    return this.worshipRepertoireService.seedDefaultTags(actor);
  }

  @Post('tags')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria uma nova tag temática de música' })
  @ApiResponse({ status: 201, description: 'Tag criada com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para criar tags' })
  @ApiResponse({ status: 409, description: 'Já existe uma tag com este nome' })
  async createTag(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateWorshipSongTagSchema)) input: CreateWorshipSongTagInput,
  ): Promise<WorshipSongTagDto> {
    return this.worshipRepertoireService.createTag(actor, input);
  }

  @Patch('tags/:id')
  @ApiOperation({ summary: 'Renomeia uma tag temática existente' })
  @ApiResponse({ status: 200, description: 'Tag atualizada com sucesso' })
  @ApiResponse({ status: 403, description: 'Apenas líderes podem renomear tags' })
  @ApiResponse({ status: 404, description: 'Tag não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Já existe outra tag com este nome' })
  async updateTag(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) tagId: string,
    @Body(new ZodValidationPipe(UpdateWorshipSongTagSchema)) input: UpdateWorshipSongTagInput,
  ): Promise<WorshipSongTagDto> {
    return this.worshipRepertoireService.updateTag(actor, tagId, input);
  }

  @Delete('tags/:id')
  @ApiOperation({ summary: 'Remove uma tag temática da igreja' })
  @ApiResponse({ status: 200, description: 'Tag removida com sucesso' })
  @ApiResponse({ status: 403, description: 'Apenas líderes podem remover tags' })
  @ApiResponse({ status: 404, description: 'Tag não encontrada nesta igreja' })
  async deleteTag(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) tagId: string,
  ): Promise<DeleteWorshipTagResponseDto> {
    return this.worshipRepertoireService.deleteTag(actor, tagId);
  }

  @Get('songs')
  @ApiOperation({
    summary: 'Lista canções do catálogo com busca por título, artista ou primeira frase',
  })
  @ApiResponse({ status: 200, description: 'Canções listadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  async listSongs(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(ListWorshipSongsQuerySchema)) query: ListWorshipSongsQuery,
  ): Promise<WorshipSongsResponseDto> {
    return this.worshipRepertoireService.listSongs(actor, query);
  }

  @Post('songs')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cadastra uma nova canção no catálogo da igreja' })
  @ApiResponse({ status: 201, description: 'Canção cadastrada com sucesso' })
  @ApiResponse({
    status: 403,
    description: 'Apenas líderes ou ministros ativos podem cadastrar canções',
  })
  @ApiResponse({ status: 404, description: 'Uma ou mais tags não pertencem à igreja' })
  async createSong(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateWorshipSongSchema)) input: CreateWorshipSongInput,
  ): Promise<WorshipSongDto> {
    return this.worshipRepertoireService.createSong(actor, input);
  }

  @Get('songs/:id')
  @ApiOperation({ summary: 'Retorna detalhes completos de uma canção do catálogo' })
  @ApiResponse({ status: 200, description: 'Canção retornada com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Canção não encontrada nesta igreja' })
  async getSongById(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) songId: string,
  ): Promise<WorshipSongDto> {
    return this.worshipRepertoireService.getSongById(actor, songId);
  }

  @Patch('songs/:id')
  @ApiOperation({ summary: 'Atualiza dados, tags ou status ativo (apenas líder) de uma canção' })
  @ApiResponse({ status: 200, description: 'Canção atualizada com sucesso' })
  @ApiResponse({ status: 403, description: 'Permissão insuficiente para editar/arquivar canção' })
  @ApiResponse({ status: 404, description: 'Canção ou tag não encontrada nesta igreja' })
  async updateSong(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) songId: string,
    @Body(new ZodValidationPipe(UpdateWorshipSongSchema)) input: UpdateWorshipSongInput,
  ): Promise<WorshipSongDto> {
    return this.worshipRepertoireService.updateSong(actor, songId, input);
  }

  @Get('services')
  @ApiOperation({
    summary: 'Lista os cultos disponíveis para visualização ou montagem de repertório',
  })
  @ApiResponse({ status: 200, description: 'Cultos retornados com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  async listServices(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(ListRepertoireServicesQuerySchema))
    query: ListRepertoireServicesQuery,
  ): Promise<WorshipServiceRepertoireListResponseDto> {
    return this.worshipRepertoireService.listServices(actor, query);
  }

  @Get('services/:serviceId')
  @ApiOperation({
    summary: 'Retorna o repertório de um culto e alertas de repetição na janela de 30 dias',
  })
  @ApiResponse({ status: 200, description: 'Repertório retornado com sucesso' })
  @ApiResponse({ status: 403, description: 'Repertório oculto enquanto a escala está em coleta' })
  @ApiResponse({ status: 404, description: 'Culto não encontrado nesta igreja' })
  async getServiceRepertoireDetail(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(RepertoireServiceIdParamSchema))
    params: { serviceId: string },
  ): Promise<WorshipServiceRepertoireDetailDto> {
    return this.worshipRepertoireService.getServiceRepertoireDetail(actor, params.serviceId);
  }

  @Post('services/:serviceId/items')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Adiciona uma canção ao repertório do culto e memoriza o tom do ministro',
  })
  @ApiResponse({ status: 201, description: 'Canção adicionada ao repertório com sucesso' })
  @ApiResponse({
    status: 403,
    description: 'Apenas líderes ou o ministro escalado do culto podem editar',
  })
  @ApiResponse({ status: 404, description: 'Culto ou canção não encontrada' })
  @ApiResponse({ status: 409, description: 'Canção já adicionada a este culto' })
  @ApiResponse({ status: 422, description: 'Canção arquivada ou ministro inativo' })
  async addRepertoireItem(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(RepertoireServiceIdParamSchema))
    params: { serviceId: string },
    @Body(new ZodValidationPipe(AddRepertoireItemSchema)) input: AddRepertoireItemInput,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    return this.worshipRepertoireService.addRepertoireItem(actor, params.serviceId, input);
  }

  @Post('services/:serviceId/items/batch')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Adiciona múltiplas canções ao repertório do culto e memoriza o tom do ministro',
  })
  @ApiResponse({ status: 201, description: 'Canções adicionadas ao repertório com sucesso' })
  @ApiResponse({
    status: 403,
    description: 'Apenas líderes ou o ministro escalado do culto podem editar',
  })
  @ApiResponse({ status: 404, description: 'Culto ou uma ou mais canções não encontradas' })
  @ApiResponse({ status: 409, description: 'Uma ou mais canções já adicionadas a este culto' })
  @ApiResponse({ status: 422, description: 'Canção arquivada ou ministro inativo' })
  async addRepertoireItemsBatch(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(RepertoireServiceIdParamSchema))
    params: { serviceId: string },
    @Body(new ZodValidationPipe(AddRepertoireItemsBatchSchema)) input: AddRepertoireItemsBatchInput,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    return this.worshipRepertoireService.addRepertoireItemsBatch(actor, params.serviceId, input);
  }

  @Put('services/:serviceId/items/reorder')
  @ApiOperation({ summary: 'Reordena atomicamente os itens do repertório do culto' })
  @ApiResponse({ status: 200, description: 'Repertório reordenado com sucesso' })
  @ApiResponse({
    status: 403,
    description: 'Apenas líderes ou o ministro escalado do culto podem reordenar',
  })
  @ApiResponse({ status: 404, description: 'Culto não encontrado' })
  @ApiResponse({ status: 422, description: 'Lista de itens incompatível com o culto' })
  async reorderRepertoireItems(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(RepertoireServiceIdParamSchema))
    params: { serviceId: string },
    @Body(new ZodValidationPipe(ReorderRepertoireItemsSchema))
    input: ReorderRepertoireItemsInput,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    return this.worshipRepertoireService.reorderRepertoireItems(actor, params.serviceId, input);
  }

  @Patch('services/:serviceId/items/:itemId')
  @ApiOperation({ summary: 'Atualiza tom, ministro ou observação de uma canção no culto' })
  @ApiResponse({ status: 200, description: 'Item atualizado com sucesso' })
  @ApiResponse({
    status: 403,
    description: 'Apenas líderes ou o ministro escalado do culto podem editar',
  })
  @ApiResponse({ status: 404, description: 'Culto ou item não encontrado' })
  async updateRepertoireItem(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(RepertoireServiceItemParamSchema))
    params: { serviceId: string; itemId: string },
    @Body(new ZodValidationPipe(UpdateRepertoireItemSchema)) input: UpdateRepertoireItemInput,
  ): Promise<WorshipServiceRepertoireDetailDto> {
    return this.worshipRepertoireService.updateRepertoireItem(
      actor,
      params.serviceId,
      params.itemId,
      input,
    );
  }

  @Delete('services/:serviceId/items/:itemId')
  @ApiOperation({ summary: 'Remove uma canção do repertório do culto e renumera posições' })
  @ApiResponse({ status: 200, description: 'Item removido com sucesso' })
  @ApiResponse({
    status: 403,
    description: 'Apenas líderes ou o ministro escalado do culto podem remover',
  })
  @ApiResponse({ status: 404, description: 'Culto ou item não encontrado' })
  async removeRepertoireItem(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(RepertoireServiceItemParamSchema))
    params: { serviceId: string; itemId: string },
  ): Promise<WorshipServiceRepertoireDetailDto> {
    return this.worshipRepertoireService.removeRepertoireItem(
      actor,
      params.serviceId,
      params.itemId,
    );
  }
}
