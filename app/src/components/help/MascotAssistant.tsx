import React, { useEffect } from 'react';
import { ArrowRight, Compass, Sparkles, X } from 'lucide-react';
import { SoilMascot } from '@/components/brand/SoilMascot';
import { useRegisterBackLayer } from '@/services/backNavigation';
import {
  EXPERIENCE_LEVEL_META,
  type ExperienceLevel,
  type NavTab,
  type Plot,
} from '@/types/soil';

interface MascotAssistantProps {
  open: boolean;
  hiddenTrigger?: boolean;
  activeTab: NavTab;
  experienceLevel: ExperienceLevel;
  sampleCount: number;
  activePlot: Plot | null;
  onOpen: () => void;
  onClose: () => void;
  onStartTour: () => void;
  onOpenOnboarding: () => void;
  onNavigate: (tab: NavTab) => void;
}

interface ContextualAdvice {
  heading: string;
  tip: string;
  ctaLabel?: string;
  ctaTab?: NavTab;
}

function getContextualAdvice(
  tab: NavTab,
  level: ExperienceLevel,
  sampleCount: number,
  activePlot: Plot | null,
): ContextualAdvice {
  if (tab === 'journal') {
    if (sampleCount === 0) {
      return {
        heading: activePlot
          ? `Участок «${activePlot.name}» пока без проб`
          : 'Начнём с первого участка или пробы',
        tip: 'Нажмите «Добавить первую пробу» или кнопку «+», чтобы занести замеры вручную либо через фото-сканер ИИ. Новый участок с картой можно создать в списке сверху.',
        ctaLabel: 'Добавить первую пробу',
        ctaTab: 'capture',
      };
    }
    return {
      heading: `В дневнике ${sampleCount} проб(ы)`,
      tip:
        level === 'pro'
          ? 'Нажмите на любую карточку разреза для просмотра горизонтов A₀–G, pH(KCl), ΔE и смыва USLE. Используйте фильтры нормы/риска сверху.'
          : 'Нажмите на любую карточку в списке, чтобы увидеть цветные слои почвы, советы по посадкам и что нужно улучшить.',
      ctaLabel: 'Посмотреть на карте',
      ctaTab: 'atlas',
    };
  }

  if (tab === 'atlas') {
    return {
      heading: 'Карта разрезов и Live GPS',
      tip: 'Включите «Где я (Live GPS)», чтобы увидеть своё местоположение синей пульсирующей точкой с кругом точности, или нажмите «Поставить пробу здесь» — координаты подставятся сами.',
      ctaLabel: 'Поставить пробу',
      ctaTab: 'capture',
    };
  }

  if (tab === 'capture') {
    return {
      heading: 'Запись новой пробы: 2 режима',
      tip: 'Переключатель в самом верху выбирает способ: «Вручную» (если замеры уже есть на бумаге или приборах) или «Сканер по фото (ИИ)» — нейросеть определит цвет Munsell и заполнит черновик.',
    };
  }

  if (tab === 'instruments') {
    return {
      heading: 'Полевые приборы и калькуляторы',
      tip:
        level === 'hobbyist'
          ? 'Откройте вкладку «NPK + Известкование» и переключите на сотки — получите точный вес доломитовой муки и удобрений для грядки.'
          : 'Доступны гироскопический уклономер для фактора LS (USLE), тест шнура Качинского, линейка pH и туковые калькуляторы.',
    };
  }

  if (tab === 'ai') {
    return {
      heading: 'Цифровой почвовед и сравнение проб',
      tip:
        level === 'pro'
          ? 'Прикрепите сразу несколько разрезов, участок или фото: ИИ сравнит pH(KCl), гумус, ΔE, бонитет и смыв USLE — локально офлайн или через облачный ключ.'
          : 'Прикрепите одну или несколько проб через кнопку «+ Прикрепить»: ИИ сравнит их, подскажет подходящие культуры и посчитает норму доломитовой муки и удобрений на сотку и грядку.',
    };
  }

  if (tab === 'glossary') {
    return {
      heading: 'Словарь почвоведа и дачника',
      tip: 'Используйте поиск или переключатели категорий сверху, чтобы быстро найти любой термин и практический совет для поля.',
    };
  }

  return {
    heading: 'Паспорт участка и экспорт',
    tip: 'Здесь собраны аналитика по разрезам, смыв USLE, экспорт в Excel и печать агрохимического паспорта. Для диалога с ИИ перейдите во вкладку «ИИ».',
  };
}

export const MascotAssistant: React.FC<MascotAssistantProps> = ({
  open,
  hiddenTrigger = false,
  activeTab,
  experienceLevel,
  sampleCount,
  activePlot,
  onOpen,
  onClose,
  onStartTour,
  onOpenOnboarding,
  onNavigate,
}) => {
  useRegisterBackLayer(open, onClose, 'mascot-assistant-modal');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const advice = getContextualAdvice(activeTab, experienceLevel, sampleCount, activePlot);

  return (
    <>
      {!open && !hiddenTrigger && (
        <button
          type="button"
          data-tour="mascot-floating-btn"
          onClick={onOpen}
          className="fixed bottom-[calc(4.85rem+var(--safe-bottom))] right-3 z-30 flex min-h-[44px] items-center gap-2 rounded-full border border-pine bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-primary transition-transform hover:border-pine active:scale-95 sm:px-3.5 lg:bottom-6 lg:right-6 no-print"
          aria-label="Подсказка маскота по текущему экрану"
          title="Подсказка маскота по текущему экрану"
        >
          <SoilMascot mood="hint" size={28} />
          <span className="hidden sm:inline">Подсказка</span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Подсказка Почвоведа"
        >
          <div className="w-full max-w-md rounded-sheet border border-pine/50 bg-card p-5">
            <div className="flex items-start justify-between gap-3 border-b border-hairline pb-3">
              <div className="flex items-center gap-3">
                <SoilMascot mood="hint" size={56} />
                <div>
                  <div className="specimen-line text-pine">
                    ПОМОЩНИК · РЕЖИМ «{EXPERIENCE_LEVEL_META[experienceLevel].label.toUpperCase()}»
                  </div>
                  <h2 className="mt-0.5 text-base font-bold text-ink-primary sm:text-lg">
                    {advice.heading}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-instrument border border-hairline text-ink-secondary hover:text-ink-primary"
                aria-label="Закрыть подсказку"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <p className="mt-3.5 text-xs leading-relaxed text-ink-secondary sm:text-sm">
              {advice.tip}
            </p>

            <div className="mt-4 space-y-2">
              {advice.ctaLabel && advice.ctaTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(advice.ctaTab!);
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
                >
                  <span>{advice.ctaLabel}</span>
                  <ArrowRight size={14} strokeWidth={2} />
                </button>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartTour();
                  }}
                  className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-medium text-ink-primary hover:border-pine"
                >
                  <Compass size={14} strokeWidth={1.75} className="text-pine" />
                  <span>Тур по кнопкам</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOnboarding();
                  }}
                  className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-medium text-ink-primary hover:border-pine"
                >
                  <Sparkles size={14} strokeWidth={1.75} className="text-pine" />
                  <span>Мастер настройки</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
