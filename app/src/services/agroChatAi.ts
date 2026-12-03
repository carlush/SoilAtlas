import { answerOfflineAgroQuestion } from '@/science/offlineAgroExpert';
import { runNeuralSoilScan } from '@/services/visionAi';
import {
  GRANULOMETRY_LABELS,
  type AppSettings,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
} from '@/types/soil';

export interface AgroChatReply {
  engine: 'offline' | 'gemini' | 'openrouter' | 'custom';
  text: string;
}

const LEVEL_SYSTEM_INSTRUCTIONS: Record<ExperienceLevel, string> = {
  beginner:
    'Уровень пользователя: НОВИЧОК (школьник/студент, впервые в поле). Объясняй термины (pH, гумус, бонитет, эрозия) простым понятным языком как наставник, давай пошаговые советы. Без эмодзи.',
  hobbyist:
    'Уровень пользователя: ЛЮБИТЕЛЬ / САДОВОД. Избегай сложной латыни; давай максимум практики: какие овощи/деревья приживутся, сколько граммов или кг доломитовой муки и удобрений вносить на сотку или м², как повысить урожай. Без эмодзи.',
  pro:
    'Уровень пользователя: ПРОФИ (почвовед, агроном). Отвечай в строгом академическом стиле с опорой на классификацию В. В. Докучаева, гранулометрию Н. А. Качинского, коды Munsell, горизонты A₀–G и расчёты в т/га и кг д.в./га. Без эмодзи.',
};

function buildContextSummary(plot: Plot | null, sample: SoilSample | null): string {
  if (!sample) {
    return `Участок: ${plot?.name ?? 'Полевой участок'}, площадь ${plot?.areaHa ?? 1} га.`;
  }
  return [
    `Участок: ${plot?.name ?? 'Полевой участок'} (${plot?.locationLabel ?? ''}).`,
    `Активная проба №${sample.sampleNumber}: ${sample.diagnosis.soilType}, бонитет ${sample.diagnosis.bonitetScore}/100.`,
    `pH=${sample.ph}, гумус=${sample.humusPct}%, A1=${sample.a1ThicknessCm} см, гранулометрия=${GRANULOMETRY_LABELS[sample.granulometry]}.`,
    `Уклон=${sample.usle.slopeDeg}°, смыв USLE=${sample.usle.soilLossTPerHaYr} т/га·год.`,
    `Заметки: ${sample.notes}`,
  ].join(' ');
}

export async function askDigitalSoilScientist(
  question: string,
  plot: Plot | null,
  sample: SoilSample | null,
  settings: AppSettings | undefined,
  experienceLevel: ExperienceLevel = 'hobbyist',
  photoDataUrl?: string,
): Promise<AgroChatReply> {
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
        sample,
        experienceLevel,
        photoScan,
      ),
    };
  }

  const context = buildContextSummary(plot, sample);
  const systemPrompt = `Ты — «Цифровой почвовед», научный агрохимик-консультант.\n${LEVEL_SYSTEM_INSTRUCTIONS[experienceLevel]}`;
  const userMessage = `Контекст участка/пробы:\n${context}\n\nВопрос пользователя:\n${question}`;

  try {
    if (settings.aiProvider === 'gemini') {
      const rawModel = settings.aiModel.trim();
      const model =
        !rawModel || rawModel.includes('/') ? 'gemini-2.5-flash' : rawModel;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent?key=${encodeURIComponent(settings.aiApiKey.trim())}`;

      const parts: Array<Record<string, unknown>> = [
        { text: `${systemPrompt}\n\n${userMessage}` },
      ];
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
          contents: [{ parts }],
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
        sample,
        experienceLevel,
        photoScan,
      )}\n\n(Внешний API недоступен — ответ сформирован локальной моделью.)`,
    };
  }
}
