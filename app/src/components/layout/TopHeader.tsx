import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Moon,
  Plus,
  Sun,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import type { Plot, ThemeMode } from '@/types/soil';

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
}

const REGION_OPTIONS = [
  { key: 'tula_cfo', label: 'Тульская обл. / ЦФО (R = 120)' },
  { key: 'chernozem', label: 'Центральное Черноземье (R = 135)' },
  { key: 'non_chernozem', label: 'Нечерноземье (R = 95)' },
  { key: 'south_rf', label: 'Юг РФ (R = 165)' },
];

export const TopHeader: React.FC<TopHeaderProps> = ({
  plots,
  activePlot,
  onSelectPlot,
  onCreatePlot,
  theme,
  onToggleTheme,
  isOnline,
  sampleCount,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [plotName, setPlotName] = useState('');
  const [locationLabel, setLocationLabel] = useState('Тульская обл., Куркинский МО');
  const [areaHa, setAreaHa] = useState('2.5');
  const [regionKey, setRegionKey] = useState('tula_cfo');
  const [description, setDescription] = useState('');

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

  return (
    <header
      className="sticky top-0 z-30 border-b border-hairline bg-paper/95 backdrop-blur-md no-print"
      style={{ paddingTop: 'var(--safe-top)' }}
    >
      <div className="mx-auto flex min-h-[58px] max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex items-center gap-2.5 lg:hidden">
          <AtlasEmblem size={28} />
          <div className="flex items-center gap-1.5 text-base font-bold tracking-tight text-ink-primary">
            <span>Почвовед</span>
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

        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex min-h-[42px] items-center gap-2 rounded-instrument border border-hairline bg-card px-3 py-1.5 text-left transition-colors hover:border-pine/60"
              aria-expanded={menuOpen}
              aria-label="Выбрать участок"
            >
              <span className="max-w-[140px] truncate text-xs font-medium text-ink-primary sm:max-w-[280px] md:max-w-[340px] sm:text-sm">
                {activePlot?.name ?? 'Выберите участок'}
              </span>
              <ChevronDown
                size={15}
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

          <div
            title={
              isOnline
                ? 'Онлайн · данные сохраняются в IndexedDB'
                : 'Офлайн-режим · автономная база IndexedDB'
            }
            className="hidden min-h-[42px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-2.5 font-mono text-[11px] text-ink-secondary sm:flex"
          >
            {isOnline ? (
              <Wifi size={14} strokeWidth={1.75} className="text-pine" />
            ) : (
              <WifiOff size={14} strokeWidth={1.75} className="text-ochre" />
            )}
            <span>{isOnline ? 'ЛОКАЛЬНО' : 'ОФЛАЙН'}</span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex min-h-[42px] min-w-[42px] items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-card px-2.5 text-xs font-medium text-ink-primary transition-colors hover:border-pine/60"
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
