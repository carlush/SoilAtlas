import type { AiReportRecord, ExperienceLevel, Plot, SoilSample } from '@/types/soil';

export interface AdaptiveQuickPrompt {
  id: string;
  prompt: string;
  autoAttachPlotIds?: string[];
  autoAttachSampleIds?: string[];
}

interface BuildQuickPromptsInput {
  level: ExperienceLevel;
  attachedPlots: Plot[];
  attachedSamples: SoilSample[];
  availableSamples: SoilSample[];
  activePlot: Plot | null;
  hasPhoto: boolean;
  history: AiReportRecord[];
}

function formatNum(num: number, digits = 1): string {
  return num.toFixed(digits);
}

function formatSampleNum(sample: SoilSample): string {
  return String(sample.sampleNumber).padStart(2, '0');
}

function getTargetSampleForContext(
  attachedSamples: SoilSample[],
  availableSamples: SoilSample[],
  activePlot: Plot | null,
): { samples: SoilSample[]; autoAttach: boolean } {
  if (attachedSamples.length > 0) {
    return { samples: attachedSamples, autoAttach: false };
  }
  const plotSamples = activePlot
    ? availableSamples.filter((s) => s.plotId === activePlot.id)
    : availableSamples;
  const fallback = plotSamples.length > 0 ? plotSamples : availableSamples;
  if (fallback.length === 0) {
    return { samples: [], autoAttach: false };
  }
  return { samples: fallback, autoAttach: true };
}

function buildSampleMetricFollowups(
  sample: SoilSample,
  level: ExperienceLevel,
  autoAttachIds?: string[],
): AdaptiveQuickPrompt[] {
  const numStr = formatSampleNum(sample);
  const attach = autoAttachIds && autoAttachIds.length > 0
    ? { autoAttachSampleIds: autoAttachIds }
    : {};

  const items: AdaptiveQuickPrompt[] = [];

  if (sample.ph < 5.6) {
    items.push({
      id: `ph-low-${sample.id}`,
      prompt:
        level === 'pro'
          ? `Рассчитай дозу CaCO₃ (т/га) по пробе №${numStr} (pH ${formatNum(sample.ph)}) и гранулометрии`
          : level === 'beginner'
            ? `Как и чем раскислить землю в пробе №${numStr} с pH ${formatNum(sample.ph)} (в граммах и вёдрах)?`
            : `Сколько доломитовой муки или золы внести при pH ${formatNum(sample.ph)} по пробе №${numStr}?`,
      ...attach,
    });
  } else if (sample.ph > 7.5) {
    items.push({
      id: `ph-high-${sample.id}`,
      prompt:
        level === 'pro'
          ? `Подбери севооборот и мелиорацию для щелочной среды пробы №${numStr} (pH ${formatNum(sample.ph)})`
          : `Какие культуры лучше растут при щелочном pH ${formatNum(sample.ph)} в пробе №${numStr}?`,
      ...attach,
    });
  }

  if (sample.humusPct < 4.0) {
    items.push({
      id: `humus-low-${sample.id}`,
      prompt:
        level === 'pro'
          ? `Оцени дефицит гумуса (${formatNum(sample.humusPct)}%) в пробе №${numStr} и баланс органики на га`
          : level === 'beginner'
            ? `Сколько вёдер компоста и какие сидераты нужны при перегное ${formatNum(sample.humusPct)}%?`
            : `Как поднять гумус (${formatNum(sample.humusPct)}%) в пробе №${numStr} компостом и сидератами?`,
      ...attach,
    });
  }

  if (sample.usle.soilLossTPerHaYr >= 5) {
    items.push({
      id: `erosion-${sample.id}`,
      prompt:
        level === 'pro'
          ? `Подбери противоэрозионный севооборот и обработку при смыве ${formatNum(sample.usle.soilLossTPerHaYr)} т/га·год`
          : `Как уменьшить смыв земли на склоне ${formatNum(sample.usle.slopeDeg)}° по пробе №${numStr}?`,
      ...attach,
    });
  }

  items.push({
    id: `npk-crops-${sample.id}`,
    prompt:
      level === 'pro'
        ? `Рассчитай баланс д.в. NPK (кг/га) и схему питания по пробе №${numStr}`
        : level === 'beginner'
          ? `Что посадить по пробе №${numStr} и сколько удобрений на грядку в ложках?`
          : `Какие культуры и нормы удобрений на сотку подойдут по пробе №${numStr}?`,
    ...attach,
  });

  return items;
}

function buildStarterPrompts(input: BuildQuickPromptsInput): AdaptiveQuickPrompt[] {
  const {
    level,
    attachedPlots,
    attachedSamples,
    availableSamples,
    activePlot,
    hasPhoto,
  } = input;

  const list: AdaptiveQuickPrompt[] = [];

  if (hasPhoto) {
    list.push({
      id: 'photo-analysis',
      prompt:
        level === 'pro'
          ? 'Определи морфологические признаки, цвет Munsell и гранулометрию по фото'
          : 'Определи по фото тип почвы, влажность и что стоит проверить на месте',
    });
  }

  const contextInfo = getTargetSampleForContext(
    attachedSamples,
    availableSamples,
    activePlot,
  );
  const ctxSamples = contextInfo.samples;

  if (attachedSamples.length >= 2) {
    list.push({
      id: 'compare-attached',
      prompt:
        level === 'pro'
          ? 'Сравни прикреплённые пробы по pH(KCl), гумусу и смыву USLE'
          : 'Сравни прикреплённые пробы и подскажи, где земля лучше',
    });
    const worstAcid = [...attachedSamples].sort((a, b) => a.ph - b.ph)[0];
    if (worstAcid) {
      list.push(...buildSampleMetricFollowups(worstAcid, level));
    }
  } else if (ctxSamples.length >= 1) {
    const latestSample = ctxSamples[ctxSamples.length - 1];
    const latestNum = formatSampleNum(latestSample);
    const autoIds = contextInfo.autoAttach ? [latestSample.id] : undefined;

    list.push({
      id: `inspect-sample-${latestSample.id}`,
      prompt: contextInfo.autoAttach
        ? `Разбери пробу №${latestNum} (pH ${formatNum(latestSample.ph)}, гумус ${formatNum(latestSample.humusPct)}%)`
        : level === 'pro'
          ? `Дай агрохимическое заключение и план мелиорации по прикреплённой пробе №${latestNum}`
          : `Разбери мою прикреплённую пробу №${latestNum} и подскажи первые шаги`,
      ...(autoIds ? { autoAttachSampleIds: autoIds } : {}),
    });

    if (ctxSamples.length >= 2 && contextInfo.autoAttach) {
      const lastTwoIds = ctxSamples.slice(-2).map((s) => s.id);
      list.push({
        id: 'compare-latest-samples',
        prompt:
          level === 'pro'
            ? 'Сравни последние пробы участка по pH(KCl), гумусу и потерям USLE'
            : 'Сравни последние пробы на участке и покажи проблемные зоны',
        autoAttachSampleIds: lastTwoIds,
      });
    }

    list.push(...buildSampleMetricFollowups(latestSample, level, autoIds));
  } else if (attachedPlots.length >= 1 || activePlot) {
    const targetPlot = attachedPlots[0] ?? activePlot!;
    const autoPlot = attachedPlots.length === 0 ? { autoAttachPlotIds: [targetPlot.id] } : {};
    list.push({
      id: 'plot-season-plan',
      prompt: `Составь план полевых работ для участка «${targetPlot.name}» по сезонам`,
      ...autoPlot,
    });
  }

  // Always add level-tailored starter soil/agronomy questions to fill cleanly
  if (level === 'beginner') {
    list.push(
      {
        id: 'beg-beds',
        prompt: 'Как подготовить грядку под рассаду: сколько компоста в вёдрах и удобрений в ложках?',
      },
      {
        id: 'beg-acid-check',
        prompt: 'Как дома без приборов проверить кислотность земли и когда нужна зола?',
      },
      {
        id: 'beg-compost',
        prompt: 'Сколько вёдер перегноя нужно на 1 м² земли и какие сидераты самые простые?',
      },
      {
        id: 'beg-soil-color',
        prompt: 'О чём говорят цвет комка, корка на грядке и влажность земли на ощупь?',
      },
    );
  } else if (level === 'hobbyist') {
    list.push(
      {
        id: 'hob-lime-ash',
        prompt: 'Когда лучше вносить золу и доломитную муку и с чем их не смешивать?',
      },
      {
        id: 'hob-seedlings',
        prompt: 'Сколько перегноя и удобрений в граммах внести под рассаду на м² и на сотку?',
      },
      {
        id: 'hob-green-manure',
        prompt: 'Какие сидераты лучше улучшат структуру почвы до осени?',
      },
    );
  } else {
    list.push(
      {
        id: 'pro-npk',
        prompt: 'Балансовый расчёт доз д.в. NPK под целевую урожайность с учётом ЕКО',
      },
      {
        id: 'pro-hg-lime',
        prompt: 'Определение нормы известкования по гидролитической кислотности Hг и мехсоставу',
      },
      {
        id: 'pro-rotation',
        prompt: 'Сравни эффективность сидеральных паров и пожнивных остатков для минерализации',
      },
    );
  }

  return list;
}

function buildFollowupPrompts(input: BuildQuickPromptsInput): AdaptiveQuickPrompt[] {
  const { level, attachedSamples, availableSamples, activePlot, history } = input;
  const lastTurn = history[history.length - 1];
  const lastText = `${lastTurn.prompt}\n${lastTurn.response}`.toLowerCase();

  const contextInfo = getTargetSampleForContext(
    attachedSamples,
    availableSamples,
    activePlot,
  );
  const sampleRef = contextInfo.samples[0];
  const autoIds = contextInfo.autoAttach && sampleRef ? [sampleRef.id] : undefined;
  const attach = autoIds ? { autoAttachSampleIds: autoIds } : {};

  const followups: AdaptiveQuickPrompt[] = [];

  if (/(кисл|\bph\b|доломит|извест|caco|раскисл|зол|hг)/.test(lastText)) {
    if (level === 'pro') {
      followups.push(
        {
          id: 'fu-pro-hg',
          prompt: 'Уточни поправочный коэффициент дозы CaCO₃ по Hг и гранулометрии',
          ...attach,
        },
        {
          id: 'fu-pro-p-avail',
          prompt: 'Как изменится доступность фосфора и микроэлементов после известкования?',
          ...attach,
        },
        {
          id: 'fu-pro-duration',
          prompt: 'На сколько лет хватит расчётного эффекта мелиорации и когда повторять замеp?',
          ...attach,
        },
      );
    } else if (level === 'beginner') {
      followups.push(
        {
          id: 'fu-beg-mix',
          prompt: 'Можно ли вносить доломитку или золу вместе с навозом и компостом?',
          ...attach,
        },
        {
          id: 'fu-beg-when',
          prompt: 'Когда лучше раскислять грядку — весной под посадку или осенью?',
          ...attach,
        },
        {
          id: 'fu-beg-crops',
          prompt: 'Какие овощи можно сажать сразу после доломитовой муки?',
          ...attach,
        },
      );
    } else {
      followups.push(
        {
          id: 'fu-hob-compat',
          prompt: 'Можно ли совмещать золу и доломитку с органикой или аммиачной селитрой?',
          ...attach,
        },
        {
          id: 'fu-hob-timing',
          prompt: 'В какие сроки вносить раскислитель и как заделать его на глубину грядки?',
          ...attach,
        },
        {
          id: 'fu-hob-crops',
          prompt: 'Какие культуры на этой грядке отзовутся лучшим урожаем после коррекции pH?',
          ...attach,
        },
      );
    }
  } else if (/(удобр|npk|нитроаммоф|подкорм|азот|фосфор|калий|д\.в\.|рассад)/.test(lastText)) {
    if (level === 'pro') {
      followups.push(
        {
          id: 'fu-pro-split',
          prompt: 'Разбей расчётную дозу NPK на основное внесение, припосевное и подкормки',
          ...attach,
        },
        {
          id: 'fu-pro-leach',
          prompt: 'Учти коэффициенты использования из почвы и риск вымывания азота',
          ...attach,
        },
        {
          id: 'fu-pro-mix',
          prompt: 'Проверь химическую совместимость удобрений при тукосмешении',
          ...attach,
        },
      );
    } else {
      followups.push(
        {
          id: 'fu-npk-org',
          prompt:
            level === 'beginner'
              ? 'Чем заменить химию: сколько граммов или лопат компоста и золы на грядку?'
              : 'Как скомбинировать минеральные нормы с перегноем и золой без перекорма?',
          ...attach,
        },
        {
          id: 'fu-npk-split',
          prompt: 'Как разделить дозу на посадку рассады и летние подкормки?',
          ...attach,
        },
        {
          id: 'fu-npk-compat',
          prompt: 'Какие удобрения нельзя смешивать в одном ведре или лунке?',
          ...attach,
        },
      );
    }
  } else if (/(гумус|перегн|компост|сидерат|органик|минерализац)/.test(lastText)) {
    if (level === 'pro') {
      followups.push(
        {
          id: 'fu-pro-humus-bal',
          prompt: 'Посчитай баланс гумуса с учётом минерализации и гумификации сидератов',
          ...attach,
        },
        {
          id: 'fu-pro-n-comp',
          prompt: 'Нужна ли компенсационная доза азота на га при заделке растительной массы?',
          ...attach,
        },
        {
          id: 'fu-pro-struct',
          prompt: 'Какие культуры севооборота ускорят восстановление водопрочной структуры?',
          ...attach,
        },
      );
    } else {
      followups.push(
        {
          id: 'fu-hum-siderat',
          prompt: 'Какие сидераты посеять после сбора урожая и на какой неделе заделать?',
          ...attach,
        },
        {
          id: 'fu-hum-mulch',
          prompt: 'Чем лучше мульчировать землю, чтобы влага держалась дольше?',
          ...attach,
        },
        {
          id: 'fu-hum-next',
          prompt: 'Что лучше посадить на эту грядку в следующем сезоне по севообороту?',
          ...attach,
        },
      );
    }
  } else if (/(смыв|эроз|usle|склон|уклон|уклономер)/.test(lastText)) {
    if (level === 'pro') {
      followups.push(
        {
          id: 'fu-pro-cp',
          prompt: 'Как подбор C- и P-факторов USLE снизит смыв ниже допустимого порога?',
          ...attach,
        },
        {
          id: 'fu-pro-tillage',
          prompt: 'Сравни контурную вспашку, щелевание и буферные полосы для этого склона',
          ...attach,
        },
        {
          id: 'fu-pro-slope-npk',
          prompt: 'Как скорректировать дозы д.в. NPK в верхней и нижней частях склона?',
          ...attach,
        },
      );
    } else {
      followups.push(
        {
          id: 'fu-ero-plants',
          prompt: 'Какие травы или сидераты лучше удержат почву на склоне корнями?',
          ...attach,
        },
        {
          id: 'fu-ero-beds',
          prompt: 'Как правильно нарезать грядки поперёк склона и где положить мульчу?',
          ...attach,
        },
        {
          id: 'fu-ero-check',
          prompt: 'Как в SoilAtlas замерить уклон и пересчитать риск смыва в Приборах?',
        },
      );
    }
  } else if (/(soilatlas|кнопк|вкладк|прикрепить|дневник|паспорт|прибор|карт|настройк)/.test(lastText)) {
    followups.push(
      {
        id: 'fu-ui-compare',
        prompt: 'Как прикрепить к чату сразу 2–3 пробы и сравнить их показатели?',
      },
      {
        id: 'fu-ui-export',
        prompt: 'Как выгрузить Агрохимический паспорт в Excel или PDF?',
      },
      {
        id: 'fu-ui-scan',
        prompt: 'Как перенести результаты ИИ-сканера по фото прямо в новую пробу?',
      },
    );
    if (sampleRef) {
      followups.push({
        id: 'fu-ui-analyze-sample',
        prompt: `Разбери показатели моей пробы №${formatSampleNum(sampleRef)}`,
        ...attach,
      });
    }
  }

  // Add sample metric bridge if not yet covered
  if (sampleRef) {
    followups.push(...buildSampleMetricFollowups(sampleRef, level, autoIds));
  }

  if (contextInfo.samples.length >= 2) {
    followups.push({
      id: 'fu-compare-samples',
      prompt:
        level === 'pro'
          ? 'Сравни различия между пробами по лимитирующим факторам плодородия'
          : 'Сравни эти пробы и скажи, какая грядка требует внимания первой',
      ...(contextInfo.autoAttach
        ? { autoAttachSampleIds: contextInfo.samples.slice(-2).map((s) => s.id) }
        : {}),
    });
  }

  if (followups.length < 4) {
    followups.push({
      id: 'fu-ui-nav',
      prompt: 'Где посмотреть расшифровку терминов или рассчитать дозы в Приборах?',
    });
  }

  return followups;
}

/**
 * Generates 4–6 adaptive quick prompt chips tailored to user experience level,
 * attached or available field context (real pH/humus/USLE), and current dialog stage.
 */
export function buildAdaptiveQuickPrompts(
  input: BuildQuickPromptsInput,
): AdaptiveQuickPrompt[] {
  const isStarterStage = input.history.length === 0;
  const candidates = isStarterStage
    ? buildStarterPrompts(input)
    : buildFollowupPrompts(input);

  const lastPromptNormalized = !isStarterStage
    ? input.history[input.history.length - 1].prompt.trim().toLowerCase()
    : '';

  const uiHelpChip: AdaptiveQuickPrompt = {
    id: 'ui-attach-help',
    prompt: 'Как добавить пробу в журнал и прикрепить её к чату?',
  };

  const maxMainCount = isStarterStage ? 4 : 5;
  const seen = new Set<string>();
  const result: AdaptiveQuickPrompt[] = [];

  for (const item of candidates) {
    const key = item.prompt.trim().toLowerCase();
    if (!key || key === lastPromptNormalized || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= maxMainCount) break;
  }

  if (isStarterStage && !seen.has(uiHelpChip.prompt.toLowerCase())) {
    result.push(uiHelpChip);
  }

  return result;
}
