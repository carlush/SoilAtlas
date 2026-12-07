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

async function buildOfflineFallback(
  question: string,
  contextPlots: Plot[],
  contextSamples: SoilSample[],
  experienceLevel: ExperienceLevel,
  photoDataUrl: string | undefined,
  thinkingMode: AiThinkingMode,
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

  if (settings?.aiProvider === 'offline' && settings?.aiModeManualOffline) {
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      experienceLevel,
      photoDataUrl,
      thinkingMode,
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
      '[Supabase не настроен в сборке: отсутствуют VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY]',
    );
  }

  const context = buildContextSummary(contextPlots, contextSamples);
  const systemPrompt = [
    SOIL_SCIENTIST_SYSTEM_PROMPT,
    LEVEL_SYSTEM_INSTRUCTIONS[experienceLevel],
    'Отвечай структурированно с краткими заголовками и списками; если прикреплено 2 и более пробы — обязательно сравни их ключевые показатели и дай рекомендации по каждой.',
  ].join('\n');
  const userMessage = `Контекст участка/проб:\n${context}\n\nВопрос пользователя:\n${question}`;

  try {
    const { data, error } = await supabase.functions.invoke('gemini-proxy', {
      body: {
        prompt: userMessage,
        systemPrompt,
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
      detailedReason,
    );
  }
}
