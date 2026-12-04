import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  ChevronDown,
  Compass,
  Crosshair,
  HelpCircle,
  Lightbulb,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  User as UserIcon,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import { MiniPinMap } from '@/components/map/MiniPinMap';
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
import { isNativePlatform } from '@/services/supabaseClient';
import {
  EXPERIENCE_LEVEL_META,
  type AppSettings,
  type ExperienceLevel,
  type NavLayout,
  type Plot,
  type ThemeMode,
  type UserProfile,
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
  theme: ThemeMode;
  onToggleTheme: () => void;
  isOnline: boolean;
  sampleCount: number;
  activeUser: UserProfile;
  settings: AppSettings | undefined;
  onChangeExperienceLevel: (level: ExperienceLevel) => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenOnboarding: () => void;
  onStartTour: () => void;
  onOpenMascotHint?: () => void;
  onOpenQuickSearch?: () => void;
  onOpenGlossary?: () => void;
  onOpenSettings: () => void;
  navLayout?: NavLayout;
  onOpenMobileDrawer?: () => void;
  createPlotSignal?: number;
}

const LEVELS: ExperienceLevel[] = ['beginner', 'hobbyist', 'pro'];

const MODE_LABELS: Record<UserProfile['mode'], string> = {
  supabase: 'Облако',
  server: 'Сервер',
  local: 'Локально',
  guest: 'Гость',
};

export const TopHeader: React.FC<TopHeaderProps> = ({
  plots,
  activePlot,
  onSelectPlot,
  onCreatePlot,
  theme,
  onToggleTheme,
  isOnline,
  sampleCount,
  activeUser,
  settings,
  onChangeExperienceLevel,
  onLogout,
  onOpenOnboarding,
  onStartTour,
  onOpenMascotHint,
  onOpenQuickSearch,
  onOpenGlossary,
  onOpenSettings,
  navLayout = 'auto',
  onOpenMobileDrawer,
  createPlotSignal,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [plotName, setPlotName] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [areaHa, setAreaHa] = useState('2.5');
  const [rFactorValue, setRFactorValue] = useState<number>(() =>
    estimateRFactorByCoords(55.7558, 37.6173),
  );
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
  useRegisterBackLayer(profileOpen, () => setProfileOpen(false), 'header-profile-menu');
  useRegisterBackLayer(helpOpen, () => setHelpOpen(false), 'header-help-menu');
  useRegisterBackLayer(createOpen, () => setCreateOpen(false), 'header-create-plot');

  useEffect(() => {
    if (!menuOpen && !helpOpen && !profileOpen && !createOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setHelpOpen(false);
        setProfileOpen(false);
        setCreateOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, helpOpen, profileOpen, createOpen]);

  const openCreatePlotModal = () => {
    setPlotName('');
    setLocationLabel('');
    setAreaHa('2.5');
    setPickedLat(55.7558);
    setPickedLon(37.6173);
    setRFactorValue(estimateRFactorByCoords(55.7558, 37.6173));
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
    }
    setLocationHint(
      `${formatCoordsLabel(res.latitude, res.longitude)} · ${res.shortLabel} · R = ${nextR}`,
    );
  };

  const handleAutoRFactorByMap = () => {
    const nextR = estimateRFactorByCoords(pickedLat, pickedLon, locationLabel);
    setManualROverride(false);
    setRFactorValue(nextR);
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
      const msg = err instanceof Error ? err.message : 'GPS недоступен';
      setLocationHint(`${msg} Выберите точку вручную на карте.`);
    } finally {
      setGpsLoading(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plotName.trim()) return;
    await onCreatePlot({
      name: plotName.trim(),
      locationLabel: locationLabel.trim() || formatCoordsLabel(pickedLat, pickedLon),
      areaHa: Math.max(0.1, Number.parseFloat(areaHa) || 1.0),
      regionKey: encodePlotRegionKey(rFactorValue),
      description: description.trim() || 'Полевой участок мониторинга плодородия почв.',
      centerLat: hasPickedLocation ? pickedLat : undefined,
      centerLon: hasPickedLocation ? pickedLon : undefined,
    });
    setPlotName('');
    setDescription('');
    setCreateOpen(false);
    setMenuOpen(false);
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
        <div className="mx-auto flex min-h-[58px] max-w-6xl items-center justify-between gap-1 px-1.5 sm:gap-2 sm:px-6">
          <div
            className={`flex shrink-0 items-center gap-1.5 ${
              navLayout === 'bottom' ? 'flex' : 'flex lg:hidden'
            }`}
          >
            {navLayout === 'sidebar' && onOpenMobileDrawer && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setHelpOpen(false);
                  setProfileOpen(false);
                  onOpenMobileDrawer();
                }}
                aria-label="Открыть боковую навигацию"
                title="Меню навигации"
                className="flex min-h-[34px] min-w-[30px] items-center justify-center rounded-instrument border border-hairline bg-card text-ink-primary hover:border-pine/60 sm:min-h-[40px] sm:min-w-[40px] lg:hidden"
              >
                <Menu size={16} strokeWidth={1.8} />
              </button>
            )}
            <AtlasEmblem size={22} />
            <div className="flex items-center gap-1 text-base font-bold tracking-tight text-ink-primary">
              <span className="hidden sm:inline">Почвовед</span>
              <span className="h-1.5 w-1.5 rounded-full bg-pine" aria-hidden="true" />
            </div>
          </div>

          <div
            className={`hidden items-center gap-2.5 ${
              navLayout === 'bottom' ? '' : 'lg:flex'
            }`}
          >
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">
              ПОЛИГОН
            </span>
            <span className="h-3 w-px bg-hairline" aria-hidden="true" />
            <span className="font-mono text-[11px] text-ink-secondary">
              {sampleCount} точек в базе
            </span>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:flex-initial sm:gap-2">
            {onOpenQuickSearch && (
              <button
                type="button"
                data-tour="quick-search-button"
                onClick={() => {
                  setMenuOpen(false);
                  setHelpOpen(false);
                  setProfileOpen(false);
                  onOpenQuickSearch();
                }}
                aria-label="Поиск по приложению"
                title="Быстрый поиск (Ctrl+K)"
                className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-card px-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-pine/60 sm:min-h-[40px] sm:min-w-[40px] sm:px-2.5"
              >
                <Search size={15} strokeWidth={1.8} className="text-pine" />
                <span className="hidden text-xs text-ink-secondary lg:inline">Поиск</span>
                <kbd className="hidden rounded-[4px] border border-hairline bg-recessed px-1.5 py-0.5 font-mono text-[10px] text-ink-muted xl:inline">
                  Ctrl+K
                </kbd>
              </button>
            )}

            {/* Plot Selector */}
            <div className="relative min-w-0 shrink">
              <button
                type="button"
                data-tour="plot-selector"
                onClick={() => {
                  setMenuOpen((prev) => !prev);
                  setHelpOpen(false);
                  setProfileOpen(false);
                }}
                className="flex min-h-[34px] max-w-full items-center gap-1 rounded-instrument border border-hairline bg-card px-1.5 py-1 text-left transition-colors hover:border-pine/60 sm:min-h-[40px] sm:gap-1.5 sm:px-3 sm:py-1.5"
                aria-expanded={menuOpen}
                aria-label="Выбрать участок"
              >
                <span className="max-w-[46px] truncate text-xs font-medium text-ink-primary sm:max-w-[200px] md:max-w-[250px] sm:text-sm">
                  {activePlot?.name ?? 'Участок'}
                </span>
                <ChevronDown
                  size={12}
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
                            <div className="truncate text-xs font-semibold text-ink-primary sm:text-sm">
                              {plot.name}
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

          {/* Profile & Experience Level Pill */}
          <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setHelpOpen(false);
                  setMenuOpen(false);
                }}
                className="flex min-h-[34px] items-center gap-1 rounded-instrument border border-hairline bg-card px-1.5 text-xs font-medium text-ink-primary hover:border-pine/60 sm:min-h-[40px] sm:gap-1.5 sm:px-2.5"
                aria-expanded={profileOpen}
                aria-label="Профиль и уровень опыта"
              >
                <UserIcon size={13} strokeWidth={1.75} className="hidden shrink-0 text-pine sm:inline" />
                <span className="hidden max-w-[110px] truncate sm:inline">
                  {activeUser.fullName.split(' ')[0]}
                </span>
                <span className="rounded-[4px] bg-recessed px-1 py-0.5 font-mono text-[9.5px] font-semibold text-pine sm:px-1.5 sm:text-[10px]">
                  {EXPERIENCE_LEVEL_META[activeUser.experienceLevel].label}
                </span>
              </button>

            {profileOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setProfileOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 z-40 mt-1.5 w-[min(92vw,310px)] rounded-sheet border border-hairline bg-card p-3">
                  <div className="border-b border-hairline pb-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-sm font-bold text-ink-primary">
                        {activeUser.fullName}
                      </div>
                      <span className="rounded-full border border-hairline bg-recessed px-2 py-0.5 font-mono text-[10px] text-pine">
                        {MODE_LABELS[activeUser.mode]}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-ink-secondary">
                      {activeUser.organization}
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1.5 font-mono text-[10px] uppercase text-ink-muted">
                      УРОВЕНЬ ОПЫТА
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {LEVELS.map((lvl) => {
                        const active = activeUser.experienceLevel === lvl;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            onClick={async () => {
                              await onChangeExperienceLevel(lvl);
                            }}
                            className={`min-h-[34px] rounded-[5px] border px-1.5 text-[11px] font-semibold transition-colors ${
                              active
                                ? 'border-pine bg-pine text-ink-onPine'
                                : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
                            }`}
                          >
                            {EXPERIENCE_LEVEL_META[lvl].label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-hairline pt-2.5">
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                      {isOnline ? (
                        <Wifi size={12} strokeWidth={1.75} className="text-pine" />
                      ) : (
                        <WifiOff size={12} strokeWidth={1.75} className="text-ochre" />
                      )}
                      {isOnline ? 'ОНЛАЙН' : 'ОФЛАЙН'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onOpenSettings();
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-instrument border border-hairline bg-recessed px-2.5 text-xs font-medium text-ink-primary hover:border-pine/60"
                      >
                        <Settings size={12} strokeWidth={1.75} className="text-pine" />
                        <span>Настройки</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onLogout();
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-2.5 text-xs font-medium text-ink-primary hover:border-terracotta hover:text-terracotta"
                      >
                        <LogOut size={13} strokeWidth={1.75} />
                        <span>
                          {isNativePlatform() ? 'Выйти' : 'Очистить'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Help "?" Button & Menu */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-tour="help-button"
              onClick={() => {
                setHelpOpen((prev) => !prev);
                setProfileOpen(false);
                setMenuOpen(false);
              }}
              aria-expanded={helpOpen}
              aria-label="Справка, онбординг и тур"
              className="flex min-h-[34px] min-w-[30px] items-center justify-center rounded-instrument border border-hairline bg-card text-ink-primary hover:border-pine sm:min-h-[40px] sm:min-w-[40px]"
            >
              <HelpCircle size={15} strokeWidth={1.75} className="text-pine" />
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
                    ПОМОЩЬ И ОБУЧЕНИЕ
                  </div>
                  <div className="mt-1.5 space-y-1">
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

                    {onOpenMascotHint && (
                      <button
                        type="button"
                        onClick={() => {
                          setHelpOpen(false);
                          onOpenMascotHint();
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2 rounded-instrument px-2.5 text-left text-xs font-medium text-ink-primary hover:bg-recessed"
                      >
                        <HelpCircle size={14} strokeWidth={1.75} className="text-pine" />
                        <span>Подсказка маскота по экрану</span>
                      </button>
                    )}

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
                        <span>Словарь терминов</span>
                      </button>
                    )}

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

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-card px-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-pine/60 sm:min-h-[40px] sm:min-w-[40px] sm:px-2.5"
            aria-label={
              theme === 'light'
                ? 'Включить тёмную тему'
                : 'Включить светлую тему'
            }
            title={theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}
          >
            {theme === 'light' ? (
              <Moon size={15} strokeWidth={1.6} className="text-ink-secondary" />
            ) : (
              <Sun size={15} strokeWidth={1.6} className="text-ochre" />
            )}
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.04em] md:inline">
              {theme === 'light' ? 'Тёмная' : 'Светлая'}
            </span>
          </button>

          {/* Settings Gear */}
          <button
            type="button"
            data-tour="settings-button"
            onClick={() => {
              setMenuOpen(false);
              setHelpOpen(false);
              setProfileOpen(false);
              onOpenSettings();
            }}
            aria-label="Открыть настройки приложения"
            title="Настройки"
            className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-instrument border border-hairline bg-card text-ink-primary transition-colors hover:border-pine/60 sm:min-h-[40px] sm:min-w-[40px]"
          >
            <Settings size={15} strokeWidth={1.7} className="text-ink-secondary" />
          </button>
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
              onSubmit={handleCreateSubmit}
              className="flex-1 space-y-3.5 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5"
            >
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase tracking-[0.06em] text-ink-secondary">
                  Название участка
                </label>
                <input
                  type="text"
                  required
                  value={plotName}
                  onChange={(e) => setPlotName(e.target.value)}
                  placeholder="Например: Поле №3 у лесополосы"
                  className="min-h-[44px] w-full rounded-instrument border border-hairline bg-paper px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
                />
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
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={areaHa}
                    onChange={(e) => setAreaHa(e.target.value)}
                    className="tabular-mono min-h-[44px] w-full rounded-instrument border border-hairline bg-paper px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
                  />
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
                          setManualROverride(true);
                          setRFactorValue(clampRFactor(Number(e.target.value)));
                        }}
                        aria-label="Ползунок индекса R"
                        className="h-2 flex-1 cursor-pointer accent-pine"
                      />
                      <input
                        type="number"
                        min={40}
                        max={250}
                        step={1}
                        value={rFactorValue}
                        onChange={(e) => {
                          setManualROverride(true);
                          setRFactorValue(clampRFactor(Number(e.target.value)));
                        }}
                        aria-label="Числовое значение индекса R"
                        className="tabular-mono min-h-[38px] w-20 rounded-instrument border border-hairline bg-card px-2 text-center text-sm font-bold text-pine focus:border-pine focus:outline-none"
                      />
                    </div>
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
