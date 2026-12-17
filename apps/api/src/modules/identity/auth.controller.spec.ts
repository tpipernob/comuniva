import { ChurchRole } from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { AuthController } from './auth.controller';
import type { IdentityService } from './identity.service';

describe('AuthController', () => {
  it('returns the current session from IdentityService.getSession', async () => {
    const actor: AuthenticatedContext = {
      userId: '550e8400-e29b-41d4-a716-446655440001',
      authUserId: 'sub-1',
      email: 'member@gmail.com',
      churchId: '550e8400-e29b-41d4-a716-446655440000',
      role: ChurchRole.MEMBER,
    };
    const expectedSession = {
      user: {
        id: actor.userId,
        email: actor.email,
        name: 'Membro',
        avatarUrl: null,
      },
      church: {
        id: actor.churchId,
        name: 'Igreja Local',
        slug: 'igreja-local',
        timezone: 'America/Sao_Paulo',
      },
      role: ChurchRole.MEMBER,
    };

    const identityService = {
      getSession: jest.fn().mockResolvedValue(expectedSession),
    } as unknown as IdentityService;

    const controller = new AuthController(identityService);
    const result = await controller.getMe(actor);

    expect(identityService.getSession).toHaveBeenCalledWith(actor);
    expect(result).toEqual(expectedSession);
  });
});
