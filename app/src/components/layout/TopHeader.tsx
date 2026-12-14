import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  ChevronDown,
  Compass,
  Crosshair,
  HelpCircle,
  Layers,
  Lightbulb,
  Loader2,
  MapPin,
  Menu,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { MiniPinMap } from '@/components/map/MiniPinMap';
import { FieldError } from '@/components/ui/FieldError';
import { soilDb } from '@/db/soilDb';
import {
  clampRFactor,
  encodePlotRegionKey,
} from '@/science/usleCalculator';
import { useRegisterBackLayer } from '@/services/backNavigation';
import {
  estimateRFactorByCoords,
  formatCoordsLabel,
  getCurrentGpsPosition,
  reverseGeocodeLocation,
  type LocationSearchResult,
} from '@/services/geolocation';
import { formatDetailedError } from '@/utils/errorFormat';
import {
  sanitizeNumericDraft,
  scrollToFirstFieldError,
  validateNumberField,
} from '@/utils/numericInput';
import {
  PLOT_ROLE_META,
  type AppSettings,
  type NavLayout,
  type Plot,
} from '@/types/soil';

interface TopHeaderProps {
  plots: Plot[];
  activePlot: Plot | null;
  onSelectPlot: (plotId: string) => void;
  onCreatePlot: (input: {
    name: string;
    locationLabel: string;
    areaHa: number;
    regionKey: string;
    description: string;
    centerLat?: number;
    centerLon?: number;
  }) => Promise<void>;
  settings: AppSettings | undefined;
  onOpenOnboarding: () => void;
  onStartTour: () => void;
  onOpenQuickSearch?: () => void;
  onOpenGlossary?: () => void;
  onOpenSettings: () => void;
  navLayout?: NavLayout;
  onOpenMobileDrawer?: () => void;
  createPlotSignal?: number;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  plots,
  activePlot,
  onSelectPlot,
  onCreatePlot,
  settings,
  onOpenOnboarding,
  onStartTour,
  onOpenQuickSearch,
  onOpenGlossary,
  onOpenSettings,
  navLayout = 'auto',
  onOpenMobileDrawer,
  createPlotSignal,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [plotName, setPlotName] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [areaHa, setAreaHa] = useState('2.5');
  const initialDefaultR = estimateRFactorByCoords(55.7558, 37.6173);
  const [rFactorValue, setRFactorValue] = useState<number>(initialDefaultR);
  const [rFactorText, setRFactorText] = useState<string>(String(initialDefaultR));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const plotFieldRefs = useRef<Record<string, HTMLElement | null>>({});
  const [description, setDescription] = useState('');
  const [pickedLat, setPickedLat] = useState<number>(55.7558);
  const [pickedLon, setPickedLon] = useState<number>(37.6173);
  const [hasPickedLocation, setHasPickedLocation] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [geocodingLoading, setGeocodingLoading] = useState(false);
  const [locationHint, setLocationHint] = useState<string | null>(null);
  const [regionSpoilerOpen, setRegionSpoilerOpen] = useState(false);
  const [manualROverride, setManualROverride] = useState(false);
  const geocodeSeqRef = useRef(0);
  const handledCreateSignalRef = useRef(0);

  useRegisterBackLayer(menuOpen, () => setMenuOpen(false), 'header-plot-menu');
  useRegisterBackLayer(helpOpen, () => setHelpOpen(false), 'header-help-menu');
  useRegisterBackLayer(createOpen, () => setCreateOpen(false), 'header-create-plot');

  useEffect(() => {
    if (!menuOpen && !helpOpen && !createOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setHelpOpen(false);
        setCreateOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, helpOpen, createOpen]);

  const openCreatePlotModal = () => {
    const defR = estimateRFactorByCoords(55.7558, 37.6173);
    setPlotName('');
    setLocationLabel('');
    setAreaHa('2.5');
    setPickedLat(55.7558);
    setPickedLon(37.6173);
    setRFactorValue(defR);
    setRFactorText(String(defR));
    setFormErrors({});
    setSubmitError(null);
    setDescription('');
    setHasPickedLocation(false);
    setRegionSpoilerOpen(false);
    setManualROverride(false);
    setLocationHint('Нажмите на карту, найдите адрес или «Моё местоположение (GPS)»');
    setMenuOpen(false);
    setCreateOpen(true);
  };

  useEffect(() => {
    if (createPlotSignal && createPlotSignal !== handledCreateSignalRef.current) {
      handledCreateSignalRef.current = createPlotSignal;
      openCreatePlotModal();
    }
  }, [createPlotSignal]);

  const resolvePointLocation = async (
    lat: number,
    lon: number,
    gpsStatusPrefix?: string,
  ) => {
    const seq = ++geocodeSeqRef.current;
    setPickedLat(lat);
    setPickedLon(lon);
    setHasPickedLocation(true);
    setGeocodingLoading(true);
    setLocationHint(gpsStatusPrefix ?? `Точка: ${formatCoordsLabel(lat, lon)} · поиск адреса...`);

    const resolved = await reverseGeocodeLocation(lat, lon);
    if (geocodeSeqRef.current !== seq) return;

    setLocationLabel(resolved.label);
    const nextR = manualROverride ? rFactorValue : resolved.rFactor;
    if (!manualROverride) {
      setRFactorValue(resolved.rFactor);
      setRFactorText(String(resolved.rFactor));
    }
    setGeocodingLoading(false);
    setLocationHint(
      gpsStatusPrefix
        ? `${gpsStatusPrefix} · ${resolved.label} · R = ${nextR}`
        : `${formatCoordsLabel(lat, lon)} · R = ${nextR}`,
    );
  };

  const handleSelectMapSearchResult = (res: LocationSearchResult) => {
    geocodeSeqRef.current++;
    setPickedLat(res.latitude);
    setPickedLon(res.longitude);
    setHasPickedLocation(true);
    setGeocodingLoading(false);
    setLocationLabel(res.shortLabel || res.label);
    const nextR = manualROverride ? rFactorValue : res.rFactor;
    if (!manualROverride) {
      setRFactorValue(res.rFactor);
      setRFactorText(String(res.rFactor));
    }
    setLocationHint(
      `${formatCoordsLabel(res.latitude, res.longitude)} · ${res.shortLabel} · R = ${nextR}`,
    );
  };

  const handleAutoRFactorByMap = () => {
    const nextR = estimateRFactorByCoords(pickedLat, pickedLon, locationLabel);
    setManualROverride(false);
    setRFactorValue(nextR);
    setRFactorText(String(nextR));
    setFormErrors((prev) => {
      if (!prev.rFactor) return prev;
      const copy = { ...prev };
      delete copy.rFactor;
      return copy;
    });
    setLocationHint(
      `${formatCoordsLabel(pickedLat, pickedLon)} · авторасчёт R = ${nextR}`,
    );
  };

  const handleAcquirePlotGps = async () => {
    setGpsLoading(true);
    setLocationHint('Определение GPS-координат...');
    try {
      const pos = await getCurrentGpsPosition({ enableHighAccuracy: true, timeout: 10000 });
      const lat = Number(pos.latitude.toFixed(5));
      const lon = Number(pos.longitude.toFixed(5));
      await resolvePointLocation(lat, lon, `GPS ±${Math.round(pos.accuracy)} м`);
    } catch (err) {
      setLocationHint(`${formatDetailedError(err, 'GPS недоступен')} — выберите точку вручную на карте.`);
    } finally {
      setGpsLoading(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const nextErrors: Record<string, string> = {};

    if (!plotName.trim()) {
      nextErrors.plotName = 'Обязательное поле: введите название участка.';
    }
    const areaCheck = validateNumberField(areaHa, {
      label: 'Площадь (га)',
      min: 0.01,
      max: 100000,
      unit: 'га',
      required: true,
    });
    if (areaCheck.error || areaCheck.value === null) {
      nextErrors.areaHa = areaCheck.error ?? 'Укажите корректную площадь участка.';
    }

    const rCheck = validateNumberField(rFactorText, {
      label: 'Индекс R',
      min: 40,
      max: 250,
      integer: true,
      required: true,
    });
    if (rCheck.error || rCheck.value === null) {
      nextErrors.rFactor = rCheck.error ?? 'Укажите целое значение R от 40 до 250.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      if (nextErrors.rFactor) {
        setRegionSpoilerOpen(true);
      }
      window.setTimeout(() => {
        scrollToFirstFieldError(['plotName', 'areaHa', 'rFactor'], nextErrors, plotFieldRefs.current);
      }, 40);
      return;
    }

    try {
      await onCreatePlot({
        name: plotName.trim(),
        locationLabel: locationLabel.trim() || formatCoordsLabel(pickedLat, pickedLon),
        areaHa: areaCheck.value!,
        regionKey: encodePlotRegionKey(rCheck.value!),
        description: description.trim() || 'Полевой участок мониторинга плодородия почв.',
        centerLat: hasPickedLocation ? pickedLat : undefined,
        centerLon: hasPickedLocation ? pickedLon : undefined,
      });
      setPlotName('');
      setDescription('');
      setFormErrors({});
      setCreateOpen(false);
      setMenuOpen(false);
    } catch (err) {
      setSubmitError(formatDetailedError(err, 'Не удалось создать участок.'));
    }
  };

  const handleToggleGlobalHints = async () => {
    const next = !(settings?.showHints ?? true);
    await soilDb.settings.update('default', {
      showHints: next,
      dismissedHints: next ? [] : settings?.dismissedHints ?? [],
    });
  };

  return (
    <>
      <header
        className="sticky top-0 z-30 border-b border-hairline bg-paper no-print"
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <div className="mx-auto flex min-h-[56px] max-w-6xl items-center justify-between gap-2 px-2.5 sm:px-6">
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-tour="settings-button"
              onClick={() => {
                setMenuOpen(false);
                setHelpOpen(false);
                onOpenSettings();
              }}
              aria-label="Открыть настройки"
              title="Настройки"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-instrument border border-hairline bg-card text-ink-primary transition-colors hover:border-pine/60 sm:min-h-[40px] sm:min-w-[40px]"
            >
              <Menu size={18} strokeWidth={1.85} />
            </button>

            {navLayout === 'sidebar' && onOpenMobileDrawer && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setHelpOpen(false);
                  onOpenMobileDrawer();
                }}
                aria-label="Открыть разделы навигации"
                title="Разделы"
                className="flex min-h-[38px] items-center gap-1 rounded-instrument border border-hairline bg-card px-2 text-xs font-medium text-ink-secondary hover:border-pine/60 hover:text-ink-primary lg:hidden"
              >
                <Layers size={14} strokeWidth={1.8} className="text-pine" />
                <span className="hidden xs:inline">Разделы</span>
              </button>
            )}
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
            {/* Plot Selector */}
            <div className="relative min-w-0 shrink">
              <button
                type="button"
                data-tour="plot-selector"
                onClick={() => {
                  setMenuOpen((prev) => !prev);
                  setHelpOpen(false);
                }}
                className="flex min-h-[38px] max-w-full items-center gap-1 rounded-instrument border border-hairline bg-card px-2.5 py-1 text-left transition-colors hover:border-pine/60 sm:min-h-[40px] sm:gap-1.5 sm:px-3 sm:py-1.5"
                aria-expanded={menuOpen}
                aria-label="Выбрать участок"
              >
                <span className="max-w-[125px] truncate text-xs font-medium text-ink-primary sm:max-w-[200px] md:max-w-[240px] sm:text-sm">
                  {activePlot?.name ?? 'Участок'}
                </span>
                {activePlot?.sharedRole && (
                  <span className="hidden rounded-[4px] border border-pine/45 bg-recessed px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-pine sm:inline-block">
                    Общий
                  </span>
                )}
                <ChevronDown
                  size={13}
                  strokeWidth={1.75}
                  className={`shrink-0 text-ink-muted transition-transform ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 z-40 mt-1.5 w-[min(92vw,340px)] rounded-sheet border border-hairline bg-card p-2">
                    <div className="flex items-center justify-between border-b border-hairline px-2 pb-2 pt-1">
                      <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                        УЧАСТКИ ({plots.length})
                      </span>
                      <button
                        type="button"
                        onClick={openCreatePlotModal}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-instrument bg-pine px-2.5 py-1 text-xs font-semibold text-ink-onPine"
                      >
                        <Plus size={13} strokeWidth={2} />
                        <span>Новый</span>
                      </button>
                    </div>

                    <div className="mt-1.5 max-h-64 space-y-1 overflow-y-auto">
                      {plots.map((plot) => {
                        const selected = plot.id === activePlot?.id;
                        return (
                          <button
                            key={plot.id}
                            type="button"
                            onClick={() => {
                              onSelectPlot(plot.id);
                              setMenuOpen(false);
                            }}
                            className={`flex min-h-[44px] w-full items-start justify-between gap-2 rounded-instrument border px-2.5 py-2 text-left transition-colors ${
                              selected
                                ? 'border-pine bg-recessed'
                                : 'border-transparent hover:bg-recessed'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-xs font-semibold text-ink-primary sm:text-sm">
                                  {plot.name}
                                </span>
                                {plot.sharedRole && (
                                  <span className="shrink-0 rounded-[4px] border border-pine/45 bg-card px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-pine">
                                    Общий · {PLOT_ROLE_META[plot.sharedRole].label}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 font-mono text-[10px] text-ink-muted">
                                {plot.areaHa.toFixed(1)} га · {plot.locationLabel}
                              </div>
                            </div>
                            {selected && (
                              <Check
                                size={15}
                                strokeWidth={2}
                                className="mt-0.5 shrink-0 text-pine"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            {onOpenQuickSearch && (
              <button
                type="button"
                data-tour="quick-search-button"
                onClick={() => {
                  setMenuOpen(false);
                  setHelpOpen(false);
                  onOpenQuickSearch();
                }}
                aria-label="Поиск по приложению"
                title="Быстрый поиск (Ctrl+K)"
                className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-card px-2 text-xs font-medium text-ink-primary transition-colors hover:border-pine/60 sm:min-h-[40px] sm:min-w-[40px] sm:px-2.5"
              >
                <Search size={16} strokeWidth={1.8} className="text-pine" />
                <span className="hidden text-xs text-ink-secondary sm:inline">Поиск</span>
                <kbd className="hidden rounded-[4px] border border-hairline bg-recessed px-1.5 py-0.5 font-mono text-[10px] text-ink-muted lg:inline">
                  Ctrl+K
                </kbd>
              </button>
            )}

            {/* Help "?" Button & Menu */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-tour="help-button"
                onClick={() => {
                  setHelpOpen((prev) => !prev);
                  setMenuOpen(false);
                }}
                aria-expanded={helpOpen}
                aria-label="Справка и словарь терминов"
                title="Справка и термины"
                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-instrument border border-hairline bg-card text-ink-primary hover:border-pine sm:min-h-[40px] sm:min-w-[40px]"
              >
                <HelpCircle size={16} strokeWidth={1.8} className="text-pine" />
              </button>

              {helpOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setHelpOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 z-40 mt-1.5 w-[min(92vw,280px)] rounded-sheet border border-hairline bg-card p-2">
                    <div className="border-b border-hairline px-2 pb-1.5 pt-1 font-mono text-[10px] uppercase text-ink-muted">
                      СПРАВКА И ТЕРМИНЫ
                    </div>
                    <div className="mt-1.5 space-y-1">
                      {onOpenGlossary && (
                        <button
                          type="button"
                          onClick={() => {
                            setHelpOpen(false);
                            onOpenGlossary();
                          }}
                          className="flex min-h-[40px] w-full items-center gap-2 rounded-instrument px-2.5 text-left text-xs font-medium text-ink-primary hover:bg-recessed"
                        >
                          <BookOpen size={14} strokeWidth={1.75} className="text-pine" />
                          <span>Все термины (Словарь)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setHelpOpen(false);
                          onOpenOnboarding();
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2 rounded-instrument px-2.5 text-left text-xs font-medium text-ink-primary hover:bg-recessed"
                      >
                        <Sparkles size={14} strokeWidth={1.75} className="text-pine" />
                        <span>Мастер настройки (Онбординг)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHelpOpen(false);
                          onStartTour();
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2 rounded-instrument px-2.5 text-left text-xs font-medium text-ink-primary hover:bg-recessed"
                      >
                        <Compass size={14} strokeWidth={1.75} className="text-pine" />
                        <span>Тур по кнопкам (7 шагов)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleGlobalHints}
                        className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-instrument px-2.5 text-left text-xs font-medium text-ink-primary hover:bg-recessed"
                      >
                        <span className="flex items-center gap-2">
                          <Lightbulb size={14} strokeWidth={1.75} className="text-pine" />
                          <span>Подсказки на экранах</span>
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                            settings?.showHints
                              ? 'bg-pine text-ink-onPine'
                              : 'bg-recessed text-ink-muted'
                          }`}
                        >
                          {settings?.showHints ? 'ВКЛ' : 'ВЫКЛ'}
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {createOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCreateOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-plot-title"
          >
            <div className="flex max-h-[92dvh] w-full max-w-lg min-w-0 flex-col overflow-hidden rounded-sheet border border-hairline bg-card">
            <div className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="min-w-0 flex-1">
                <div className="specimen-line">НОВЫЙ ПОЛИГОН</div>
                <h2
                  id="create-plot-title"
                  className="mt-1 break-words text-xl font-bold text-ink-primary"
                >
                  Создать участок мониторинга
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-instrument border border-hairline text-ink-secondary hover:bg-recessed"
                aria-label="Закрыть"
              >
                <X size={18} strokeWidth={1.6} />
              </button>
            </div>

            <form
              noValidate
              onSubmit={handleCreateSubmit}
              className="flex-1 space-y-3.5 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5"
            >
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase tracking-[0.06em] text-ink-secondary">
                  Название участка
                </label>
                <input
                  ref={(el) => {
                    plotFieldRefs.current.plotName = el;
                  }}
                  type="text"
                  value={plotName}
                  onChange={(e) => {
                    setPlotName(e.target.value);
                    setFormErrors((prev) => {
                      if (!prev.plotName) return prev;
                      const copy = { ...prev };
                      delete copy.plotName;
                      return copy;
                    });
                  }}
                  placeholder="Например: Поле №3 у лесополосы"
                  className={`min-h-[44px] w-full rounded-instrument border bg-paper px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none ${
                    formErrors.plotName
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={formErrors.plotName} />
              </div>

              <div className="space-y-2 rounded-instrument border border-hairline bg-recessed p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-secondary">
                    <MapPin size={12} strokeWidth={1.75} className="text-pine" />
                    <span>ТОЧКА УЧАСТКА НА КАРТЕ</span>
                  </span>
                  <button
                    type="button"
                    disabled={gpsLoading}
                    onClick={handleAcquirePlotGps}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-instrument bg-pine px-3 text-xs font-semibold text-ink-onPine disabled:opacity-60"
                  >
                    {gpsLoading ? (
                      <Loader2 size={13} strokeWidth={2} className="animate-spin" />
                    ) : (
                      <Crosshair size={13} strokeWidth={2} />
                    )}
                    <span>Моё местоположение (GPS)</span>
                  </button>
                </div>

                <MiniPinMap
                  latitude={pickedLat}
                  longitude={pickedLon}
                  zoom={hasPickedLocation ? 13 : 5}
                  heightClass="h-44"
                  onChange={(lat, lon) => {
                    void resolvePointLocation(lat, lon);
                  }}
                  onSelectLocation={handleSelectMapSearchResult}
                />

                <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-ink-muted">
                  <span className="truncate">
                    {locationHint ?? formatCoordsLabel(pickedLat, pickedLon)}
                  </span>
                  {geocodingLoading && (
                    <span className="shrink-0 text-pine">Nominatim...</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase tracking-[0.06em] text-ink-secondary">
                    Площадь (га)
                  </label>
                  <input
                    ref={(el) => {
                      plotFieldRefs.current.areaHa = el;
                    }}
                    type="text"
                    inputMode="decimal"
                    value={areaHa}
                    onChange={(e) => {
                      const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                      if (next === null) return;
                      setAreaHa(next);
                      setFormErrors((prev) => {
                        if (!prev.areaHa) return prev;
                        const copy = { ...prev };
                        delete copy.areaHa;
                        return copy;
                      });
                    }}
                    onBlur={() => {
                      const check = validateNumberField(areaHa, {
                        label: 'Площадь (га)',
                        min: 0.01,
                        max: 100000,
                        unit: 'га',
                        required: true,
                      });
                      if (check.error) {
                        setFormErrors((prev) => ({ ...prev, areaHa: check.error! }));
                      } else if (check.value !== null) {
                        setAreaHa(String(check.value));
                      }
                    }}
                    className={`tabular-mono min-h-[44px] w-full rounded-instrument border bg-paper px-3 text-sm text-ink-primary focus:outline-none ${
                      formErrors.areaHa
                        ? 'border-status-danger focus:border-status-danger'
                        : 'border-hairline focus:border-pine'
                    }`}
                  />
                  <FieldError message={formErrors.areaHa} />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-mono text-[11px] uppercase tracking-[0.06em] text-ink-secondary">
                    Локация / Район
                  </label>
                  <input
                    type="text"
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder="Определится по карте/GPS или введите вручную"
                    className="min-h-[44px] w-full rounded-instrument border border-hairline bg-paper px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
                  />
                </div>
              </div>

              {/* Compact Spoiler for Rainfall Erosivity R-factor (40–250 + Auto by Map) */}
              <div className="rounded-instrument border border-hairline bg-paper">
                <button
                  type="button"
                  onClick={() => setRegionSpoilerOpen((v) => !v)}
                  className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-ink-primary hover:bg-recessed"
                  aria-expanded={regionSpoilerOpen}
                >
                  <span>
                    Доп. параметры (индекс R):{' '}
                    <strong className="font-mono text-pine">
                      R = {rFactorValue}
                    </strong>{' '}
                    <span className="font-mono text-[10px] text-ink-muted">
                      ({manualROverride ? 'вручную' : 'авто'})
                    </span>
                  </span>
                  <ChevronDown
                    size={14}
                    strokeWidth={1.75}
                    className={`shrink-0 text-ink-muted transition-transform ${
                      regionSpoilerOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {regionSpoilerOpen && (
                  <div className="space-y-2.5 border-t border-hairline p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-ink-muted">
                        ЭРОЗИВНОСТЬ ОСАДКОВ R (40–250)
                      </span>
                      <button
                        type="button"
                        onClick={handleAutoRFactorByMap}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-[4px] border border-pine/45 bg-recessed px-2.5 text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                      >
                        <Crosshair size={12} strokeWidth={2} />
                        <span>Авто по карте</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={40}
                        max={250}
                        step={1}
                        value={rFactorValue}
                        onChange={(e) => {
                          const clamped = clampRFactor(Number(e.target.value));
                          setManualROverride(true);
                          setRFactorValue(clamped);
                          setRFactorText(String(clamped));
                          setFormErrors((prev) => {
                            if (!prev.rFactor) return prev;
                            const copy = { ...prev };
                            delete copy.rFactor;
                            return copy;
                          });
                        }}
                        aria-label="Ползунок индекса R"
                        className="h-2 flex-1 cursor-pointer accent-pine"
                      />
                      <input
                        ref={(el) => {
                          plotFieldRefs.current.rFactor = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        value={rFactorText}
                        onChange={(e) => {
                          const next = sanitizeNumericDraft(e.target.value, { decimal: false });
                          if (next === null) return;
                          setManualROverride(true);
                          setRFactorText(next);
                          const parsed = Number(next);
                          if (next && Number.isFinite(parsed) && parsed >= 40 && parsed <= 250) {
                            setRFactorValue(Math.round(parsed));
                          }
                          setFormErrors((prev) => {
                            if (!prev.rFactor) return prev;
                            const copy = { ...prev };
                            delete copy.rFactor;
                            return copy;
                          });
                        }}
                        onBlur={() => {
                          const check = validateNumberField(rFactorText, {
                            label: 'Индекс R',
                            min: 40,
                            max: 250,
                            integer: true,
                            required: true,
                          });
                          if (check.error) {
                            setFormErrors((prev) => ({ ...prev, rFactor: check.error! }));
                          } else if (check.value !== null) {
                            setRFactorValue(check.value);
                            setRFactorText(String(check.value));
                          }
                        }}
                        aria-label="Числовое значение индекса R"
                        className={`tabular-mono min-h-[38px] w-20 rounded-instrument border bg-card px-2 text-center text-sm font-bold text-pine focus:outline-none ${
                          formErrors.rFactor
                            ? 'border-status-danger focus:border-status-danger'
                            : 'border-hairline focus:border-pine'
                        }`}
                      />
                    </div>
                    <FieldError message={formErrors.rFactor} />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase tracking-[0.06em] text-ink-secondary">
                  Описание рельефа
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Экспозиция склона, предшественники, увлажнение..."
                  className="w-full rounded-instrument border border-hairline bg-paper px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
                />
              </div>

              {(Object.keys(formErrors).length > 0 || submitError) && (
                <div className="rounded-instrument border border-status-danger/50 bg-recessed px-3 py-2 text-xs text-status-danger">
                  {Object.keys(formErrors).length > 0 && (
                    <div>
                      Исправьте поля:{' '}
                      {[
                        formErrors.plotName && 'Название участка',
                        formErrors.areaHa && 'Площадь (га)',
                        formErrors.rFactor && 'Индекс R',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </div>
                  )}
                  {submitError && <div className="mt-1">{submitError}</div>}
                </div>
              )}

              <div
                className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-3"
                style={{ paddingBottom: 'var(--safe-bottom)' }}
              >
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[42px] shrink-0 rounded-instrument border border-hairline bg-paper px-4 text-sm font-medium text-ink-secondary hover:text-ink-primary"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] shrink-0 rounded-instrument bg-pine px-4 text-sm font-semibold text-ink-onPine"
                >
                  Создать участок
                </button>
              </div>
            </form>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
};
