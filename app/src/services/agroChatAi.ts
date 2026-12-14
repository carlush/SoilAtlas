import {
  SOIL_SCIENTIST_SYSTEM_PROMPT,
  answerOfflineAgroQuestion,
} from '@/science/offlineAgroExpert';
import {
  recommendNextSeasonCrops,
  sortRotationEntriesDesc,
} from '@/science/cropRotationDb';
import { resolvePlotRFactor } from '@/science/usleCalculator';
import { isSupabaseConfigured, supabase } from '@/services/supabaseClient';
import { runNeuralSoilScan } from '@/services/visionAi';
import {
  extractEdgeFunctionError,
  formatDetailedError,
} from '@/utils/errorFormat';
import {
  CROP_SEASON_LABELS,
  GRANULOMETRY_LABELS,
  resolveAiMode,
  type AiIntelligenceLevel,
  type AppSettings,
  type CropRotationEntry,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
} from '@/types/soil';

export { SOIL_SCIENTIST_SYSTEM_PROMPT };

export type AiThinkingMode = 'fast' | 'thinking';

export const AI_CLOUD_FALLBACK_NOTICE =
  'Что-то пошло не так с моделью — применён быстрый режим.';

export interface AgroChatReply {
  engine: 'offline' | 'gemini';
  aiMode: AiIntelligenceLevel;
  text: string;
  thoughts?: string;
  thinkingMode: AiThinkingMode;
  fallbackNotice?: string;
}

export interface AgroChatHistoryMessage {
  role: 'user' | 'model';
  text: string;
}

export interface AgroChatExtraContext {
  plots?: Plot[];
  samples?: SoilSample[];
  rotations?: CropRotationEntry[];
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

function buildContextSummary(
  plots: Plot[],
  samples: SoilSample[],
  rotations: CropRotationEntry[],
): string {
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
  if (rotations.length > 0) {
    const plotMap = new Map(plots.map((p) => [p.id, p.name]));
    const sorted = sortRotationEntriesDesc(rotations).slice(0, 12);
    parts.push('История севооборота (Что росло):');
    sorted.forEach((r) => {
      const plotTitle = plotMap.get(r.plotId);
      parts.push(
        `- ${r.year} г. (${CROP_SEASON_LABELS[r.season]})${plotTitle ? ` [${plotTitle}]` : ''}${r.zoneLabel ? ` · зона «${r.zoneLabel}»` : ''}: ${r.cropName}${r.yieldNotes ? ` — ${r.yieldNotes}` : ''}.`,
      );
    });
    const recs = recommendNextSeasonCrops(
      sorted,
      (sorted[0]?.year ?? new Date().getFullYear()) + 1,
      samples[0] ?? null,
      undefined,
      4,
    );
    if (recs.foodCrops.length > 0) {
      parts.push(
        `Подходящие культуры на следующий сезон: ${recs.foodCrops.map((c) => c.crop.name).join(', ')}.`,
      );
    }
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
  contextRotations: CropRotationEntry[],
  experienceLevel: ExperienceLevel,
  photoDataUrl: string | undefined,
  aiMode: AiIntelligenceLevel,
  thinkingMode: AiThinkingMode,
  history: AgroChatHistoryMessage[],
  fallbackNotice?: string,
): Promise<AgroChatReply> {
  const photoScan = photoDataUrl
    ? await runNeuralSoilScan(photoDataUrl).catch((err) => {
        console.warn(
          '[ИИ-Почвовед] Локальное распознавание фото завершилось с ошибкой:',
          formatDetailedError(err),
        );
        return null;
      })
    : null;

  const baseText = answerOfflineAgroQuestion(
    question,
    contextSamples[0] ?? null,
    experienceLevel,
    {
      plots: contextPlots,
      samples: contextSamples,
      rotations: contextRotations,
      attachedPhotoScan: photoScan,
      history,
    },
  );

  const text = fallbackNotice
    ? `${baseText}\n\n(${fallbackNotice})`
    : baseText;

  return {
    engine: 'offline',
    aiMode,
    text,
    thinkingMode,
    fallbackNotice,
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
  aiModeOverride?: AiIntelligenceLevel,
): Promise<AgroChatReply> {
  const aiMode: AiIntelligenceLevel = aiModeOverride ?? resolveAiMode(settings);
  const thinkingMode: AiThinkingMode = aiMode === 'high' ? 'thinking' : 'fast';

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
  const contextRotations = extraContext?.rotations ?? [];
  const history = (extraContext?.history ?? []).slice(-12);

  if (aiMode === 'light') {
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      contextRotations,
      experienceLevel,
      photoDataUrl,
      'light',
      'fast',
      history,
    );
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    console.warn(
      `[ИИ-Почвовед · ${aiMode}] Нет подключения к интернету — использован лёгкий локальный алгоритм.`,
    );
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      contextRotations,
      experienceLevel,
      photoDataUrl,
      aiMode,
      thinkingMode,
      history,
      AI_CLOUD_FALLBACK_NOTICE,
    );
  }

  if (!supabase || !isSupabaseConfigured()) {
    console.warn(
      `[ИИ-Почвовед · ${aiMode}] Облачный контур не настроен — использован лёгкий локальный алгоритм.`,
    );
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      contextRotations,
      experienceLevel,
      photoDataUrl,
      aiMode,
      thinkingMode,
      history,
      AI_CLOUD_FALLBACK_NOTICE,
    );
  }

  const context = buildContextSummary(
    contextPlots,
    contextSamples,
    contextRotations,
  );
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
      throw new Error('Empty model response');
    }

    const thoughts =
      aiMode === 'high' ? payload?.thoughts?.trim() || undefined : undefined;
    return {
      engine: 'gemini',
      aiMode,
      text,
      thoughts,
      thinkingMode,
    };
  } catch (err) {
    const detailedReason = formatDetailedError(
      err,
      'Unknown cloud model failure',
    );
    console.warn(
      `[ИИ-Почвовед · ${aiMode}] Облачный запрос завершился ошибкой:`,
      detailedReason,
    );
    return buildOfflineFallback(
      question,
      contextPlots,
      contextSamples,
      contextRotations,
      experienceLevel,
      photoDataUrl,
      aiMode,
      thinkingMode,
      history,
      AI_CLOUD_FALLBACK_NOTICE,
    );
  }
}
