import { ChurchesController } from './churches.controller';
import type { IdentityService } from './identity.service';

describe('ChurchesController', () => {
  it('delegates getCurrent and updateCurrent to IdentityService scoped by churchId', async () => {
    const church = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Igreja Local',
      slug: 'igreja-local',
      timezone: 'America/Sao_Paulo',
    };
    const updated = { ...church, name: 'Igreja Renovada' };

    const identityService = {
      getCurrentChurch: jest.fn().mockResolvedValue(church),
      updateCurrentChurch: jest.fn().mockResolvedValue(updated),
    } as unknown as IdentityService;

    const controller = new ChurchesController(identityService);

    await expect(controller.getCurrent(church.id)).resolves.toEqual(church);
    expect(identityService.getCurrentChurch).toHaveBeenCalledWith(church.id);

    await expect(controller.updateCurrent(church.id, { name: 'Igreja Renovada' })).resolves.toEqual(
      updated,
    );
    expect(identityService.updateCurrentChurch).toHaveBeenCalledWith(church.id, {
      name: 'Igreja Renovada',
    });
  });
});
