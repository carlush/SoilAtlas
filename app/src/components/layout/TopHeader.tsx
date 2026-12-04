import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Compass,
  HelpCircle,
  Lightbulb,
  LogOut,
  Moon,
  Plus,
  Sparkles,
  Sun,
  User as UserIcon,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import { soilDb } from '@/db/soilDb';
import { useRegisterBackLayer } from '@/services/backNavigation';
import { isNativePlatform } from '@/services/supabaseClient';
import {
  EXPERIENCE_LEVEL_META,
  type AppSettings,
  type ExperienceLevel,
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
}

const REGION_OPTIONS = [
  { key: 'tula_cfo', label: 'Тульская обл. / ЦФО (R = 120)' },
  { key: 'chernozem', label: 'Центральное Черноземье (R = 135)' },
  { key: 'non_chernozem', label: 'Нечерноземье (R = 95)' },
  { key: 'south_rf', label: 'Юг РФ (R = 165)' },
];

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
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [plotName, setPlotName] = useState('');
  const [locationLabel, setLocationLabel] = useState('Тульская обл., Куркинский МО');
  const [areaHa, setAreaHa] = useState('2.5');
  const [regionKey, setRegionKey] = useState('tula_cfo');
  const [description, setDescription] = useState('');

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

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plotName.trim()) return;
    await onCreatePlot({
      name: plotName.trim(),
      locationLabel: locationLabel.trim() || 'Полевой участок',
      areaHa: Math.max(0.1, Number.parseFloat(areaHa) || 1.0),
      regionKey,
      description: description.trim() || 'Полевой участок мониторинга плодородия почв.',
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
    <header
      className="sticky top-0 z-30 border-b border-hairline bg-paper/95 backdrop-blur-md no-print"
      style={{ paddingTop: 'var(--safe-top)' }}
    >
      <div className="mx-auto flex min-h-[58px] max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex items-center gap-2 lg:hidden">
          <AtlasEmblem size={28} />
          <div className="flex items-center gap-1.5 text-base font-bold tracking-tight text-ink-primary">
            <span className="hidden xs:inline sm:inline">Почвовед</span>
            <span className="h-1.5 w-1.5 rounded-full bg-pine" aria-hidden="true" />
          </div>
        </div>

        <div className="hidden items-center gap-2.5 lg:flex">
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">
            ПОЛИГОН
          </span>
          <span className="h-3 w-px bg-hairline" aria-hidden="true" />
          <span className="font-mono text-[11px] text-ink-secondary">
            {sampleCount} точек в базе
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Plot Selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setHelpOpen(false);
                setProfileOpen(false);
              }}
              className="flex min-h-[40px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-2.5 py-1.5 text-left transition-colors hover:border-pine/60 sm:px-3"
              aria-expanded={menuOpen}
              aria-label="Выбрать участок"
            >
              <span className="max-w-[100px] truncate text-xs font-medium text-ink-primary sm:max-w-[230px] md:max-w-[280px] sm:text-sm">
                {activePlot?.name ?? 'Участок'}
              </span>
              <ChevronDown
                size={14}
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
                      onClick={() => {
                        setMenuOpen(false);
                        setCreateOpen(true);
                      }}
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
                              : 'border-transparent hover:bg-recessed/60'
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
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setHelpOpen(false);
                setMenuOpen(false);
              }}
              className="flex min-h-[40px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-2.5 text-xs font-medium text-ink-primary hover:border-pine/60"
              aria-expanded={profileOpen}
              aria-label="Профиль и уровень опыта"
            >
              <UserIcon size={14} strokeWidth={1.75} className="text-pine" />
              <span className="hidden max-w-[110px] truncate sm:inline">
                {activeUser.fullName.split(' ')[0]}
              </span>
              <span className="rounded-[4px] bg-recessed px-1.5 py-0.5 font-mono text-[10px] font-semibold text-pine">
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

                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout();
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-medium text-ink-primary hover:border-terracotta hover:text-terracotta"
                    >
                      <LogOut size={13} strokeWidth={1.75} />
                      <span>
                        {isNativePlatform() ? 'Выйти' : 'Очистить'}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Help "?" Button & Menu */}
          <div className="relative">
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
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-instrument border border-hairline bg-card text-ink-primary hover:border-pine"
            >
              <HelpCircle size={17} strokeWidth={1.75} className="text-pine" />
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
                      <span>Тур по кнопкам (6 шагов)</span>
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

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-card px-2.5 text-xs font-medium text-ink-primary transition-colors hover:border-pine/60"
            aria-label={
              theme === 'light'
                ? 'Включить тёмную тему'
                : 'Включить светлую тему'
            }
            title={theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}
          >
            {theme === 'light' ? (
              <Moon size={16} strokeWidth={1.6} className="text-ink-secondary" />
            ) : (
              <Sun size={16} strokeWidth={1.6} className="text-ochre" />
            )}
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.04em] md:inline">
              {theme === 'light' ? 'Тёмная' : 'Светлая'}
            </span>
          </button>
        </div>
      </div>

      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-plot-title"
        >
          <div className="w-full max-w-md rounded-sheet border border-hairline bg-card p-5">
            <div className="flex items-start justify-between border-b border-hairline pb-3">
              <div>
                <div className="specimen-line">НОВЫЙ ПОЛИГОН</div>
                <h2
                  id="create-plot-title"
                  className="mt-1 text-xl font-bold text-ink-primary"
                >
                  Создать участок мониторинга
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-instrument border border-hairline text-ink-secondary hover:bg-recessed"
                aria-label="Закрыть"
              >
                <X size={18} strokeWidth={1.6} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3.5">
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase tracking-[0.06em] text-ink-secondary">
                    Локация / Район
                  </label>
                  <input
                    type="text"
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    className="min-h-[44px] w-full rounded-instrument border border-hairline bg-paper px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.06em] text-ink-secondary">
                  Агроклиматическая зона (индекс R)
                </span>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {REGION_OPTIONS.map((reg) => {
                    const active = regionKey === reg.key;
                    return (
                      <button
                        key={reg.key}
                        type="button"
                        onClick={() => setRegionKey(reg.key)}
                        className={`min-h-[42px] rounded-instrument border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'border-pine bg-pine text-ink-onPine'
                            : 'border-hairline bg-paper text-ink-primary hover:border-pine/50'
                        }`}
                      >
                        {reg.label}
                      </button>
                    );
                  })}
                </div>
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

              <div className="flex items-center justify-end gap-2 border-t border-hairline pt-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[42px] rounded-instrument border border-hairline bg-paper px-4 text-sm font-medium text-ink-secondary hover:text-ink-primary"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-instrument bg-pine px-4 text-sm font-semibold text-ink-onPine"
                >
                  Создать участок
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};
