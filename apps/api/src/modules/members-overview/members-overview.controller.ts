import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ChurchRole,
  MembersExportQuerySchema,
  MembersOverviewQuerySchema,
  MembersSummaryQuerySchema,
  UuidParamSchema,
  type MemberDetail360Dto,
  type MemberOverviewItemDto,
  type MembersExportQuery,
  type MembersExportResponseDto,
  type MembersOverviewQuery,
  type MembersOverviewSummaryDto,
  type MembersSummaryQuery,
  type PaginatedResponse,
} from '@comuniva/shared';
import { ChurchId } from '../../common/decorators/church-id.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { MembersOverviewService } from './members-overview.service';

@ApiTags('members-overview')
@ApiBearerAuth()
@Roles(ChurchRole.ADMIN, ChurchRole.LEADER)
@Controller('members-overview')
export class MembersOverviewController {
  constructor(private readonly overviewService: MembersOverviewService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Resumo numérico da membresia e ministérios da igreja' })
  @ApiResponse({ status: 200, description: 'Totais retornados com sucesso' })
  @ApiResponse({ status: 403, description: 'Acesso restrito a ADMIN e LEADER' })
  async getSummary(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(MembersSummaryQuerySchema)) query: MembersSummaryQuery,
  ): Promise<MembersOverviewSummaryDto> {
    return this.overviewService.getSummary(churchId, query);
  }

  @Get('people')
  @ApiOperation({ summary: 'Lista paginada de pessoas enriquecida com ministérios' })
  @ApiResponse({ status: 200, description: 'Lista paginada retornada com sucesso' })
  @ApiResponse({ status: 403, description: 'Acesso restrito a ADMIN e LEADER' })
  async listPeople(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(MembersOverviewQuerySchema)) query: MembersOverviewQuery,
  ): Promise<PaginatedResponse<MemberOverviewItemDto>> {
    return this.overviewService.listPeople(churchId, query);
  }

  @Get('export')
  @ApiOperation({ summary: 'Retorna até 1000 pessoas filtradas para exportação CSV/WhatsApp' })
  @ApiResponse({ status: 200, description: 'Dados de exportação retornados (sem notes internos)' })
  @ApiResponse({ status: 403, description: 'Acesso restrito a ADMIN e LEADER' })
  async exportPeople(
    @ChurchId() churchId: string,
    @Query(new ZodValidationPipe(MembersExportQuerySchema)) query: MembersExportQuery,
  ): Promise<MembersExportResponseDto> {
    return this.overviewService.exportPeople(churchId, query);
  }

  @Get(':personId')
  @ApiOperation({ summary: 'Ficha 360º consolidada do membro (dados, família e ministérios)' })
  @ApiResponse({ status: 200, description: 'Ficha 360º retornada com sucesso' })
  @ApiResponse({ status: 403, description: 'Acesso restrito a ADMIN e LEADER' })
  @ApiResponse({ status: 404, description: 'Pessoa não encontrada nesta igreja' })
  async getDetail(
    @ChurchId() churchId: string,
    @Param('personId', new ZodValidationPipe(UuidParamSchema)) personId: string,
  ): Promise<MemberDetail360Dto> {
    return this.overviewService.getDetail(churchId, personId);
  }
}
