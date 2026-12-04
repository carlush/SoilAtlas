import type { ExperienceLevel } from '@/types/soil';

export interface LevelCopy {
  phLabel: string;
  phCardLabel: string;
  humusLabel: string;
  humusCardLabel: string;
  bonitetLabel: string;
  usleLabel: string;
  usleCardLabel: string;
  granulometryLabel: string;
  a1Label: string;
  captureAction: string;
  captureTitlePrefix: string;
  captureBannerHint: string;
  phFieldHint?: string;
  humusFieldHint?: string;
  defaultAreaUnit: 'ha' | 'sotka';
  avgPhHeading: string;
  avgHumusHeading: string;
  avgBonitetHeading: string;
  horizonHeading: string;
  rFactorLabel: string;
}

const LEVEL_COPY: Record<ExperienceLevel, LevelCopy> = {
  beginner: {
    phLabel: 'Кислотность земли',
    phCardLabel: 'кислотность',
    humusLabel: 'Запас перегноя',
    humusCardLabel: 'перегной',
    bonitetLabel: 'Оценка плодородия',
    usleLabel: 'Риск размыва дождями',
    usleCardLabel: 'размыв дождями',
    granulometryLabel: 'Песок или глина',
    a1Label: 'Плодородный слой',
    captureAction: 'Проверить землю',
    captureTitlePrefix: 'ПРОВЕРКА ЗЕМЛИ №',
    captureBannerHint: 'Понятные подсказки включены под каждым ключевым полем',
    phFieldHint: 'Норма для большинства культур — 6.0–7.0. Если ниже 5.5 — земля кислая, поможет доломитка.',
    humusFieldHint: 'Чем темнее почва и выше %, тем больше в ней перегноя и питания для корней.',
    defaultAreaUnit: 'sotka',
    avgPhHeading: 'КИСЛОТНОСТЬ ЗЕМЛИ',
    avgHumusHeading: 'ЗАПАС ПЕРЕГНОЯ',
    avgBonitetHeading: 'ПЛОДОРОДИЕ / РАЗМЫВ',
    horizonHeading: 'СЛОИ ЗЕМЛИ ВГЛУБЬ',
    rFactorLabel: 'Сила дождей и ливней R (40–250)',
  },
  hobbyist: {
    phLabel: 'Кислотность (pH)',
    phCardLabel: 'кислотность (pH)',
    humusLabel: 'Перегной (гумус, %)',
    humusCardLabel: 'перегной (гумус)',
    bonitetLabel: 'Плодородие (бонитет)',
    usleLabel: 'Риск смыва (USLE)',
    usleCardLabel: 'смыв (USLE)',
    granulometryLabel: 'Состав почвы (песок или глина)',
    a1Label: 'Плодородный слой (горизонт A₁)',
    captureAction: 'Проверить грядку',
    captureTitlePrefix: 'ЗАМЕР УЧАСТКА №',
    captureBannerHint: 'Практический режим для сада, грядок и подбора удобрений на сотку',
    defaultAreaUnit: 'ha',
    avgPhHeading: 'КИСЛОТНОСТЬ (pH)',
    avgHumusHeading: 'ПЕРЕГНОЙ (ГУМУС)',
    avgBonitetHeading: 'БОНИТЕТ / СМЫВ (USLE)',
    horizonHeading: 'СЛОИ ПОЧВЫ (ГОРИЗОНТЫ)',
    rFactorLabel: 'Сила осадков R (40–250)',
  },
  pro: {
    phLabel: 'pH (KCl)',
    phCardLabel: 'pH',
    humusLabel: 'Гумус (%)',
    humusCardLabel: 'гумус',
    bonitetLabel: 'Бонитет',
    usleLabel: 'USLE',
    usleCardLabel: 'смыв USLE',
    granulometryLabel: 'Гранулометрия (Качинский)',
    a1Label: 'Мощность A₁ (см)',
    captureAction: 'Заложить разрез',
    captureTitlePrefix: 'НОВАЯ ПОЛЕВАЯ ПРОБА №',
    captureBannerHint: 'Полный морфолого-аналитический протокол разреза',
    defaultAreaUnit: 'ha',
    avgPhHeading: 'СРЕДНИЙ pH',
    avgHumusHeading: 'ГУМУС (СРЕДН.)',
    avgBonitetHeading: 'БОНИТЕТ / СМЫВ',
    horizonHeading: 'ЖИВОЙ РАЗРЕЗ ПРОФИЛЯ',
    rFactorLabel: 'ИНДЕКС ЭРОЗИВНОСТИ ОСАДКОВ R (40–250)',
  },
};

export function getLevelCopy(level: ExperienceLevel): LevelCopy {
  return LEVEL_COPY[level] ?? LEVEL_COPY.hobbyist;
}
