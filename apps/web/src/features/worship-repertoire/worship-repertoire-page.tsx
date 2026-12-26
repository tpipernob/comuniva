import {
  ChurchRole,
  WorshipScheduleStatus,
  WorshipTeamRole,
  formatRepertoireForWhatsApp,
  type WorshipServiceRepertoireItemDto,
  type WorshipSongDto,
} from '@comuniva/shared';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  ListMusic,
  Music,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { useMyWorshipTeamQuery } from '@/features/worship-team/worship-team-hooks';
import { WorshipSubNav } from '@/features/worship-team/worship-subnav';
import { RepertoireItemSheet } from './repertoire-item-sheet';
import { SongEditorSheet } from './song-editor-sheet';
import { SongLyricsSheet } from './song-lyrics-sheet';
import { TagsManagerSheet } from './tags-manager-sheet';
import {
  formatRepertoireMonthYearPtBr,
  formatRepertoireServiceDatePtBr,
  formatRepetitionAlertPtBr,
  getRepertoireErrorMessage,
} from './worship-repertoire-helpers';
import {
  useRemoveRepertoireItemMutation,
  useReorderRepertoireItemsMutation,
  useRepertoireServicesQuery,
  useServiceRepertoireDetailQuery,
  useUpdateWorshipSongMutation,
  useWorshipSongDetailQuery,
  useWorshipSongTagsQuery,
  useWorshipSongsQuery,
} from './worship-repertoire-hooks';

type RepertoireTab = 'services' | 'catalog';

export function WorshipRepertoirePage() {
  const { role } = useAuth();
  const myTeamQuery = useMyWorshipTeamQuery();
  const isGlobalManager = role === ChurchRole.ADMIN || role === ChurchRole.LEADER;
  const canManage = isGlobalManager || (myTeamQuery.data?.canManage ?? false);
  const myMembership = myTeamQuery.data?.membership ?? null;
  const canViewRepertoire = Boolean(canManage || myMembership);
  const canAuthorCatalog = Boolean(
    canManage || (myMembership && myMembership.role === WorshipTeamRole.MINISTER),
  );

  const [activeTab, setActiveTab] = useState<RepertoireTab>('services');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Filters for Services tab
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('ALL');
  const [explicitServiceId, setExplicitServiceId] = useState<string | null>(null);

  // Filters for Catalog tab
  const [catalogSearch, setCatalogSearch] = useState('');
  const [debouncedCatalogSearch, setDebouncedCatalogSearch] = useState('');
  const [catalogTagId, setCatalogTagId] = useState('');
  const [catalogActiveFilter, setCatalogActiveFilter] = useState<'true' | 'false' | 'all'>('true');
  const [catalogChartFilter, setCatalogChartFilter] = useState<
    'all' | 'with-chart' | 'without-chart'
  >('all');

  // Modals / Sheets
  const [songEditorOpen, setSongEditorOpen] = useState(false);
  const [editingSong, setEditingSong] = useState<WorshipSongDto | null>(null);
  const [lyricsSongId, setLyricsSongId] = useState<string | null>(null);
  const [tagsManagerOpen, setTagsManagerOpen] = useState(false);
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WorshipServiceRepertoireItemDto | null>(null);
  const [copiedServiceId, setCopiedServiceId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedCatalogSearch(catalogSearch.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [catalogSearch]);

  const tagsQuery = useWorshipSongTagsQuery(canViewRepertoire);
  const activeSongsQuery = useWorshipSongsQuery(
    { isActive: true },
    canViewRepertoire && itemSheetOpen,
  );
  const catalogSongsQuery = useWorshipSongsQuery(
    {
      search: debouncedCatalogSearch || undefined,
      tagId: catalogTagId || undefined,
      isActive:
        canManage && catalogActiveFilter !== 'all' ? catalogActiveFilter === 'true' : undefined,
    },
    canViewRepertoire && activeTab === 'catalog',
  );

  const servicesQuery = useRepertoireServicesQuery({ includeFirstDetail: true }, canViewRepertoire);

  const monthOptions = useMemo(() => {
    const map = new Map<string, { year: number; month: number; label: string }>();
    for (const svc of servicesQuery.data?.data ?? []) {
      const key = `${svc.year}-${String(svc.month).padStart(2, '0')}`;
      if (!map.has(key)) {
        map.set(key, {
          year: svc.year,
          month: svc.month,
          label: formatRepertoireMonthYearPtBr(svc.year, svc.month),
        });
      }
    }
    return [...map.entries()].map(([key, value]) => ({ key, ...value }));
  }, [servicesQuery.data]);

  const filteredServices = useMemo(() => {
    const list = servicesQuery.data?.data ?? [];
    if (selectedMonthKey === 'ALL') {
      return list;
    }
    return list.filter(
      (svc) => `${svc.year}-${String(svc.month).padStart(2, '0')}` === selectedMonthKey,
    );
  }, [servicesQuery.data, selectedMonthKey]);

  const activeServiceId = useMemo(() => {
    if (explicitServiceId && filteredServices.some((s) => s.serviceId === explicitServiceId)) {
      return explicitServiceId;
    }
    return filteredServices[0]?.serviceId ?? null;
  }, [explicitServiceId, filteredServices]);

  const serviceDetailQuery = useServiceRepertoireDetailQuery(
    activeServiceId,
    canViewRepertoire && activeServiceId !== null,
  );

  const lyricsFromList = useMemo(
    () =>
      (activeSongsQuery.data?.data ?? []).find((s) => s.id === lyricsSongId) ??
      (catalogSongsQuery.data?.data ?? []).find((s) => s.id === lyricsSongId) ??
      null,
    [activeSongsQuery.data, catalogSongsQuery.data, lyricsSongId],
  );
  const songDetailQuery = useWorshipSongDetailQuery(
    lyricsSongId,
    Boolean(lyricsSongId) && lyricsFromList === null,
  );
  const lyricsSong = lyricsFromList ?? songDetailQuery.data ?? null;

  const updateSongMutation = useUpdateWorshipSongMutation();
  const reorderMutation = useReorderRepertoireItemsMutation(activeServiceId ?? 'none');
  const removeItemMutation = useRemoveRepertoireItemMutation(activeServiceId ?? 'none');

  function notifySuccess(message: string) {
    setErrorBanner(null);
    setFeedbackMessage(message);
  }

  async function handleCopyWhatsApp() {
    const detail = serviceDetailQuery.data;
    if (!detail) return;
    const text = formatRepertoireForWhatsApp(detail);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedServiceId(detail.serviceId);
      notifySuccess('Repertório copiado para o WhatsApp!');
      setTimeout(() => setCopiedServiceId(null), 2000);
    } catch {
      setErrorBanner('Não foi possível copiar para a área de transferência.');
    }
  }

  async function handleMoveItem(index: number, direction: -1 | 1) {
    const detail = serviceDetailQuery.data;
    if (!detail) return;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= detail.items.length) return;

    const ids = detail.items.map((item) => item.id);
    const current = ids[index]!;
    ids[index] = ids[nextIndex]!;
    ids[nextIndex] = current;

    try {
      await reorderMutation.mutateAsync({ itemIds: ids });
      notifySuccess('Ordem do repertório atualizada.');
    } catch (error) {
      setErrorBanner(getRepertoireErrorMessage(error, 'Não foi possível reordenar os itens.'));
    }
  }

  async function handleRemoveItem(itemId: string) {
    try {
      await removeItemMutation.mutateAsync(itemId);
      notifySuccess('Música removida do culto.');
    } catch (error) {
      setErrorBanner(getRepertoireErrorMessage(error, 'Não foi possível remover a música.'));
    }
  }

  async function handleToggleSongActive(song: WorshipSongDto) {
    try {
      await updateSongMutation.mutateAsync({
        songId: song.id,
        input: { isActive: !song.isActive },
      });
      notifySuccess(
        song.isActive ? 'Música arquivada no catálogo.' : 'Música reativada no catálogo.',
      );
    } catch (error) {
      setErrorBanner(
        getRepertoireErrorMessage(error, 'Não foi possível atualizar o status da música.'),
      );
    }
  }

  if (myTeamQuery.isLoading) {
    return (
      <AppShell>
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted">
            Carregando permissões do ministério de louvor...
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  if (!canViewRepertoire) {
    return (
      <AppShell>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Repertório de Louvor</CardTitle>
            <CardDescription>
              Este módulo é exclusivo para integrantes ativos do Ministério de Louvor.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              Peça ao líder de louvor da igreja para incluir o seu cadastro na equipe antes de
              acessar o catálogo de músicas e repertórios dos cultos.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/profile"
                className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover"
              >
                Completar meu perfil
              </Link>
              <Link
                to="/worship/team"
                className="inline-flex h-10 items-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-muted"
              >
                Ver Equipe de Louvor
              </Link>
            </div>
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const tags = tagsQuery.data?.data ?? [];
  const activeSongs = activeSongsQuery.data?.data ?? [];
  const catalogSongs = catalogSongsQuery.data?.data ?? [];
  const migratedCount = catalogSongs.filter((song) => song.hasChordChart).length;
  const filteredCatalogSongs =
    catalogChartFilter === 'with-chart'
      ? catalogSongs.filter((song) => song.hasChordChart)
      : catalogChartFilter === 'without-chart'
        ? catalogSongs.filter((song) => !song.hasChordChart)
        : catalogSongs;
  const detail = serviceDetailQuery.data ?? null;

  return (
    <AppShell>
      <WorshipSubNav />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-3xl">
              Repertório de Louvor
            </h1>
            <p className="text-sm text-muted">
              Canções da igreja, memória de tom por ministro e repertório de cada culto.
            </p>
          </div>
        </div>

        {feedbackMessage ? <Alert variant="success">{feedbackMessage}</Alert> : null}
        {errorBanner ? <Alert variant="danger">{errorBanner}</Alert> : null}

        <div className="flex gap-2 border-b border-border pb-2" role="tablist">
          <Button
            role="tab"
            aria-selected={activeTab === 'services'}
            variant={activeTab === 'services' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('services')}
          >
            <ListMusic className="h-4 w-4" aria-hidden="true" />
            <span>Repertório dos Cultos</span>
          </Button>
          <Button
            role="tab"
            aria-selected={activeTab === 'catalog'}
            variant={activeTab === 'catalog' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('catalog')}
          >
            <Music className="h-4 w-4" aria-hidden="true" />
            <span>Catálogo de Músicas</span>
          </Button>
        </div>

        {activeTab === 'services' ? (
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle as="h2" className="text-base">
                      Cultos disponíveis
                    </CardTitle>
                    <CardDescription>
                      Selecione um culto para acompanhar ou montar o repertório.
                    </CardDescription>
                  </div>
                  {monthOptions.length > 0 ? (
                    <select
                      aria-label="Filtrar cultos por mês"
                      value={selectedMonthKey}
                      onChange={(e) => setSelectedMonthKey(e.target.value)}
                      className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <option value="ALL">Todos os meses</option>
                      {monthOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent>
                {servicesQuery.isLoading ? (
                  <p className="text-sm text-muted">Carregando cultos...</p>
                ) : filteredServices.length === 0 ? (
                  <p className="text-sm text-muted">
                    {canManage
                      ? 'Nenhum culto cadastrado nas escalas ainda. Crie os cultos em Escalas.'
                      : 'Nenhum culto publicado disponível ainda. Assim que a escala for publicada, você poderá montar ou consultar os repertórios.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {filteredServices.map((svc) => {
                      const isSelected = svc.serviceId === activeServiceId;
                      const isMyService =
                        Boolean(myMembership?.id) &&
                        svc.ministers.some((m) => m.teamMemberId === myMembership?.id);

                      return (
                        <button
                          key={svc.serviceId}
                          type="button"
                          onClick={() => setExplicitServiceId(svc.serviceId)}
                          className={`flex flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors ${
                            isSelected
                              ? 'border-primary bg-success-bg/50'
                              : 'border-border bg-surface hover:border-primary'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-ink">{svc.title}</p>
                              <p className="text-xs text-muted">
                                {formatRepertoireServiceDatePtBr(svc.serviceDate)} às{' '}
                                {svc.startTime}
                              </p>
                            </div>
                            <Badge variant="outline">
                              {svc.itemCount} {svc.itemCount === 1 ? 'música' : 'músicas'}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {isMyService ? <Badge variant="primary">Você ministra</Badge> : null}
                            {svc.scheduleStatus === WorshipScheduleStatus.COLLECTING ? (
                              <Badge variant="warning">Escala em coleta</Badge>
                            ) : null}
                            {svc.ministers.length > 0 ? (
                              <span className="truncate text-xs text-muted">
                                Min.: {svc.ministers.map((m) => m.memberName).join(', ')}
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {activeServiceId ? (
              <Card>
                {serviceDetailQuery.isLoading || !detail ? (
                  <CardContent className="py-8 text-center text-sm text-muted">
                    Carregando repertório do culto...
                  </CardContent>
                ) : (
                  <>
                    <CardHeader className="border-b border-border pb-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle as="h2" className="text-base">
                              {detail.title}
                            </CardTitle>
                            <Badge variant={detail.canEdit ? 'primary' : 'secondary'}>
                              {detail.canEdit ? 'Você pode editar' : 'Somente consulta'}
                            </Badge>
                          </div>
                          <CardDescription>
                            {formatRepertoireServiceDatePtBr(detail.serviceDate)} às{' '}
                            {detail.startTime}
                            {detail.ministers.length > 0
                              ? ` · Ministro(s): ${detail.ministers.map((m) => m.memberName).join(', ')}`
                              : ''}
                          </CardDescription>
                          {detail.notes ? (
                            <p className="mt-1 text-xs italic text-muted">
                              Obs. do culto: {detail.notes}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Link
                            to={`/worship/repertoire/services/${detail.serviceId}/charts`}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted"
                          >
                            <Music className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            <span>Cifras / Palco</span>
                          </Link>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              void handleCopyWhatsApp();
                            }}
                          >
                            {copiedServiceId === detail.serviceId ? (
                              <Check className="h-4 w-4 text-success" aria-hidden="true" />
                            ) : (
                              <Copy className="h-4 w-4" aria-hidden="true" />
                            )}
                            <span>Copiar p/ WhatsApp</span>
                          </Button>
                          {detail.canEdit ? (
                            <Button
                              size="sm"
                              onClick={() => {
                                setEditingItem(null);
                                setItemSheetOpen(true);
                              }}
                            >
                              <Plus className="h-4 w-4" aria-hidden="true" />
                              <span>Adicionar música</span>
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="pt-4">
                      {detail.items.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted">
                          Nenhuma música adicionada a este culto ainda.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-3">
                          {detail.items.map((item, index) => (
                            <div
                              key={item.id}
                              className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3.5"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex min-w-0 items-start gap-2.5">
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-ink">
                                    {item.position}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="text-sm font-semibold text-ink">{item.title}</p>
                                      {item.artist ? (
                                        <span className="text-xs text-muted">— {item.artist}</span>
                                      ) : null}
                                      {item.musicalKey ? (
                                        <Badge variant="primary">Tom: {item.musicalKey}</Badge>
                                      ) : null}
                                    </div>
                                    {item.openingLine ? (
                                      <p className="mt-0.5 text-xs italic text-muted">
                                        “{item.openingLine}”
                                      </p>
                                    ) : null}
                                    {item.ministerName || item.notes ? (
                                      <p className="mt-1 text-xs text-muted">
                                        {item.ministerName ? `Ministro: ${item.ministerName}` : ''}
                                        {item.ministerName && item.notes ? ' · ' : ''}
                                        {item.notes ? `Obs.: ${item.notes}` : ''}
                                      </p>
                                    ) : null}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1">
                                  <Link
                                    to={`/worship/repertoire/songs/${item.songId}/chart${
                                      item.musicalKey
                                        ? `?key=${encodeURIComponent(item.musicalKey)}`
                                        : ''
                                    }`}
                                    className="inline-flex h-8 items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2.5 text-xs font-medium text-primary hover:bg-primary/10"
                                  >
                                    <Music className="h-3 w-3" aria-hidden="true" />
                                    <span>{item.hasChordChart ? 'Ver cifra' : 'Criar cifra'}</span>
                                  </Link>
                                  {item.chordChartUrl ? (
                                    <a
                                      href={item.chordChartUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-ink hover:bg-surface-muted"
                                    >
                                      <span>Cifra</span>
                                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                    </a>
                                  ) : null}
                                  {item.referenceUrl ? (
                                    <a
                                      href={item.referenceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-ink hover:bg-surface-muted"
                                    >
                                      <span>Referência</span>
                                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                    </a>
                                  ) : null}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setLyricsSongId(item.songId)}
                                  >
                                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Ver letra</span>
                                  </Button>
                                </div>
                              </div>

                              {item.recentRepetitions.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {item.recentRepetitions.map((rep) => (
                                    <Badge key={rep.serviceId} variant="warning">
                                      <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />
                                      {formatRepetitionAlertPtBr(rep)}
                                    </Badge>
                                  ))}
                                </div>
                              ) : null}

                              {detail.canEdit ? (
                                <div className="flex flex-wrap items-center justify-end gap-1 border-t border-border pt-2">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    aria-label={`Subir ${item.title}`}
                                    disabled={index === 0 || reorderMutation.isPending}
                                    onClick={() => {
                                      void handleMoveItem(index, -1);
                                    }}
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    aria-label={`Descer ${item.title}`}
                                    disabled={
                                      index === detail.items.length - 1 || reorderMutation.isPending
                                    }
                                    onClick={() => {
                                      void handleMoveItem(index, 1);
                                    }}
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    aria-label={`Editar ${item.title} no culto`}
                                    onClick={() => {
                                      setEditingItem(item);
                                      setItemSheetOpen(true);
                                    }}
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    <span>Editar</span>
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    aria-label={`Remover ${item.title} do culto`}
                                    disabled={removeItemMutation.isPending}
                                    onClick={() => {
                                      void handleRemoveItem(item.id);
                                    }}
                                  >
                                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                                    <span className="text-danger">Remover</span>
                                  </Button>
                                </div>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </>
                )}
              </Card>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle as="h2" className="text-base">
                      Catálogo de músicas
                    </CardTitle>
                    <CardDescription>
                      Busque por título, artista ou primeira frase da canção.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canManage ? (
                      <Button variant="outline" size="sm" onClick={() => setTagsManagerOpen(true)}>
                        <Tag className="h-4 w-4" aria-hidden="true" />
                        <span>Gerenciar tags</span>
                      </Button>
                    ) : null}
                    {canAuthorCatalog ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditingSong(null);
                          setSongEditorOpen(true);
                        }}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Nova música</span>
                      </Button>
                    ) : null}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="relative sm:col-span-2">
                    <Search
                      className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted"
                      aria-hidden="true"
                    />
                    <Input
                      aria-label="Buscar no catálogo de músicas"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Buscar título, artista ou 1ª frase..."
                      className="pl-9"
                    />
                  </div>
                  <select
                    aria-label="Filtrar catálogo por tag"
                    value={catalogTagId}
                    onChange={(e) => setCatalogTagId(e.target.value)}
                    className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <option value="">Todas as tags</option>
                    {tags.map((tag) => (
                      <option key={tag.id} value={tag.id}>
                        {tag.name}
                      </option>
                    ))}
                  </select>
                </div>

                {canManage ? (
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['true', 'Ativas'],
                        ['false', 'Arquivadas'],
                        ['all', 'Todas'],
                      ] as const
                    ).map(([value, label]) => (
                      <Button
                        key={value}
                        size="sm"
                        variant={catalogActiveFilter === value ? 'primary' : 'outline'}
                        onClick={() => setCatalogActiveFilter(value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['all', 'Qualquer cifra'],
                        ['with-chart', 'Com cifra própria'],
                        ['without-chart', 'Sem cifra própria'],
                      ] as const
                    ).map(([value, label]) => (
                      <Button
                        key={value}
                        size="sm"
                        variant={catalogChartFilter === value ? 'secondary' : 'outline'}
                        onClick={() => setCatalogChartFilter(value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                  {catalogSongs.length > 0 ? (
                    <Badge variant="outline">
                      {migratedCount} de {catalogSongs.length} com cifra própria
                    </Badge>
                  ) : null}
                </div>

                {catalogSongsQuery.isLoading ? (
                  <p className="py-6 text-center text-sm text-muted">Carregando músicas...</p>
                ) : filteredCatalogSongs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted">
                    Nenhuma música encontrada com os filtros atuais.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {filteredCatalogSongs.map((song) => {
                      const canEditSong = canAuthorCatalog && (canManage || song.isActive);
                      return (
                        <div
                          key={song.id}
                          className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-semibold text-ink">{song.title}</p>
                                {song.artist ? (
                                  <span className="text-xs text-muted">— {song.artist}</span>
                                ) : null}
                                {!song.isActive ? <Badge variant="warning">Arquivada</Badge> : null}
                              </div>
                              {song.openingLine ? (
                                <p className="mt-0.5 text-xs italic text-muted">
                                  “{song.openingLine}”
                                </p>
                              ) : null}
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              {song.chordChartUrl ? (
                                <a
                                  href={song.chordChartUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-ink hover:bg-surface-muted"
                                >
                                  <span>Cifra</span>
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              ) : null}
                              {song.referenceUrl ? (
                                <a
                                  href={song.referenceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-ink hover:bg-surface-muted"
                                >
                                  <span>Referência</span>
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              ) : null}
                              <Link
                                to={`/worship/repertoire/songs/${song.id}/chart`}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2.5 text-xs font-medium text-primary hover:bg-primary/10"
                              >
                                <Music className="h-3 w-3" aria-hidden="true" />
                                <span>{song.hasChordChart ? 'Ver cifra' : 'Criar cifra'}</span>
                              </Link>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setLyricsSongId(song.id)}
                              >
                                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Ver letra</span>
                              </Button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {song.defaultKey ? (
                              <Badge variant="primary">Padrão: {song.defaultKey}</Badge>
                            ) : null}
                            {song.frequentKeys.map((key) => (
                              <Badge key={key} variant="secondary">
                                {key}
                              </Badge>
                            ))}
                            {song.ministerKeys.map((entry) => (
                              <Badge key={entry.id} variant="outline">
                                {entry.ministerName}: {entry.preferredKey}
                              </Badge>
                            ))}
                            {song.tags.map((tag) => (
                              <Badge key={tag.id} variant="outline">
                                {tag.name}
                              </Badge>
                            ))}
                          </div>

                          {canEditSong || canManage ? (
                            <div className="flex flex-wrap justify-end gap-1.5 border-t border-border pt-2">
                              {canEditSong ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setEditingSong(song);
                                    setSongEditorOpen(true);
                                  }}
                                >
                                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Editar</span>
                                </Button>
                              ) : null}
                              {canManage ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={updateSongMutation.isPending}
                                  onClick={() => {
                                    void handleToggleSongActive(song);
                                  }}
                                >
                                  {song.isActive ? (
                                    <>
                                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Arquivar</span>
                                    </>
                                  ) : (
                                    <>
                                      <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Reativar</span>
                                    </>
                                  )}
                                </Button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <SongEditorSheet
        isOpen={songEditorOpen}
        song={editingSong}
        tags={tags}
        canAuthorTags={canAuthorCatalog}
        onClose={() => {
          setSongEditorOpen(false);
          setEditingSong(null);
        }}
        onSaved={notifySuccess}
      />

      <SongLyricsSheet
        song={lyricsSong}
        isLoading={Boolean(lyricsSongId) && lyricsSong === null && songDetailQuery.isLoading}
        onClose={() => setLyricsSongId(null)}
      />

      <TagsManagerSheet
        isOpen={tagsManagerOpen}
        tags={tags}
        onClose={() => setTagsManagerOpen(false)}
        onFeedback={notifySuccess}
      />

      {detail ? (
        <RepertoireItemSheet
          isOpen={itemSheetOpen}
          service={detail}
          editingItem={editingItem}
          songs={activeSongs}
          tags={tags}
          onClose={() => {
            setItemSheetOpen(false);
            setEditingItem(null);
          }}
          onSaved={notifySuccess}
        />
      ) : null}
    </AppShell>
  );
}
