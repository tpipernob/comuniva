import { ChurchRole } from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipRepertoireController } from './worship-repertoire.controller';
import type { WorshipRepertoireService } from './worship-repertoire.service';

const ACTOR: AuthenticatedContext = {
  userId: '00000000-0000-4000-8000-000000000001',
  authUserId: 'auth-1',
  email: 'lider@igreja.com',
  churchId: '00000000-0000-4000-8000-000000000002',
  role: ChurchRole.MEMBER,
};

const TAG_ID = '00000000-0000-4000-8000-000000000010';
const SONG_ID = '00000000-0000-4000-8000-000000000020';
const SERVICE_ID = '00000000-0000-4000-8000-000000000030';
const ITEM_ID = '00000000-0000-4000-8000-000000000040';

describe('WorshipRepertoireController', () => {
  let service: jest.Mocked<WorshipRepertoireService>;
  let controller: WorshipRepertoireController;

  beforeEach(() => {
    service = {
      listTags: jest.fn(),
      seedDefaultTags: jest.fn(),
      createTag: jest.fn(),
      updateTag: jest.fn(),
      deleteTag: jest.fn(),
      listSongs: jest.fn(),
      createSong: jest.fn(),
      getSongById: jest.fn(),
      updateSong: jest.fn(),
      listServices: jest.fn(),
      getServiceRepertoireDetail: jest.fn(),
      addRepertoireItem: jest.fn(),
      addRepertoireItemsBatch: jest.fn(),
      reorderRepertoireItems: jest.fn(),
      updateRepertoireItem: jest.fn(),
      removeRepertoireItem: jest.fn(),
    } as unknown as jest.Mocked<WorshipRepertoireService>;

    controller = new WorshipRepertoireController(service);
  });

  it('delegates all 16 endpoints cleanly to WorshipRepertoireService', async () => {
    await controller.listTags(ACTOR);
    expect(service.listTags).toHaveBeenCalledWith(ACTOR);

    await controller.seedDefaultTags(ACTOR);
    expect(service.seedDefaultTags).toHaveBeenCalledWith(ACTOR);

    await controller.createTag(ACTOR, { name: 'Santa Ceia' });
    expect(service.createTag).toHaveBeenCalledWith(ACTOR, { name: 'Santa Ceia' });

    await controller.updateTag(ACTOR, TAG_ID, { name: 'Ceia do Senhor' });
    expect(service.updateTag).toHaveBeenCalledWith(ACTOR, TAG_ID, { name: 'Ceia do Senhor' });

    await controller.deleteTag(ACTOR, TAG_ID);
    expect(service.deleteTag).toHaveBeenCalledWith(ACTOR, TAG_ID);

    await controller.listSongs(ACTOR, { search: 'Rei' });
    expect(service.listSongs).toHaveBeenCalledWith(ACTOR, { search: 'Rei' });

    await controller.createSong(ACTOR, { title: 'A Casa É Sua' });
    expect(service.createSong).toHaveBeenCalledWith(ACTOR, { title: 'A Casa É Sua' });

    await controller.getSongById(ACTOR, SONG_ID);
    expect(service.getSongById).toHaveBeenCalledWith(ACTOR, SONG_ID);

    await controller.updateSong(ACTOR, SONG_ID, { defaultKey: 'G' });
    expect(service.updateSong).toHaveBeenCalledWith(ACTOR, SONG_ID, { defaultKey: 'G' });

    await controller.listServices(ACTOR, { year: 2026, month: 5 });
    expect(service.listServices).toHaveBeenCalledWith(ACTOR, { year: 2026, month: 5 });

    await controller.getServiceRepertoireDetail(ACTOR, { serviceId: SERVICE_ID });
    expect(service.getServiceRepertoireDetail).toHaveBeenCalledWith(ACTOR, SERVICE_ID);

    await controller.addRepertoireItem(
      ACTOR,
      { serviceId: SERVICE_ID },
      { songId: SONG_ID, musicalKey: 'G' },
    );
    expect(service.addRepertoireItem).toHaveBeenCalledWith(ACTOR, SERVICE_ID, {
      songId: SONG_ID,
      musicalKey: 'G',
    });

    await controller.addRepertoireItemsBatch(
      ACTOR,
      { serviceId: SERVICE_ID },
      { items: [{ songId: SONG_ID, musicalKey: 'G' }] },
    );
    expect(service.addRepertoireItemsBatch).toHaveBeenCalledWith(ACTOR, SERVICE_ID, {
      items: [{ songId: SONG_ID, musicalKey: 'G' }],
    });

    await controller.reorderRepertoireItems(
      ACTOR,
      { serviceId: SERVICE_ID },
      { itemIds: [ITEM_ID] },
    );
    expect(service.reorderRepertoireItems).toHaveBeenCalledWith(ACTOR, SERVICE_ID, {
      itemIds: [ITEM_ID],
    });

    await controller.updateRepertoireItem(
      ACTOR,
      { serviceId: SERVICE_ID, itemId: ITEM_ID },
      { notes: 'Começar piano' },
    );
    expect(service.updateRepertoireItem).toHaveBeenCalledWith(ACTOR, SERVICE_ID, ITEM_ID, {
      notes: 'Começar piano',
    });

    await controller.removeRepertoireItem(ACTOR, { serviceId: SERVICE_ID, itemId: ITEM_ID });
    expect(service.removeRepertoireItem).toHaveBeenCalledWith(ACTOR, SERVICE_ID, ITEM_ID);
  });
});
