import React from 'react';
import { Lightbulb, X } from 'lucide-react';
import { soilDb } from '@/db/soilDb';
import type { AppSettings, ExperienceLevel, NavTab } from '@/types/soil';

interface ScreenHintBannerProps {
  tab: NavTab;
  experienceLevel: ExperienceLevel;
  settings: AppSettings | undefined;
}

const HINTS_BY_TAB: Record<
  NavTab,
  Record<ExperienceLevel, string>
> = {
  journal: {
    beginner:
      'Здесь хранятся все точки земли, которые вы проверили. Нажмите на любую карточку с кнопкой «Открыть →», чтобы увидеть разрез вглубь и советы, или нажмите зелёный «+» снизу для новой пробы.',
    hobbyist:
      'Список ваших грядок и зон участка. Нажмите на любую карточку, чтобы увидеть кислотность, запас перегноя и рекомендации по посадкам.',
    pro:
      'Полевой реестр разрезов с бонитетом, pH(KCl), гумусом и смывом USLE. Клик по карточке открывает морфологический паспорт точки.',
  },
  atlas: {
    beginner:
      'На карте видны все ваши точки с GPS-координатами. Переключайте сверху цвета точек («Бонитет», «pH», «USLE»), чтобы сразу увидеть проблемные места.',
    hobbyist:
      'Карта вашего участка: зелёные метки — плодородные зоны, жёлтые и красные — места, где нужна доломитка или защита от размыва.',
    pro:
      'Геоинформационный слой точек WGS-84. Поддерживаются схемы OSM, спутник Esri и топография OpenTopoMap с раскраской по бонитету, pH и USLE.',
  },
  capture: {
    beginner:
      'Сфотографируйте комок земли (можно с белым листом А4 рядом), затем уточните кислотность на линейке и выберите, как катается шнур. Подсказки (?) объяснят каждый шаг.',
    hobbyist:
      'Загрузите фото грядки — ИИ сразу подскажет тип почвы и что проверить. Для точной нормы удобрений отметьте pH и выберите класс по методу шнура.',
    pro:
      'Закладка пробы: мультимодальный сканер TF.js/Vision AI, GPS WGS-84, линейка pH 3.0–9.0, классификация Качинского и конструктор горизонтов A₀–G.',
  },
  instruments: {
    beginner:
      'Здесь живут измерительные приборы: уклономер (меряет наклон земли телефоном), линейка pH, калькулятор удобрений на сотку и карманный справочник.',
    hobbyist:
      'Рассчитайте точный вес удобрений и доломитовой муки на сотку (вкладка «NPK + Известкование») или загляните в «Справочник» за оптимумами pH для овощей и сада.',
    pro:
      'Лабораторный модуль: расчёт USLE (R·K·LS·C·P) с гироскопом, классификатор Докучаева, туковые нормы NPK/CaCO₃ и справочник Качинского.',
  },
  ai: {
    beginner:
      'Спросите у ИИ-почвоведа что угодно о вашей земле. Нажмите «+ Прикрепить», чтобы приложить одну или несколько проб, участок или фотографию.',
    hobbyist:
      'Прикрепляйте карточки грядок, участка и фотографии к вопросам — ИИ подскажет дозы на сотку, совместимые культуры или сравнит разные места участка.',
    pro:
      'Консультант с контекстным прикреплением полигонов, множества разрезов и снимков. Работает как с облачными LLM, так и на локальных правилах и TF.js.',
  },
  glossary: {
    beginner:
      'Здесь собраны понятные объяснения всех терминов из приложения: что такое pH, перегной, доломитовая мука и как проверить землю в поле.',
    hobbyist:
      'Быстрый поиск и фильтр по категориям помогут разобраться в нормах известкования, показателях плодородия и таблицах приборов.',
    pro:
      'Терминологический справочник: коэффициенты USLE (R, K, LS, C, P), гранулометрия Н. А. Качинского, коды Munsell и диагностика горизонтов.',
  },
  passport: {
    beginner:
      'Итоговый раздел: здесь графики по участку, быстрый переход к ИИ-консультанту и выгрузка красивого отчёта в Excel или PDF.',
    hobbyist:
      'Итоги по участку на графиках, выгрузка готовой таблицы Excel и печать агрохимического паспорта. Настройки теперь находятся по иконке шестерёнки сверху.',
    pro:
      'Камеральный анализ (Recharts), 4-листовой Excel-экспорт, печатный паспорт @media print и переход к диалогу с ИИ-консультантом.',
  },
};

export const ScreenHintBanner: React.FC<ScreenHintBannerProps> = ({
  tab,
  experienceLevel,
  settings,
}) => {
  if (!settings?.showHints) return null;
  if (settings.dismissedHints?.includes(tab)) return null;

  const text = HINTS_BY_TAB[tab][experienceLevel];

  const handleDismiss = async () => {
    const existing = settings.dismissedHints ?? [];
    if (!existing.includes(tab)) {
      await soilDb.settings.update('default', {
        dismissedHints: [...existing, tab],
      });
    }
  };

  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-instrument border border-pine/35 bg-card px-3.5 py-2.5 text-xs no-print">
      <div className="flex items-start gap-2.5">
        <Lightbulb size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-pine" />
        <p className="leading-relaxed text-ink-secondary">
          <strong className="text-ink-primary">Что делать здесь:</strong> {text}
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-hairline text-ink-muted hover:text-ink-primary"
        aria-label="Скрыть подсказку экрана"
        title="Скрыть подсказку (можно вернуть в меню ?)"
      >
        <X size={13} strokeWidth={1.75} />
      </button>
    </div>
  );
};
