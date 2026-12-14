import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Camera,
  Compass,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Mountain,
  PencilLine,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sprout,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { soilDb } from '@/db/soilDb';
import type { InstrumentTab } from '@/pages/InstrumentsPage';
import type { CaptureInputMode } from '@/pages/CaptureSamplePage';
import { resolvePlotRFactor } from '@/science/usleCalculator';
import { useRegisterBackLayer } from '@/services/backNavigation';
import type { NavTab, Plot, SoilSample } from '@/types/soil';

export type QuickSearchAction =
  | { type: 'tab'; tab: NavTab }
  | { type: 'instrument'; subTab: InstrumentTab }
  | { type: 'capture'; mode: CaptureInputMode }
  | { type: 'ai' }
  | { type: 'settings' }
  | { type: 'create_plot' }
  | { type: 'glossary' }
  | { type: 'tour' }
  | { type: 'select_plot'; plotId: string }
  | { type: 'inspect_sample'; sample: SoilSample };

interface QuickFeatureItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  keywords: string;
  icon: LucideIcon;
  action: QuickSearchAction;
}

const FEATURE_CATALOG: QuickFeatureItem[] = [
  {
    id: 'feat-clinometer-usle',
    title: 'Уклономер и расчёт смыва USLE',
    subtitle: 'Наклон, гироскоп, индекс R (40–250) и водная эрозия',
    category: 'Приборы',
    keywords: 'уклономер наклон гироскоп градус склон смыв эрозия usle r k ls c p',
    icon: Mountain,
    action: { type: 'instrument', subTab: 'usle' },
  },
  {
    id: 'feat-npk',
    title: 'Калькулятор NPK и известкование',
    subtitle: 'Нормы азота, фосфора, калия и доломитовой муки на сотку/га',
    category: 'Приборы',
    keywords: 'калькулятор npk удобрения известкование доломитовая мука известь азот фосфор калий сотки туки доза',
    icon: FlaskConical,
    action: { type: 'instrument', subTab: 'npk' },
  },
  {
    id: 'feat-kachinsky-ph',
    title: 'Шнур Качинского и шкала pH',
    subtitle: 'Гранулометрия (глина/суглинок/песок), кислотность и разрез Докучаева',
    category: 'Приборы',
    keywords: 'шнур качинского глина песок суглинок супесь гранулометрия шкала ph кислотность разрез докучаева гумус',
    icon: Layers,
    action: { type: 'instrument', subTab: 'classifier' },
  },
  {
    id: 'feat-handbook',
    title: 'Справочник культур и почв',
    subtitle: 'Оптимумы pH для овощей и сада, признаки горизонтов и Munsell',
    category: 'Приборы',
    keywords: 'справочник культур овощи сад оптимум ph почвы манселл munsell термины',
    icon: BookMarked,
    action: { type: 'instrument', subTab: 'handbook' },
  },
  {
    id: 'feat-scanner-ai',
    title: 'Сканер по фото (ИИ) и камера',
    subtitle: 'Распознавание цвета Munsell, гумуса и структуры ИИ-Почвоведом по фото',
    category: 'Новая проба',
    keywords: 'сканер по фото камера нейросеть заложить пробу снимок munsell распознать ии почвовед',
    icon: Camera,
    action: { type: 'capture', mode: 'ai_scanner' },
  },
  {
    id: 'feat-capture-manual',
    title: 'Новая проба вручную',
    subtitle: 'Прямой ввод полевых замеров, GPS и горизонтов без фото',
    category: 'Новая проба',
    keywords: 'новая проба вручную заложить разрез добавить точку параметры замеры',
    icon: PencilLine,
    action: { type: 'capture', mode: 'manual' },
  },
  {
    id: 'feat-ai-chat',
    title: 'Чат с ИИ-Почвоведом',
    subtitle: 'Сравнение проб, разбор участка, фото и советы по удобрениям',
    category: 'ИИ-Почвовед',
    keywords: 'чат с ии почвоведом консультант ассистент вопрос фото совет сравнение проб',
    icon: MessageSquare,
    action: { type: 'ai' },
  },
  {
    id: 'feat-export',
    title: 'Паспорт, экспорт Excel / PDF и графики',
    subtitle: '4-листовой отчёт XLSX, печатный паспорт PDF и диаграммы',
    category: 'Паспорт',
    keywords: 'экспорт excel xlsx pdf печать паспорт графики отчёт скачать',
    icon: FileSpreadsheet,
    action: { type: 'tab', tab: 'passport' },
  },
  {
    id: 'feat-rotation',
    title: 'Севооборот и подбор культур',
    subtitle: 'Журнал «Что росло», проверка предшественников и советы на сезон',
    category: 'Паспорт',
    keywords: 'севооборот что росло посадить предшественник томаты картофель сидерат плодосмен',
    icon: Sprout,
    action: { type: 'tab', tab: 'passport' },
  },
  {
    id: 'feat-sharing',
    title: 'Совместный доступ по инвайт-коду',
    subtitle: 'Поделиться участком или присоединиться с ролью Редактор / Наблюдатель',
    category: 'Паспорт',
    keywords: 'поделиться участком совместный доступ инвайт код пригласить присоединиться роль владелец редактор наблюдатель',
    icon: Users,
    action: { type: 'tab', tab: 'passport' },
  },
  {
    id: 'feat-settings',
    title: 'Настройки: интерфейс, облако, бэкап и ИИ',
    subtitle: 'Навигация, единицы площади, облачный профиль, JSON-архив, обновления и режимы ИИ',
    category: 'Система',
    keywords: 'настройки ии почвовед легкий средний высокий облако навигация тема сотки гектары бэкап обновление',
    icon: Settings,
    action: { type: 'settings' },
  },
  {
    id: 'feat-atlas-gps',
    title: 'Live GPS на карте и поиск места',
    subtitle: 'Пульсирующая геолокация, поиск адреса и слои Бонитет / pH / USLE',
    category: 'Карта',
    keywords: 'live gps на карте где я геолокация спутник карта точка поиск адреса',
    icon: MapIcon,
    action: { type: 'tab', tab: 'atlas' },
  },
  {
    id: 'feat-create-plot',
    title: 'Создать новый участок',
    subtitle: 'Открыть карту участка, GPS и настройку индекса R',
    category: 'Полигоны',
    keywords: 'создать участок новый полигон карта адрес границы гектары r',
    icon: Plus,
    action: { type: 'create_plot' },
  },
  {
    id: 'feat-glossary',
    title: 'Словарь почвенных терминов',
    subtitle: 'Понятные объяснения pH, гумуса, USLE, Манселла, сидератов и доломитки',
    category: 'Справка',
    keywords: 'словарь терминов глоссарий значение определение перегной гумус бонитет горизонт',
    icon: BookOpen,
    action: { type: 'glossary' },
  },
  {
    id: 'feat-tour',
    title: 'Обучение и интерактивный тур',
    subtitle: 'Пошаговый гид с маскотом по основным кнопкам приложения',
    category: 'Помощь',
    keywords: 'обучение тур маскот подсказки мастер настройки новичок помощь',
    icon: Compass,
    action: { type: 'tour' },
  },
];

interface QuickSearchModalProps {
  open: boolean;
  plots: Plot[];
  activePlotId: string;
  onClose: () => void;
  onExecute: (action: QuickSearchAction) => void;
}

interface FlattenedEntry {
  key: string;
  kind: 'feature' | 'plot' | 'sample';
  action: QuickSearchAction;
}

function matchesAllTokens(haystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const lower = haystack.toLowerCase();
  return tokens.every((t) => lower.includes(t));
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  open,
  plots,
  activePlotId,
  onClose,
  onExecute,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useRegisterBackLayer(open, onClose, 'quick-search-modal');

  const allSamples = useLiveQuery(
    () => (open ? soilDb.samples.orderBy('updatedAt').reverse().toArray() : Promise.resolve([] as SoilSample[])),
    [open],
    [] as SoilSample[],
  );

  const plotMap = useMemo(() => {
    const map = new Map<string, Plot>();
    plots.forEach((p) => map.set(p.id, p));
    return map;
  }, [plots]);

  // Reset & focus search field on open
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const tokens = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  const filteredFeatures = useMemo(() => {
    if (tokens.length === 0) {
      return FEATURE_CATALOG.slice(0, 7);
    }
    return FEATURE_CATALOG.filter((f) =>
      matchesAllTokens(`${f.title} ${f.subtitle} ${f.category} ${f.keywords}`, tokens),
    );
  }, [tokens]);

  const filteredPlots = useMemo(() => {
    if (tokens.length === 0) return plots.slice(0, 4);
    return plots.filter((p) =>
      matchesAllTokens(
        `${p.name} ${p.locationLabel} ${p.description} r=${resolvePlotRFactor(p.regionKey)}`,
        tokens,
      ),
    );
  }, [plots, tokens]);

  const filteredSamples = useMemo(() => {
    const userPlotIds = new Set(plots.map((p) => p.id));
    const scoped = allSamples.filter((s) => userPlotIds.size === 0 || userPlotIds.has(s.plotId));
    if (tokens.length === 0) return scoped.slice(0, 5);
    return scoped
      .filter((s) => {
        const pName = plotMap.get(s.plotId)?.name ?? '';
        const num = String(s.sampleNumber).padStart(2, '0');
        return matchesAllTokens(
          `№${num} ${s.sampleNumber} ${s.title} ${s.diagnosis.soilType} ${s.notes} pH ${s.ph} ${s.munsellCode ?? ''} ${pName}`,
          tokens,
        );
      })
      .slice(0, 10);
  }, [allSamples, plots, plotMap, tokens]);

  const flattened = useMemo<FlattenedEntry[]>(() => {
    const items: FlattenedEntry[] = [];
    filteredFeatures.forEach((f) =>
      items.push({ key: f.id, kind: 'feature', action: f.action }),
    );
    filteredPlots.forEach((p) =>
      items.push({
        key: `plot-${p.id}`,
        kind: 'plot',
        action: { type: 'select_plot', plotId: p.id },
      }),
    );
    filteredSamples.forEach((s) =>
      items.push({
        key: `sample-${s.id}`,
        kind: 'sample',
        action: { type: 'inspect_sample', sample: s },
      }),
    );
    return items;
  }, [filteredFeatures, filteredPlots, filteredSamples]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const runAction = (action: QuickSearchAction) => {
    onClose();
    onExecute(action);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (flattened.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (i + 1) % flattened.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (i - 1 + flattened.length) % flattened.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flattened[Math.min(selectedIndex, flattened.length - 1)];
      if (target) runAction(target.action);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  let cursor = 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/65 p-3 pt-12 backdrop-blur-sm sm:p-6 sm:pt-16"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Быстрый поиск по приложению"
    >
      <div className="flex max-h-[82dvh] w-full max-w-xl min-w-0 flex-col overflow-hidden rounded-sheet border border-pine bg-card">
        {/* Search Input Header */}
        <div className="flex items-center gap-2 border-b border-hairline px-3.5 py-2.5 sm:px-4">
          <Search size={17} strokeWidth={1.85} className="shrink-0 text-pine" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Поиск: NPK, уклономер, сканер, Excel, словарь, участок..."
            aria-label="Поисковый запрос"
            className="min-h-[38px] min-w-0 flex-1 bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <span className="hidden rounded-[4px] border border-hairline bg-recessed px-1.5 py-0.5 font-mono text-[10px] text-ink-muted sm:inline">
            ESC
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть поиск"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-instrument border border-hairline text-ink-muted hover:text-ink-primary"
          >
            <X size={15} strokeWidth={1.8} />
          </button>
        </div>

        {/* Search Results Body */}
        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-3 sm:p-4">
          {flattened.length === 0 ? (
            <div className="rounded-instrument border border-hairline bg-recessed p-5 text-center">
              <Sparkles size={18} className="mx-auto text-pine" />
              <div className="mt-1.5 text-sm font-semibold text-ink-primary">
                Ничего не найдено по запросу «{query}»
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                Попробуйте слова: «NPK», «уклономер», «pH», «Качинский», «сканер», «GPS», «Excel» или номер пробы.
              </p>
            </div>
          ) : (
            <>
              {filteredFeatures.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                    ФУНКЦИИ И ПРИБОРЫ ({filteredFeatures.length})
                  </div>
                  <div className="space-y-1">
                    {filteredFeatures.map((item) => {
                      const Icon = item.icon;
                      const entryIdx = cursor++;
                      const active = entryIdx === selectedIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(entryIdx)}
                          onClick={() => runAction(item.action)}
                          className={`flex w-full items-center justify-between gap-3 rounded-instrument border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-pine bg-recessed'
                              : 'border-transparent hover:bg-recessed'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-hairline bg-card text-pine">
                              <Icon size={15} strokeWidth={1.85} />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-ink-primary sm:text-sm">
                                {item.title}
                              </div>
                              <div className="truncate text-[11px] text-ink-secondary">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] uppercase text-ink-muted">
                            {item.category}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredPlots.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                    УЧАСТКИ ({filteredPlots.length})
                  </div>
                  <div className="space-y-1">
                    {filteredPlots.map((plot) => {
                      const entryIdx = cursor++;
                      const active = entryIdx === selectedIndex;
                      const isCurrent = plot.id === activePlotId;
                      return (
                        <button
                          key={plot.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(entryIdx)}
                          onClick={() => runAction({ type: 'select_plot', plotId: plot.id })}
                          className={`flex w-full items-center justify-between gap-3 rounded-instrument border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-pine bg-recessed'
                              : 'border-transparent hover:bg-recessed'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-hairline bg-card text-pine">
                              <MapPin size={15} strokeWidth={1.85} />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-ink-primary sm:text-sm">
                                {plot.name}
                              </div>
                              <div className="truncate font-mono text-[10px] text-ink-muted">
                                {plot.areaHa.toFixed(1)} га · {plot.locationLabel} · R={resolvePlotRFactor(plot.regionKey)}
                              </div>
                            </div>
                          </div>
                          {isCurrent ? (
                            <span className="shrink-0 rounded-full border border-pine bg-recessed px-2 py-0.5 font-mono text-[10px] font-semibold text-pine">
                              Активен
                            </span>
                          ) : (
                            <ArrowUpRight size={14} className="shrink-0 text-ink-muted" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredSamples.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                    СОХРАНЁННЫЕ ПРОБЫ ({filteredSamples.length})
                  </div>
                  <div className="space-y-1">
                    {filteredSamples.map((s) => {
                      const entryIdx = cursor++;
                      const active = entryIdx === selectedIndex;
                      const pName = plotMap.get(s.plotId)?.name;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(entryIdx)}
                          onClick={() => runAction({ type: 'inspect_sample', sample: s })}
                          className={`flex w-full items-center justify-between gap-3 rounded-instrument border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-pine bg-recessed'
                              : 'border-transparent hover:bg-recessed'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] bg-pine font-mono text-xs font-bold text-ink-onPine">
                              {String(s.sampleNumber).padStart(2, '0')}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-ink-primary sm:text-sm">
                                {s.diagnosis.soilType}
                              </div>
                              <div className="truncate font-mono text-[10px] text-ink-muted">
                                {s.title}
                                {pName ? ` · ${pName}` : ''}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right font-mono text-[10px] text-ink-secondary">
                            <div>pH {s.ph.toFixed(1)}</div>
                            <div className="text-pine">{s.diagnosis.bonitetScore}/100</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Shortcut Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-recessed px-4 py-2 font-mono text-[10px] text-ink-muted">
          <span>↑↓ выбор · Enter перейти · Back / Esc закрыть</span>
          <span className="hidden sm:inline">Ctrl+K / Cmd+K</span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
