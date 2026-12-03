import * as tf from '@tensorflow/tfjs';
import * as mobilenet from '@tensorflow-models/mobilenet';
import { SOIL_NET_WEIGHTS, type SerializedTensor } from './soilNetWeights';
import {
  extractSoilVisionFeatures,
  type SoilVisionFeatureVector,
} from './soilVisionFeatures';
import { matchMunsellFromRgb, type OfflineColorAnalysis } from './munsellAnalyzer';
import type { MoistureState, SoilStructure } from '@/types/soil';

export interface SoilNeuralPrediction {
  soilType: string;
  soilProbabilities: Array<{ label: string; probability: number }>;
  structure: SoilStructure;
  structureProbability: number;
  moistureState: MoistureState;
  humusPct: number;
  humusRange: string;
  isLikelySoil: boolean;
  sceneHint: string;
  surfaceState: string;
  features: SoilVisionFeatureVector['metrics'];
  colorMatch: OfflineColorAnalysis;
  usedMobileNet: boolean;
  mobileNetTopLabels: string[];
}

interface LoadedNeuralBundle {
  soilModel: tf.LayersModel;
  structModel: tf.LayersModel;
  moistModel: tf.LayersModel;
  humusModel: tf.LayersModel;
}

let bundlePromise: Promise<LoadedNeuralBundle> | null = null;
let mobileNetPromise: Promise<mobilenet.MobileNet | null> | null = null;

function applySerializedWeights(
  model: tf.LayersModel,
  serializedLayers: SerializedTensor[][],
): void {
  model.layers.forEach((layer, idx) => {
    const specs = serializedLayers[idx];
    if (!specs) return;
    const tensors = specs.map((spec) => tf.tensor(spec.data, spec.shape));
    layer.setWeights(tensors);
    tensors.forEach((t) => t.dispose());
  });
}

async function getNeuralBundle(): Promise<LoadedNeuralBundle> {
  if (bundlePromise) return bundlePromise;

  bundlePromise = (async () => {
    await tf.ready();

    const soilModel = tf.sequential({
      layers: [
        tf.layers.dense({ inputShape: [16], units: 32, activation: 'relu' }),
        tf.layers.dense({ units: 20, activation: 'relu' }),
        tf.layers.dense({ units: 6, activation: 'softmax' }),
      ],
    });
    applySerializedWeights(soilModel, SOIL_NET_WEIGHTS.soilLayers);

    const structModel = tf.sequential({
      layers: [
        tf.layers.dense({ inputShape: [16], units: 28, activation: 'relu' }),
        tf.layers.dense({ units: 18, activation: 'relu' }),
        tf.layers.dense({ units: 6, activation: 'softmax' }),
      ],
    });
    applySerializedWeights(structModel, SOIL_NET_WEIGHTS.structureLayers);

    const moistModel = tf.sequential({
      layers: [
        tf.layers.dense({ inputShape: [16], units: 20, activation: 'relu' }),
        tf.layers.dense({ units: 4, activation: 'softmax' }),
      ],
    });
    applySerializedWeights(moistModel, SOIL_NET_WEIGHTS.moistureLayers);

    const humusModel = tf.sequential({
      layers: [
        tf.layers.dense({ inputShape: [16], units: 20, activation: 'relu' }),
        tf.layers.dense({ units: 1, activation: 'sigmoid' }),
      ],
    });
    applySerializedWeights(humusModel, SOIL_NET_WEIGHTS.humusLayers);

    return { soilModel, structModel, moistModel, humusModel };
  })();

  return bundlePromise;
}

async function tryGetMobileNet(): Promise<mobilenet.MobileNet | null> {
  if (!navigator.onLine) return null;
  if (mobileNetPromise) return mobileNetPromise;

  mobileNetPromise = mobilenet
    .load({ version: 2, alpha: 0.5 })
    .catch(() => null);

  return mobileNetPromise;
}

const NON_SOIL_KEYWORDS = [
  'laptop',
  'notebook',
  'monitor',
  'screen',
  'television',
  'keyboard',
  'mouse',
  'cellular',
  'ipod',
  'desk',
  'bottle',
  'cup',
  'mug',
  'person',
  'suit',
  'shirt',
  'car',
  'wheel',
  'keyboard',
  'printer',
  'book',
];

const SOIL_FRIENDLY_KEYWORDS = [
  'soil',
  'earth',
  'mud',
  'sand',
  'clay',
  'rock',
  'stone',
  'cliff',
  'valley',
  'ground',
  'hay',
  'straw',
  'bark',
  'mushroom',
  'pot',
  'lawn',
  'grass',
  'leaf',
];

/**
 * Runs multi-modal neural network inference in-browser via TensorFlow.js:
 * 1) Extracts 16 CV features (CIELAB color + Sobel edge density + micro/macro texture + cracks + sheen + minerals).
 * 2) Runs 4 trained TensorFlow.js neural networks (SoilTypeNet, StructureNet, MoistureNet, HumusNet).
 * 3) Optionally invokes MobileNetV2 semantic verification when online/cached.
 */
export async function analyzeSoilWithNeuralNet(
  canvas: HTMLCanvasElement,
  imageData: ImageData,
): Promise<SoilNeuralPrediction> {
  const extracted = extractSoilVisionFeatures(imageData);
  const [r, g, b] = extracted.metrics.meanRgb;
  const colorMatch = matchMunsellFromRgb(r, g, b);

  const bundle = await getNeuralBundle();

  const { soilProbs, structProbs, moistProbs, humusOut } = tf.tidy(() => {
    const inputTensor = tf.tensor2d([extracted.features]);
    const sTensor = bundle.soilModel.predict(inputTensor) as tf.Tensor;
    const stTensor = bundle.structModel.predict(inputTensor) as tf.Tensor;
    const mTensor = bundle.moistModel.predict(inputTensor) as tf.Tensor;
    const hTensor = bundle.humusModel.predict(inputTensor) as tf.Tensor;

    return {
      soilProbs: Array.from(sTensor.dataSync()),
      structProbs: Array.from(stTensor.dataSync()),
      moistProbs: Array.from(mTensor.dataSync()),
      humusOut: hTensor.dataSync()[0] ?? 0.35,
    };
  });

  const soilRanked = SOIL_NET_WEIGHTS.soilClasses
    .map((label, idx) => ({
      label,
      probability: Number((soilProbs[idx] ?? 0).toFixed(3)),
    }))
    .sort((aItem, bItem) => bItem.probability - aItem.probability);

  let maxStructIdx = 0;
  for (let i = 1; i < structProbs.length; i++) {
    if (structProbs[i] > structProbs[maxStructIdx]) maxStructIdx = i;
  }
  const structure = (SOIL_NET_WEIGHTS.structureClasses[maxStructIdx] ??
    'crumb') as SoilStructure;
  const structureProbability = Number((structProbs[maxStructIdx] ?? 0).toFixed(2));

  let maxMoistIdx = 0;
  for (let i = 1; i < moistProbs.length; i++) {
    if (moistProbs[i] > moistProbs[maxMoistIdx]) maxMoistIdx = i;
  }
  const moistureState = (SOIL_NET_WEIGHTS.moistureClasses[maxMoistIdx] ??
    'fresh') as MoistureState;

  const humusPct = Number(Math.min(11, Math.max(0.5, humusOut * 10)).toFixed(1));
  const humusMin = Math.max(0.4, Number((humusPct - 0.7).toFixed(1)));
  const humusMax = Number((humusPct + 0.7).toFixed(1));
  const humusRange = `${humusMin}–${humusMax}%`;

  // Optional MobileNetV2 semantic check (non-blocking timeout 3.5s)
  let mobileNetTopLabels: string[] = [];
  let usedMobileNet = false;
  let mobileNetRejection = false;

  try {
    const net = await Promise.race([
      tryGetMobileNet(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
    ]);
    if (net) {
      const preds = await net.classify(canvas, 5);
      usedMobileNet = true;
      mobileNetTopLabels = preds.map(
        (p) => `${p.className.split(',')[0]} (${Math.round(p.probability * 100)}%)`,
      );
      const topJoined = preds.map((p) => p.className.toLowerCase()).join(' ');
      const top1Prob = preds[0]?.probability ?? 0;
      const top1Name = preds[0]?.className.toLowerCase() ?? '';
      const hasFriendly = SOIL_FRIENDLY_KEYWORDS.some((k) => topJoined.includes(k));
      const hasNonSoilTop1 =
        NON_SOIL_KEYWORDS.some((k) => top1Name.includes(k)) && top1Prob > 0.25;
      if (hasNonSoilTop1 && !hasFriendly) {
        mobileNetRejection = true;
      }
    }
  } catch {
    // Offline or network blocked; embedded TF.js models remain active
  }

  const m = extracted.metrics;
  const isLikelySoil =
    !mobileNetRejection &&
    m.soilColorPlausibility >= 0.56 &&
    m.colorStdL >= 1.1;

  const surfaceNotes: string[] = [];
  if (m.darkValleyCrackRatio > 0.14) surfaceNotes.push('трещины и поры');
  if (m.bleachedSilicaRatio > 0.14) surfaceNotes.push('белёсая присыпка SiO₂');
  if (m.specularWetSheenRatio > 0.04) surfaceNotes.push('влажный блеск');
  if (m.greenVegRatio > 0.08) surfaceNotes.push('дернина/корни');
  if (m.warmIronOxideRatio > 0.18) surfaceNotes.push('ожелезнение');
  if (surfaceNotes.length === 0) surfaceNotes.push('однородный минерально-гумусовый слой');

  const sceneHint = !isLikelySoil
    ? mobileNetRejection
      ? `Обнаружен непочвенный объект (${mobileNetTopLabels[0] ?? 'искусственный фон'})`
      : 'Слишком однородный или нетипичный для почвы кадр (проверьте освещение)'
    : `Нейросеть TF.js: ${soilRanked[0].label} (${Math.round(soilRanked[0].probability * 100)}%)`;

  return {
    soilType: soilRanked[0].label,
    soilProbabilities: soilRanked.slice(0, 3),
    structure,
    structureProbability,
    moistureState,
    humusPct,
    humusRange,
    isLikelySoil,
    sceneHint,
    surfaceState: surfaceNotes.join(', '),
    features: m,
    colorMatch,
    usedMobileNet,
    mobileNetTopLabels,
  };
}
