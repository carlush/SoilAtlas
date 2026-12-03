import { answerOfflineAgroQuestion } from '@/science/offlineAgroExpert';
import type { AppSettings, Plot, SoilSample } from '@/types/soil';
import { GRANULOMETRY_LABELS } from '@/types/soil';

export interface AgroChatReply {
  engine: 'offline' | 'gemini' | 'openrouter' | 'custom';
  text: string;
}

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
): Promise<AgroChatReply> {
  if (
    !settings ||
    settings.aiProvider === 'offline' ||
    !settings.aiApiKey.trim() ||
    !navigator.onLine
  ) {
    return {
      engine: 'offline',
      text: answerOfflineAgroQuestion(question, sample),
    };
  }

  const context = buildContextSummary(plot, sample);
  const systemPrompt =
    'Ты — «Цифровой почвовед», научный агрохимик-консультант. Отвечай чётко, на русском языке, с опорой на переданные полевые измерения (без воды и без эмодзи).';
  const userMessage = `Контекст пробы:\n${context}\n\nВопрос исследователя:\n${question}`;

  try {
    if (settings.aiProvider === 'gemini') {
      const model = settings.aiModel.trim() || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent?key=${encodeURIComponent(settings.aiApiKey.trim())}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${userMessage}` }] }],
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
    const model = settings.aiModel.trim() || 'google/gemini-2.5-flash';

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
          { role: 'user', content: userMessage },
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
    return {
      engine: 'offline',
      text: `${answerOfflineAgroQuestion(question, sample)}\n\n(Примечание: внешний API недоступен, ответ сформирован автономным экспертным алгоритмом.)`,
    };
  }
}
