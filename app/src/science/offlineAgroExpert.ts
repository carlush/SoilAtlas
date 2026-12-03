import { calculateLimingPlan } from './fertilizerCalculator';
import { KACHINSKY_BY_ID } from './kachinskyTable';
import {
  GRANULOMETRY_LABELS,
  MOISTURE_LABELS,
  STRUCTURE_LABELS,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
} from '@/types/soil';
import type { VisionSoilAnalysis } from '@/services/visionAi';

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

export function answerOfflineAgroQuestion(
  question: string,
  sample: SoilSample | null,
  level: ExperienceLevel = 'hobbyist',
  attachedPhotoScan?: VisionSoilAnalysis | null,
): string {
  const q = question.toLowerCase();

  if (attachedPhotoScan) {
    const breakdown = generateScannerBreakdown(attachedPhotoScan, level);
    return `${breakdown.conclusion}\n\nРекомендуемые шаги:\n- ${breakdown.nextSteps.join('\n- ')}`;
  }

  if (!sample) {
    return 'Выберите пробу в журнале или прикрепите фотографию почвы в чат — я сразу разберу её состав и подскажу дальнейшие действия.';
  }

  const report = generateOfflineSampleReport(sample, level);

  if (q.includes('кисл') || q.includes('ph') || q.includes('извест') || q.includes('доломит')) {
    const liming = calculateLimingPlan(sample.ph, sample.granulometry);
    if (!liming.needsLiming) {
      return level === 'pro'
        ? `Проба №${sample.sampleNumber}: pH(KCl)=${sample.ph.toFixed(1)} ≥ 5.6 — известкование не требуется. Избегайте избытка физиологически кислых аммонийных удобрений.`
        : `В пробе №${sample.sampleNumber} кислотность pH ${sample.ph.toFixed(1)} — это норма! Доломитовую муку или известь добавлять не нужно.`;
    }
    return level === 'hobbyist'
      ? `В пробе №${sample.sampleNumber} почва кислая (pH ${sample.ph.toFixed(1)}). Чтобы её раскислить, внесите осенью ${liming.dolomiteKgPerSotka} кг доломитовой муки на сотку (${Math.round(liming.dolomiteKgPerSotka * 10)} г/м²) и заделайте на глубину штыка лопаты.`
      : `Для пробы №${sample.sampleNumber} (pH ${sample.ph.toFixed(1)}, ${GRANULOMETRY_LABELS[sample.granulometry]}) расчётная норма CaCO₃ составляет ${liming.caco3TPerHa} т/га (${liming.dolomiteTPerHa} т/га доломитовой муки или ${liming.dolomiteKgPerSotka} кг/сотку).`;
  }

  if (q.includes('смыв') || q.includes('эроз') || q.includes('склон')) {
    return `По пробе №${sample.sampleNumber} (уклон ${sample.usle.slopeDeg}°) расчётный смыв составляет ${sample.usle.soilLossTPerHaYr.toFixed(2)} т/га·год. ${report.agrotechnicBullets[0]}`;
  }

  if (q.includes('севооборот') || q.includes('культур') || q.includes('посадить') || q.includes('сидерат')) {
    return `${report.rotationSuggestion}`;
  }

  return `${report.headline}.\n\nРиски:\n- ${report.riskBullets.join('\n- ')}\n\nЧто делать:\n- ${report.agrotechnicBullets.join('\n- ')}`;
}
