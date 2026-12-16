import type { HorizonLayer } from '@/types/soil';

export interface A1CaptionInfo {
  topCm: number;
  bottomCm: number;
  thicknessCm: number;
  text: string;
}

export function formatA1Caption(
  horizons: HorizonLayer[],
  fallbackThicknessCm?: number,
): A1CaptionInfo {
  const a1 = horizons.find((h) => h.code === 'A1');
  if (a1) {
    const topCm = Math.max(0, Math.round(a1.topCm));
    const bottomCm = Math.max(topCm, Math.round(a1.bottomCm));
    const thicknessCm = Math.max(0, bottomCm - topCm);
    const text =
      topCm > 0
        ? `A1 • Тёмный слой почвы. Его толщина ${thicknessCm} см (${bottomCm} − ${topCm} = ${thicknessCm})`
        : `A1 • Тёмный слой почвы. Его толщина ${thicknessCm} см`;
    return { topCm, bottomCm, thicknessCm, text };
  }

  const thicknessCm = Math.max(0, Math.round(fallbackThicknessCm ?? 0));
  return {
    topCm: 0,
    bottomCm: thicknessCm,
    thicknessCm,
    text: `A1 • Тёмный слой почвы. Его толщина ${thicknessCm} см`,
  };
}

/**
 * Computes CSS flex percentage widths accurately from depth intervals (cm).
 * Thin positive horizons get a tiny legibility floor without skewing deeper layers past 100%.
 */
export function computeHorizonStripWidthsPct(
  horizons: HorizonLayer[],
  totalDepthCm: number,
): number[] {
  if (horizons.length === 0) return [];
  const safeTotal = Math.max(1, totalDepthCm);
  const raw = horizons.map((h) =>
    Math.max(0, ((h.bottomCm - h.topCm) / safeTotal) * 100),
  );
  const minFloor = 2.5;
  const floored = raw.map((pct, i) => {
    const span = horizons[i].bottomCm - horizons[i].topCm;
    return span > 0 ? Math.max(minFloor, pct) : 0;
  });
  const sum = floored.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) return horizons.map(() => 100 / horizons.length);
  return floored.map((v) => Number(((v / sum) * 100).toFixed(3)));
}
