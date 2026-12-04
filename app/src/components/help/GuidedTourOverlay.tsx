import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useRegisterBackLayer } from '@/services/backNavigation';
import type { NavTab } from '@/types/soil';

interface TourStep {
  selector: string;
  requiredTab?: NavTab;
  title: string;
  description: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="sample-card"]',
    requiredTab: 'journal',
    title: 'Карточка пробы',
    description:
      'Каждая карточка кликабельна целиком: нажмите, чтобы открыть вертикальный разрез горизонтов, шкалу pH и выводы по Докучаеву.',
  },
  {
    selector: '[data-tour="nav-capture"]',
    title: 'Зелёная кнопка «+» — новая проба и камера',
    description:
      'Здесь вы фотографируете почву нейросетевым сканером, фиксируете GPS и создаёте новую точку разреза.',
  },
  {
    selector: '[data-tour="nav-atlas"]',
    title: 'Раздел «Карта»',
    description:
      'Все ваши пробы на карте OpenStreetMap, спутнике и топо-подложке с раскраской по бонитету, кислотности и эрозии.',
  },
  {
    selector: '[data-tour="nav-instruments"]',
    title: 'Раздел «Приборы»',
    description:
      'Живой уклономер (USLE), шкала pH, тест шнура Качинского, калькулятор удобрений NPK/известкования и справочник.',
  },
  {
    selector: '[data-tour="nav-passport"]',
    title: 'Раздел «Паспорт»',
    description:
      'Графики распределения по участку, чат с «Цифровым почвоведом» (с прикреплением фото!), выгрузка 4-листового Excel и печать PDF.',
  },
  {
    selector: '[data-tour="help-button"]',
    title: 'Кнопка помощи «?»',
    description:
      'Отсюда в любой момент можно заново запустить онбординг, этот тур или включить/выключить обучающие подсказки на экранах.',
  },
];

interface GuidedTourOverlayProps {
  active: boolean;
  onEnsureTab: (tab: NavTab) => void;
  onClose: () => void;
}

function findVisibleTarget(selector: string): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

export const GuidedTourOverlay: React.FC<GuidedTourOverlayProps> = ({
  active,
  onEnsureTab,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useRegisterBackLayer(active, onClose, 'guided-tour');

  const current = TOUR_STEPS[stepIdx];

  useEffect(() => {
    if (!active) {
      setStepIdx(0);
      return;
    }
    if (current.requiredTab) {
      onEnsureTab(current.requiredTab);
    }

    const measure = () => {
      const target = findVisibleTarget(current.selector);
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
  }, [active, stepIdx, current.selector, current.requiredTab, onEnsureTab]);

  if (!active) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;

  // Position tooltip cleanly away from bottom bar or spotlight box
  const placeAbove = rect ? rect.bottom > vh * 0.62 : false;
  const cardTop = rect
    ? placeAbove
      ? Math.max(16, rect.top - 196)
      : Math.min(vh - 210, rect.bottom + 14)
    : vh * 0.32;
  const cardLeft = rect
    ? Math.min(Math.max(12, rect.left), Math.max(12, vw - 332))
    : Math.max(12, vw / 2 - 160);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Интерактивный тур">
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

      {/* Floating Step Card */}
      <div
        style={{ top: cardTop, left: cardLeft }}
        className="fixed z-50 w-[min(calc(100vw-24px),320px)] rounded-sheet border border-pine bg-card p-4"
      >
        <div className="flex items-center justify-between border-b border-hairline pb-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-pine">
            ШАГ {stepIdx + 1} ИЗ {TOUR_STEPS.length}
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

        <h3 className="mt-2.5 text-sm font-bold text-ink-primary">
          {current.title}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          {current.description}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-instrument border border-hairline bg-recessed px-2.5 text-xs font-medium text-ink-primary disabled:opacity-35"
          >
            <ArrowLeft size={13} strokeWidth={1.75} />
            <span>Назад</span>
          </button>

          {stepIdx < TOUR_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => i + 1)}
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
