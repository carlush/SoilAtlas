import { rgbToHsv, rgbToLab } from './munsellAnalyzer';

export interface SoilVisionFeatureVector {
  /** 16 normalized features in [0, 1] fed directly into TensorFlow.js models */
  features: number[];
  metrics: {
    labL: number;
    labA: number;
    labB: number;
    colorStdL: number;
    sobelEdgeMean: number;
    sobelEdgeHighRatio: number;
    localBlockVariance: number;
    macroBlockVariance: number;
    darkValleyCrackRatio: number;
    specularWetSheenRatio: number;
    greenVegRatio: number;
    warmIronOxideRatio: number;
    bleachedSilicaRatio: number;
    gleyBlueGreenRatio: number;
    saturationMean: number;
    soilColorPlausibility: number;
    meanRgb: [number, number, number];
  };
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/**
 * Extracts a 16-dimensional multi-modal computer vision descriptor
 * (CIELAB color + Sobel structural edges + multi-scale block texture variance +
 * crack/pore density + wet specular sheen + mineral/vegetation/gley indicators).
 */
export function extractSoilVisionFeatures(
  imageData: ImageData,
): SoilVisionFeatureVector {
  const { width, height, data } = imageData;
  const totalPixels = width * height;

  const lum = new Float32Array(totalPixels);
  const labLGrid = new Float32Array(totalPixels);
  const labAGrid = new Float32Array(totalPixels);
  const labBGrid = new Float32Array(totalPixels);

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let satSum = 0;
  let lSum = 0;
  let aSum = 0;
  let bLabSum = 0;

  let wetSpecularCount = 0;
  let greenVegCount = 0;
  let ironOxideCount = 0;
  let silicaDustCount = 0;
  let gleyCount = 0;
  let naturalEarthCount = 0;

  // Focus statistics on inner 76% frame (margin 12%) to avoid finger/frame edges
  const xMin = Math.floor(width * 0.12);
  const xMax = Math.floor(width * 0.88);
  const yMin = Math.floor(height * 0.12);
  const yMax = Math.floor(height * 0.88);
  let innerCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[idx] = luma;

      const lab = rgbToLab(r, g, b);
      labLGrid[idx] = lab.l;
      labAGrid[idx] = lab.a;
      labBGrid[idx] = lab.b;

      if (x >= xMin && x < xMax && y >= yMin && y < yMax) {
        const hsv = rgbToHsv(r, g, b);
        innerCount += 1;
        rSum += r;
        gSum += g;
        bSum += b;
        satSum += hsv.s / 100;
        lSum += lab.l;
        aSum += lab.a;
        bLabSum += lab.b;

        if (lab.l > 68 && hsv.s < 22) {
          wetSpecularCount += 1;
        }
        if (g > r * 1.07 && g > b * 1.08 && hsv.s > 18) {
          greenVegCount += 1;
        }
        if (r > b * 1.32 && lab.a > 4 && lab.b > 12) {
          ironOxideCount += 1;
        }
        if (lab.l > 55 && Math.abs(lab.a) < 6 && Math.abs(lab.b) < 13) {
          silicaDustCount += 1;
        }
        if (lab.a < -1.2 && lab.b < 6.0 && lab.l >= 22 && lab.l <= 65 && hsv.s < 32) {
          gleyCount += 1;
        }

        // Natural soil/earth/organic manifold check (rejects bright blue, neon, magenta)
        const isEarthHue =
          (hsv.h <= 58 || hsv.h >= 340) && hsv.s <= 68;
        const isNeutralMineral = hsv.s <= 20;
        const isGreenOrganic = g > r * 1.05 && g > b * 1.05 && hsv.s <= 75;
        if (isEarthHue || isNeutralMineral || isGreenOrganic) {
          naturalEarthCount += 1;
        }
      }
    }
  }

  const safeInner = Math.max(1, innerCount);
  const meanL = lSum / safeInner;
  const meanA = aSum / safeInner;
  const meanB = bLabSum / safeInner;
  const saturationMean = satSum / safeInner;

  // Color heterogeneity (stdL) & Sobel structural gradient magnitude
  let lVarSum = 0;
  let sobelSum = 0;
  let sobelHighCount = 0;
  let darkValleyCount = 0;
  let gradCount = 0;

  for (let y = Math.max(2, yMin); y < Math.min(height - 2, yMax); y++) {
    for (let x = Math.max(2, xMin); x < Math.min(width - 2, xMax); x++) {
      const idx = y * width + x;
      const dl = labLGrid[idx] - meanL;
      lVarSum += dl * dl;

      // 3x3 Sobel on luminance (0..255)
      const tl = lum[(y - 1) * width + (x - 1)];
      const tc = lum[(y - 1) * width + x];
      const tr = lum[(y - 1) * width + (x + 1)];
      const ml = lum[y * width + (x - 1)];
      const mr = lum[y * width + (x + 1)];
      const bl = lum[(y + 1) * width + (x - 1)];
      const bc = lum[(y + 1) * width + x];
      const br = lum[(y + 1) * width + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.sqrt(gx * gx + gy * gy) / 1020; // normalized roughly 0..1

      sobelSum += mag;
      if (mag > 0.14) {
        sobelHighCount += 1;
      }

      // Local 5x5 neighborhood contrast for micro-pores & desiccation cracks
      const avgNeighbors =
        (lum[(y - 2) * width + x] +
          lum[(y + 2) * width + x] +
          lum[y * width + (x - 2)] +
          lum[y * width + (x + 2)]) *
        0.25;
      if (avgNeighbors - lum[idx] > 18) {
        darkValleyCount += 1;
      }
      gradCount += 1;
    }
  }

  const safeGrad = Math.max(1, gradCount);
  const stdL = Math.sqrt(lVarSum / safeGrad);
  const sobelEdgeMean = sobelSum / safeGrad;
  const sobelEdgeHighRatio = sobelHighCount / safeGrad;
  const darkValleyCrackRatio = darkValleyCount / safeGrad;

  // Multi-scale block texture variance: 8x8 micro-aggregates vs 24x24 macro-clods
  const computeBlockVar = (blockSize: number): { intraMean: number; interVar: number } => {
    const blockMeans: number[] = [];
    let intraVarSum = 0;
    let blocks = 0;

    for (let by = yMin; by + blockSize <= yMax; by += blockSize) {
      for (let bx = xMin; bx + blockSize <= xMax; bx += blockSize) {
        let sum = 0;
        let sq = 0;
        const n = blockSize * blockSize;
        for (let dy = 0; dy < blockSize; dy++) {
          for (let dx = 0; dx < blockSize; dx++) {
            const v = labLGrid[(by + dy) * width + (bx + dx)];
            sum += v;
            sq += v * v;
          }
        }
        const m = sum / n;
        const variance = Math.max(0, sq / n - m * m);
        intraVarSum += Math.sqrt(variance);
        blockMeans.push(m);
        blocks += 1;
      }
    }

    if (blocks === 0) return { intraMean: 0, interVar: 0 };
    const globalMean =
      blockMeans.reduce((a, b) => a + b, 0) / blockMeans.length;
    const interSq =
      blockMeans.reduce((acc, v) => acc + (v - globalMean) ** 2, 0) /
      blockMeans.length;

    return {
      intraMean: intraVarSum / blocks,
      interVar: Math.sqrt(interSq),
    };
  };

  const micro = computeBlockVar(8);
  const macro = computeBlockVar(24);

  const wetRatio = wetSpecularCount / safeInner;
  const greenRatio = greenVegCount / safeInner;
  const ironRatio = ironOxideCount / safeInner;
  const silicaRatio = silicaDustCount / safeInner;
  const gleyRatio = gleyCount / safeInner;
  const earthRatio = naturalEarthCount / safeInner;

  // Uniform flat digital images have near-zero stdL & sobelEdgeMean
  const textureRichness = clamp01((stdL / 10) * 0.5 + (sobelEdgeMean / 0.12) * 0.5);
  const soilColorPlausibility = clamp01(
    earthRatio * 0.72 + textureRichness * 0.28 - (saturationMean > 0.65 ? 0.35 : 0),
  );

  const normFeatures = [
    clamp01(meanL / 100), // 0: labL
    clamp01((meanA + 40) / 80), // 1: labA
    clamp01((meanB + 40) / 80), // 2: labB
    clamp01(stdL / 12), // 3: colorStdL
    clamp01(sobelEdgeMean / 0.12), // 4: sobelEdgeMean
    clamp01(sobelEdgeHighRatio / 0.30), // 5: sobelEdgeHighRatio
    clamp01(micro.intraMean / 9), // 6: localBlockVariance
    clamp01(macro.interVar / 12), // 7: macroBlockVariance
    clamp01(darkValleyCrackRatio / 0.20), // 8: darkValleyCrackRatio
    clamp01(wetRatio / 0.10), // 9: specularWetSheenRatio
    clamp01(greenRatio / 0.30), // 10: greenVegRatio
    clamp01(ironRatio / 0.40), // 11: warmIronOxideRatio
    clamp01(silicaRatio / 0.30), // 12: bleachedSilicaRatio
    clamp01(gleyRatio / 0.30), // 13: gleyBlueGreenRatio
    clamp01(saturationMean), // 14: saturationMean
    soilColorPlausibility, // 15: soilColorPlausibility
  ];

  return {
    features: normFeatures,
    metrics: {
      labL: Number(meanL.toFixed(1)),
      labA: Number(meanA.toFixed(1)),
      labB: Number(meanB.toFixed(1)),
      colorStdL: Number(stdL.toFixed(1)),
      sobelEdgeMean: Number(sobelEdgeMean.toFixed(3)),
      sobelEdgeHighRatio: Number(sobelEdgeHighRatio.toFixed(3)),
      localBlockVariance: Number(micro.intraMean.toFixed(2)),
      macroBlockVariance: Number(macro.interVar.toFixed(2)),
      darkValleyCrackRatio: Number(darkValleyCrackRatio.toFixed(3)),
      specularWetSheenRatio: Number(wetRatio.toFixed(3)),
      greenVegRatio: Number(greenRatio.toFixed(3)),
      warmIronOxideRatio: Number(ironRatio.toFixed(3)),
      bleachedSilicaRatio: Number(silicaRatio.toFixed(3)),
      gleyBlueGreenRatio: Number(gleyRatio.toFixed(3)),
      saturationMean: Number(saturationMean.toFixed(3)),
      soilColorPlausibility: Number(soilColorPlausibility.toFixed(3)),
      meanRgb: [
        Math.round(rSum / safeInner),
        Math.round(gSum / safeInner),
        Math.round(bSum / safeInner),
      ],
    },
  };
}
