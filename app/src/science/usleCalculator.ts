import { KACHINSKY_BY_ID } from './kachinskyTable';
import type { GranulometryType, UsleParameters, UsleRiskClass } from '@/types/soil';

export interface RegionRPreset {
  key: string;
  label: string;
  rFactor: number;
}

export const REGION_R_PRESETS: RegionRPreset[] = [
  { key: 'tula_cfo', label: 'Тульская область / ЦФО', rFactor: 120 },
  { key: 'chernozem', label: 'Центральное Черноземье', rFactor: 135 },
  { key: 'non_chernozem', label: 'Нечерноземье', rFactor: 95 },
  { key: 'south_rf', label: 'Юг РФ / Предкавказье', rFactor: 165 },
];

export function clampRFactor(value: number): number {
  if (!Number.isFinite(value)) return 120;
  return Math.min(250, Math.max(40, Math.round(value)));
}

/**
 * Parses numeric rainfall erosivity R from Plot.regionKey ('r:135', legacy keys, or numeric string).
 */
export function resolvePlotRFactor(regionKey?: string | null): number {
  if (!regionKey) return 120;
  const trimmed = regionKey.trim();
  const explicitMatch = /^(?:r|auto)[:_](\d+(?:\.\d+)?)$/i.exec(trimmed);
  if (explicitMatch) {
    return clampRFactor(Number.parseFloat(explicitMatch[1]));
  }
  const preset = REGION_R_PRESETS.find((r) => r.key === trimmed);
  if (preset) return preset.rFactor;
  const asNum = Number.parseFloat(trimmed);
  if (Number.isFinite(asNum) && asNum >= 40 && asNum <= 250) {
    return clampRFactor(asNum);
  }
  return 120;
}

export function encodePlotRegionKey(rFactor: number): string {
  return `r:${clampRFactor(rFactor)}`;
}

export interface CoverCFactorPreset {
  key: string;
  label: string;
  cFactor: number;
}

export const COVER_C_PRESETS: CoverCFactorPreset[] = [
  { key: 'bare_fallow', label: 'Чистый пар', cFactor: 1.0 },
  { key: 'row_crops', label: 'Пропашные (картофель, кукуруза)', cFactor: 0.45 },
  { key: 'spring_cereals', label: 'Яровые зерновые', cFactor: 0.25 },
  { key: 'winter_cereals', label: 'Озимые зерновые', cFactor: 0.15 },
  { key: 'perennial_grass', label: 'Многолетние травы', cFactor: 0.02 },
  { key: 'forest_sod', label: 'Плотная дернина / лес', cFactor: 0.005 },
];

export interface PracticePFactorPreset {
  key: string;
  label: string;
  pFactor: number;
}

export const PRACTICE_P_PRESETS: PracticePFactorPreset[] = [
  { key: 'up_down', label: 'Вспашка вдоль склона', pFactor: 1.0 },
  { key: 'contour', label: 'Контурная (поперёк склона)', pFactor: 0.55 },
  { key: 'strip_cropping', label: 'Полосное земледелие', pFactor: 0.3 },
  { key: 'terracing', label: 'Террасирование склона', pFactor: 0.12 },
];

export interface UsleInput {
  regionKey?: string;
  rFactor: number;
  granulometry: GranulometryType;
  humusPct: number;
  slopeDeg: number;
  slopeLengthM: number;
  cFactorKey?: string;
  cFactor: number;
  pFactorKey?: string;
  pFactor: number;
}

export interface UsleComputationResult extends UsleParameters {
  slopePct: number;
  mExponent: number;
  lFactor: number;
  sFactor: number;
  riskLabel: string;
  statusTone: 'ok' | 'warn' | 'danger';
  recommendation: string;
}

export function calculateKFactor(
  granulometry: GranulometryType,
  humusPct: number,
): number {
  const base = KACHINSKY_BY_ID[granulometry].baseKFactor;
  let multiplier = 1.0;
  if (humusPct >= 6.0) {
    multiplier = 0.78;
  } else if (humusPct > 4.0) {
    multiplier = 0.85;
  } else if (humusPct < 2.0) {
    multiplier = 1.1;
  }
  return Number(Math.min(0.45, Math.max(0.04, base * multiplier)).toFixed(3));
}

export function classifyUsleLoss(loss: number): {
  riskClass: UsleRiskClass;
  riskLabel: string;
  statusTone: 'ok' | 'warn' | 'danger';
  recommendation: string;
} {
  if (loss < 2) {
    return {
      riskClass: 'tolerable',
      riskLabel: 'Допустимый смыв',
      statusTone: 'ok',
      recommendation:
        'Потери почвы ниже скорости почвообразования. Поддерживайте текущий севооборот и сохранение стерни.',
    };
  }
  if (loss < 5) {
    return {
      riskClass: 'weak',
      riskLabel: 'Слабая эрозия',
      statusTone: 'ok',
      recommendation:
        'Умеренный плоскостной сток. Рекомендуется безотвальная обработка и посев озимых поперёк склона.',
    };
  }
  if (loss < 12) {
    return {
      riskClass: 'moderate',
      riskLabel: 'Средняя эрозия',
      statusTone: 'warn',
      recommendation:
        'Заметное обеднение гумусового горизонта. Внедрите контурную вспашку, буферные полосы трав и мульчирование.',
    };
  }
  if (loss < 25) {
    return {
      riskClass: 'strong',
      riskLabel: 'Сильная эрозия',
      statusTone: 'danger',
      recommendation:
        'Опасная деградация склона. Исключите пропашные культуры и чистый пар, перейдите на полосное земледелие.',
    };
  }
  return {
    riskClass: 'catastrophic',
    riskLabel: 'Катастрофический смыв',
    statusTone: 'danger',
    recommendation:
      'Критическая потеря плодородного слоя. Требуется вывод участка из интенсивной пашни под постоянное залужение или террасирование.',
  };
}

/**
 * Computes annual sheet & rill soil loss via USLE: A = R * K * LS * C * P (t/ha/year).
 */
export function calculateUsle(input: UsleInput): UsleComputationResult {
  const safeSlopeDeg = Math.min(45, Math.max(0, input.slopeDeg));
  const safeLengthM = Math.max(1, input.slopeLengthM);
  const slopeRad = (safeSlopeDeg * Math.PI) / 180;
  const slopePct = Math.tan(slopeRad) * 100;

  const mExponent =
    slopePct >= 5 ? 0.5 : slopePct >= 3 ? 0.4 : slopePct >= 1 ? 0.3 : 0.2;

  const lFactor = Math.pow(safeLengthM / 22.13, mExponent);
  const sFactor = 0.065 + 0.045 * slopePct + 0.0065 * slopePct * slopePct;
  const lsFactor = lFactor * sFactor;

  const kFactor = calculateKFactor(input.granulometry, input.humusPct);
  const soilLossTPerHaYr = Number(
    (
      input.rFactor *
      kFactor *
      lsFactor *
      input.cFactor *
      input.pFactor
    ).toFixed(2),
  );

  const risk = classifyUsleLoss(soilLossTPerHaYr);

  return {
    regionKey: input.regionKey ?? 'tula_cfo',
    rFactor: input.rFactor,
    slopeDeg: Number(safeSlopeDeg.toFixed(1)),
    slopeLengthM: Number(safeLengthM.toFixed(0)),
    cFactorKey: input.cFactorKey ?? 'winter_cereals',
    cFactor: input.cFactor,
    pFactorKey: input.pFactorKey ?? 'contour',
    pFactor: input.pFactor,
    kFactor,
    lsFactor: Number(lsFactor.toFixed(2)),
    soilLossTPerHaYr,
    slopePct: Number(slopePct.toFixed(2)),
    mExponent,
    lFactor: Number(lFactor.toFixed(2)),
    sFactor: Number(sFactor.toFixed(2)),
    ...risk,
  };
}
