import {
  analyzeSoilImageData,
  type OfflineColorAnalysis,
} from '@/science/munsellAnalyzer';
import type { AppSettings, MoistureState, SoilStructure } from '@/types/soil';

export interface VisionSoilAnalysis {
  source: 'vision-ai' | 'offline-cv';
  munsellCode: string;
  estimatedHumusRange: string;
  humusMidpointPct: number;
  visibleStructure: SoilStructure;
  surfaceState: string;
  suggestedSoilType: string;
  moistureState: MoistureState;
  observation: string;
  offlineColor?: OfflineColorAnalysis;
}

const VISION_SYSTEM_PROMPT = `Ты — опытный почвовед-морфолог. Проанализируй фотографию почвенного разреза, пахотного горизонта или образца в руке.
Верни СТРОГО валидный JSON без markdown-обёртки со следующими ключами:
{
  "munsellCode": "код цвета по шкале Манселла, например 10YR 2/1",
  "estimatedHumusRange": "оценка содержания гумуса в процентах, например 5.5–7.0%",
  "humusMidpointPct": число (средняя оценка процента гумуса, например 6.2),
  "visibleStructure": одно из ["granular", "crumb", "nutty", "silty", "cloddy", "platy"],
  "surfaceState": "краткое описание поверхности: корка / смыв / трещины / оструктуренный слой",
  "suggestedSoilType": "предположительный тип почвы по В. В. Докучаеву на русском",
  "moistureState": одно из ["dry", "fresh", "moist", "damp", "wet"],
  "observation": "краткое профессиональное полевое наблюдение (1–2 предложения)"
}`;

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Модель не вернула корректный JSON.');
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
    return Number(Math.min(15, Math.max(0.4, numFallback)).toFixed(1));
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

export async function runOfflineCanvasSoilScan(
  dataUrl: string,
): Promise<VisionSoilAnalysis> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Не удалось загрузить изображение в Canvas.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const targetSize = 180;
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Контекст 2D Canvas недоступен.');
  }
  ctx.drawImage(img, 0, 0, targetSize, targetSize);
  const imageData = ctx.getImageData(0, 0, targetSize, targetSize);
  const offline = analyzeSoilImageData(imageData);

  const l = offline.lab.l;
  const estimatedStructure: SoilStructure =
    l < 26 ? 'granular' : l < 38 ? 'crumb' : l < 50 ? 'nutty' : 'silty';

  const moistureState: MoistureState =
    offline.bestMatch.moistureHint.includes('Мокрая')
      ? 'wet'
      : offline.bestMatch.moistureHint.includes('Сырая')
        ? 'damp'
        : offline.bestMatch.moistureHint.includes('Влажная')
          ? 'moist'
          : offline.bestMatch.moistureHint.includes('Сухая')
            ? 'dry'
            : 'fresh';

  const suggestedSoilType =
    l < 24
      ? 'Чернозём выщелоченный / типичный'
      : l < 33
        ? 'Чернозём оподзоленный / Тёмно-серая лесная'
        : l < 44
          ? 'Серая лесная'
          : 'Дерново-подзолистая / светлый суглинок';

  return {
    source: 'offline-cv',
    munsellCode: offline.bestMatch.code,
    estimatedHumusRange: offline.bestMatch.humusRange,
    humusMidpointPct: parseHumusMidpoint(offline.bestMatch.humusRange, undefined),
    visibleStructure: estimatedStructure,
    surfaceState: offline.confidenceLabel,
    suggestedSoilType,
    moistureState,
    observation: `${offline.bestMatch.nameRu} (${offline.bestMatch.code}), L*=${offline.lab.l}. ${offline.bestMatch.diagnosticNote}.`,
    offlineColor: offline,
  };
}

export async function runVisionAiSoilScan(
  dataUrl: string,
  settings: AppSettings,
): Promise<VisionSoilAnalysis> {
  if (settings.aiProvider === 'offline' || !settings.aiApiKey.trim()) {
    throw new Error('API-ключ не задан — используется офлайн-анализ CIELAB.');
  }

  const [meta, base64Data] = dataUrl.split(',');
  const mimeMatch = meta?.match(/data:([^;]+);base64/);
  const mimeType = mimeMatch?.[1] ?? 'image/jpeg';

  let rawText = '';

  if (settings.aiProvider === 'gemini') {
    const model = settings.aiModel.trim() || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(settings.aiApiKey.trim())}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: VISION_SYSTEM_PROMPT },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini API вернул статус ${res.status}`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else {
    const baseUrl = (
      settings.aiBaseUrl.trim() || 'https://openrouter.ai/api/v1'
    ).replace(/\/+$/, '');
    const model = settings.aiModel.trim() || 'google/gemini-2.5-flash';

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.aiApiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: VISION_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Проанализируй образец почвы на фото и верни JSON.' },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Vision API вернул статус ${res.status}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    rawText = json.choices?.[0]?.message?.content ?? '';
  }

  const parsed = extractJsonObject(rawText);
  const rangeStr = String(parsed.estimatedHumusRange ?? '3.5–5.0%');

  return {
    source: 'vision-ai',
    munsellCode: String(parsed.munsellCode ?? '10YR 3/2'),
    estimatedHumusRange: rangeStr,
    humusMidpointPct: parseHumusMidpoint(rangeStr, parsed.humusMidpointPct),
    visibleStructure: normalizeStructure(parsed.visibleStructure),
    surfaceState: String(parsed.surfaceState ?? 'Оценка выполнена по фото'),
    suggestedSoilType: String(parsed.suggestedSoilType ?? 'Суглинистая почва'),
    moistureState: normalizeMoisture(parsed.moistureState),
    observation: String(
      parsed.observation ?? 'Анализ выполнен моделью компьютерного зрения.',
    ),
  };
}
