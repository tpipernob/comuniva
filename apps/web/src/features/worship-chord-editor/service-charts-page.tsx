import { hasActiveChartCustomization, type ChartCustomizationConfig } from '@comuniva/shared';
import { ArrowLeft, ExternalLink, Maximize2, Music2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { ChartViewer, type ChartViewerActiveTab } from './chart-viewer';
import { PdfExportPopover } from './pdf-export-popover';
import { exportServiceChartsPdf } from './pdf-exporter';
import { useChartPreferences } from './preferences';
import { StageModeView } from './stage-mode-view';
import {
  useDeleteSongChartCustomizationMutation,
  useServiceChartsQuery,
  useUpsertSongChartCustomizationMutation,
} from './worship-chord-editor-hooks';

export function ServiceChartsPage() {
  const { serviceId } = useParams<{ serviceId: string }>();
  const serviceQuery = useServiceChartsQuery(serviceId);
  const saveCustomizationMutation = useUpsertSongChartCustomizationMutation();
  const deleteCustomizationMutation = useDeleteSongChartCustomizationMutation();
  const { prefs, updatePref } = useChartPreferences();
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<ChartViewerActiveTab>('chart');
  const [stageModeOpen, setStageModeOpen] = useState(false);
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [useCustomVersion, setUseCustomVersion] = useState(true);
  const [includeCustomInPdf, setIncludeCustomInPdf] = useState(true);
  const [includeTablaturesInPdf, setIncludeTablaturesInPdf] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  useEffect(() => {
    setIsCustomizing(false);
  }, [activeIndex]);

  if (serviceQuery.isLoading) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-5xl items-center justify-center p-6 text-sm text-muted">
        Carregando cifras do culto...
      </div>
    );
  }

  if (serviceQuery.isError || !serviceQuery.data) {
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
          {serviceQuery.error instanceof Error
            ? serviceQuery.error.message
            : 'Não foi possível carregar as cifras deste culto.'}
        </Alert>
      </div>
    );
  }

  const service = serviceQuery.data;
  const activeItem = service.items[activeIndex] ?? service.items[0] ?? null;
  const anyItemHasCustom = service.items.some((item) =>
    hasActiveChartCustomization(item.customization?.config ?? null),
  );
  const anyItemHasTablatures = service.items.some((item) => (item.tablatures?.length ?? 0) > 0);
  const isSavingCustom =
    saveCustomizationMutation.isPending || deleteCustomizationMutation.isPending;

  const stageItems = service.items
    .filter((item) => item.chart !== null)
    .map((item) => ({
      id: item.songId,
      title: `${item.position}. ${item.title}`,
      artist: item.artist,
      contentChordPro: item.chart!.contentChordPro,
      originalKey: item.chart!.originalKey,
      targetKey: item.musicalKey ?? item.chart!.originalKey,
      capo: item.chart!.capo,
      customization: item.customization ?? null,
      tablatures: item.tablatures ?? [],
    }));

  const stageInitialIndex = activeItem
    ? Math.max(
        0,
        stageItems.findIndex((s) => s.id === activeItem.songId),
      )
    : 0;

  async function handleSaveCustomization(songId: string, config: ChartCustomizationConfig) {
    await saveCustomizationMutation.mutateAsync({ songId, input: { config } });
    setIsCustomizing(false);
    setUseCustomVersion(true);
  }

  async function handleResetCustomization(songId: string) {
    await deleteCustomizationMutation.mutateAsync(songId);
    setIsCustomizing(false);
  }

  async function handleExportBooklet() {
    setIsExportingPdf(true);
    try {
      await exportServiceChartsPdf({
        service,
        viewMode: prefs.viewMode,
        columns: prefs.pdfColumns,
        accidental: prefs.accidental,
        showTabs: prefs.showTabs,
        includeCustomizations: includeCustomInPdf,
        includeTablatures: includeTablaturesInPdf,
      });
    } finally {
      setIsExportingPdf(false);
    }
  }

  return (
    <div className="min-h-dvh bg-bg pb-12">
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
              <h1 className="truncate text-base font-semibold text-ink">{service.title}</h1>
              <p className="text-xs text-muted">
                {service.serviceDate} · {service.startTime}
                {service.ministers.length > 0
                  ? ` · ${service.ministers.map((m) => m.memberName).join(', ')}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PdfExportPopover
              buttonLabel="Baixar PDF do culto"
              disabled={service.items.length === 0}
              isExporting={isExportingPdf}
              pdfColumns={prefs.pdfColumns}
              onPdfColumnsChange={(cols) => updatePref('pdfColumns', cols)}
              showCustomizationToggle={anyItemHasCustom}
              includeCustomizations={includeCustomInPdf}
              onIncludeCustomizationsChange={setIncludeCustomInPdf}
              showTablaturesToggle={anyItemHasTablatures}
              includeTablatures={includeTablaturesInPdf}
              onIncludeTablaturesChange={setIncludeTablaturesInPdf}
              onExport={handleExportBooklet}
            />
            <Button
              type="button"
              size="sm"
              disabled={stageItems.length === 0}
              onClick={() => setStageModeOpen(true)}
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Modo Palco</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-5">
        {service.items.length === 0 ? (
          <Alert>Nenhuma música adicionada ao repertório deste culto ainda.</Alert>
        ) : (
          <>
            {/* Clickable Setlist Index */}
            <nav
              aria-label="Ordem das músicas do culto"
              className="flex gap-2 overflow-x-auto pb-1"
            >
              {service.items.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.itemId}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      'flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                      isActive
                        ? 'border-primary bg-primary text-primary-fg'
                        : 'border-border bg-surface text-ink hover:border-primary',
                    )}
                  >
                    <span className="font-semibold">
                      {item.position}. {item.title}
                    </span>
                    <Badge
                      variant={isActive ? 'secondary' : 'outline'}
                      className={isActive ? 'bg-primary-fg/20 text-primary-fg' : undefined}
                    >
                      {item.musicalKey ?? item.chart?.originalKey ?? '—'}
                    </Badge>
                  </button>
                );
              })}
            </nav>

            {activeItem ? (
              activeItem.chart ? (
                <div className="flex flex-col gap-3">
                  {activeItem.notes || activeItem.referenceUrl ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {activeItem.notes ? (
                        <Alert className="flex-1">
                          <span className="text-xs">
                            <strong>Obs. do culto:</strong> {activeItem.notes}
                          </span>
                        </Alert>
                      ) : (
                        <span />
                      )}
                      {activeItem.referenceUrl ? (
                        <a
                          href={activeItem.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
                        >
                          <span>Ouvir referência</span>
                          <ExternalLink className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                  <ChartViewer
                    contentChordPro={activeItem.chart.contentChordPro}
                    originalKey={activeItem.chart.originalKey}
                    targetKey={activeItem.musicalKey ?? activeItem.chart.originalKey}
                    capo={activeItem.chart.capo}
                    viewMode={prefs.viewMode}
                    onViewModeChange={(mode) => updatePref('viewMode', mode)}
                    activeTab={activeTab}
                    onActiveTabChange={setActiveTab}
                    tablatures={activeItem.tablatures ?? []}
                    tablatureReadOnly
                    tablatureManageLinkTo={`/worship/repertoire/songs/${activeItem.songId}/chart?tab=tabs${
                      activeItem.musicalKey
                        ? `&key=${encodeURIComponent(activeItem.musicalKey)}`
                        : ''
                    }`}
                    columns={prefs.columns}
                    onColumnsChange={(cols) => updatePref('columns', cols)}
                    fontSize={prefs.fontSize}
                    onFontSizeChange={(size) => updatePref('fontSize', size)}
                    accidental={prefs.accidental}
                    onAccidentalChange={(pref) => updatePref('accidental', pref)}
                    showTabs={prefs.showTabs}
                    onShowTabsChange={(show) => updatePref('showTabs', show)}
                    customizationConfig={activeItem.customization?.config ?? null}
                    useCustomVersion={useCustomVersion}
                    onUseCustomVersionChange={setUseCustomVersion}
                    isCustomizing={isCustomizing}
                    onStartCustomizing={() => setIsCustomizing(true)}
                    onSaveCustomization={(config) =>
                      handleSaveCustomization(activeItem.songId, config)
                    }
                    onCancelCustomizing={() => setIsCustomizing(false)}
                    onResetCustomization={() => handleResetCustomization(activeItem.songId)}
                    isSavingCustomization={isSavingCustom}
                    isOutdatedCustomization={Boolean(activeItem.customization?.isOutdated)}
                    onAcknowledgeOutdated={
                      activeItem.customization
                        ? () =>
                            handleSaveCustomization(
                              activeItem.songId,
                              activeItem.customization!.config,
                            )
                        : undefined
                    }
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-surface p-10 text-center">
                  <Music2 className="h-8 w-8 text-muted" aria-hidden="true" />
                  <p className="text-sm font-medium text-ink">
                    “{activeItem.title}” ainda não possui cifra cadastrada.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link
                      to={`/worship/repertoire/songs/${activeItem.songId}/chart${
                        activeItem.musicalKey
                          ? `?key=${encodeURIComponent(activeItem.musicalKey)}`
                          : ''
                      }`}
                      className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:opacity-90"
                    >
                      Criar cifra desta música
                    </Link>
                    {activeItem.referenceUrl ? (
                      <a
                        href={activeItem.referenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-muted"
                      >
                        <span>Ouvir referência</span>
                        <ExternalLink className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </div>
              )
            ) : null}
          </>
        )}
      </main>

      {stageModeOpen && stageItems.length > 0 ? (
        <StageModeView
          items={stageItems}
          initialIndex={stageInitialIndex}
          initialTab={activeTab}
          viewMode={prefs.viewMode}
          columns={prefs.columns}
          fontSize={Math.max(16, prefs.fontSize)}
          accidental={prefs.accidental}
          showTabs={prefs.showTabs}
          autoScrollSpeed={prefs.autoScrollSpeed}
          onFontSizeChange={(size) => updatePref('fontSize', size)}
          onAutoScrollSpeedChange={(speed) => updatePref('autoScrollSpeed', speed)}
          onSaveCustomization={handleSaveCustomization}
          onResetCustomization={handleResetCustomization}
          isSavingCustomization={isSavingCustom}
          onClose={() => setStageModeOpen(false)}
        />
      ) : null}
    </div>
  );
}
