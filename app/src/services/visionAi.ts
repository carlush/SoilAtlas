import {
  analyzeSoilWithNeuralNet,
  type SoilNeuralPrediction,
} from '@/science/soilNeuralEngine';
import { isSupabaseConfigured, supabase } from '@/services/supabaseClient';
import {
  extractEdgeFunctionError,
  formatDetailedError,
} from '@/utils/errorFormat';
import {
  resolveAiMode,
  type AppSettings,
  type ExperienceLevel,
  type MoistureState,
  type SoilStructure,
} from '@/types/soil';

export interface VisionSoilAnalysis {
  source: 'vision-ai' | 'tfjs-neural';
  munsellCode: string;
  estimatedHumusRange: string;
  humusMidpointPct: number;
  visibleStructure: SoilStructure;
  surfaceState: string;
  suggestedSoilType: string;
  moistureState: MoistureState;
  observation: string;
  neural?: SoilNeuralPrediction;
}

const LEVEL_PROMPT_GUIDANCE: Record<ExperienceLevel, string> = {
  beginner:
    'Пользователь — новичок (школьник/студент, впервые в поле). Объясняй простым дружелюбным языком, расшифровывай термины и давай 1–2 понятных шага проверки на месте.',
  hobbyist:
    'Пользователь — садовод/дачник. Минимум сложной латыни, максимум пользы для грядки/сада: приживаемость культур, органические/доломитовые поправки и состояние почвы.',
  pro:
    'Пользователь — профессиональный почвовед/агроном. Используй строгий научный стиль: классификация В. В. Докучаева, код Munsell, морфологические признаки горизонтов, гранулометрия и оструктуренность.',
};

function buildVisionPrompt(level: ExperienceLevel): string {
  return `Ты — опытный почвовед-морфолог. Проанализируй фотографию почвенного разреза, пахотного горизонта или образца в руке.
${LEVEL_PROMPT_GUIDANCE[level]}
Верни СТРОГО валидный JSON без markdown-обёртки со следующими ключами:
{
  "munsellCode": "код цвета по шкале Манселла, например 10YR 2/1",
  "estimatedHumusRange": "оценка содержания гумуса в процентах, например 5.5–7.0%",
  "humusMidpointPct": число (средняя оценка процента гумуса, например 6.2),
  "visibleStructure": одно из ["granular", "crumb", "nutty", "silty", "cloddy", "platy"],
  "surfaceState": "краткое описание поверхности: корка / смыв / трещины / оструктуренный слой",
  "suggestedSoilType": "предположительный тип почвы по В. В. Докучаеву на русском",
  "moistureState": одно из ["dry", "fresh", "moist", "damp", "wet"],
  "observation": "наблюдение и практический вывод (2–3 предложения в тоне выбранного уровня пользователя)"
}`;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Облачный анализ не вернул структурированный ответ.');
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

function normalizeStructure(val: unknown): SoilStructure {
  const allowed: SoilStructure[] = ['granular', 'crumb', 'nutty', 'silty', 'cloddy', 'platy'];
  return typeof val === 'string' && allowed.includes(val as SoilStructure)
    ? (val as SoilStructure)
    : 'crumb';
}

function normalizeMoisture(val: unknown): MoistureState {
  const allowed: MoistureState[] = ['dry', 'fresh', 'moist', 'damp', 'wet'];
  return typeof val === 'string' && allowed.includes(val as MoistureState)
    ? (val as MoistureState)
    : 'fresh';
}

function parseHumusMidpoint(rangeText: string, numFallback: unknown): number {
  if (typeof numFallback === 'number' && Number.isFinite(numFallback)) {
    return Number(Math.min(100, Math.max(0.2, numFallback)).toFixed(1));
  }
  const nums = rangeText.match(/\d+(?:[.,]\d+)?/g);
  if (nums && nums.length >= 2) {
    const a = Number.parseFloat(nums[0].replace(',', '.'));
    const b = Number.parseFloat(nums[1].replace(',', '.'));
    return Number(((a + b) / 2).toFixed(1));
  }
  if (nums && nums.length === 1) {
    return Number.parseFloat(nums[0].replace(',', '.'));
  }
  return 3.5;
}

/**
 * Runs multi-modal TensorFlow.js neural network + Sobel/texture/moisture CV pipeline in-browser.
 */
export async function runNeuralSoilScan(
  dataUrl: string,
): Promise<VisionSoilAnalysis> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Не удалось загрузить изображение для нейросети TF.js.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const targetSize = 192;
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Контекст 2D Canvas недоступен для анализа фото.');
  }
  ctx.drawImage(img, 0, 0, targetSize, targetSize);
  const imageData = ctx.getImageData(0, 0, targetSize, targetSize);

  const neural = await analyzeSoilWithNeuralNet(canvas, imageData);

  return {
    source: 'tfjs-neural',
    munsellCode: neural.colorMatch.bestMatch.code,
    estimatedHumusRange: neural.humusRange,
    humusMidpointPct: neural.humusPct,
    visibleStructure: neural.structure,
    surfaceState: neural.surfaceState,
    suggestedSoilType: neural.soilType,
    moistureState: neural.moistureState,
    observation: `${neural.sceneHint}. Поверхность: ${neural.surfaceState}. Цвет Munsell ${neural.colorMatch.bestMatch.code} (${neural.colorMatch.bestMatch.nameRu}).`,
    neural,
  };
}

/**
 * Invokes Supabase Edge Function `gemini-proxy` (Gemini 4 Hydrogen) for vision analysis.
 * Never embeds Google API keys in client bundle / APK.
 */
export async function runVisionAiSoilScan(
  dataUrl: string,
  settings: AppSettings | undefined,
  experienceLevel: ExperienceLevel = 'hobbyist',
): Promise<VisionSoilAnalysis> {
  if (resolveAiMode(settings) === 'light') {
    throw new Error('Выбран лёгкий режим — используется локальный анализ фото.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Нет подключения к интернету — использован лёгкий режим.');
  }
  if (!supabase || !isSupabaseConfigured()) {
    console.warn('[ИИ-Почвовед Сканер] Облачный контур не настроен в сборке.');
    throw new Error('Что-то пошло не так с моделью — применён быстрый режим.');
  }

  const [meta, base64Data] = dataUrl.split(',');
  const mimeMatch = meta?.match(/data:([^;]+);base64/);
  const mimeType = mimeMatch?.[1] ?? 'image/jpeg';
  const prompt = buildVisionPrompt(experienceLevel);

  try {
    const { data, error } = await supabase.functions.invoke('gemini-proxy', {
      body: {
        prompt,
        photoBase64: base64Data || dataUrl,
        mimeType,
        responseMimeType: 'application/json',
        thinkingMode: 'fast',
      },
    });

    if (error) {
      throw await extractEdgeFunctionError(error, 'gemini-proxy');
    }

    const payload = data as { text?: string; error?: string } | null;
    if (payload?.error) {
      throw new Error(payload.error);
    }

    const rawText = payload?.text ?? '';
    const parsed = extractJsonObject(rawText);
    const rangeStr = String(parsed.estimatedHumusRange ?? '3.5–5.0%');

    return {
      source: 'vision-ai',
      munsellCode: String(parsed.munsellCode ?? '10YR 3/2'),
      estimatedHumusRange: rangeStr,
      humusMidpointPct: parseHumusMidpoint(rangeStr, parsed.humusMidpointPct),
      visibleStructure: normalizeStructure(parsed.visibleStructure),
      surfaceState: String(parsed.surfaceState ?? 'Оценка выполнена ИИ-Почвоведом'),
      suggestedSoilType: String(parsed.suggestedSoilType ?? 'Суглинистая почва'),
      moistureState: normalizeMoisture(parsed.moistureState),
      observation: String(
        parsed.observation ?? 'Анализ выполнен облачным режимом ИИ-Почвоведа.',
      ),
    };
  } catch (err) {
    console.warn(
      '[ИИ-Почвовед Сканер] Облачный анализ фото недоступен:',
      formatDetailedError(err),
    );
    throw new Error('Что-то пошло не так с моделью — применён быстрый режим.');
  }
}
