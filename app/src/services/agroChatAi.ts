import {
  SOIL_SCIENTIST_SYSTEM_PROMPT,
  answerOfflineAgroQuestion,
} from '@/science/offlineAgroExpert';
import { resolvePlotRFactor } from '@/science/usleCalculator';
import { isSupabaseConfigured, supabase } from '@/services/supabaseClient';
import { runNeuralSoilScan } from '@/services/visionAi';
import {
  extractEdgeFunctionError,
  formatDetailedError,
} from '@/utils/errorFormat';
import {
  GRANULOMETRY_LABELS,
  type AppSettings,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
} from '@/types/soil';

export { SOIL_SCIENTIST_SYSTEM_PROMPT };

export type AiThinkingMode = 'fast' | 'thinking';

export interface AgroChatReply {
  engine: 'offline' | 'gemini';
  text: string;
  thoughts?: string;
  thinkingMode: AiThinkingMode;
  fallbackError?: string;
}

export interface AgroChatHistoryMessage {
  role: 'user' | 'model';
  text: string;
}

export interface AgroChatExtraContext {
  plots?: Plot[];
  samples?: SoilSample[];
  history?: AgroChatHistoryMessage[];
}

const LEVEL_SYSTEM_INSTRUCTIONS: Record<ExperienceLevel, string> = {
  beginner:
    'Уровень пользователя: НОВИЧОК (начинающий / школьник / садовод). Пиши максимально дружелюбно и понятно, без сложных научных терминов (если термин необходим — сразу кратко объясни его простыми словами). Все нормы и дозы указывай строго в привычных бытовых мерах: граммах, столовых ложках или вёдрах на 1 м², на грядку 3×1 м или в кг на сотку.',
  hobbyist:
    'Уровень пользователя: ЛЮБИТЕЛЬ (практикующий дачник / огородник). Общайся в деловом, практичном ключе без лишней латыни, делая акцент на конкретных сроках внесения, совместимости удобрений и экономии сил и средств. Нормы приводи в понятных дачных мерах на 1 м²/грядку и на сотку (а при больших участках дополняй кг/га).',
  pro:
    'Уровень пользователя: ПРОФИ (агроном / почвовед / учёный). Выдерживай строгий научный стиль с точной терминологией (pH KCl, гидролитическая кислотность Hг, ЕКО, д.в. NPK, коэффициенты минерализации и гумификации, индекс USLE), сухо и без бытовой популяризации. Все расчёты приводи строго в кг д.в./га или т/га.',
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

async function buildOfflineFallback(
  question: string,
  contextPlots: Plot[],
  contextSamples: SoilSample[],
  experienceLevel: ExperienceLevel,
  photoDataUrl: string | undefined,
  thinkingMode: AiThinkingMode,
  history: AgroChatHistoryMessage[],
  fallbackReason?: string,
): Promise<AgroChatReply> {
  const photoScan = photoDataUrl
    ? await runNeuralSoilScan(photoDataUrl).catch(() => null)
    : null;

  const baseText = answerOfflineAgroQuestion(
    question,
    contextSamples[0] ?? null,
    experienceLevel,
    {
      plots: contextPlots,
      samples: contextSamples,
      attachedPhotoScan: photoScan,
      history,
    },
  );

  const text = fallbackReason
    ? `${baseText}\n\n(Внешний API Gemini 4 Hydrogen недоступен: ${fallbackReason} — ответ сформирован локальной моделью.)`
    : baseText;

  return {
    engine: 'offline',
    text,
    thinkingMode,
    fallbackError: fallbackReason,
  };
}

export async function askDigitalSoilScientist(
  question: string,
  plot: Plot | null,
  sample: SoilSample | null,
  settings: AppSettings | undefined,
  experienceLevel: ExperienceLevel = 'hobbyist',
  photoDataUrl?: string,
  extraContext?: AgroChatExtraContext,
  thinkingMode: AiThinkingMode = 'fast',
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
  const history = (extraContext?.history ?? []).slice(-12);

  if (settings?.aiProvider === 'offline' && settings?.aiModeManualOffline) {
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      experienceLevel,
      photoDataUrl,
      thinkingMode,
      history,
    );
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      experienceLevel,
      photoDataUrl,
      thinkingMode,
      history,
      '[Offline: нет подключения к интернету]',
    );
  }

  if (!supabase || !isSupabaseConfigured()) {
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      experienceLevel,
      photoDataUrl,
      thinkingMode,
      history,
      '[Supabase не настроен в сборке: отсутствуют VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY]',
    );
  }

  const context = buildContextSummary(contextPlots, contextSamples);
  const systemPrompt = [
    SOIL_SCIENTIST_SYSTEM_PROMPT,
    LEVEL_SYSTEM_INSTRUCTIONS[experienceLevel],
    'Если прикреплено 2 и более пробы, кратко сравни их ключевые показатели и дай единый практический вывод в тех же 2–3 коротких абзацах без списков и заголовков.',
  ].join('\n');
  const userMessage = `Контекст участка/проб:\n${context}\n\nВопрос пользователя:\n${question}`;

  try {
    const { data, error } = await supabase.functions.invoke('gemini-proxy', {
      body: {
        prompt: userMessage,
        systemPrompt,
        experienceLevel,
        history,
        photoBase64: photoDataUrl,
        thinkingMode,
      },
    });

    if (error) {
      throw await extractEdgeFunctionError(error, 'gemini-proxy');
    }

    const payload = data as {
      text?: string;
      thoughts?: string;
      error?: string;
    } | null;

    if (payload?.error) {
      throw new Error(payload.error);
    }

    const text = payload?.text?.trim();
    if (!text) {
      throw new Error('Edge Function gemini-proxy вернула пустой ответ модели.');
    }

    const thoughts = payload?.thoughts?.trim() || undefined;
    return {
      engine: 'gemini',
      text,
      thoughts,
      thinkingMode,
    };
  } catch (err) {
    const detailedReason = formatDetailedError(
      err,
      'Неизвестная ошибка Edge Function gemini-proxy',
    );
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      experienceLevel,
      photoDataUrl,
      thinkingMode,
      history,
      detailedReason,
    );
  }
}
