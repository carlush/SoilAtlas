import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Database,
  Droplets,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AiDisclaimerNote,
  AiMarkedBadge,
  formatSoilTypeDisplay,
  isAutoDiagnosis,
} from '@/components/brand/AiMark';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { HelpTip } from '@/components/help/HelpTip';
import { SoilProfileCutaway } from '@/components/instruments/SoilProfileCutaway';
import { VernierPhScale, describePhLevel } from '@/components/instruments/VernierPhScale';
import {
  findMatchingGlossaryTerms,
  getHorizonTopicId,
} from '@/data/helpGlossary';
import { soilDb } from '@/db/soilDb';
import { classifySoilDokuchaev } from '@/science/dokuchaevClassifier';
import {
  computeHorizonStripWidthsPct,
  formatA1Caption,
} from '@/science/horizonUtils';
import { notifyAppToast } from '@/services/appNotifications';
import { useRegisterBackLayer } from '@/services/backNavigation';
import { triggerBackgroundSupabaseSync } from '@/services/supabaseSync';
import { formatDetailedError } from '@/utils/errorFormat';
import { getLevelCopy } from '@/utils/levelLabels';
import {
  EFFERVESCENCE_LABELS,
  GRANULOMETRY_LABELS,
  MOISTURE_LABELS,
  PLOT_ROLE_META,
  STRUCTURE_LABELS,
  canEditPlot,
  formatSpecimenHeader,
  type ExperienceLevel,
  type HorizonLayer,
  type NavTab,
  type Plot,
  type SoilSample,
} from '@/types/soil';

interface JournalPageProps {
  plot: Plot | null;
  samples: SoilSample[];
  experienceLevel?: ExperienceLevel;
  initialSampleId?: string | null;
  onClearInitialSampleId?: () => void;
  onEditSample: (sample: SoilSample) => void;
  onLoadDemo: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}

type FilterMode = 'all' | 'ok' | 'warn' | 'danger';

export const JournalPage: React.FC<JournalPageProps> = ({
  plot,
  samples,
  experienceLevel = 'hobbyist',
  initialSampleId,
  onClearInitialSampleId,
  onEditSample,
  onLoadDemo,
  onNavigate,
}) => {
  const copy = getLevelCopy(experienceLevel);
  const canEdit = canEditPlot(plot);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [query, setQuery] = useState('');
  const [selectedSample, setSelectedSample] = useState<SoilSample | null>(null);
  const [selectedHorizon, setSelectedHorizon] = useState<HorizonLayer | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);

  useRegisterBackLayer(
    selectedSample !== null,
    () => setSelectedSample(null),
    'journal-sample-drawer',
  );

  useEffect(() => {
    if (!initialSampleId) return;
    const target = samples.find((s) => s.id === initialSampleId);
    if (target) {
      setSelectedSample(target);
      setSelectedHorizon(target.horizons[1] ?? target.horizons[0] ?? null);
      onClearInitialSampleId?.();
    }
  }, [initialSampleId, samples, onClearInitialSampleId]);

  const stats = useMemo(() => {
    if (samples.length === 0) {
      return { avgPh: '—', avgHumus: '—', avgBonitet: '—', maxErosion: '—' };
    }
    const avgPh = (
      samples.reduce((acc, s) => acc + s.ph, 0) / samples.length
    ).toFixed(1);
    const avgHumus = (
      samples.reduce((acc, s) => acc + s.humusPct, 0) / samples.length
    ).toFixed(1);
    const avgBonitet = Math.round(
      samples.reduce((acc, s) => acc + s.diagnosis.bonitetScore, 0) /
        samples.length,
    );
    const maxErosion = Math.max(
      ...samples.map((s) => s.usle.soilLossTPerHaYr),
    ).toFixed(1);
    return { avgPh, avgHumus, avgBonitet: String(avgBonitet), maxErosion };
  }, [samples]);

  const filteredSamples = useMemo(() => {
    const q = query.trim().toLowerCase();
    return samples.filter((s) => {
      if (filter !== 'all' && s.diagnosis.stampTone !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.diagnosis.soilType.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q) ||
        String(s.sampleNumber).includes(q)
      );
    });
  }, [samples, filter, query]);

  const openSample = (sample: SoilSample) => {
    setSelectedSample(sample);
    setSelectedHorizon(sample.horizons[1] ?? sample.horizons[0] ?? null);
  };

  const detailDiagnosis = useMemo(() => {
    if (!selectedSample) return null;
    return classifySoilDokuchaev({
      humusPct: selectedSample.humusPct,
      a1ThicknessCm: selectedSample.a1ThicknessCm,
      ph: selectedSample.ph,
      granulometry: selectedSample.granulometry,
      structure: selectedSample.structure,
      effervescence: selectedSample.effervescence,
      carbonatesDepthCm: selectedSample.carbonatesDepthCm,
      hasPodzolDusting: selectedSample.hasPodzolDusting,
      isFloodplain: selectedSample.isFloodplain,
      hasGleying: selectedSample.hasGleying,
      moistureState: selectedSample.moistureState,
      usleLossTPerHaYr: selectedSample.usle.soilLossTPerHaYr,
    });
  }, [selectedSample]);

  return (
    <div className="space-y-5">
      {/* Clean High-Contrast Plot Header */}
      <section className="atlas-surface min-w-0 p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 max-w-2xl flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="specimen-line break-words">
                ПОЛЕВОЙ ЖУРНАЛ · {plot?.locationLabel ?? 'ЛОКАЛЬНАЯ БАЗА'}
              </span>
              {plot?.sharedRole && (
                <StatusBadge
                  label={`Общий · ${PLOT_ROLE_META[plot.sharedRole].label}`}
                  tone={plot.sharedRole === 'editor' ? 'ok' : 'warn'}
                />
              )}
            </div>
            <h1 className="mt-1 break-words text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              {plot?.name ?? 'Участок не выбран'}
            </h1>
            <p className="mt-1.5 break-words text-xs leading-relaxed text-ink-secondary sm:text-sm">
              SoilAtlas помогает отмечать на карте места исследования, сохранять фотографии и
              сравнивать слои почвы.
            </p>
            {plot?.description && (
              <p className="mt-1 break-words text-xs leading-relaxed text-ink-muted">
                {plot.description}
              </p>
            )}
          </div>

          {canEdit ? (
            <button
              type="button"
              onClick={() => onNavigate('capture')}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-sm font-semibold text-ink-onPine transition-transform active:scale-[0.98]"
            >
              <span>{copy.captureAction}</span>
              <ArrowUpRight size={16} strokeWidth={2} className="shrink-0" />
            </button>
          ) : (
            <StatusBadge label="Только просмотр (Наблюдатель)" tone="warn" />
          )}
        </div>

        {/* 4-Column Tabular Summary Grid */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="atlas-recessed min-w-0 p-3">
            <div className="truncate font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
              ПЛОЩАДЬ / ПРОБ
            </div>
            <div className="tabular-mono mt-1 flex flex-wrap items-baseline gap-x-1 text-lg font-bold text-ink-primary sm:text-xl">
              <span>{plot ? `${plot.areaHa.toFixed(1)}` : '—'}</span>
              <span className="text-xs font-medium text-ink-secondary">
                га · {samples.length} т.
              </span>
            </div>
          </div>
          <div className="atlas-recessed min-w-0 p-3">
            <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
              <span className="min-w-0 truncate">{copy.avgPhHeading}</span>
              <HelpTip topic="ph" />
            </div>
            <div className="tabular-mono mt-1 text-lg font-bold text-pine sm:text-xl">
              {stats.avgPh}
            </div>
          </div>
          <div className="atlas-recessed min-w-0 p-3">
            <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
              <span className="min-w-0 truncate">{copy.avgHumusHeading}</span>
              <HelpTip topic="humus" />
            </div>
            <div className="tabular-mono mt-1 text-lg font-bold text-ink-primary sm:text-xl">
              {stats.avgHumus}%
            </div>
          </div>
          <div className="atlas-recessed min-w-0 p-3">
            <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
              <span className="min-w-0 truncate">{copy.avgBonitetHeading}</span>
              <HelpTip topic="bonitet" />
            </div>
            <div className="tabular-mono mt-1 flex flex-wrap items-baseline gap-x-1 text-lg font-bold text-ink-primary sm:text-xl">
              <span>{stats.avgBonitet}</span>
              <span className="text-xs font-medium text-ink-secondary">
                /100 · {stats.maxErosion} т/га
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Pills + Search (only when samples exist) */}
      {samples.length > 0 && (
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Фильтр проб">
            {(
              [
                { id: 'all', label: `Все (${samples.length})` },
                { id: 'ok', label: 'Норма' },
                { id: 'warn', label: 'Внимание' },
                { id: 'danger', label: 'Риск эрозии' },
              ] as const
            ).map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`min-h-[40px] rounded-full border px-3.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-ink-primary bg-ink-primary text-paper'
                      : 'border-hairline bg-card text-ink-secondary hover:border-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-80">
            <Search
              size={15}
              strokeWidth={1.75}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по почве, №, заметке..."
              className="min-h-[42px] w-full rounded-instrument border border-hairline bg-card pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
            />
          </div>
        </section>
      )}

      {/* Clean Empty State or Whole-Card Clickable Specimen Grid */}
      {samples.length === 0 ? (
        <div className="atlas-surface p-6 text-center sm:p-10">
          <div className="specimen-line">ДНЕВНИК ПУСТ · 0 ПРОБ</div>
          <h2 className="mt-2 text-xl font-bold text-ink-primary sm:text-2xl">
            Здесь появятся ваши почвенные пробы
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-secondary">
            Заложите первый разрез вручную или через ИИ-сканер фото — данные
            сохранятся локально в поле и синхронизируются с аккаунтом при сети.
            Либо загрузите готовые учебные пробы для знакомства с приборами.
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
            {canEdit ? (
              <button
                type="button"
                data-tour="empty-add-sample"
                onClick={() => onNavigate('capture')}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-5 text-sm font-semibold text-ink-onPine sm:w-auto"
              >
                <Plus size={17} strokeWidth={2} />
                <span>Добавить первую пробу</span>
              </button>
            ) : (
              <StatusBadge label="Участок открыт только для чтения" tone="warn" />
            )}
            <button
              type="button"
              disabled={loadingDemo}
              onClick={async () => {
                setLoadingDemo(true);
                try {
                  await onLoadDemo();
                } catch (err) {
                  notifyAppToast(
                    'err',
                    `Не удалось загрузить демо-примеры: ${formatDetailedError(err)}`,
                  );
                } finally {
                  setLoadingDemo(false);
                }
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument border border-hairline bg-recessed px-5 text-xs font-semibold text-ink-primary hover:border-pine sm:w-auto"
            >
              <Database size={15} strokeWidth={1.75} className="text-pine" />
              <span>{loadingDemo ? 'Загрузка...' : 'Загрузить демо-примеры'}</span>
            </button>
          </div>
        </div>
      ) : filteredSamples.length === 0 ? (
        <div className="atlas-surface p-8 text-center">
          <div className="specimen-line">СОВПАДЕНИЙ НЕТ</div>
          <p className="mt-2 text-lg font-bold text-ink-primary">
            По данному фильтру пробы не найдены
          </p>
          <p className="mt-1 text-sm text-ink-secondary">
            Сбросьте фильтр или добавьте новую точку разреза.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredSamples.map((sample, idx) => {
            const totalDepth = Math.max(
              100,
              sample.horizons[sample.horizons.length - 1]?.bottomCm ?? 120,
            );
            const phInfo = describePhLevel(sample.ph);
            const stripWidths = computeHorizonStripWidthsPct(
              sample.horizons,
              totalDepth,
            );
            const autoDiag = isAutoDiagnosis(sample.diagnosis);
            const hasAiAutofill = (sample.aiAutofilledFields?.length ?? 0) > 0;

            return (
              <article
                key={sample.id}
                role="button"
                tabIndex={0}
                data-tour={idx === 0 ? 'sample-card' : undefined}
                onClick={() => openSample(sample)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openSample(sample);
                  }
                }}
                className="atlas-surface group flex w-full min-w-0 cursor-pointer flex-col justify-between overflow-hidden p-4 text-left transition-all hover:border-pine active:scale-[0.99] sm:p-5"
              >
                <div className="w-full min-w-0">
                  {/* Top Metadata Line */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="specimen-line min-w-0 break-words">
                      {formatSpecimenHeader(sample)}
                    </span>
                    {sample.munsellCode && (
                      <HelpTip topic="munsell" inlineText={sample.munsellCode} className="shrink-0 font-mono text-[10px]" />
                    )}
                  </div>

                  {/* Title + Subtitle */}
                  <div className="mt-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="break-words text-xl font-bold leading-snug text-ink-primary transition-colors group-hover:text-pine">
                        {formatSoilTypeDisplay(sample.diagnosis)}
                      </h2>
                      {(autoDiag || hasAiAutofill) && <AiMarkedBadge />}
                    </div>
                    <p className="mt-0.5 break-words text-xs font-medium text-ink-secondary">
                      {sample.title}
                    </p>
                  </div>

                  {/* Prominent KPI Row */}
                  <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3">
                    <div className="min-w-0">
                      <div className="mb-1">
                        <HelpTip topic="ph" inlineText={copy.phCardLabel} />
                      </div>
                      <div
                        className="tabular-mono text-xl font-bold leading-none sm:text-2xl"
                        style={{ color: phInfo.color }}
                      >
                        {sample.ph.toFixed(1)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="mb-1">
                        <HelpTip topic="humus" inlineText={copy.humusCardLabel} />
                      </div>
                      <div className="tabular-mono text-xl font-bold leading-none text-ink-primary sm:text-2xl">
                        {sample.humusPct.toFixed(1)}%
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="mb-1">
                        <HelpTip topic="usle" inlineText={copy.usleCardLabel} />
                      </div>
                      <div
                        className={`tabular-mono flex flex-wrap items-baseline gap-x-0.5 text-xl font-bold leading-none sm:text-2xl ${
                          sample.usle.soilLossTPerHaYr >= 12
                            ? 'text-status-danger'
                            : sample.usle.soilLossTPerHaYr >= 5
                              ? 'text-status-warn'
                              : 'text-ink-primary'
                        }`}
                      >
                        <span>{sample.usle.soilLossTPerHaYr.toFixed(1)}</span>
                        <span className="text-[10px] font-normal text-ink-muted sm:text-[11px]">
                          т/га
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status Pill + Vivid CTA Pill ("Открыть →") */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
                    <StatusBadge
                      label={sample.diagnosis.stampLabel}
                      tone={sample.diagnosis.stampTone}
                    />
                    <span className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-[6px] bg-pine px-3.5 py-1.5 text-xs font-bold text-ink-onPine transition-transform group-hover:translate-x-0.5">
                      <span>Открыть</span>
                      <ArrowRight size={14} strokeWidth={2.25} className="shrink-0" />
                    </span>
                  </div>
                </div>

                {/* Geometric Horizon Strip */}
                <div className="mt-4 w-full min-w-0 rounded-instrument border border-hairline bg-recessed p-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10px] text-ink-muted">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <HelpTip topic="horizons" inlineText="Горизонты" />
                      <HelpTip
                        topic="granulometry"
                        inlineText={GRANULOMETRY_LABELS[sample.granulometry]}
                      />
                    </div>
                    <span className="shrink-0">0–{totalDepth} СМ</span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-[3px] border border-hairline/70">
                    {sample.horizons.map((h, hIdx) => {
                      const pct = stripWidths[hIdx] ?? 0;
                      return (
                        <div
                          key={h.id}
                          style={{
                            width: `${pct}%`,
                            backgroundColor: h.colorHex,
                          }}
                          className="h-full border-r border-black/20 last:border-r-0"
                        />
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Specimen Detail Sheet with Live SoilProfileCutaway & VernierPhScale */}
      <AnimatePresence>
        {selectedSample && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/55">
            <div
              className="flex-1"
              onClick={() => setSelectedSample(null)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="flex h-full w-full max-w-2xl min-w-0 flex-col overflow-hidden border-l border-hairline bg-paper"
              role="dialog"
              aria-modal="true"
              aria-label={`Разрез №${selectedSample.sampleNumber}`}
            >
              <div className="flex items-start justify-between gap-3 border-b border-hairline bg-card px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="min-w-0 flex-1">
                  <div className="specimen-line break-words">
                    {formatSpecimenHeader(selectedSample)}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-xl font-bold text-ink-primary sm:text-2xl">
                      {formatSoilTypeDisplay(selectedSample.diagnosis)}
                    </h2>
                    {isAutoDiagnosis(selectedSample.diagnosis) && (
                      <AiMarkedBadge />
                    )}
                  </div>
                  <p className="break-words text-xs font-medium text-ink-secondary">
                    {selectedSample.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSample(null)}
                  className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-instrument border border-hairline bg-paper text-ink-secondary hover:border-pine hover:text-ink-primary"
                  aria-label="Закрыть карточку"
                >
                  <X size={18} strokeWidth={1.75} />
                </button>
              </div>

              <div className="min-w-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
                {/* Split Hardware View: Cutaway Profile (left) + KPI Stack (right) */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="atlas-surface min-w-0 p-3.5 sm:col-span-7">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                        <span>ВЕРТИКАЛЬНЫЙ РАЗРЕЗ</span>
                        <HelpTip topic="horizons" />
                      </span>
                      {selectedHorizon && (
                        <span className="shrink-0 font-mono text-[10px] font-semibold text-pine">
                          {selectedHorizon.code}: {selectedHorizon.topCm}–
                          {selectedHorizon.bottomCm} см
                        </span>
                      )}
                    </div>
                    <SoilProfileCutaway
                      horizons={selectedSample.horizons}
                      selectedHorizonId={selectedHorizon?.id}
                      onSelectHorizon={setSelectedHorizon}
                    />
                    <div className="mt-2.5 rounded-instrument border border-pine/35 bg-recessed px-3 py-2 text-xs font-medium text-ink-primary">
                      {
                        formatA1Caption(
                          selectedSample.horizons,
                          selectedSample.a1ThicknessCm,
                        ).text
                      }
                    </div>
                    {selectedHorizon && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 break-words rounded-instrument border border-hairline bg-recessed px-3 py-2 text-xs text-ink-secondary">
                        <div className="min-w-0 flex-1">
                          <strong className="font-mono text-ink-primary">
                            {selectedHorizon.code}
                          </strong>{' '}
                          · {selectedHorizon.label} ({selectedHorizon.topCm}–
                          {selectedHorizon.bottomCm} см
                          {selectedHorizon.munsellCode
                            ? `, Munsell ${selectedHorizon.munsellCode}`
                            : ''}
                          )
                        </div>
                        <HelpTip
                          topic={getHorizonTopicId(selectedHorizon.code)}
                          inlineText={`О слое ${selectedHorizon.code}`}
                        />
                      </div>
                    )}
                  </div>

                  {/* Right KPI Metric Stack */}
                  <div className="flex min-w-0 flex-col gap-3 sm:col-span-5">
                    <div className="atlas-surface p-4">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                        <HelpTip topic="ph_kcl" inlineText="pH (KCl)" />
                        <HelpTip topic="ph" />
                      </div>
                      <div
                        className="tabular-mono mt-1 text-3xl font-bold"
                        style={{ color: describePhLevel(selectedSample.ph).color }}
                      >
                        {selectedSample.ph.toFixed(1)}
                      </div>
                      <div className="mt-0.5 text-xs text-ink-secondary">
                        {describePhLevel(selectedSample.ph).label}
                      </div>
                    </div>

                    <div className="atlas-surface p-4">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                        <HelpTip topic="humus" inlineText="ГУМУС" />
                        <span>/</span>
                        <HelpTip topic="bonitet" inlineText="БОНИТЕТ" />
                        {selectedSample.aiAutofilledFields?.includes('humusPct') && (
                          <AiMarkedBadge />
                        )}
                      </div>
                      <div className="tabular-mono mt-1 text-3xl font-bold text-ink-primary">
                        {selectedSample.humusPct.toFixed(1)}%
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-xs text-ink-secondary">
                        <HelpTip
                          topic="a1_horizon"
                          inlineText={`A₁ = ${selectedSample.a1ThicknessCm} см`}
                        />
                        <span>·</span>
                        <span>
                          Бонитет {selectedSample.diagnosis.bonitetScore}/100
                        </span>
                      </div>
                    </div>

                    <div className="atlas-surface p-4">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                        <HelpTip topic="water_erosion" inlineText="ЭРОЗИЯ" />
                        <HelpTip topic="usle" inlineText="(USLE)" />
                      </div>
                      <div
                        className={`tabular-mono mt-1 text-3xl font-bold ${
                          selectedSample.usle.soilLossTPerHaYr >= 12
                            ? 'text-status-danger'
                            : selectedSample.usle.soilLossTPerHaYr >= 5
                              ? 'text-status-warn'
                              : 'text-ink-primary'
                        }`}
                      >
                        {selectedSample.usle.soilLossTPerHaYr.toFixed(1)}{' '}
                        <span className="text-sm font-normal text-ink-muted">
                          т/га
                        </span>
                      </div>
                      <div className="mt-1">
                        <StatusBadge
                          label={selectedSample.diagnosis.stampLabel}
                          tone={selectedSample.diagnosis.stampTone}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Read-Only Vernier Scale Visual */}
                <VernierPhScale value={selectedSample.ph} readOnly />

                {/* Dokuchaev Genetic Diagnostic Criteria */}
                {detailDiagnosis && (() => {
                  const isAutoDiag = isAutoDiagnosis(selectedSample.diagnosis);
                  const hasAiFields =
                    (selectedSample.aiAutofilledFields?.length ?? 0) > 0;
                  const criteriaList =
                    selectedSample.diagnosis.matchedCriteria &&
                    selectedSample.diagnosis.matchedCriteria.length > 0
                      ? selectedSample.diagnosis.matchedCriteria
                      : detailDiagnosis.matchedCriteria;
                  return (
                    <div className="atlas-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                          <span>
                            {isAutoDiag
                              ? 'АВТООПРЕДЕЛЕНИЕ ПО КЛАССИФИКАЦИИ 1977 Г.'
                              : 'ПОДТВЕРЖДЕНО ВРУЧНУЮ · ПРИЗНАКИ ОПРЕДЕЛЕНИЯ'}
                          </span>
                          <HelpTip topic="chernozem" />
                        </div>
                        {(isAutoDiag || hasAiFields) && <AiMarkedBadge />}
                      </div>

                      {(isAutoDiag || hasAiFields) && (
                        <AiDisclaimerNote compact className="mt-2.5" />
                      )}

                      <p className="mt-2 text-sm leading-relaxed text-ink-primary">
                        {selectedSample.diagnosis.summary || detailDiagnosis.summary}
                      </p>
                      <ul className="mt-2.5 space-y-1 text-xs text-ink-secondary">
                        {criteriaList.map((c) => (
                          <li key={c} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pine" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>

                      {isAutoDiag && canEdit && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const nextDiag = {
                                ...selectedSample.diagnosis,
                                source: 'manual' as const,
                                matchedCriteria: criteriaList,
                              };
                              const now = new Date().toISOString();
                              await soilDb.samples.update(selectedSample.id, {
                                diagnosis: nextDiag,
                                updatedAt: now,
                                syncStatus: 'local',
                              });
                              setSelectedSample((prev) =>
                                prev
                                  ? { ...prev, diagnosis: nextDiag, updatedAt: now }
                                  : null,
                              );
                              triggerBackgroundSupabaseSync();
                              notifyAppToast(
                                'ok',
                                `Название почвы «${selectedSample.diagnosis.soilType}» подтверждено вручную.`,
                              );
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-instrument border border-pine bg-recessed px-3 text-xs font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                          >
                            <Check size={13} strokeWidth={2} />
                            <span>Подтвердить название вручную</span>
                          </button>
                        </div>
                      )}

                      {(() => {
                        const detected = findMatchingGlossaryTerms(
                          `${selectedSample.diagnosis.soilType} ${detailDiagnosis.summary} ${criteriaList.join(' ')}`,
                          5,
                        );
                        if (detected.length === 0) return null;
                        return (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
                            <span className="font-mono text-[10px] uppercase text-ink-muted">
                              ТЕРМИНЫ:
                            </span>
                            {detected.map((term) => (
                              <HelpTip key={term.id} topic={term.id} inlineText={term.term} />
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })()}

                {/* Morphological Details */}
                <div className="atlas-surface min-w-0 overflow-hidden">
                  <div className="border-b border-hairline px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                    МОРФОЛОГИЧЕСКИЕ СВОЙСТВА
                  </div>
                  <dl className="grid grid-cols-1 text-xs sm:grid-cols-2 sm:text-sm">
                    <div className="min-w-0 p-3.5">
                      <dt className="flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                        <span className="min-w-0 truncate">ГРАНУЛОМЕТРИЯ (КАЧИНСКИЙ)</span>
                        <HelpTip topic="kachinsky" />
                      </dt>
                      <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 font-semibold text-ink-primary">
                        <HelpTip
                          topic="granulometry"
                          inlineText={GRANULOMETRY_LABELS[selectedSample.granulometry]}
                        />
                        <HelpTip topic="physical_clay" />
                      </dd>
                    </div>
                    <div className="min-w-0 border-t border-hairline p-3.5 sm:border-l sm:border-t-0">
                      <dt className="flex flex-wrap items-center gap-1 font-mono text-[10px] text-ink-muted">
                        <span className="min-w-0 truncate">СТРУКТУРА</span>
                        <HelpTip topic="structure" />
                        {selectedSample.aiAutofilledFields?.includes('structure') && (
                          <AiMarkedBadge />
                        )}
                      </dt>
                      <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 break-words font-semibold text-ink-primary">
                        <HelpTip
                          topic="structure"
                          inlineText={STRUCTURE_LABELS[selectedSample.structure]}
                        />
                        <HelpTip topic="water_stability" inlineText="водопрочность" />
                      </dd>
                    </div>
                    <div className="min-w-0 border-t border-hairline p-3.5">
                      <dt className="flex flex-wrap items-center gap-1 font-mono text-[10px] text-ink-muted">
                        <span className="min-w-0 truncate">ВЛАЖНОСТЬ</span>
                        <HelpTip topic="moisture" />
                        {selectedSample.aiAutofilledFields?.includes('moistureState') && (
                          <AiMarkedBadge />
                        )}
                      </dt>
                      <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink-primary">
                        <Droplets size={13} strokeWidth={1.75} className="shrink-0 text-pine" />
                        <span className="min-w-0 break-words">
                          {MOISTURE_LABELS[selectedSample.moistureState]} (
                          {selectedSample.moisturePct}%)
                        </span>
                      </dd>
                    </div>
                    <div className="min-w-0 border-t border-hairline p-3.5 sm:border-l">
                      <dt className="flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                        <span className="min-w-0 truncate">ВСКИПАНИЕ (HCl / УКСУС)</span>
                        <HelpTip topic="effervescence" />
                      </dt>
                      <dd className="mt-0.5 break-words font-semibold text-ink-primary">
                        {EFFERVESCENCE_LABELS[selectedSample.effervescence]}
                        {selectedSample.carbonatesDepthCm
                          ? ` (${selectedSample.carbonatesDepthCm} см)`
                          : ''}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Notes */}
                <div className="atlas-recessed min-w-0 space-y-2 break-words p-4 text-xs leading-relaxed text-ink-secondary">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                    <MapPin size={12} strokeWidth={1.75} className="shrink-0" />
                    <span className="min-w-0 break-words">{selectedSample.reliefPosition}</span>
                  </div>
                  <div>
                    <strong className="text-ink-primary">Растительность:</strong>{' '}
                    {selectedSample.vegetation}
                  </div>
                  <div>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <strong className="text-ink-primary">Описание:</strong>
                      {selectedSample.aiAutofilledFields?.includes('notes') && (
                        <AiMarkedBadge />
                      )}
                    </span>{' '}
                    {selectedSample.notes}
                  </div>
                  {selectedSample.aiAutofilledFields?.includes('munsellCode') && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>Munsell ({selectedSample.munsellCode})</span>
                      <AiMarkedBadge />
                    </div>
                  )}
                </div>

                {selectedSample.photoDataUrl && (
                  <img
                    src={selectedSample.photoDataUrl}
                    alt={selectedSample.title}
                    className="h-44 w-full rounded-instrument border border-hairline object-cover"
                  />
                )}
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-card px-4 py-3 sm:px-5"
                style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}
              >
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedSample;
                        setSelectedSample(null);
                        onEditSample(target);
                      }}
                      className="inline-flex min-h-[40px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-paper px-3.5 text-xs font-medium text-ink-primary hover:border-pine sm:flex-initial"
                    >
                      <Pencil size={14} strokeWidth={1.75} className="shrink-0" />
                      <span>Редактировать</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSample(null);
                      onNavigate('instruments');
                    }}
                    className="inline-flex min-h-[40px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-paper px-3.5 text-xs font-medium text-ink-primary hover:border-pine sm:flex-initial"
                  >
                    <Sparkles size={14} strokeWidth={1.75} className="shrink-0 text-pine" />
                    <span>В приборах</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSample(null)}
                  className="inline-flex min-h-[40px] w-full shrink-0 items-center justify-center rounded-instrument bg-pine px-5 text-xs font-semibold text-ink-onPine sm:w-auto"
                >
                  Готово
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
