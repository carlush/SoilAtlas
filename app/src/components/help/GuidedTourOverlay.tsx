import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { SoilMascot } from '@/components/brand/SoilMascot';
import { useRegisterBackLayer } from '@/services/backNavigation';
import type { NavTab } from '@/types/soil';

interface TourStep {
  selectors: string[];
  requiredTab?: NavTab;
  title: string;
  description: string;
}

function buildTourSteps(sampleCount: number): TourStep[] {
  const firstStep: TourStep =
    sampleCount > 0
      ? {
          selectors: ['[data-tour="sample-card"]'],
          requiredTab: 'journal',
          title: 'Карточка пробы в журнале',
          description:
            'Нажмите на любую карточку пробы целиком: я открою вертикальный разрез горизонтов, шкалу pH и выводы по Докучаеву.',
        }
      : {
          selectors: ['[data-tour="empty-add-sample"]', '[data-tour="plot-selector"]'],
          requiredTab: 'journal',
          title: 'Дневник пока пуст — добавьте первую пробу',
          description:
            'Нажмите «Добавить первую пробу» (или создайте свой участок сверху в списке полигонов), чтобы записать первый почвенный разрез.',
        };

  return [
    firstStep,
    {
      selectors: ['[data-tour="plot-selector"]'],
      title: 'Выбор и создание участка на карте',
      description:
        'Нажмите сюда, чтобы переключить участок или создать новый: точку и климат-зону R можно указать на мини-карте или по GPS.',
    },
    {
      selectors: ['[data-tour="nav-capture"]'],
      title: 'Кнопка «+» — новая проба (Вручную / ИИ)',
      description:
        'Здесь можно вносить замеры полностью вручную без камеры или включить ИИ-сканер фото для автоматического заполнения черновика.',
    },
    {
      selectors: ['[data-tour="nav-atlas"]'],
      title: 'Раздел «Карта» и Live GPS',
      description:
        'Смотрите точки на спутнике и схеме, включайте «Где я (Live GPS)» с синей точкой или нажимайте «Поставить пробу здесь».',
    },
    {
      selectors: ['[data-tour="nav-instruments"]'],
      title: 'Раздел «Приборы»',
      description:
        'Полевой уклономер (USLE), линейка pH, тест шнура Качинского, калькулятор удобрений NPK/известкования и справочник культур.',
    },
    {
      selectors: ['[data-tour="nav-passport"]'],
      title: 'Раздел «Паспорт» и отчёты',
      description:
        'Графики распределения по участку, выгрузка 4-листового Excel и печать агрохимического паспорта в PDF.',
    },
    {
      selectors: ['[data-tour="mascot-floating-btn"]', '[data-tour="help-button"]'],
      title: 'ИИ-Почвовед и справочник всегда рядом',
      description:
        'Нажмите на Почвоведа в правом нижнем углу, чтобы открыть чат с ИИ-агрономом по вашим пробам, а значок «?» сверху откроет словарь всех терминов и настройки.',
    },
  ];
}

interface GuidedTourOverlayProps {
  active: boolean;
  sampleCount: number;
  onEnsureTab: (tab: NavTab) => void;
  onClose: () => void;
}

function findVisibleTarget(selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return el;
      }
    }
  }
  return null;
}

export const GuidedTourOverlay: React.FC<GuidedTourOverlayProps> = ({
  active,
  sampleCount,
  onEnsureTab,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useRegisterBackLayer(active, onClose, 'guided-tour');

  const steps = useMemo(() => buildTourSteps(sampleCount), [sampleCount]);
  const safeIdx = Math.min(stepIdx, steps.length - 1);
  const current = steps[safeIdx];

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, onClose]);

  useEffect(() => {
    if (!active) {
      setStepIdx(0);
      return;
    }
    if (current.requiredTab) {
      onEnsureTab(current.requiredTab);
    }

    const measure = () => {
      const target = findVisibleTarget(current.selectors);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        setRect(target.getBoundingClientRect());
      } else {
        setRect(null);
      }
    };

    const timer = window.setTimeout(measure, 160);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [active, safeIdx, current.selectors, current.requiredTab, onEnsureTab]);

  if (!active) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const isLastStep = safeIdx === steps.length - 1;

  // Keep floating tour card cleanly positioned away from spotlight element & screen edges
  const estimatedCardHeight = 248;
  const placeAbove = rect ? rect.bottom > vh * 0.56 : false;
  const cardTop = rect
    ? placeAbove
      ? Math.max(12, rect.top - estimatedCardHeight)
      : Math.min(vh - estimatedCardHeight, rect.bottom + 14)
    : Math.max(24, vh * 0.28);
  const cardWidth = Math.min(vw - 24, 340);
  const cardLeft = rect
    ? Math.min(Math.max(12, rect.left), Math.max(12, vw - cardWidth - 12))
    : Math.max(12, (vw - cardWidth) / 2);

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Интерактивный тур"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/65"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Green Spotlight Frame */}
      {rect && (
        <div
          style={{
            top: Math.max(4, rect.top - 5),
            left: Math.max(4, rect.left - 5),
            width: Math.min(vw - 8, rect.width + 10),
            height: rect.height + 10,
          }}
          className="pointer-events-none fixed z-50 rounded-sheet border-2 border-pine bg-transparent"
        />
      )}

      {/* Floating Mascot Step Card */}
      <div
        style={{ top: cardTop, left: cardLeft, width: cardWidth }}
        className="fixed z-50 rounded-sheet border border-pine bg-card p-4"
      >
        <div className="flex items-center justify-between border-b border-hairline pb-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-pine">
            ПОЧВОВЕД · ШАГ {safeIdx + 1} ИЗ {steps.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-hairline text-ink-muted hover:text-ink-primary"
            aria-label="Завершить тур"
          >
            <X size={13} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-3 flex items-start gap-3">
          <SoilMascot mood={isLastStep ? 'success' : 'hint'} size={46} />
          <div className="min-w-0">
            <h3 className="text-sm font-bold leading-snug text-ink-primary">
              {current.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              {current.description}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-instrument border border-hairline bg-recessed px-2.5 text-xs font-medium text-ink-primary disabled:opacity-35"
          >
            <ArrowLeft size={13} strokeWidth={1.75} />
            <span>Назад</span>
          </button>

          {!isLastStep ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-instrument bg-pine px-3 text-xs font-semibold text-ink-onPine"
            >
              <span>Далее</span>
              <ArrowRight size={13} strokeWidth={2} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-instrument bg-pine px-3 text-xs font-semibold text-ink-onPine"
            >
              <span>Завершить</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
