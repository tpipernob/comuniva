import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { AuthSessionDto } from '@comuniva/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { IdentityService } from './identity.service';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class AuthController {
  constructor(private readonly identityService: IdentityService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Retorna a sessão atual (usuário, igreja e papel) a partir do JWT autenticado',
  })
  @ApiResponse({ status: 200, description: 'Sessão resolvida com sucesso' })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({ status: 403, description: 'E-mail não verificado ou usuário inativo' })
  async getMe(@CurrentUser() actor: AuthenticatedContext): Promise<AuthSessionDto> {
    return this.identityService.getSession(actor);
  }
}
