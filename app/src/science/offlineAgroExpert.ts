import {
  CROP_SPECS,
  calculateFertilizerPlan,
  calculateLimingPlan,
} from './fertilizerCalculator';
import { KACHINSKY_BY_ID } from './kachinskyTable';
import { resolvePlotRFactor } from './usleCalculator';
import {
  GRANULOMETRY_LABELS,
  MOISTURE_LABELS,
  STRUCTURE_LABELS,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
} from '@/types/soil';
import type { VisionSoilAnalysis } from '@/services/visionAi';

export const SOIL_SCIENTIST_SYSTEM_PROMPT = [
  'Ты — «Почвовед», опытный ИИ-агроном и почвовед.',
  'Помогаешь с почвой, плодородием, выбором и севооборотом культур, удобрениями (NPK), кислотностью и известкованием, а также оценкой и защитой от эрозии (USLE), опираясь на прикреплённые участки, почвенные пробы и фото.',
  'Отвечай понятно, практично и структурированно, без эмодзи.',
  'Про интерфейс приложения, кнопки и вкладки отвечай только если пользователь прямо об этом спросил.',
].join('\n');

export interface OfflineAgroReport {
  engineBadge: string;
  headline: string;
  riskBullets: string[];
  agrotechnicBullets: string[];
  rotationSuggestion: string;
}

export interface ScannerLevelBreakdown {
  title: string;
  conclusion: string;
  nextSteps: string[];
  sourceLabel: string;
}

export function generateScannerBreakdown(
  scan: VisionSoilAnalysis,
  level: ExperienceLevel,
): ScannerLevelBreakdown {
  const sourceLabel =
    scan.source === 'vision-ai' ? 'Vision AI' : 'Офлайн-анализ (TF.js)';

  const structLabel = STRUCTURE_LABELS[scan.visibleStructure].toLowerCase();
  const moistLabel = MOISTURE_LABELS[scan.moistureState].toLowerCase();

  if (level === 'beginner') {
    return {
      title: 'Разбор ИИ-почвоведа (режим наставника)',
      conclusion: `На снимке определена почва типа «${scan.suggestedSoilType}». По цвету (код ${scan.munsellCode}) в ней примерно ${scan.estimatedHumusRange} перегноя (гумуса): чем темнее комок, тем выше запас органики. Поверхность сейчас ${moistLabel}, структура — ${structLabel}.`,
      nextSteps: [
        'Возьмите щепотку почвы, капните 9% столовым уксусом: если зашипит, в глубине много извести (карбонатов).',
        'Слегка увлажните комок и попробуйте скатать в тонкий шнур 3 мм — это покажет долю песка или глины по Качинскому.',
        'Нажмите «Подставить в форму пробы», чтобы перенести цвет и гумус в журнал.',
      ],
      sourceLabel,
    };
  }

  if (level === 'hobbyist') {
    const isRich = scan.humusMidpointPct >= 4.5;
    return {
      title: 'Разбор ИИ-почвоведа (для участка и сада)',
      conclusion: `Почва похожа на «${scan.suggestedSoilType}» с гумусом около ${scan.estimatedHumusRange}. ${
        isRich
          ? 'Земля плодородная и тёмная — отлично подойдёт под овощи, картофель, смородину и плодовые деревья.'
          : 'Запас перегноя умеренный — перед посадкой овощей стоит добавить 3–4 кг перепревшего компоста на м².'
      } Состояние комков: ${structLabel}, влажность — ${moistLabel}.`,
      nextSteps: [
        'Замерьте кислотность pH полоской или шкалой ниже — от этого зависит, нужна ли доломитовая мука на сотку.',
        'Если почва образует плотную корку, замульчируйте грядки скошенной травой или соломой.',
        'Подставьте фото в форму пробы, чтобы сразу получить точные граммы удобрений на сотку.',
      ],
      sourceLabel,
    };
  }

  // Pro mode
  return {
    title: 'Разбор ИИ-почвоведа (академический профиль)',
    conclusion: `Диагностирован тип: ${scan.suggestedSoilType}. Цветовая координата Munsell ${scan.munsellCode}, расчётный гумус ${scan.estimatedHumusRange}, структура агрегатов — ${structLabel}, увлажнение — ${moistLabel}. Морфология поверхности: ${scan.surfaceState}.`,
    nextSteps: [
      'Верифицируйте нижние горизонты (A₂ / B / C) в шурфе и проведите пробу 10% HCl на глубину вскипания карбонатов.',
      'Сверьте гранулометрию методом раскатывания шнура Н. А. Качинского для уточнения фактора податливости K (USLE).',
      'Экспортируйте данные в 4-листовой агрохимический паспорт после фиксации GPS и замера уклона.',
    ],
    sourceLabel,
  };
}

/**
 * Deterministic rule-based agrochemical expert engine tailored to user experience level.
 */
export function generateOfflineSampleReport(
  sample: SoilSample,
  level: ExperienceLevel = 'hobbyist',
): OfflineAgroReport {
  const liming = calculateLimingPlan(sample.ph, sample.granulometry);
  const kachinsky = KACHINSKY_BY_ID[sample.granulometry];

  const riskBullets: string[] = [];
  const agrotechnicBullets: string[] = [];

  if (level === 'beginner') {
    if (sample.usle.soilLossTPerHaYr >= 12) {
      riskBullets.push(
        `Сильный смыв почвы водой (${sample.usle.soilLossTPerHaYr.toFixed(1)} т/га в год) из-за крутого склона ${sample.usle.slopeDeg}°: дождь уносит плодородный верхний слой.`,
      );
      agrotechnicBullets.push(
        'Шаг 1: не пашите вдоль склона — делайте борозды поперёк и высевайте многолетние травы, чтобы корни держали землю.',
      );
    } else if (sample.usle.soilLossTPerHaYr >= 5) {
      riskBullets.push(
        `Умеренный смыв почвы (${sample.usle.soilLossTPerHaYr.toFixed(1)} т/га в год): верхний тёмный слой постепенно смывается.`,
      );
      agrotechnicBullets.push(
        'Шаг 1: оставляйте солому и стебли на поверхности (мульча) — они гасят удары дождевых капель.',
      );
    } else {
      riskBullets.push(
        `Смыв почвы минимальный (${sample.usle.soilLossTPerHaYr.toFixed(2)} т/га в год) — земля держится прочно.`,
      );
    }

    if (liming.needsLiming) {
      riskBullets.push(
        `Почва закислена (pH ${sample.ph.toFixed(1)}, норма около 6.5): корням трудно впитывать фосфор и другие элементы питания.`,
      );
      agrotechnicBullets.push(
        `Шаг 2: для раскисления внесите доломитовую муку — примерно ${(liming.dolomiteKgPerSotka / 100).toFixed(2)} кг на 1 м² (${liming.dolomiteKgPerSotka} кг на сотку).`,
      );
    } else {
      agrotechnicBullets.push(
        `Шаг 2: кислотность pH ${sample.ph.toFixed(1)} в норме — известкование сейчас не нужно.`,
      );
    }

    agrotechnicBullets.push(
      `Шаг 3: по составу это «${kachinsky.label}». ${kachinsky.agronomyNote}`,
    );

    return {
      engineBadge: 'Автономный наставник (офлайн)',
      headline: `${sample.diagnosis.soilType} · Оценка плодородия ${sample.diagnosis.bonitetScore} из 100`,
      riskBullets,
      agrotechnicBullets,
      rotationSuggestion:
        'Совет по чередованию: после зерновых или овощей посейте горчицу или люпин и заделайте зелёную массу в верхний слой — это быстро поднимет гумус.',
    };
  }

  if (level === 'hobbyist') {
    if (sample.usle.soilLossTPerHaYr >= 5) {
      riskBullets.push(
        `На участке есть склон ${sample.usle.slopeDeg}°: дождь и талая вода вымывают верхний слой (${sample.usle.soilLossTPerHaYr.toFixed(1)} т/га).`,
      );
      agrotechnicBullets.push(
        'Располагайте грядки поперёк склона и закрывайте междурядья мульчой или газонной травой.',
      );
    } else {
      riskBullets.push('Участок ровный, смыва плодородного слоя нет.');
    }

    if (liming.needsLiming) {
      riskBullets.push(
        `Почва кислая (pH ${sample.ph.toFixed(1)}): томаты, капуста, свёкла и яблони будут хуже завязывать урожай.`,
      );
      agrotechnicBullets.push(
        `Осенью рассыпьте под перекопку ${liming.dolomiteKgPerSotka} кг доломитовой муки на каждую сотку (примерно ${Math.round(liming.dolomiteKgPerSotka * 10)} г на м²).`,
      );
    } else {
      agrotechnicBullets.push(
        `Кислотность pH ${sample.ph.toFixed(1)} отличная — подойдёт большинство овощей, ягодников и плодовых деревьев.`,
      );
    }

    agrotechnicBullets.push(
      sample.humusPct >= 4.5
        ? `Перегноя достаточно (${sample.humusPct.toFixed(1)}%): для поддержания хватит компоста раз в 2–3 года и сидератов осенью.`
        : `Перегноя маловато (${sample.humusPct.toFixed(1)}%): добавьте 3–4 кг перепревшего перегноя или компоста на 1 м² под перекопку.`,
    );

    return {
      engineBadge: 'Советы садоводу (офлайн)',
      headline: `${sample.diagnosis.soilType} · Плодородие ${sample.diagnosis.bonitetScore}/100`,
      riskBullets,
      agrotechnicBullets,
      rotationSuggestion:
        sample.ph < 5.6
          ? 'До известкования лучше растут картофель, рожь и щавель; после внесения доломитки отлично пойдут капуста, лук, клубника и плодовый сад.'
          : 'Хорошо приживутся томаты, огурцы, морковь, чеснок, малина и яблони. После уборки урожая посейте белую горчицу до заморозков.',
    };
  }

  // Pro academic output
  if (sample.usle.soilLossTPerHaYr >= 12) {
    riskBullets.push(
      `Критическая водная эрозия (${sample.usle.soilLossTPerHaYr.toFixed(1)} т/га·год при уклоне ${sample.usle.slopeDeg}°): интенсивный снос горизонта A₁.`,
    );
    agrotechnicBullets.push(
      'Исключить продольную вспашку; перевести участок на контурно-полосную обработку или постоянное залужение.',
    );
  } else if (sample.usle.soilLossTPerHaYr >= 5) {
    riskBullets.push(
      `Умеренный плоскостной смыв (${sample.usle.soilLossTPerHaYr.toFixed(1)} т/га·год): риск деградации гумуса.`,
    );
    agrotechnicBullets.push(
      'Сохранять пожнивную мульчу и внедрить полосное размещение культур по горизонталям рельефа.',
    );
  } else {
    riskBullets.push(
      `Эрозионные потери допустимы (${sample.usle.soilLossTPerHaYr.toFixed(2)} т/га·год < порога 2 т/га).`,
    );
  }

  if (liming.needsLiming) {
    riskBullets.push(
      `Обменная кислотность pH ${sample.ph.toFixed(1)}: иммобилизация фосфатов (Fe/Al) и угнетение азотфиксации.`,
    );
    agrotechnicBullets.push(
      `Мелиорация: ${liming.caco3TPerHa} т/га CaCO₃ (${liming.dolomiteTPerHa} т/га доломитовой муки) под осеннее рыхление.`,
    );
  } else {
    agrotechnicBullets.push(
      `Реакция среды pH ${sample.ph.toFixed(1)} не требует химической мелиорации.`,
    );
  }

  agrotechnicBullets.push(
    `Гранулометрия по Н. А. Качинскому («${kachinsky.label}», K=${sample.usle.kFactor}): ${kachinsky.agronomyNote}`,
  );

  let rotationSuggestion =
    'Севооборот: сидеральный пар → озимая пшеница → зернобобовые (горох/соя) → ячмень с подсевом клевера.';
  if (sample.usle.slopeDeg >= 5) {
    rotationSuggestion =
      'Почвозащитный севооборот (без пропашных): многолетние бобово-злаковые травы 3 года → озимая пшеница → овёс.';
  } else if (sample.hasGleying || sample.isFloodplain) {
    rotationSuggestion =
      'Пойменно-луговой режим: кострецово-клеверные травосмеси; ограничить проход техники при переувлажнении.';
  }

  return {
    engineBadge: 'Автономный экспертный алгоритм',
    headline: `${sample.diagnosis.soilType} · Бонитет ${sample.diagnosis.bonitetScore}/100`,
    riskBullets,
    agrotechnicBullets,
    rotationSuggestion,
  };
}

export function generateOfflinePlotSummary(
  plot: Plot | null,
  samples: SoilSample[],
  level: ExperienceLevel = 'hobbyist',
): OfflineAgroReport {
  if (samples.length === 0) {
    return {
      engineBadge: 'Автономный алгоритм',
      headline: plot?.name ?? 'Участок без проб',
      riskBullets: ['В базе участка пока нет сохранённых точек.'],
      agrotechnicBullets: ['Добавьте 3–5 точек в разных местах участка для точной картины.'],
      rotationSuggestion: 'После добавления проб появятся рекомендации.',
    };
  }

  const acidSamples = samples.filter((s) => s.ph < 5.6);
  const erosionSamples = samples.filter((s) => s.usle.soilLossTPerHaYr >= 5);
  const avgBonitet = Math.round(
    samples.reduce((sum, s) => sum + s.diagnosis.bonitetScore, 0) / samples.length,
  );

  if (level === 'beginner' || level === 'hobbyist') {
    const riskBullets: string[] = [];
    if (erosionSamples.length > 0) {
      riskBullets.push(
        `В ${erosionSamples.length} точк(ах) вода смывает землю на склоне — там лучше сажать многолетние травы или делать грядки поперёк уклона.`,
      );
    } else {
      riskBullets.push('Опасного смыва земли дождями на участке не выявлено.');
    }

    if (acidSamples.length > 0) {
      riskBullets.push(
        `Закисленные зоны (pH ниже 5.6): точки ${acidSamples
          .map((s) => `№${String(s.sampleNumber).padStart(2, '0')}`)
          .join(', ')} — здесь нужна доломитовая мука.`,
      );
    } else {
      riskBullets.push('Кислотность на всём участке комфортная для большинства культур.');
    }

    return {
      engineBadge: level === 'beginner' ? 'Помощник новичка' : 'Сводка для участка',
      headline: `${plot?.name ?? 'Участок'} · Оценка ${avgBonitet}/100`,
      riskBullets,
      agrotechnicBullets: [
        'Разделяйте уход по зонам: кислые места раскислите доломитовой мукой, а бедные гумусом подкормите компостом.',
        'На склонах не оставляйте голую вскопанную землю под зиму — засевайте озимой рожью или горчицей.',
      ],
      rotationSuggestion:
        'Лучшие урожаи овощей и зерновых будут на выровненной части участка; для склона подойдут травы и сидераты.',
    };
  }

  const riskBullets: string[] = [];
  if (erosionSamples.length > 0) {
    riskBullets.push(
      `Точек с эрозионным смывом ≥ 5 т/га·год: ${erosionSamples.length} (макс. ${Math.max(
        ...samples.map((s) => s.usle.soilLossTPerHaYr),
      ).toFixed(1)} т/га·год).`,
    );
  } else {
    riskBullets.push('По всем точкам полигона смыв USLE в пределах допустимого (< 5 т/га·год).');
  }

  if (acidSamples.length > 0) {
    riskBullets.push(
      `Кислые точки (pH < 5.6): ${acidSamples
        .map((s) => `№${String(s.sampleNumber).padStart(2, '0')} (${s.ph.toFixed(1)})`)
        .join(', ')}.`,
    );
  } else {
    riskBullets.push('Кислотность во всех точках близка к оптимуму.');
  }

  return {
    engineBadge: 'Автономный экспертный алгоритм',
    headline: `${plot?.name ?? 'Полигон'} · Средний бонитет ${avgBonitet}/100`,
    riskBullets,
    agrotechnicBullets: [
      'Дифференцируйте внесение туков и CaCO₃ по контурам рельефа.',
      'Внедрите контурную обработку на склонах крутизной выше 4°.',
      'Поддерживайте гумусовый баланс за счёт возврата пожнивных остатков и сидерации.',
    ],
    rotationSuggestion:
      'Дифференцированный севооборот: интенсивные культуры — на плакоре; склон — под почвозащитные озимые и травы.',
  };
}

export interface OfflineAgroContext {
  plots?: Plot[];
  samples?: SoilSample[];
  attachedPhotoScan?: VisionSoilAnalysis | null;
}

function isOfflineAgroContext(
  value: VisionSoilAnalysis | OfflineAgroContext | null | undefined,
): value is OfflineAgroContext {
  if (!value) return false;
  return 'plots' in value || 'samples' in value || 'attachedPhotoScan' in value;
}

function compareSamplesOffline(
  samples: SoilSample[],
  plots: Plot[],
  level: ExperienceLevel,
): string {
  const plotMap = new Map(plots.map((p) => [p.id, p]));
  const sortedByBonitet = [...samples].sort(
    (a, b) => b.diagnosis.bonitetScore - a.diagnosis.bonitetScore,
  );
  const best = sortedByBonitet[0];
  const worst = sortedByBonitet[sortedByBonitet.length - 1];
  const mostAcid = [...samples].sort((a, b) => a.ph - b.ph)[0];
  const maxErosion = [...samples].sort(
    (a, b) => b.usle.soilLossTPerHaYr - a.usle.soilLossTPerHaYr,
  )[0];

  const rows = samples.map((s) => {
    const pName = plotMap.get(s.plotId)?.name;
    const prefix = pName ? `${pName} · ` : '';
    const num = String(s.sampleNumber).padStart(2, '0');
    if (level === 'pro') {
      return `- ${prefix}Проба №${num}: ${s.diagnosis.soilType}, pH(KCl)=${s.ph.toFixed(1)}, гумус=${s.humusPct.toFixed(1)}%, A₁=${s.a1ThicknessCm} см, бонитет ${s.diagnosis.bonitetScore}/100, смыв ${s.usle.soilLossTPerHaYr.toFixed(2)} т/га·год.`;
    }
    return `- ${prefix}Проба №${num} (${s.title}): pH ${s.ph.toFixed(1)}, перегной ${s.humusPct.toFixed(1)}%, плодородие ${s.diagnosis.bonitetScore}/100, риск смыва ${s.usle.soilLossTPerHaYr.toFixed(1)} т/га.`;
  });

  const actions: string[] = [];
  if (mostAcid.ph < 5.6) {
    const liming = calculateLimingPlan(mostAcid.ph, mostAcid.granulometry);
    const bedGrams = Math.round(liming.dolomiteKgPerSotka * 10 * 3);
    actions.push(
      level === 'pro'
        ? `Точка №${String(mostAcid.sampleNumber).padStart(2, '0')} имеет наименьший pH (${mostAcid.ph.toFixed(1)}): показана мелиорация CaCO₃ (${liming.dolomiteTPerHa} т/га доломитовой муки / ${liming.dolomiteKgPerSotka} кг/сотку).`
        : `Самая кислая точка — №${String(mostAcid.sampleNumber).padStart(2, '0')} (pH ${mostAcid.ph.toFixed(1)}): осенью внесите ${liming.dolomiteKgPerSotka} кг доломитовой муки на сотку (примерно ${bedGrams} г на грядку 3×1 м).`,
    );
  } else {
    actions.push('Кислотность во всех сравниваемых пробах в норме (pH ≥ 5.6) — раскисление не нужно.');
  }

  if (maxErosion.usle.soilLossTPerHaYr >= 5) {
    actions.push(
      `Наибольший смыв в пробе №${String(maxErosion.sampleNumber).padStart(2, '0')} (${maxErosion.usle.soilLossTPerHaYr.toFixed(1)} т/га·год при уклоне ${maxErosion.usle.slopeDeg}°): обязательны залужение, мульча или контурные борозды.`,
    );
  }

  actions.push(
    `Лидер по плодородию — проба №${String(best.sampleNumber).padStart(2, '0')} (бонитет ${best.diagnosis.bonitetScore}/100); больше внимания требует точка №${String(worst.sampleNumber).padStart(2, '0')} (${worst.diagnosis.bonitetScore}/100).`,
  );

  return [
    `Сравнительный разбор ${samples.length} проб:`,
    rows.join('\n'),
    '',
    'Выводы и приоритеты:',
    `- ${actions.join('\n- ')}`,
  ].join('\n');
}

function buildSingleSampleAdvice(
  sample: SoilSample,
  level: ExperienceLevel,
  q: string,
): string {
  const report = generateOfflineSampleReport(sample, level);
  const liming = calculateLimingPlan(sample.ph, sample.granulometry);
  const vegPlan = calculateFertilizerPlan({
    cropKey: 'vegetables',
    targetYieldTPerHa: 32,
    areaHa: 0.01,
    humusPct: sample.humusPct,
    ph: sample.ph,
    granulometry: sample.granulometry,
  });

  const dolomiteBedGrams = Math.round(liming.dolomiteKgPerSotka * 10 * 3);
  const nitroPerSotkaKg = vegPlan.perSotkaKg.nitroammophoskaKgPerHa;
  const nitroBedGrams = Math.round(nitroPerSotkaKg * 10 * 3);

  const suitedCrops = CROP_SPECS.filter(
    (c) => sample.ph >= c.optimalPh[0] - 0.1 && sample.ph <= c.optimalPh[1] + 0.25,
  ).map((c) => c.label);

  if (q.includes('кисл') || q.includes('ph') || q.includes('извест') || q.includes('доломит')) {
    if (!liming.needsLiming) {
      return level === 'pro'
        ? `Проба №${sample.sampleNumber}: pH(KCl)=${sample.ph.toFixed(1)} ≥ 5.6 — известкование не требуется. Избегайте избытка физиологически кислых аммонийных удобрений.`
        : `В пробе №${sample.sampleNumber} кислотность pH ${sample.ph.toFixed(1)} — это норма! Доломитовую муку или известь добавлять не нужно.`;
    }
    return level === 'hobbyist' || level === 'beginner'
      ? `В пробе №${sample.sampleNumber} почва кислая (pH ${sample.ph.toFixed(1)}). Чтобы её раскислить, внесите осенью ${liming.dolomiteKgPerSotka} кг доломитовой муки на сотку (~${Math.round(liming.dolomiteKgPerSotka * 10)} г/м² или ~${dolomiteBedGrams} г на грядку 3×1 м) и заделайте на глубину штыка лопаты.`
      : `Для пробы №${sample.sampleNumber} (pH ${sample.ph.toFixed(1)}, ${GRANULOMETRY_LABELS[sample.granulometry]}) расчётная норма CaCO₃ составляет ${liming.caco3TPerHa} т/га (${liming.dolomiteTPerHa} т/га доломитовой муки или ${liming.dolomiteKgPerSotka} кг/сотку).`;
  }

  if (q.includes('удобр') || q.includes('npk') || q.includes('норм') || q.includes('гряд') || q.includes('сколько')) {
    const lines = [
      `Расчёт питания по пробе №${String(sample.sampleNumber).padStart(2, '0')} (гумус ${sample.humusPct.toFixed(1)}%, pH ${sample.ph.toFixed(1)}):`,
      liming.needsLiming
        ? `- Раскисление: ${liming.dolomiteKgPerSotka} кг доломитовой муки на сотку (~${dolomiteBedGrams} г на грядку 3×1 м).`
        : '- Известкование: не требуется (кислотность в норме).',
      `- Базовое весеннее удобрение (нитроаммофоска 16-16-16 под овощи): ${nitroPerSotkaKg} кг на сотку (~${nitroBedGrams} г на грядку 3×1 м).`,
      level === 'pro'
        ? `- В действующем веществе на гектар: N=${vegPlan.activeIngredientKgPerHa.n} кг, P₂O₅=${vegPlan.activeIngredientKgPerHa.p2o5} кг, K₂O=${vegPlan.activeIngredientKgPerHa.k2o} кг.`
        : `- Органика: добавьте ${sample.humusPct < 4 ? '4–5 кг' : '2–3 кг'} перепревшего компоста на 1 м² перед перекопкой.`,
    ];
    return lines.join('\n');
  }

  if (q.includes('смыв') || q.includes('эроз') || q.includes('склон')) {
    return `По пробе №${sample.sampleNumber} (уклон ${sample.usle.slopeDeg}°) расчётный смыв составляет ${sample.usle.soilLossTPerHaYr.toFixed(2)} т/га·год. ${report.agrotechnicBullets[0]}`;
  }

  if (q.includes('севооборот') || q.includes('культур') || q.includes('посад') || q.includes('сидерат')) {
    const cropsLine =
      suitedCrops.length > 0
        ? `Без коррекции pH сейчас лучше всего подойдут: ${suitedCrops.join(', ')}.`
        : 'Для требовательных овощей (капуста, свёкла, томат) сначала проведите осеннее известкование.';
    return `${cropsLine}\n\n${report.rotationSuggestion}`;
  }

  return [
    report.headline,
    '',
    'Риски:',
    `- ${report.riskBullets.join('\n- ')}`,
    '',
    suitedCrops.length > 0
      ? `Подходящие культуры по текущему pH (${sample.ph.toFixed(1)}): ${suitedCrops.join(', ')}.`
      : 'Для большинства овощей рекомендуется предварительное известкование.',
    '',
    `Ориентир по дозам: нитроаммофоска ~${nitroPerSotkaKg} кг/сотку (~${nitroBedGrams} г на грядку 3×1 м)${
      liming.needsLiming ? `; доломитовая мука ${liming.dolomiteKgPerSotka} кг/сотку (~${dolomiteBedGrams} г на грядку 3×1 м)` : ''
    }.`,
    '',
    'Рекомендации:',
    `- ${report.agrotechnicBullets.join('\n- ')}`,
  ].join('\n');
}

export function answerOfflineAgroQuestion(
  question: string,
  sample: SoilSample | null,
  level: ExperienceLevel = 'hobbyist',
  attachedPhotoScanOrContext?: VisionSoilAnalysis | OfflineAgroContext | null,
): string {
  const q = question.toLowerCase();
  const ctx = isOfflineAgroContext(attachedPhotoScanOrContext)
    ? attachedPhotoScanOrContext
    : { attachedPhotoScan: attachedPhotoScanOrContext ?? null };

  const plots = ctx.plots ?? [];
  const contextSamples =
    ctx.samples && ctx.samples.length > 0
      ? ctx.samples
      : sample
        ? [sample]
        : [];
  const attachedPhotoScan = ctx.attachedPhotoScan ?? null;

  const sections: string[] = [];

  if (attachedPhotoScan) {
    const breakdown = generateScannerBreakdown(attachedPhotoScan, level);
    sections.push(
      `${breakdown.conclusion}\n\nРекомендуемые шаги по фото:\n- ${breakdown.nextSteps.join('\n- ')}`,
    );
  }

  if (contextSamples.length >= 2) {
    sections.push(compareSamplesOffline(contextSamples, plots, level));
  } else if (contextSamples.length === 1) {
    sections.push(buildSingleSampleAdvice(contextSamples[0], level, q));
  } else if (plots.length > 0) {
    const primaryPlot = plots[0];
    const rFactor = resolvePlotRFactor(primaryPlot.regionKey);
    sections.push(
      [
        `План работ по участку «${primaryPlot.name}» (${primaryPlot.areaHa.toFixed(1)} га, индекс ливней R=${rFactor}):`,
        '- Весна: замерьте кислотность в 2–3 точках, при уплотнении прорыхлите почву, внесите компост под перекопку.',
        '- Лето: мульчируйте междурядья на участках с уклоном, при необходимости заложите пробу для контроля гумуса и влажности.',
        '- Осень: посейте сидераты (горчица, озимая рожь) вместо голой земли на зиму; при низком pH внесите доломитовую муку.',
        '',
        'Совет: прикрепите хотя бы 1 пробу кнопкой «+ Прикрепить», чтобы получить точные граммы удобрений на сотку и грядку.',
      ].join('\n'),
    );
  } else if (!attachedPhotoScan) {
    const isExplicitUiQuestion =
      /\b(кнопк|интерфейс|приложени|вкладк|экран|меню|как добавить|где найти|настройк)\b/i.test(
        q,
      );
    if (isExplicitUiQuestion) {
      return 'Я «Почвовед». Чтобы прикрепить данные к вопросу, нажмите «+ Прикрепить» (там доступны участки, пробы и фото почвы). Добавить новую пробу в поле можно через кнопку «+» снизу, открыть приборы — в разделе «Приборы», а настройки — по кнопке меню (≡) слева сверху.';
    }
    if (q.includes('кисл') || q.includes('ph') || q.includes('доломит') || q.includes('извест')) {
      return 'Я Почвовед. Без лаборатории оценить кислотность помогают 9% уксус (вскипание = щелочная/карбонатная почва), лакмусовая полоска и растения-индикаторы (хвощ и щавель любят кислую среду, крапива и клевер — плодородную нейтральную). Для точного расчёта доломитовой муки на сотку прикрепите свою пробу к вопросу.';
    }
    if (q.includes('смыв') || q.includes('эроз') || q.includes('склон') || q.includes('уклон')) {
      return 'На склонах круче 4° верхний гумусовый горизонт быстро смывается талыми и ливневыми водами. Поперечная обработка и грядки поперёк склона, полосы многолетних трав, мульчирование и осенние сидераты резко снижают потери почвы по USLE.';
    }
    if (q.includes('гумус') || q.includes('перегн') || q.includes('плодород') || q.includes('сидерат')) {
      return 'Для повышения гумуса и плодородия заделывайте осенью сидераты (горчица белая, вика с овсом, фацелия), вносите 3–5 кг перепревшего компоста на м² и укрывайте поверхность грядок органической мульчой — так сохраняются влага и структура почвы.';
    }
    if (q.includes('удобр') || q.includes('npk') || q.includes('культур') || q.includes('посад')) {
      return 'Я помогу подобрать культуры и рассчитать дозы NPK и известкования под ваш урожай и площадь в сотках или гектарах. Прикрепите пробу или участок, либо укажите pH, уровень гумуса (%) и культуру — сделаю точный расчёт.';
    }
    return 'Я — Почвовед, помогу разобраться с кислотностью (pH), гумусом, выбором культур, нормами удобрений NPK и доломитовой муки, а также защитой от смыва и эрозии. Задайте вопрос по вашей земле или прикрепите к диалогу участок, пробы и фото для предметного разбора.';
  }

  return sections.join('\n\n---\n\n');
}
