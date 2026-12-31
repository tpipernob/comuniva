import {
  MUSICAL_KEYS,
  hasActiveChartCustomization,
  type ChartCustomizationConfig,
  type CreateWorshipSongTablatureInput,
  type MusicalKey,
  type WorshipSongTablatureDto,
} from '@comuniva/shared';
import {
  ArrowLeft,
  ClipboardPaste,
  Edit3,
  ExternalLink,
  Globe,
  Guitar,
  History,
  Maximize2,
  Music2,
} from 'lucide-react';
import { Suspense, lazy, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChartEditor } from './chart-editor';
import { ChartImportModal, type ImportedChartDraft } from './chart-import-modal';
import { ChartRevisionsSheet } from './chart-revisions-sheet';
import { ChartViewer, type ChartViewerActiveTab } from './chart-viewer';
import { PdfExportPopover } from './pdf-export-popover';
import { exportSongChartPdf } from './pdf-exporter';
import { useChartPreferences } from './preferences';
import { StageModeView } from './stage-mode-view';
import { TablatureViewer } from './tablature-viewer';
import {
  useCreateSongTablatureMutation,
  useDeleteSongChartCustomizationMutation,
  useDeleteSongTablatureMutation,
  useReorderSongTablaturesMutation,
  useSongChartQuery,
  useUpdateSongTablatureMutation,
  useUpsertSongChartCustomizationMutation,
} from './worship-chord-editor-hooks';

const TablatureEditorModal = lazy(() =>
  import('./tablature-editor-modal').then((m) => ({ default: m.TablatureEditorModal })),
);

function parseQueryKey(raw: string | null): MusicalKey | null {
  if (!raw) return null;
  return (MUSICAL_KEYS as readonly string[]).includes(raw) ? (raw as MusicalKey) : null;
}

export function SongChartPage() {
  const { songId } = useParams<{ songId: string }>();
  const [searchParams] = useSearchParams();
  const queryKeyParam = parseQueryKey(searchParams.get('key'));
  const initialTabParam: ChartViewerActiveTab =
    searchParams.get('tab') === 'tabs' ? 'tabs' : 'chart';

  const chartQuery = useSongChartQuery(songId);
  const saveCustomizationMutation = useUpsertSongChartCustomizationMutation();
  const deleteCustomizationMutation = useDeleteSongChartCustomizationMutation();
  const createTablatureMutation = useCreateSongTablatureMutation(songId ?? '');
  const updateTablatureMutation = useUpdateSongTablatureMutation(songId ?? '');
  const deleteTablatureMutation = useDeleteSongTablatureMutation(songId ?? '');
  const reorderTablaturesMutation = useReorderSongTablaturesMutation(songId ?? '');
  const { prefs, updatePref } = useChartPreferences();
  const [activeTab, setActiveTab] = useState<ChartViewerActiveTab>(initialTabParam);
  const [targetKey, setTargetKey] = useState<MusicalKey | null>(queryKeyParam);
  const [capoOverride, setCapoOverride] = useState<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [useCustomVersion, setUseCustomVersion] = useState(true);
  const [includeCustomInPdf, setIncludeCustomInPdf] = useState(true);
  const [includeTablaturesInPdf, setIncludeTablaturesInPdf] = useState(false);
  const [tabEditorOpen, setTabEditorOpen] = useState(false);
  const [editingTablature, setEditingTablature] = useState<WorshipSongTablatureDto | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importInitialTab, setImportInitialTab] = useState<'url' | 'paste' | 'file'>('url');
  const [importedDraft, setImportedDraft] = useState<ImportedChartDraft | null>(null);
  const [draftRevision, setDraftRevision] = useState(0);
  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [stageModeOpen, setStageModeOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (chartQuery.isLoading) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-5xl items-center justify-center p-6 text-sm text-muted">
        Carregando cifra...
      </div>
    );
  }

  if (chartQuery.isError || !chartQuery.data) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-4 p-6">
        <Link
          to="/worship/repertoire"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Voltar ao Repertório</span>
        </Link>
        <Alert variant="danger">
          {chartQuery.error instanceof Error
            ? chartQuery.error.message
            : 'Não foi possível carregar esta cifra.'}
        </Alert>
      </div>
    );
  }

  const { song, chart, customization, tablatures = [] } = chartQuery.data;
  const activeKey = targetKey ?? queryKeyParam ?? chart?.originalKey ?? song.defaultKey;
  const activeCapo = capoOverride ?? chart?.capo ?? 0;
  const hasActiveCustom = hasActiveChartCustomization(customization?.config ?? null);
  const isSavingCustom =
    saveCustomizationMutation.isPending || deleteCustomizationMutation.isPending;
  const isMutatingTablature =
    createTablatureMutation.isPending ||
    updateTablatureMutation.isPending ||
    deleteTablatureMutation.isPending ||
    reorderTablaturesMutation.isPending;

  async function handleSaveTablature(input: CreateWorshipSongTablatureInput) {
    if (editingTablature) {
      await updateTablatureMutation.mutateAsync({
        tablatureId: editingTablature.id,
        input,
      });
      setStatusMessage('Tablatura atualizada com sucesso.');
    } else {
      await createTablatureMutation.mutateAsync(input);
      setStatusMessage('Tablatura adicionada com sucesso.');
    }
    setTabEditorOpen(false);
    setEditingTablature(null);
  }

  async function handleDeleteTablature(tab: WorshipSongTablatureDto) {
    await deleteTablatureMutation.mutateAsync(tab.id);
    setStatusMessage('Tablatura removida.');
  }

  async function handleReorderTablatures(orderedIds: string[]) {
    await reorderTablaturesMutation.mutateAsync({ tablatureIds: orderedIds });
  }

  async function handleSaveCustomization(config: ChartCustomizationConfig) {
    if (!songId) return;
    await saveCustomizationMutation.mutateAsync({ songId, input: { config } });
    setIsCustomizing(false);
    setUseCustomVersion(true);
    setStatusMessage('Personalização salva na sua conta.');
  }

  async function handleResetCustomization() {
    if (!songId) return;
    await deleteCustomizationMutation.mutateAsync(songId);
    setIsCustomizing(false);
    setStatusMessage('Personalização removida. Exibindo a cifra original.');
  }

  async function handleAcknowledgeOutdated() {
    if (!songId || !customization) return;
    await saveCustomizationMutation.mutateAsync({
      songId,
      input: { config: customization.config },
    });
    setStatusMessage('Personalização mantida para a versão atual da cifra.');
  }

  async function handleExportPdf() {
    if (!chart) return;
    setIsExportingPdf(true);
    try {
      await exportSongChartPdf({
        title: song.title,
        artist: song.artist,
        contentChordPro: chart.contentChordPro,
        originalKey: chart.originalKey,
        targetKey: activeKey,
        capo: activeCapo,
        bpm: chart.bpm,
        timeSignature: chart.timeSignature,
        viewMode: prefs.viewMode,
        columns: prefs.pdfColumns,
        accidental: prefs.accidental,
        showTabs: prefs.showTabs,
        customizationConfig: includeCustomInPdf ? (customization?.config ?? null) : null,
        tablatures,
        includeTablatures: includeTablaturesInPdf,
        tablaturesOnly: activeTab === 'tabs' && tablatures.length > 0,
      });
    } finally {
      setIsExportingPdf(false);
    }
  }

  function handleImportedDraft(draft: ImportedChartDraft) {
    setImportedDraft(draft);
    setDraftRevision((prev) => prev + 1);
    setIsEditing(true);
  }

  return (
    <div className="min-h-dvh bg-bg pb-12">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/worship/repertoire"
              aria-label="Voltar ao Repertório"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-bg text-ink hover:bg-surface-muted"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-ink">{song.title}</h1>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                {song.artist ? <span>{song.artist}</span> : null}
                {chart?.originalKey ? (
                  <Badge variant="outline">Original: {chart.originalKey}</Badge>
                ) : null}
                {chart?.bpm ? <Badge variant="secondary">{chart.bpm} BPM</Badge> : null}
                {chart?.timeSignature ? (
                  <Badge variant="secondary">{chart.timeSignature}</Badge>
                ) : null}
                {chart ? <Badge variant="outline">v{chart.version}</Badge> : null}
              </div>
            </div>
          </div>

          {!isEditing && chart ? (
            <div className="flex flex-wrap items-center gap-2">
              {song.referenceUrl ? (
                <a
                  href={song.referenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-bg px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
                >
                  <span>Ouvir referência</span>
                  <ExternalLink className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                </a>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRevisionsOpen(true)}
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Histórico</span>
              </Button>
              <PdfExportPopover
                buttonLabel="Baixar PDF"
                isExporting={isExportingPdf}
                pdfColumns={prefs.pdfColumns}
                onPdfColumnsChange={(cols) => updatePref('pdfColumns', cols)}
                hideColumnsSelector={activeTab === 'tabs' && tablatures.length > 0}
                showCustomizationToggle={activeTab === 'chart' && hasActiveCustom}
                includeCustomizations={includeCustomInPdf}
                onIncludeCustomizationsChange={setIncludeCustomInPdf}
                showTablaturesToggle={activeTab === 'chart' && tablatures.length > 0}
                includeTablatures={includeTablaturesInPdf}
                onIncludeTablaturesChange={setIncludeTablaturesInPdf}
                onExport={handleExportPdf}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setStageModeOpen(true)}
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Modo Palco</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setImportedDraft(null);
                  setIsEditing(true);
                }}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Editar</span>
              </Button>
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-5">
        {statusMessage ? (
          <Alert variant="success" onClick={() => setStatusMessage(null)}>
            {statusMessage}
          </Alert>
        ) : null}

        {isEditing ? (
          <ChartEditor
            key={importedDraft ? `draft-${draftRevision}` : `v${chart?.version ?? 0}`}
            detail={chartQuery.data}
            initialDraft={importedDraft}
            onCancel={() => {
              setImportedDraft(null);
              setIsEditing(false);
            }}
            onSaved={(msg) => {
              setImportedDraft(null);
              setIsEditing(false);
              setStatusMessage(msg);
            }}
            onOpenImport={() => {
              setImportInitialTab('url');
              setImportModalOpen(true);
            }}
            onReloadLatest={() => {
              setImportedDraft(null);
              void chartQuery.refetch();
            }}
          />
        ) : !chart ? (
          <div className="flex flex-col gap-4">
            {activeTab === 'tabs' ? (
              <>
                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveTab('chart')}
                  >
                    Voltar para criação da cifra
                  </Button>
                </div>
                <TablatureViewer
                  tablatures={tablatures}
                  songOriginalKey={song.defaultKey}
                  targetKey={activeKey}
                  capo={activeCapo}
                  accidental={prefs.accidental}
                  fontSize={prefs.fontSize}
                  onAddTablature={() => {
                    setEditingTablature(null);
                    setTabEditorOpen(true);
                  }}
                  onEditTablature={(tab) => {
                    setEditingTablature(tab);
                    setTabEditorOpen(true);
                  }}
                  onDeleteTablature={handleDeleteTablature}
                  onReorderTablatures={handleReorderTablatures}
                  isMutating={isMutatingTablature}
                />
              </>
            ) : (
              <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center">
                <Music2 className="h-10 w-10 text-muted" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Esta música ainda não tem uma cifra própria
                  </h2>
                  <p className="mt-1 max-w-md text-sm text-muted">
                    Crie do zero ou importe a primeira versão por URL, Colar Inteligente ou arquivo{' '}
                    <code>.cho/.txt</code>.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    onClick={() => {
                      setImportedDraft(null);
                      setIsEditing(true);
                    }}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                    <span>Criar do zero</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setImportInitialTab('url');
                      setImportModalOpen(true);
                    }}
                  >
                    <Globe className="h-4 w-4" aria-hidden="true" />
                    <span>Importar por URL</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setImportInitialTab('paste');
                      setImportModalOpen(true);
                    }}
                  >
                    <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                    <span>Colar cifra</span>
                  </Button>
                  <Button variant="outline" onClick={() => setActiveTab('tabs')}>
                    <Guitar className="h-4 w-4" aria-hidden="true" />
                    <span>Tablaturas{tablatures.length > 0 ? ` (${tablatures.length})` : ''}</span>
                  </Button>
                  {song.referenceUrl ? (
                    <a
                      href={song.referenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
                    >
                      <span>Ouvir referência</span>
                      <ExternalLink className="h-4 w-4 text-muted" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        ) : (
          <ChartViewer
            contentChordPro={chart.contentChordPro}
            originalKey={chart.originalKey}
            targetKey={activeKey}
            onTargetKeyChange={setTargetKey}
            capo={activeCapo}
            onCapoChange={setCapoOverride}
            viewMode={prefs.viewMode}
            onViewModeChange={(mode) => updatePref('viewMode', mode)}
            activeTab={activeTab}
            onActiveTabChange={setActiveTab}
            tablatures={tablatures}
            onAddTablature={() => {
              setEditingTablature(null);
              setTabEditorOpen(true);
            }}
            onEditTablature={(tab) => {
              setEditingTablature(tab);
              setTabEditorOpen(true);
            }}
            onDeleteTablature={handleDeleteTablature}
            onReorderTablatures={handleReorderTablatures}
            isMutatingTablature={isMutatingTablature}
            columns={prefs.columns}
            onColumnsChange={(cols) => updatePref('columns', cols)}
            fontSize={prefs.fontSize}
            onFontSizeChange={(size) => updatePref('fontSize', size)}
            accidental={prefs.accidental}
            onAccidentalChange={(pref) => updatePref('accidental', pref)}
            showTabs={prefs.showTabs}
            onShowTabsChange={(show) => updatePref('showTabs', show)}
            customizationConfig={customization?.config ?? null}
            useCustomVersion={useCustomVersion}
            onUseCustomVersionChange={setUseCustomVersion}
            isCustomizing={isCustomizing}
            onStartCustomizing={() => setIsCustomizing(true)}
            onSaveCustomization={handleSaveCustomization}
            onCancelCustomizing={() => setIsCustomizing(false)}
            onResetCustomization={handleResetCustomization}
            isSavingCustomization={isSavingCustom}
            isOutdatedCustomization={Boolean(customization?.isOutdated)}
            onAcknowledgeOutdated={handleAcknowledgeOutdated}
          />
        )}
      </main>

      <ChartImportModal
        isOpen={importModalOpen}
        defaultUrl={chart?.sourceUrl ?? null}
        initialTab={importInitialTab}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportedDraft}
      />

      {songId ? (
        <ChartRevisionsSheet
          isOpen={revisionsOpen}
          songId={songId}
          currentVersion={chart?.version ?? null}
          onClose={() => setRevisionsOpen(false)}
          onRestored={() => setStatusMessage('Versão anterior restaurada com sucesso.')}
        />
      ) : null}

      {tabEditorOpen ? (
        <Suspense fallback={null}>
          <TablatureEditorModal
            isOpen={tabEditorOpen}
            initialTablature={editingTablature}
            defaultBaseKey={chart?.originalKey ?? song.defaultKey}
            isSaving={createTablatureMutation.isPending || updateTablatureMutation.isPending}
            onClose={() => {
              setTabEditorOpen(false);
              setEditingTablature(null);
            }}
            onSave={handleSaveTablature}
          />
        </Suspense>
      ) : null}

      {stageModeOpen && chart ? (
        <StageModeView
          items={[
            {
              id: song.id,
              title: song.title,
              artist: song.artist,
              contentChordPro: chart.contentChordPro,
              originalKey: chart.originalKey,
              targetKey: activeKey,
              capo: activeCapo,
              customization: customization ?? null,
              tablatures,
            },
          ]}
          initialTab={activeTab}
          viewMode={prefs.viewMode}
          columns={prefs.columns}
          fontSize={Math.max(16, prefs.fontSize)}
          accidental={prefs.accidental}
          showTabs={prefs.showTabs}
          autoScrollSpeed={prefs.autoScrollSpeed}
          onFontSizeChange={(size) => updatePref('fontSize', size)}
          onAutoScrollSpeedChange={(speed) => updatePref('autoScrollSpeed', speed)}
          onSaveCustomization={async (_songId, config) => handleSaveCustomization(config)}
          onResetCustomization={async () => handleResetCustomization()}
          isSavingCustomization={isSavingCustom}
          onClose={() => setStageModeOpen(false)}
        />
      ) : null}
    </div>
  );
}
