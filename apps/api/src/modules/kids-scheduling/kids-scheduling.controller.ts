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
  BatchUpsertKidsRoomLessonsSchema,
  CreateKidsAnnualScheduleSchema,
  CreateKidsRotationTeamSchema,
  CreateKidsScheduleOccurrenceSchema,
  GenerateKidsOccurrencesSchema,
  KidsScheduleByDateQuerySchema,
  ListKidsAnnualSchedulesQuerySchema,
  ReplaceKidsRotationTeamMembersSchema,
  UpdateKidsAnnualScheduleSchema,
  UpdateKidsRotationTeamSchema,
  UpdateKidsScheduleOccurrenceSchema,
  UpsertKidsRoomLessonSchema,
  UuidParamSchema,
  type BatchUpsertKidsRoomLessonsInput,
  type CreateKidsAnnualScheduleInput,
  type CreateKidsRotationTeamInput,
  type CreateKidsScheduleOccurrenceInput,
  type GenerateKidsOccurrencesInput,
  type KidsAnnualScheduleDetailDto,
  type KidsAnnualSchedulesListResponseDto,
  type KidsRotationTeamDto,
  type KidsScheduleByDateQuery,
  type KidsScheduleByDateResponseDto,
  type KidsScheduleOccurrenceDto,
  type KidsScheduleRoomLessonDto,
  type KidsUpcomingResponseDto,
  type ListKidsAnnualSchedulesQuery,
  type ReplaceKidsRotationTeamMembersInput,
  type UpdateKidsAnnualScheduleInput,
  type UpdateKidsRotationTeamInput,
  type UpdateKidsScheduleOccurrenceInput,
  type UpsertKidsRoomLessonInput,
} from '@comuniva/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { KidsSchedulingService } from './kids-scheduling.service';

@ApiTags('kids-scheduling')
@ApiBearerAuth()
@Controller('kids-scheduling')
export class KidsSchedulingController {
  constructor(private readonly kidsSchedulingService: KidsSchedulingService) {}

  // Static routes MUST be declared before parameterized routes.

  @Get('me/upcoming')
  @ApiOperation({ summary: 'Lista próximas escalas publicadas do voluntário no Infantil' })
  async getMyUpcoming(
    @CurrentUser() actor: AuthenticatedContext,
  ): Promise<KidsUpcomingResponseDto> {
    return this.kidsSchedulingService.getMyUpcoming(actor);
  }

  @Get('by-date')
  @ApiOperation({ summary: 'Consulta equipe escalada e lições por data' })
  async getByDate(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(KidsScheduleByDateQuerySchema)) query: KidsScheduleByDateQuery,
  ): Promise<KidsScheduleByDateResponseDto> {
    return this.kidsSchedulingService.getByDate(actor, query);
  }

  @Get('years')
  @ApiOperation({ summary: 'Lista ciclos anuais da escala do Ministério Infantil' })
  async listYears(
    @CurrentUser() actor: AuthenticatedContext,
    @Query(new ZodValidationPipe(ListKidsAnnualSchedulesQuerySchema))
    query: ListKidsAnnualSchedulesQuery,
  ): Promise<KidsAnnualSchedulesListResponseDto> {
    return this.kidsSchedulingService.listYears(actor, query);
  }

  @Post('years')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria um novo ciclo anual em rascunho' })
  @ApiResponse({ status: 201, description: 'Ciclo anual criado' })
  async createYear(
    @CurrentUser() actor: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateKidsAnnualScheduleSchema))
    input: CreateKidsAnnualScheduleInput,
  ): Promise<KidsAnnualScheduleDetailDto> {
    return this.kidsSchedulingService.createYear(actor, input);
  }

  @Get('years/:id')
  @ApiOperation({ summary: 'Retorna detalhe completo de um ciclo anual' })
  async getYearDetail(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<KidsAnnualScheduleDetailDto> {
    return this.kidsSchedulingService.getYearDetail(actor, id);
  }

  @Patch('years/:id')
  @ApiOperation({ summary: 'Atualiza título e observações do ciclo anual' })
  async updateYear(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(UpdateKidsAnnualScheduleSchema))
    input: UpdateKidsAnnualScheduleInput,
  ): Promise<KidsAnnualScheduleDetailDto> {
    return this.kidsSchedulingService.updateYear(actor, id, input);
  }

  @Post('years/:id/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Publica o ciclo anual para os voluntários' })
  async publishYear(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<KidsAnnualScheduleDetailDto> {
    return this.kidsSchedulingService.publishYear(actor, id);
  }

  @Post('years/:id/unpublish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retorna o ciclo anual para rascunho' })
  async unpublishYear(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<KidsAnnualScheduleDetailDto> {
    return this.kidsSchedulingService.unpublishYear(actor, id);
  }

  @Delete('years/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui um ciclo anual em rascunho' })
  async deleteYear(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
  ): Promise<void> {
    await this.kidsSchedulingService.deleteYear(actor, id);
  }

  @Post('years/:id/teams')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria equipe de rodízio no ciclo anual' })
  async createTeam(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(CreateKidsRotationTeamSchema)) input: CreateKidsRotationTeamInput,
  ): Promise<KidsRotationTeamDto> {
    return this.kidsSchedulingService.createTeam(actor, id, input);
  }

  @Patch('years/:id/teams/:teamId')
  @ApiOperation({ summary: 'Edita nome, cor, ordem ou status de uma equipe' })
  async updateTeam(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('teamId', new ZodValidationPipe(UuidParamSchema)) teamId: string,
    @Body(new ZodValidationPipe(UpdateKidsRotationTeamSchema)) input: UpdateKidsRotationTeamInput,
  ): Promise<KidsRotationTeamDto> {
    return this.kidsSchedulingService.updateTeam(actor, id, teamId, input);
  }

  @Delete('years/:id/teams/:teamId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui uma equipe sem ocorrências agendadas' })
  async deleteTeam(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('teamId', new ZodValidationPipe(UuidParamSchema)) teamId: string,
  ): Promise<void> {
    await this.kidsSchedulingService.deleteTeam(actor, id, teamId);
  }

  @Put('years/:id/teams/:teamId/members')
  @ApiOperation({ summary: 'Substitui atomicamente os integrantes por sala da equipe' })
  async replaceTeamMembers(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('teamId', new ZodValidationPipe(UuidParamSchema)) teamId: string,
    @Body(new ZodValidationPipe(ReplaceKidsRotationTeamMembersSchema))
    input: ReplaceKidsRotationTeamMembersInput,
  ): Promise<KidsRotationTeamDto> {
    return this.kidsSchedulingService.replaceTeamMembers(actor, id, teamId, input);
  }

  @Post('years/:id/occurrences/generate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gera ocorrências por regra de rodízio preservando lições' })
  async generateOccurrences(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(GenerateKidsOccurrencesSchema))
    input: GenerateKidsOccurrencesInput,
  ): Promise<KidsAnnualScheduleDetailDto> {
    return this.kidsSchedulingService.generateOccurrences(actor, id, input);
  }

  @Post('years/:id/occurrences')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cria ocorrência manual ou culto extra' })
  async createOccurrence(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(CreateKidsScheduleOccurrenceSchema))
    input: CreateKidsScheduleOccurrenceInput,
  ): Promise<KidsScheduleOccurrenceDto> {
    return this.kidsSchedulingService.createOccurrence(actor, id, input);
  }

  @Patch('years/:id/occurrences/:occurrenceId')
  @ApiOperation({ summary: 'Atualiza ocorrência (equipe manual ou Sem infantil)' })
  async updateOccurrence(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('occurrenceId', new ZodValidationPipe(UuidParamSchema)) occurrenceId: string,
    @Body(new ZodValidationPipe(UpdateKidsScheduleOccurrenceSchema))
    input: UpdateKidsScheduleOccurrenceInput,
  ): Promise<KidsAnnualScheduleDetailDto> {
    return this.kidsSchedulingService.updateOccurrence(actor, id, occurrenceId, input);
  }

  @Delete('years/:id/occurrences/:occurrenceId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove uma ocorrência do ciclo anual' })
  async deleteOccurrence(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('occurrenceId', new ZodValidationPipe(UuidParamSchema)) occurrenceId: string,
  ): Promise<void> {
    await this.kidsSchedulingService.deleteOccurrence(actor, id, occurrenceId);
  }

  @Put('years/:id/occurrences/:occurrenceId/lessons/:roomId')
  @ApiOperation({ summary: 'Cria ou atualiza a lição e status de material de uma sala' })
  async upsertRoomLesson(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Param('occurrenceId', new ZodValidationPipe(UuidParamSchema)) occurrenceId: string,
    @Param('roomId', new ZodValidationPipe(UuidParamSchema)) roomId: string,
    @Body(new ZodValidationPipe(UpsertKidsRoomLessonSchema)) input: UpsertKidsRoomLessonInput,
  ): Promise<KidsScheduleRoomLessonDto> {
    return this.kidsSchedulingService.upsertRoomLesson(actor, id, occurrenceId, roomId, input);
  }

  @Put('years/:id/lessons/batch')
  @ApiOperation({ summary: 'Atualiza múltiplas lições de sala de forma atômica' })
  async batchUpsertRoomLessons(
    @CurrentUser() actor: AuthenticatedContext,
    @Param('id', new ZodValidationPipe(UuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(BatchUpsertKidsRoomLessonsSchema))
    input: BatchUpsertKidsRoomLessonsInput,
  ): Promise<KidsScheduleRoomLessonDto[]> {
    return this.kidsSchedulingService.batchUpsertRoomLessons(actor, id, input);
  }
}
