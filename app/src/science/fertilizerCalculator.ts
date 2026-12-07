import { KACHINSKY_BY_ID } from './kachinskyTable';
import { SoilCalculationError } from '@/utils/numericInput';
import type { GranulometryType } from '@/types/soil';

export type CropKey =
  | 'winter_wheat'
  | 'spring_barley'
  | 'potato'
  | 'corn'
  | 'vegetables'
  | 'orchard'
  | 'lawn_grass';

export interface CropSpec {
  key: CropKey;
  label: string;
  defaultYieldTPerHa: number;
  minYield: number;
  maxYield: number;
  uptakePerTon: { n: number; p2o5: number; k2o: number };
  optimalPh: [number, number];
}

export const CROP_SPECS: CropSpec[] = [
  {
    key: 'winter_wheat',
    label: 'Озимая пшеница',
    defaultYieldTPerHa: 4.5,
    minYield: 2,
    maxYield: 9,
    uptakePerTon: { n: 26, p2o5: 11, k2o: 20 },
    optimalPh: [6.0, 7.3],
  },
  {
    key: 'spring_barley',
    label: 'Ячмень яровой',
    defaultYieldTPerHa: 3.8,
    minYield: 1.5,
    maxYield: 7.5,
    uptakePerTon: { n: 24, p2o5: 10, k2o: 18 },
    optimalPh: [6.0, 7.5],
  },
  {
    key: 'potato',
    label: 'Картофель',
    defaultYieldTPerHa: 28,
    minYield: 10,
    maxYield: 55,
    uptakePerTon: { n: 4.8, p2o5: 2.0, k2o: 7.5 },
    optimalPh: [5.3, 6.2],
  },
  {
    key: 'corn',
    label: 'Кукуруза (зерно)',
    defaultYieldTPerHa: 6.5,
    minYield: 3,
    maxYield: 12,
    uptakePerTon: { n: 24, p2o5: 9.5, k2o: 22 },
    optimalPh: [5.8, 7.2],
  },
  {
    key: 'vegetables',
    label: 'Овощные культуры',
    defaultYieldTPerHa: 32,
    minYield: 12,
    maxYield: 60,
    uptakePerTon: { n: 3.8, p2o5: 1.6, k2o: 4.8 },
    optimalPh: [6.2, 7.0],
  },
  {
    key: 'orchard',
    label: 'Плодовый сад',
    defaultYieldTPerHa: 14,
    minYield: 5,
    maxYield: 30,
    uptakePerTon: { n: 5.5, p2o5: 2.2, k2o: 6.5 },
    optimalPh: [5.8, 6.8],
  },
  {
    key: 'lawn_grass',
    label: 'Газон и многолетние травы',
    defaultYieldTPerHa: 6.0,
    minYield: 2,
    maxYield: 14,
    uptakePerTon: { n: 18, p2o5: 7.0, k2o: 16 },
    optimalPh: [5.8, 7.0],
  },
];

export const CROP_BY_KEY: Record<CropKey, CropSpec> = CROP_SPECS.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<CropKey, CropSpec>,
);

export interface FertilizerInput {
  cropKey: CropKey;
  targetYieldTPerHa: number;
  areaHa: number;
  humusPct: number;
  ph: number;
  granulometry: GranulometryType;
}

export interface FertilizerWeightBreakdown {
  ammoniumNitrateKgPerHa: number; // 34.4% N
  ureaKgPerHa: number; // 46% N
  superphosphateKgPerHa: number; // 46% P2O5
  potassiumChlorideKgPerHa: number; // 60% K2O
  nitroammophoskaKgPerHa: number; // 16-16-16 balanced base
}

export interface LimingPlan {
  needsLiming: boolean;
  caco3TPerHa: number;
  dolomiteTPerHa: number;
  dolomiteKgPerSotka: number;
  slakedLimeTPerHa: number;
  slakedLimeKgPerSotka: number;
  message: string;
}

export interface FertilizerPlanResult {
  crop: CropSpec;
  areaHa: number;
  areaSotka: number;
  activeIngredientKgPerHa: {
    n: number;
    p2o5: number;
    k2o: number;
  };
  perHa: FertilizerWeightBreakdown;
  perSotkaKg: FertilizerWeightBreakdown;
  totalPlotKg: FertilizerWeightBreakdown;
  liming: LimingPlan;
  phWarning: string | null;
}

function scaleWeights(
  w: FertilizerWeightBreakdown,
  factor: number,
): FertilizerWeightBreakdown {
  const round = (v: number) => Number((v * factor).toFixed(2));
  return {
    ammoniumNitrateKgPerHa: round(w.ammoniumNitrateKgPerHa),
    ureaKgPerHa: round(w.ureaKgPerHa),
    superphosphateKgPerHa: round(w.superphosphateKgPerHa),
    potassiumChlorideKgPerHa: round(w.potassiumChlorideKgPerHa),
    nitroammophoskaKgPerHa: round(w.nitroammophoskaKgPerHa),
  };
}

export function calculateLimingPlan(
  ph: number,
  granulometry: GranulometryType,
): LimingPlan {
  if (ph >= 5.6) {
    return {
      needsLiming: false,
      caco3TPerHa: 0,
      dolomiteTPerHa: 0,
      dolomiteKgPerSotka: 0,
      slakedLimeTPerHa: 0,
      slakedLimeKgPerSotka: 0,
      message: 'Известкование не требуется (pH ≥ 5.6 находится в допустимом диапазоне).',
    };
  }

  // Base CaCO3 dose (t/ha) for medium loam
  let baseCaCo3 = 3.0;
  if (ph <= 4.3) baseCaCo3 = 6.5;
  else if (ph <= 4.7) baseCaCo3 = 5.5;
  else if (ph <= 5.1) baseCaCo3 = 4.2;
  else baseCaCo3 = 2.8;

  const mult = KACHINSKY_BY_ID[granulometry].limingMultiplier;
  const caco3TPerHa = Number(Math.min(8.0, Math.max(2.0, baseCaCo3 * mult)).toFixed(2));

  // Dolomite meal (~95% neutralizing value -> 1.05x CaCO3)
  const dolomiteTPerHa = Number((caco3TPerHa * 1.05).toFixed(2));
  const dolomiteKgPerSotka = Number((dolomiteTPerHa * 10).toFixed(1));

  // Slaked lime Ca(OH)2 (~135% neutralizing value -> 0.74x CaCO3)
  const slakedLimeTPerHa = Number((caco3TPerHa * 0.74).toFixed(2));
  const slakedLimeKgPerSotka = Number((slakedLimeTPerHa * 10).toFixed(1));

  return {
    needsLiming: true,
    caco3TPerHa,
    dolomiteTPerHa,
    dolomiteKgPerSotka,
    slakedLimeTPerHa,
    slakedLimeKgPerSotka,
    message: `Рекомендовано известкование (${caco3TPerHa} т/га CaCO₃) под осеннюю обработку почвы.`,
  };
}

/**
 * Calculates active NPK doses (kg/ha) adjusted for humus and soil pH,
 * physical fertilizer weights (per ha, per sotka, and total area), and liming.
 */
export function calculateFertilizerPlan(
  input: FertilizerInput,
): FertilizerPlanResult {
  if (!Number.isFinite(input.targetYieldTPerHa) || input.targetYieldTPerHa <= 0) {
    throw new SoilCalculationError(
      'targetYield',
      'Расчёт NPK',
      `Невозможно рассчитать дозу NPK: некорректная урожайность (${input.targetYieldTPerHa} т/га). Укажите число больше 0.`,
    );
  }
  if (!Number.isFinite(input.areaHa) || input.areaHa <= 0) {
    throw new SoilCalculationError(
      'areaValue',
      'Расчёт NPK на участок',
      `Невозможно рассчитать дозу удобрений: площадь (${input.areaHa} га) должна быть больше 0.`,
    );
  }
  if (!Number.isFinite(input.humusPct) || input.humusPct < 0 || input.humusPct > 100) {
    throw new SoilCalculationError(
      'humusPct',
      'Баланс азота / гумуса',
      `Невозможно учесть минерализацию азота: значение перегноя ${input.humusPct}% должно быть от 0 до 100%.`,
    );
  }
  if (!Number.isFinite(input.ph) || input.ph <= 0 || input.ph > 14) {
    throw new SoilCalculationError(
      'ph',
      'Калькулятор известкования и P2O5',
      `Некорректное значение pH (${input.ph}): ожидается от 1.0 до 14.0.`,
    );
  }

  const crop = CROP_BY_KEY[input.cropKey];
  const yieldT = input.targetYieldTPerHa;
  const areaHa = input.areaHa;
  const areaSotka = Number((areaHa * 100).toFixed(2));

  // Soil mineralization credit reduces N demand on humus-rich soils
  const humusCreditN = Math.min(55, Math.max(0, (input.humusPct - 2.0) * 8.5));
  // Acidic or strongly alkaline soils lock phosphorus -> slight compensation factor
  const phPhosphorusFactor =
    input.ph < 5.5 ? 1.18 : input.ph > 7.6 ? 1.12 : 1.0;

  const rawN = yieldT * crop.uptakePerTon.n - humusCreditN;
  const rawP = yieldT * crop.uptakePerTon.p2o5 * phPhosphorusFactor;
  const rawK = yieldT * crop.uptakePerTon.k2o * (input.granulometry === 'sand' ? 1.15 : 0.92);

  const n = Math.round(Math.max(20, rawN));
  const p2o5 = Math.round(Math.max(15, rawP));
  const k2o = Math.round(Math.max(15, rawK));

  // Physical single-nutrient weights (kg/ha)
  const ammoniumNitrateKgPerHa = Number((n / 0.344).toFixed(1));
  const ureaKgPerHa = Number((n / 0.46).toFixed(1));
  const superphosphateKgPerHa = Number((p2o5 / 0.46).toFixed(1));
  const potassiumChlorideKgPerHa = Number((k2o / 0.6).toFixed(1));

  // Balanced NPK base using Nitroammophoska 16-16-16 matching limiting P2O5
  const nitroammophoskaKgPerHa = Number((Math.min(n, p2o5, k2o) / 0.16).toFixed(1));

  const perHa: FertilizerWeightBreakdown = {
    ammoniumNitrateKgPerHa,
    ureaKgPerHa,
    superphosphateKgPerHa,
    potassiumChlorideKgPerHa,
    nitroammophoskaKgPerHa,
  };

  const perSotkaKg = scaleWeights(perHa, 0.01);
  const totalPlotKg = scaleWeights(perHa, areaHa);

  const liming = calculateLimingPlan(input.ph, input.granulometry);

  let phWarning: string | null = null;
  if (input.ph < crop.optimalPh[0]) {
    phWarning = `Почва кислее оптимума для культуры «${crop.label}» (${crop.optimalPh[0]}–${crop.optimalPh[1]}).`;
  } else if (input.ph > crop.optimalPh[1]) {
    phWarning = `Реакция выше оптимума для культуры «${crop.label}» (${crop.optimalPh[0]}–${crop.optimalPh[1]}).`;
  }

  return {
    crop,
    areaHa,
    areaSotka,
    activeIngredientKgPerHa: { n, p2o5, k2o },
    perHa,
    perSotkaKg,
    totalPlotKg,
    liming,
    phWarning,
  };
}
