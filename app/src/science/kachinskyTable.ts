import type { GranulometryType } from '@/types/soil';

export interface KachinskyClassSpec {
  id: GranulometryType;
  label: string;
  shortLabel: string;
  physicalClayPct: string;
  cordBehavior: string;
  ringBehavior: string;
  baseKFactor: number;
  limingMultiplier: number;
  agronomyNote: string;
}

export const KACHINSKY_CLASSES: KachinskyClassSpec[] = [
  {
    id: 'sand',
    label: 'Песок',
    shortLabel: 'Песок',
    physicalClayPct: '< 10%',
    cordBehavior: 'Не скатывается, масса сразу рассыпается',
    ringBehavior: 'Кольцо не образуется',
    baseKFactor: 0.06,
    limingMultiplier: 0.55,
    agronomyNote:
      'Высокая водопроницаемость, низкая буферность и быстрое вымывание азота; требует дробных подкормок и сидератов.',
  },
  {
    id: 'sandy_loam',
    label: 'Супесь',
    shortLabel: 'Супесь',
    physicalClayPct: '10–20%',
    cordBehavior: 'Формуется непрочный шарик, шнур не тянется',
    ringBehavior: 'Рвётся на фрагменты при попытке скрутить',
    baseKFactor: 0.18,
    limingMultiplier: 0.7,
    agronomyNote:
      'Лёгкая в обработке почва, быстро прогревается весной, но склонна к пересыханию в засушливые недели.',
  },
  {
    id: 'light_loam',
    label: 'Лёгкий суглинок',
    shortLabel: 'Лёгк. суглинок',
    physicalClayPct: '20–30%',
    cordBehavior: 'Шнур скатывается, но распадается на короткие отрезки',
    ringBehavior: 'Не смыкается в кольцо, осыпается на изгибе',
    baseKFactor: 0.28,
    limingMultiplier: 0.85,
    agronomyNote:
      'Повышенная эрозионная податливость на склонах из-за преобладания крупной пыли; беречь от распыления.',
  },
  {
    id: 'medium_loam',
    label: 'Средний суглинок',
    shortLabel: 'Средн. суглинок',
    physicalClayPct: '30–45%',
    cordBehavior: 'Скатывается в сплошной ровный шнур толщиной 3 мм',
    ringBehavior: 'При сгибании в кольцо распадается на 2–3 дольки',
    baseKFactor: 0.34,
    limingMultiplier: 1.0,
    agronomyNote:
      'Оптимальный водно-воздушный режим и высокая влагоёмкость при хорошей оструктуренности.',
  },
  {
    id: 'heavy_loam',
    label: 'Тяжёлый суглинок',
    shortLabel: 'Тяж. суглинок',
    physicalClayPct: '45–60%',
    cordBehavior: 'Пластичный прочный шнур легко раскатывается в ладонях',
    ringBehavior: 'Сворачивается в кольцо, но с заметными трещинами по краю',
    baseKFactor: 0.26,
    limingMultiplier: 1.15,
    agronomyNote:
      'Высокая ёмкость поглощения питательных веществ; при переувлажнении быстро заплывает и уплотняется.',
  },
  {
    id: 'clay',
    label: 'Глина',
    shortLabel: 'Глина',
    physicalClayPct: '> 60%',
    cordBehavior: 'Тугой вязкий шнур с гладким блеском на срезе',
    ringBehavior: 'Образует сплошное гладкое кольцо без единой трещины',
    baseKFactor: 0.18,
    limingMultiplier: 1.3,
    agronomyNote:
      'Максимальная водоудерживающая способность, но узкий интервал спелости для механической обработки.',
  },
];

export const KACHINSKY_BY_ID: Record<GranulometryType, KachinskyClassSpec> =
  KACHINSKY_CLASSES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<GranulometryType, KachinskyClassSpec>,
  );
