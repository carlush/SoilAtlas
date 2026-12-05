import {
  SOIL_SCIENTIST_SYSTEM_PROMPT,
  answerOfflineAgroQuestion,
} from '@/science/offlineAgroExpert';
import { resolvePlotRFactor } from '@/science/usleCalculator';
import { runNeuralSoilScan } from '@/services/visionAi';
import {
  GRANULOMETRY_LABELS,
  type AppSettings,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
} from '@/types/soil';

export { SOIL_SCIENTIST_SYSTEM_PROMPT };

export interface AgroChatReply {
  engine: 'offline' | 'gemini' | 'openrouter' | 'custom';
  text: string;
}

export interface AgroChatExtraContext {
  plots?: Plot[];
  samples?: SoilSample[];
}

const LEVEL_SYSTEM_INSTRUCTIONS: Record<ExperienceLevel, string> = {
  beginner:
    'Уровень пользователя: НОВИЧОК (школьник/садовод, впервые в поле). Объясняй термины (pH, гумус, бонитет, эрозия) простым понятным языком как наставник, давай пошаговые советы и приводи дозы в кг/сотку и граммах на грядку 3×1 м. Без эмодзи.',
  hobbyist:
    'Уровень пользователя: ЛЮБИТЕЛЬ / САДОВОД. Избегай сложной латыни; давай максимум практики: какие овощи/деревья приживутся, сколько граммов или кг доломитовой муки и удобрений вносить на сотку или грядку 3×1 м, как повысить урожай. Без эмодзи.',
  pro:
    'Уровень пользователя: ПРОФИ (почвовед, агроном). Отвечай в строгом академическом стиле с опорой на классификацию В. В. Докучаева, гранулометрию Н. А. Качинского, коды Munsell, горизонты A₀–G и расчёты в т/га и кг д.в./га. Без эмодзи.',
};

function buildContextSummary(plots: Plot[], samples: SoilSample[]): string {
  const parts: string[] = [];
  if (plots.length > 0) {
    parts.push('Прикреплённые участки:');
    plots.forEach((p) => {
      parts.push(
        `- ${p.name} (${p.locationLabel || 'без адреса'}, площадь ${p.areaHa} га, индекс ливней R=${resolvePlotRFactor(p.regionKey)}).`,
      );
    });
  }
  if (samples.length > 0) {
    const plotMap = new Map(plots.map((p) => [p.id, p.name]));
    parts.push('Прикреплённые пробы/разрезы:');
    samples.forEach((s) => {
      const plotTitle = plotMap.get(s.plotId);
      parts.push(
        `- Проба №${s.sampleNumber}${plotTitle ? ` (${plotTitle})` : ''}: ${s.diagnosis.soilType}, бонитет ${s.diagnosis.bonitetScore}/100, pH=${s.ph}, гумус=${s.humusPct}%, A1=${s.a1ThicknessCm} см, гранулометрия=${GRANULOMETRY_LABELS[s.granulometry]}, уклон=${s.usle.slopeDeg}°, смыв USLE=${s.usle.soilLossTPerHaYr} т/га·год, Munsell=${s.munsellCode || 'н/д'}. Заметки: ${s.notes || 'нет'}.`,
      );
    });
  }
  if (parts.length === 0) {
    parts.push('Отдельные участки и пробы к вопросу не прикреплены — ответь как полевой консультант.');
  }
  return parts.join('\n');
}

export async function askDigitalSoilScientist(
  question: string,
  plot: Plot | null,
  sample: SoilSample | null,
  settings: AppSettings | undefined,
  experienceLevel: ExperienceLevel = 'hobbyist',
  photoDataUrl?: string,
  extraContext?: AgroChatExtraContext,
): Promise<AgroChatReply> {
  const contextPlots =
    extraContext?.plots && extraContext.plots.length > 0
      ? extraContext.plots
      : plot
        ? [plot]
        : [];
  const contextSamples =
    extraContext?.samples && extraContext.samples.length > 0
      ? extraContext.samples
      : sample
        ? [sample]
        : [];

  if (
    !settings ||
    settings.aiProvider === 'offline' ||
    !settings.aiApiKey.trim() ||
    !navigator.onLine
  ) {
    const photoScan = photoDataUrl
      ? await runNeuralSoilScan(photoDataUrl).catch(() => null)
      : null;
    return {
      engine: 'offline',
      text: answerOfflineAgroQuestion(
        question,
        contextSamples[0] ?? null,
        experienceLevel,
        {
          plots: contextPlots,
          samples: contextSamples,
          attachedPhotoScan: photoScan,
        },
      ),
    };
  }

  const context = buildContextSummary(contextPlots, contextSamples);
  const systemPrompt = [
    SOIL_SCIENTIST_SYSTEM_PROMPT,
    LEVEL_SYSTEM_INSTRUCTIONS[experienceLevel],
    'Отвечай структурированно с краткими заголовками и списками; если прикреплено 2 и более пробы — обязательно сравни их ключевые показатели и дай рекомендации по каждой.',
  ].join('\n');
  const userMessage = `Контекст участка/проб:\n${context}\n\nВопрос пользователя:\n${question}`;

  try {
    if (settings.aiProvider === 'gemini') {
      const rawModel = settings.aiModel.trim();
      const model =
        !rawModel || rawModel.includes('/') ? 'gemini-2.5-flash' : rawModel;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent?key=${encodeURIComponent(settings.aiApiKey.trim())}`;

      const parts: Array<Record<string, unknown>> = [{ text: userMessage }];
      if (photoDataUrl) {
        const [meta, base64Data] = photoDataUrl.split(',');
        const mimeMatch = meta?.match(/data:([^;]+);base64/);
        parts.push({
          inline_data: {
            mime_type: mimeMatch?.[1] ?? 'image/jpeg',
            data: base64Data,
          },
        });
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.35 },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error('Пустой ответ модели');
      return { engine: 'gemini', text };
    }

    const baseUrl = (
      settings.aiBaseUrl.trim() || 'https://openrouter.ai/api/v1'
    ).replace(/\/+$/, '');
    let model = settings.aiModel.trim();
    if (settings.aiProvider === 'openrouter' && (!model || model === 'gemini-2.5-flash')) {
      model = 'google/gemini-2.5-flash';
    } else if (!model) {
      model = 'gpt-4o-mini';
    }

    const userContent = photoDataUrl
      ? [
          { type: 'text', text: userMessage },
          { type: 'image_url', image_url: { url: photoDataUrl } },
        ]
      : userMessage;

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.aiApiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Пустой ответ модели');
    return { engine: settings.aiProvider, text };
  } catch {
    const photoScan = photoDataUrl
      ? await runNeuralSoilScan(photoDataUrl).catch(() => null)
      : null;
    return {
      engine: 'offline',
      text: `${answerOfflineAgroQuestion(
        question,
        contextSamples[0] ?? null,
        experienceLevel,
        {
          plots: contextPlots,
          samples: contextSamples,
          attachedPhotoScan: photoScan,
        },
      )}\n\n(Внешний API недоступен — ответ сформирован локальной моделью.)`,
    };
  }
}
