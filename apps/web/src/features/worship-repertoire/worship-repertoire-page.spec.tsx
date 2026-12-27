import {
  ChurchRole,
  PersonGender,
  WorshipFunctionCategory,
  WorshipScheduleStatus,
  WorshipSkillPriority,
  WorshipSongRepetitionDirection,
  WorshipTeamRole,
  type MyWorshipTeamResponseDto,
  type WorshipServiceRepertoireDetailDto,
  type WorshipServiceRepertoireSummaryDto,
  type WorshipSongDto,
  type WorshipSongTagDto,
} from '@comuniva/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from '@/features/auth/auth-test-utils';
import type { ApiClient } from '@/lib/api-client';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const MINISTER_TEAM_ID = '550e8400-e29b-41d4-a716-446655440401';
const MEMBER_TEAM_ID = '550e8400-e29b-41d4-a716-446655440402';
const LEADER_TEAM_ID = '550e8400-e29b-41d4-a716-446655440403';
const PERSON_ID_1 = '550e8400-e29b-41d4-a716-446655440501';

const SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440100';
const SERVICE_ID = '550e8400-e29b-41d4-a716-446655440200';
const PAST_SERVICE_ID = '550e8400-e29b-41d4-a716-446655440209';
const TAG_ID_1 = '550e8400-e29b-41d4-a716-446655440301';
const SONG_ID_1 = '550e8400-e29b-41d4-a716-446655440601';
const SONG_ID_2 = '550e8400-e29b-41d4-a716-446655440602';
const ITEM_ID_1 = '550e8400-e29b-41d4-a716-446655440701';
const ITEM_ID_2 = '550e8400-e29b-41d4-a716-446655440702';

function makeTag(overrides: Partial<WorshipSongTagDto> = {}): WorshipSongTagDto {
  return {
    id: TAG_ID_1,
    churchId: CHURCH_ID,
    name: 'Adoração / Lenta',
    slug: 'adoracao-lenta',
    songCount: 1,
    createdAt: '2026-04-01T12:00:00.000Z',
    updatedAt: '2026-04-01T12:00:00.000Z',
    ...overrides,
  };
}

function makeSongs(): WorshipSongDto[] {
  return [
    {
      id: SONG_ID_1,
      churchId: CHURCH_ID,
      title: 'A Casa É Sua',
      artist: 'Casa Worship',
      openingLine: 'Você é bem-vindo aqui',
      defaultKey: 'G',
      frequentKeys: ['G', 'A'],
      referenceUrl: 'https://youtube.com/watch?v=casa',
      lyrics: 'Você é bem-vindo aqui\nA casa é Sua',
      notes: 'Ponte com dinâmica crescente',
      isActive: true,
      hasChordChart: false,
      chartOriginalKey: null,
      tags: [{ id: TAG_ID_1, name: 'Adoração / Lenta', slug: 'adoracao-lenta' }],
      ministerKeys: [
        {
          id: '550e8400-e29b-41d4-a716-446655440801',
          songId: SONG_ID_1,
          ministerTeamMemberId: MINISTER_TEAM_ID,
          ministerName: 'Ana Paula',
          preferredKey: 'E',
          lastUsedServiceDate: '2026-04-19',
        },
      ],
      createdAt: '2026-04-01T12:00:00.000Z',
      updatedAt: '2026-04-01T12:00:00.000Z',
    },
    {
      id: SONG_ID_2,
      churchId: CHURCH_ID,
      title: 'Santo Pra Sempre',
      artist: 'Gabriel Guedes',
      openingLine: 'As muitas gerações rendidas em louvor',
      defaultKey: 'D',
      frequentKeys: ['D', 'E'],
      referenceUrl: null,
      lyrics: 'As muitas gerações...',
      notes: null,
      isActive: true,
      hasChordChart: false,
      chartOriginalKey: null,
      tags: [],
      ministerKeys: [],
      createdAt: '2026-04-01T12:00:00.000Z',
      updatedAt: '2026-04-01T12:00:00.000Z',
    },
  ];
}

function makeServiceSummary(
  overrides: Partial<WorshipServiceRepertoireSummaryDto> = {},
): WorshipServiceRepertoireSummaryDto {
  return {
    serviceId: SERVICE_ID,
    scheduleId: SCHEDULE_ID,
    year: 2026,
    month: 5,
    scheduleStatus: WorshipScheduleStatus.PUBLISHED,
    title: 'Culto Domingo Noite',
    serviceDate: '2026-05-03',
    startTime: '19:00',
    notes: 'Santa Ceia',
    ministers: [
      {
        teamMemberId: MINISTER_TEAM_ID,
        personId: PERSON_ID_1,
        memberName: 'Ana Paula',
      },
    ],
    canEdit: false,
    itemCount: 1,
    songTitles: ['Santo Pra Sempre'],
    ...overrides,
  };
}

function makeServiceDetail(
  overrides: Partial<WorshipServiceRepertoireDetailDto> = {},
): WorshipServiceRepertoireDetailDto {
  return {
    serviceId: SERVICE_ID,
    scheduleId: SCHEDULE_ID,
    year: 2026,
    month: 5,
    scheduleStatus: WorshipScheduleStatus.PUBLISHED,
    title: 'Culto Domingo Noite',
    serviceDate: '2026-05-03',
    startTime: '19:00',
    notes: 'Santa Ceia',
    ministers: [
      {
        teamMemberId: MINISTER_TEAM_ID,
        personId: PERSON_ID_1,
        memberName: 'Ana Paula',
      },
    ],
    canEdit: false,
    items: [
      {
        id: ITEM_ID_1,
        serviceId: SERVICE_ID,
        songId: SONG_ID_2,
        position: 1,
        title: 'Santo Pra Sempre',
        artist: 'Gabriel Guedes',
        openingLine: 'As muitas gerações rendidas em louvor',
        musicalKey: 'D',
        defaultKey: 'D',
        frequentKeys: ['D', 'E'],
        referenceUrl: null,
        hasLyrics: true,
        hasChordChart: false,
        chartOriginalKey: null,
        notes: 'Começar piano',
        ministerTeamMemberId: MINISTER_TEAM_ID,
        ministerName: 'Ana Paula',
        tags: [],
        recentRepetitions: [],
      },
    ],
    songRepetitionsBySongId: {
      [SONG_ID_1]: [
        {
          songId: SONG_ID_1,
          serviceId: PAST_SERVICE_ID,
          serviceTitle: 'Culto Anterior',
          serviceDate: '2026-04-19',
          startTime: '19:00',
          daysDiff: -14,
          direction: WorshipSongRepetitionDirection.PAST,
          musicalKey: 'E',
          ministerName: 'Ana Paula',
        },
      ],
    },
    ...overrides,
  };
}

describe('WorshipRepertoirePage (/worship/repertoire)', () => {
  it('shows non-member info card without firing repertoire queries', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('fora@igreja.com'));
    const getSpy = vi.fn(async (path: string) => {
      if (path === '/auth/me') {
        return createMockAuthSessionDto({ role: ChurchRole.MEMBER });
      }
      if (path === '/worship-team/me') {
        return { membership: null, canManage: false } satisfies MyWorshipTeamResponseDto;
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const apiClient: ApiClient = {
      get: getSpy as ApiClient['get'],
      post: vi.fn() as ApiClient['post'],
      put: vi.fn() as ApiClient['put'],
      patch: vi.fn() as ApiClient['patch'],
      delete: vi.fn() as ApiClient['delete'],
    };

    renderAuthApp({
      initialEntries: ['/worship/repertoire'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByText(/Este módulo é exclusivo para integrantes ativos/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Completar meu perfil' })).toBeInTheDocument();
    expect(getSpy).not.toHaveBeenCalledWith(expect.stringContaining('/worship-repertoire'));
  });

  it('allows common active member to read published repertoire, view lyrics and copy WhatsApp', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lucas@igreja.com'));
    const songs = makeSongs();
    const tags = [makeTag()];
    const detail = makeServiceDetail({ canEdit: false });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') {
          return createMockAuthSessionDto({ role: ChurchRole.MEMBER });
        }
        if (path === '/worship-team/me') {
          return {
            membership: {
              id: MEMBER_TEAM_ID,
              churchId: CHURCH_ID,
              personId: '550e8400-e29b-41d4-a716-446655440502',
              person: {
                id: '550e8400-e29b-41d4-a716-446655440502',
                fullName: 'Lucas Membro',
                displayName: 'Lucas',
                gender: PersonGender.MALE,
                isActive: true,
                hasLinkedUser: true,
              },
              role: WorshipTeamRole.MEMBER,
              isActive: true,
              skills: [
                {
                  id: '550e8400-e29b-41d4-a716-446655440610',
                  functionId: '550e8400-e29b-41d4-a716-446655440611',
                  functionName: 'Violão',
                  functionSlug: 'violao',
                  functionCategory: WorshipFunctionCategory.INSTRUMENT,
                  priority: WorshipSkillPriority.PRIMARY,
                },
              ],
              allowedCombinations: [],
              createdAt: '2026-04-01T12:00:00.000Z',
              updatedAt: '2026-04-01T12:00:00.000Z',
            },
            canManage: false,
          } satisfies MyWorshipTeamResponseDto;
        }
        if (path === '/worship-repertoire/tags') return { data: tags };
        if (path.startsWith('/worship-repertoire/songs/')) {
          const id = path.slice('/worship-repertoire/songs/'.length);
          return songs.find((song) => song.id === id) ?? null;
        }
        if (path.startsWith('/worship-repertoire/songs')) return { data: songs };
        if (
          path === '/worship-repertoire/services' ||
          path === '/worship-repertoire/services?includeFirstDetail=true'
        )
          return { data: [makeServiceSummary()] };
        if (path === `/worship-repertoire/services/${SERVICE_ID}`) return detail;
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn() as ApiClient['post'],
      put: vi.fn() as ApiClient['put'],
      patch: vi.fn() as ApiClient['patch'],
      delete: vi.fn() as ApiClient['delete'],
    };

    renderAuthApp({
      initialEntries: ['/worship/repertoire'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Somente consulta')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar música' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ver letra' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/As muitas gerações\.\.\./)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Fechar letra' }));

    await user.click(screen.getByRole('button', { name: 'Copiar p/ WhatsApp' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]?.[0]).toContain('🎶 *Repertório — Culto Domingo Noite');
    expect(writeText.mock.calls[0]?.[0]).toContain(
      '1. *Santo Pra Sempre* — Gabriel Guedes (Tom: D)',
    );
    expect(writeText.mock.calls[0]?.[0]).not.toContain('/songs/');
    expect(writeText.mock.calls[0]?.[0]).not.toContain('As muitas gerações...');

    await user.click(screen.getByRole('tab', { name: 'Catálogo de Músicas' }));
    expect(await screen.findByText(/Você é bem-vindo aqui/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova música' })).not.toBeInTheDocument();
  });

  it('allows assigned minister to create song with openingLine, see memorized key & 30d alert, add/reorder items and copy WhatsApp', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('ana@igreja.com'));
    const tags = [makeTag()];
    const songs = makeSongs();
    let detail = makeServiceDetail({ canEdit: true });

    const postMock = vi.fn(async (path: string, body: unknown) => {
      if (path === '/worship-repertoire/songs') {
        const input = body as { title: string; openingLine?: string | null };
        const created: WorshipSongDto = {
          id: '550e8400-e29b-41d4-a716-446655440603',
          churchId: CHURCH_ID,
          title: input.title,
          artist: null,
          openingLine: input.openingLine ?? null,
          defaultKey: 'G',
          frequentKeys: ['G'],
          referenceUrl: null,
          lyrics: null,
          notes: null,
          isActive: true,
          hasChordChart: false,
          chartOriginalKey: null,
          tags: [],
          ministerKeys: [],
          createdAt: '2026-05-01T12:00:00.000Z',
          updatedAt: '2026-05-01T12:00:00.000Z',
        };
        songs.push(created);
        return created;
      }
      if (path === `/worship-repertoire/services/${SERVICE_ID}/items`) {
        const input = body as { songId: string; musicalKey?: string | null; notes?: string | null };
        const song = songs.find((s) => s.id === input.songId)!;
        detail = {
          ...detail,
          items: [
            ...detail.items,
            {
              id: ITEM_ID_2,
              serviceId: SERVICE_ID,
              songId: song.id,
              position: 2,
              title: song.title,
              artist: song.artist,
              openingLine: song.openingLine,
              musicalKey: (input.musicalKey as WorshipSongDto['defaultKey']) ?? null,
              defaultKey: song.defaultKey,
              frequentKeys: song.frequentKeys,
              referenceUrl: song.referenceUrl,
              hasLyrics: true,
              hasChordChart: false,
              chartOriginalKey: null,
              notes: input.notes ?? null,
              ministerTeamMemberId: MINISTER_TEAM_ID,
              ministerName: 'Ana Paula',
              tags: song.tags,
              recentRepetitions: detail.songRepetitionsBySongId[song.id] ?? [],
            },
          ],
        };
        return detail;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const putMock = vi.fn(async (path: string, body: unknown) => {
      if (path === `/worship-repertoire/services/${SERVICE_ID}/items/reorder`) {
        const { itemIds } = body as { itemIds: string[] };
        const map = new Map(detail.items.map((item) => [item.id, item]));
        detail = {
          ...detail,
          items: itemIds.map((id, idx) => ({ ...map.get(id)!, position: idx + 1 })),
        };
        return detail;
      }
      throw new Error(`Unexpected PUT ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') {
          return createMockAuthSessionDto({ role: ChurchRole.MEMBER });
        }
        if (path === '/worship-team/me') {
          return {
            membership: {
              id: MINISTER_TEAM_ID,
              churchId: CHURCH_ID,
              personId: PERSON_ID_1,
              person: {
                id: PERSON_ID_1,
                fullName: 'Ana Paula Souza',
                displayName: 'Ana Paula',
                gender: PersonGender.FEMALE,
                isActive: true,
                hasLinkedUser: true,
              },
              role: WorshipTeamRole.MINISTER,
              isActive: true,
              skills: [],
              allowedCombinations: [],
              createdAt: '2026-04-01T12:00:00.000Z',
              updatedAt: '2026-04-01T12:00:00.000Z',
            },
            canManage: false,
          } satisfies MyWorshipTeamResponseDto;
        }
        if (path === '/worship-repertoire/tags') return { data: tags };
        if (path.startsWith('/worship-repertoire/songs')) return { data: [...songs] };
        if (
          path === '/worship-repertoire/services' ||
          path === '/worship-repertoire/services?includeFirstDetail=true'
        ) {
          return { data: [makeServiceSummary({ canEdit: true })] };
        }
        if (path === `/worship-repertoire/services/${SERVICE_ID}`) return detail;
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: postMock as ApiClient['post'],
      put: putMock as ApiClient['put'],
      patch: vi.fn() as ApiClient['patch'],
      delete: vi.fn() as ApiClient['delete'],
    };

    renderAuthApp({
      initialEntries: ['/worship/repertoire'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Você pode editar')).toBeInTheDocument();

    // Open Add song sheet -> select A Casa É Sua -> sees memorized key E and 30d alert
    await user.click(screen.getByRole('button', { name: 'Adicionar música' }));
    const itemDialog = await screen.findByRole('dialog');
    await user.click(within(itemDialog).getByRole('button', { name: /A Casa É Sua/i }));

    expect(within(itemDialog).getByText(/Tom habitual de Ana Paula/i)).toBeInTheDocument();
    expect(within(itemDialog).getByLabelText('Tom neste culto')).toHaveValue('E');
    expect(
      within(itemDialog).getByText(/Alerta de repetição nos últimos\/próximos 30 dias/i),
    ).toBeInTheDocument();

    await user.click(within(itemDialog).getByRole('button', { name: 'Adicionar ao culto' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Tom: E')).toBeInTheDocument();

    // Move second item up
    await user.click(screen.getByRole('button', { name: 'Subir A Casa É Sua' }));
    await waitFor(() =>
      expect(putMock).toHaveBeenCalledWith(
        `/worship-repertoire/services/${SERVICE_ID}/items/reorder`,
        { itemIds: [ITEM_ID_2, ITEM_ID_1] },
        expect.anything(),
      ),
    );

    // Switch to catalog -> create song with openingLine, confirm minister cannot archive
    await user.click(screen.getByRole('tab', { name: 'Catálogo de Músicas' }));
    expect(screen.queryByRole('button', { name: 'Arquivar' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nova música' }));
    const songDialog = await screen.findByRole('dialog');
    await user.type(within(songDialog).getByLabelText('Título da música *'), 'Bondade de Deus');
    await user.type(
      within(songDialog).getByLabelText('Primeira frase da música'),
      'Te amo, Deus, Tua graça nunca falha',
    );
    await user.click(within(songDialog).getByRole('button', { name: 'Cadastrar música' }));

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        '/worship-repertoire/songs',
        expect.objectContaining({
          title: 'Bondade de Deus',
          openingLine: 'Te amo, Deus, Tua graça nunca falha',
        }),
        expect.anything(),
      ),
    );
  });

  it('allows leader to seed default tags and archive/reactivate songs', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('carlos@igreja.com'));
    let tags: WorshipSongTagDto[] = [];
    const songs = makeSongs();

    const postMock = vi.fn(async (path: string) => {
      if (path === '/worship-repertoire/tags/seed-defaults') {
        tags = [makeTag({ name: 'Celebração', slug: 'celebracao' })];
        return { createdCount: 1, data: tags };
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const patchMock = vi.fn(async (path: string, body: unknown) => {
      if (path === `/worship-repertoire/songs/${SONG_ID_1}`) {
        const input = body as { isActive?: boolean };
        songs[0] = { ...songs[0]!, isActive: input.isActive ?? songs[0]!.isActive };
        return songs[0]!;
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') {
          return createMockAuthSessionDto({ role: ChurchRole.MEMBER });
        }
        if (path === '/worship-team/me') {
          return {
            membership: {
              id: LEADER_TEAM_ID,
              churchId: CHURCH_ID,
              personId: PERSON_ID_1,
              person: {
                id: PERSON_ID_1,
                fullName: 'Carlos Líder',
                displayName: 'Carlos',
                gender: PersonGender.MALE,
                isActive: true,
                hasLinkedUser: true,
              },
              role: WorshipTeamRole.LEADER,
              isActive: true,
              skills: [],
              allowedCombinations: [],
              createdAt: '2026-04-01T12:00:00.000Z',
              updatedAt: '2026-04-01T12:00:00.000Z',
            },
            canManage: true,
          } satisfies MyWorshipTeamResponseDto;
        }
        if (path === '/worship-repertoire/tags') return { data: tags };
        if (path.startsWith('/worship-repertoire/songs')) {
          if (path.includes('isActive=false')) {
            return { data: songs.filter((s) => !s.isActive) };
          }
          if (path.includes('isActive=true')) {
            return { data: songs.filter((s) => s.isActive) };
          }
          return { data: songs };
        }
        if (
          path === '/worship-repertoire/services' ||
          path === '/worship-repertoire/services?includeFirstDetail=true'
        ) {
          return { data: [makeServiceSummary({ canEdit: true })] };
        }
        if (path === `/worship-repertoire/services/${SERVICE_ID}`) {
          return makeServiceDetail({ canEdit: true });
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: postMock as ApiClient['post'],
      put: vi.fn() as ApiClient['put'],
      patch: patchMock as ApiClient['patch'],
      delete: vi.fn() as ApiClient['delete'],
    };

    renderAuthApp({
      initialEntries: ['/worship/repertoire'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    await user.click(await screen.findByRole('tab', { name: 'Catálogo de Músicas' }));
    const catalogFilter = await screen.findByLabelText('Filtrar catálogo por tema');
    expect(within(catalogFilter).getByRole('option', { name: 'Todos os temas' })).toBeTruthy();

    await user.click(await screen.findByRole('button', { name: 'Gerenciar temas' }));

    const tagsDialog = await screen.findByRole('dialog', { name: 'Gerenciar temas' });
    await user.click(within(tagsDialog).getByRole('button', { name: 'Carregar temas padrão' }));
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        '/worship-repertoire/tags/seed-defaults',
        {},
        expect.anything(),
      ),
    );
    expect(await screen.findByText('1 tema padrão carregado.')).toBeTruthy();
    await user.click(within(tagsDialog).getByRole('button', { name: 'Fechar modal de temas' }));

    const archiveButtons = await screen.findAllByRole('button', { name: 'Arquivar' });
    await user.click(archiveButtons[0]!);
    await waitFor(() =>
      expect(patchMock).toHaveBeenCalledWith(
        `/worship-repertoire/songs/${SONG_ID_1}`,
        { isActive: false },
        expect.anything(),
      ),
    );
  });

  it('allows selecting multiple songs and adding them in one batch request with per-song keys', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('ana@igreja.com'));
    const tags = [makeTag()];
    const SONG_ID_3 = '550e8400-e29b-41d4-a716-446655440603';
    const ITEM_ID_3 = '550e8400-e29b-41d4-a716-446655440703';
    const songs: WorshipSongDto[] = [
      ...makeSongs(),
      {
        id: SONG_ID_3,
        churchId: CHURCH_ID,
        title: 'Bondade de Deus',
        artist: 'Isaias Saad',
        openingLine: 'Te amo, Deus',
        defaultKey: 'A',
        frequentKeys: ['A'],
        referenceUrl: null,
        lyrics: null,
        notes: null,
        isActive: true,
        hasChordChart: false,
        chartOriginalKey: null,
        tags: [],
        ministerKeys: [],
        createdAt: '2026-04-01T12:00:00.000Z',
        updatedAt: '2026-04-01T12:00:00.000Z',
      },
    ];
    let detail = makeServiceDetail({ canEdit: true });

    const postMock = vi.fn(async (path: string, body: unknown) => {
      if (path === `/worship-repertoire/services/${SERVICE_ID}/items/batch`) {
        const input = body as {
          items: Array<{
            songId: string;
            musicalKey?: string | null;
            notes?: string | null;
          }>;
        };
        const nextItems = input.items.map((item, idx) => {
          const song = songs.find((s) => s.id === item.songId)!;
          return {
            id: idx === 0 ? ITEM_ID_2 : ITEM_ID_3,
            serviceId: SERVICE_ID,
            songId: song.id,
            position: detail.items.length + idx + 1,
            title: song.title,
            artist: song.artist,
            openingLine: song.openingLine,
            musicalKey: (item.musicalKey as WorshipSongDto['defaultKey']) ?? null,
            defaultKey: song.defaultKey,
            frequentKeys: song.frequentKeys,
            referenceUrl: song.referenceUrl,
            hasLyrics: false,
            hasChordChart: false,
            chartOriginalKey: null,
            notes: item.notes ?? null,
            ministerTeamMemberId: MINISTER_TEAM_ID,
            ministerName: 'Ana Paula',
            tags: song.tags,
            recentRepetitions: detail.songRepetitionsBySongId[song.id] ?? [],
          };
        });
        detail = { ...detail, items: [...detail.items, ...nextItems] };
        return detail;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') {
          return createMockAuthSessionDto({ role: ChurchRole.MEMBER });
        }
        if (path === '/worship-team/me') {
          return {
            membership: {
              id: MINISTER_TEAM_ID,
              churchId: CHURCH_ID,
              personId: PERSON_ID_1,
              person: {
                id: PERSON_ID_1,
                fullName: 'Ana Paula Souza',
                displayName: 'Ana Paula',
                gender: PersonGender.FEMALE,
                isActive: true,
                hasLinkedUser: true,
              },
              role: WorshipTeamRole.MINISTER,
              isActive: true,
              skills: [],
              allowedCombinations: [],
              createdAt: '2026-04-01T12:00:00.000Z',
              updatedAt: '2026-04-01T12:00:00.000Z',
            },
            canManage: false,
          } satisfies MyWorshipTeamResponseDto;
        }
        if (path === '/worship-repertoire/tags') return { data: tags };
        if (path.startsWith('/worship-repertoire/songs')) return { data: [...songs] };
        if (
          path === '/worship-repertoire/services' ||
          path === '/worship-repertoire/services?includeFirstDetail=true'
        ) {
          return { data: [makeServiceSummary({ canEdit: true })] };
        }
        if (path === `/worship-repertoire/services/${SERVICE_ID}`) return detail;
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: postMock as ApiClient['post'],
      put: vi.fn() as ApiClient['put'],
      patch: vi.fn() as ApiClient['patch'],
      delete: vi.fn() as ApiClient['delete'],
    };

    renderAuthApp({
      initialEntries: ['/worship/repertoire'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Você pode editar')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Adicionar música' }));
    const dialog = await screen.findByRole('dialog');

    // Select 2 songs (toggles selection in order #1, #2)
    await user.click(within(dialog).getByRole('button', { name: /A Casa É Sua/i }));
    await user.click(within(dialog).getByRole('button', { name: /Bondade de Deus/i }));

    expect(within(dialog).getByText('2 selecionadas')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tom para A Casa É Sua')).toHaveValue('E');
    expect(within(dialog).getByLabelText('Tom para Bondade de Deus')).toHaveValue('A');

    // Adjust key of the second song
    await user.selectOptions(within(dialog).getByLabelText('Tom para Bondade de Deus'), 'G');
    await user.type(within(dialog).getByLabelText('Observação para A Casa É Sua'), 'Abertura');

    await user.click(within(dialog).getByRole('button', { name: 'Adicionar 2 músicas ao culto' }));

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        `/worship-repertoire/services/${SERVICE_ID}/items/batch`,
        {
          items: [
            {
              songId: SONG_ID_1,
              musicalKey: 'E',
              ministerTeamMemberId: MINISTER_TEAM_ID,
              notes: 'Abertura',
            },
            {
              songId: SONG_ID_3,
              musicalKey: 'G',
              ministerTeamMemberId: MINISTER_TEAM_ID,
              notes: null,
            },
          ],
        },
        expect.anything(),
      ),
    );
    expect(postMock).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('A Casa É Sua')).toBeInTheDocument();
    expect(await screen.findByText('Bondade de Deus')).toBeInTheDocument();
  });
});
