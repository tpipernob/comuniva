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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ChartRevisionParamsSchema,
  ChartServiceIdParamSchema,
  ChartSongIdParamSchema,
  ChartTablatureParamsSchema,
  CreateWorshipSongTablatureSchema,
  ImportChordChartUrlSchema,
  ReorderWorshipSongTablaturesSchema,
  RestoreWorshipSongChartRevisionSchema,
  UpdateWorshipChartPreferencesSchema,
  UpdateWorshipSongTablatureSchema,
  UpsertWorshipSongChartCustomizationSchema,
  UpsertWorshipSongChartSchema,
  type CreateWorshipSongTablatureInput,
  type ImportChordChartUrlInput,
  type ImportChordChartUrlResponseDto,
  type ReorderWorshipSongTablaturesInput,
  type RestoreWorshipSongChartRevisionInput,
  type UpdateWorshipChartPreferencesInput,
  type UpdateWorshipSongTablatureInput,
  type UpsertWorshipSongChartCustomizationInput,
  type UpsertWorshipSongChartInput,
  type WorshipChartPreferencesResponseDto,
  type WorshipServiceChartsResponseDto,
  type WorshipSongChartCustomizationDto,
  type WorshipSongChartDetailResponseDto,
  type WorshipSongChartRevisionsResponseDto,
  type WorshipSongTablatureDto,
  type WorshipSongTablaturesResponseDto,
} from '@comuniva/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipChordEditorService } from './worship-chord-editor.service';

@ApiTags('worship-charts')
@ApiBearerAuth()
@Controller('worship-charts')
export class WorshipChordEditorController {
  constructor(private readonly worshipChordEditorService: WorshipChordEditorService) {}

  @Get('preferences')
  @ApiOperation({
    summary: 'Obtém as preferências pessoais de leitura de cifras do usuário autenticado',
  })
  @ApiResponse({ status: 200, description: 'Preferências retornadas com sucesso' })
  async getChartPreferences(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<WorshipChartPreferencesResponseDto> {
    return this.worshipChordEditorService.getChartPreferences(actor);
  }

  @Patch('preferences')
  @ApiOperation({
    summary: 'Atualiza parcialmente as preferências pessoais de leitura de cifras',
  })
  @ApiResponse({ status: 200, description: 'Preferências atualizadas com sucesso' })
  async updateChartPreferences(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(UpdateWorshipChartPreferencesSchema))
    input: UpdateWorshipChartPreferencesInput,
  ): Promise<WorshipChartPreferencesResponseDto> {
    return this.worshipChordEditorService.updateChartPreferences(actor, input);
  }

  @Post('import-url')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Importa rascunho de cifra a partir de uma URL externa (Cifra Club / genérico)',
  })
  @ApiResponse({ status: 200, description: 'Rascunho importado com sucesso' })
  @ApiResponse({ status: 400, description: 'URL inválida ou bloqueada por proteção SSRF' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 422, description: 'Não foi possível extrair a cifra desta URL' })
  async importFromUrl(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(ImportChordChartUrlSchema)) input: ImportChordChartUrlInput,
  ): Promise<ImportChordChartUrlResponseDto> {
    return this.worshipChordEditorService.importFromUrl(actor, input);
  }

  @Get('songs/:songId')
  @ApiOperation({ summary: 'Obtém a cifra principal de uma música e metadados resumidos' })
  @ApiResponse({ status: 200, description: 'Dados da cifra retornados com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Música não encontrada nesta igreja' })
  async getSongChart(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartSongIdParamSchema)) params: { songId: string },
  ): Promise<WorshipSongChartDetailResponseDto> {
    return this.worshipChordEditorService.getSongChart(actor, params.songId);
  }

  @Put('songs/:songId')
  @ApiOperation({
    summary: 'Cria ou atualiza a cifra principal de uma música com trava otimista e histórico',
  })
  @ApiResponse({ status: 200, description: 'Cifra salva com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Música não encontrada nesta igreja' })
  @ApiResponse({ status: 409, description: 'Conflito de versão (outra pessoa salvou antes)' })
  async upsertSongChart(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartSongIdParamSchema)) params: { songId: string },
    @Body(new ZodValidationPipe(UpsertWorshipSongChartSchema)) input: UpsertWorshipSongChartInput,
  ): Promise<WorshipSongChartDetailResponseDto> {
    return this.worshipChordEditorService.upsertSongChart(actor, params.songId, input);
  }

  @Get('songs/:songId/revisions')
  @ApiOperation({ summary: 'Lista até as 10 revisões mais recentes da cifra' })
  @ApiResponse({ status: 200, description: 'Revisões retornadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Música não encontrada nesta igreja' })
  async listSongChartRevisions(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartSongIdParamSchema)) params: { songId: string },
  ): Promise<WorshipSongChartRevisionsResponseDto> {
    return this.worshipChordEditorService.listSongChartRevisions(actor, params.songId);
  }

  @Post('songs/:songId/revisions/:revisionId/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restaura uma revisão anterior criando uma nova versão' })
  @ApiResponse({ status: 200, description: 'Revisão restaurada com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Cifra ou revisão não encontrada' })
  @ApiResponse({ status: 409, description: 'Conflito de versão' })
  async restoreSongChartRevision(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartRevisionParamsSchema))
    params: { songId: string; revisionId: string },
    @Body(new ZodValidationPipe(RestoreWorshipSongChartRevisionSchema))
    input: RestoreWorshipSongChartRevisionInput,
  ): Promise<WorshipSongChartDetailResponseDto> {
    return this.worshipChordEditorService.restoreSongChartRevision(
      actor,
      params.songId,
      params.revisionId,
      input,
    );
  }

  @Put('songs/:songId/customization')
  @ApiOperation({
    summary: 'Salva ou atualiza a personalização pessoal da cifra para o usuário autenticado',
  })
  @ApiResponse({ status: 200, description: 'Personalização salva com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Cifra não encontrada para esta música' })
  async upsertSongChartCustomization(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartSongIdParamSchema)) params: { songId: string },
    @Body(new ZodValidationPipe(UpsertWorshipSongChartCustomizationSchema))
    input: UpsertWorshipSongChartCustomizationInput,
  ): Promise<WorshipSongChartCustomizationDto> {
    return this.worshipChordEditorService.upsertSongChartCustomization(actor, params.songId, input);
  }

  @Delete('songs/:songId/customization')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a personalização pessoal da cifra (restaurar padrão)',
  })
  @ApiResponse({ status: 204, description: 'Personalização removida (idempotente)' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  async deleteSongChartCustomization(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartSongIdParamSchema)) params: { songId: string },
  ): Promise<void> {
    await this.worshipChordEditorService.deleteSongChartCustomization(actor, params.songId);
  }

  @Post('songs/:songId/tablatures')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Cria uma nova tablatura estruturada vinculada à música',
  })
  @ApiResponse({ status: 201, description: 'Tablatura criada com sucesso' })
  @ApiResponse({ status: 400, description: 'Dados inválidos ou limite por música atingido' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Música não encontrada nesta igreja' })
  async createSongTablature(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartSongIdParamSchema)) params: { songId: string },
    @Body(new ZodValidationPipe(CreateWorshipSongTablatureSchema))
    input: CreateWorshipSongTablatureInput,
  ): Promise<WorshipSongTablatureDto> {
    return this.worshipChordEditorService.createSongTablature(actor, params.songId, input);
  }

  @Put('songs/:songId/tablatures/reorder')
  @ApiOperation({
    summary: 'Reordena as tablaturas de uma música',
  })
  @ApiResponse({ status: 200, description: 'Tablaturas reordenadas com sucesso' })
  @ApiResponse({ status: 400, description: 'Lista de ordenação inválida' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Música não encontrada nesta igreja' })
  async reorderSongTablatures(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartSongIdParamSchema)) params: { songId: string },
    @Body(new ZodValidationPipe(ReorderWorshipSongTablaturesSchema))
    input: ReorderWorshipSongTablaturesInput,
  ): Promise<WorshipSongTablaturesResponseDto> {
    return this.worshipChordEditorService.reorderSongTablatures(actor, params.songId, input);
  }

  @Patch('songs/:songId/tablatures/:tablatureId')
  @ApiOperation({
    summary: 'Atualiza metadados ou conteúdo de uma tablatura da música',
  })
  @ApiResponse({ status: 200, description: 'Tablatura atualizada com sucesso' })
  @ApiResponse({ status: 400, description: 'Combinação de instrumento/afinação/conteúdo inválida' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Música ou tablatura não encontrada' })
  async updateSongTablature(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartTablatureParamsSchema))
    params: { songId: string; tablatureId: string },
    @Body(new ZodValidationPipe(UpdateWorshipSongTablatureSchema))
    input: UpdateWorshipSongTablatureInput,
  ): Promise<WorshipSongTablatureDto> {
    return this.worshipChordEditorService.updateSongTablature(
      actor,
      params.songId,
      params.tablatureId,
      input,
    );
  }

  @Delete('songs/:songId/tablatures/:tablatureId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove uma tablatura da música',
  })
  @ApiResponse({ status: 204, description: 'Tablatura removida com sucesso' })
  @ApiResponse({ status: 403, description: 'Usuário não faz parte da equipe de louvor' })
  @ApiResponse({ status: 404, description: 'Música ou tablatura não encontrada' })
  async deleteSongTablature(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartTablatureParamsSchema))
    params: { songId: string; tablatureId: string },
  ): Promise<void> {
    await this.worshipChordEditorService.deleteSongTablature(
      actor,
      params.songId,
      params.tablatureId,
    );
  }

  @Get('services/:serviceId')
  @ApiOperation({
    summary: 'Obtém todas as cifras do repertório de um culto em 1 único round-trip',
  })
  @ApiResponse({ status: 200, description: 'Cifras do culto retornadas com sucesso' })
  @ApiResponse({ status: 403, description: 'Acesso negado ou escala ainda em COLLECTING' })
  @ApiResponse({ status: 404, description: 'Culto não encontrado nesta igreja' })
  async getServiceCharts(
    @CurrentUser() actor: AuthenticatedContext,
    @Param(new ZodValidationPipe(ChartServiceIdParamSchema)) params: { serviceId: string },
  ): Promise<WorshipServiceChartsResponseDto> {
    return this.worshipChordEditorService.getServiceCharts(actor, params.serviceId);
  }
}
