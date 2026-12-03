import { calculateLimingPlan } from './fertilizerCalculator';
import { KACHINSKY_BY_ID } from './kachinskyTable';
import type { Plot, SoilSample } from '@/types/soil';

export interface OfflineAgroReport {
  engineBadge: string;
  headline: string;
  riskBullets: string[];
  agrotechnicBullets: string[];
  rotationSuggestion: string;
}

/**
 * Deterministic rule-based agrochemical expert engine.
 * Generates detailed professional conclusions when offline or without an API key.
 */
export function generateOfflineSampleReport(sample: SoilSample): OfflineAgroReport {
  const liming = calculateLimingPlan(sample.ph, sample.granulometry);
  const kachinsky = KACHINSKY_BY_ID[sample.granulometry];

  const riskBullets: string[] = [];
  const agrotechnicBullets: string[] = [];

  if (sample.usle.soilLossTPerHaYr >= 12) {
    riskBullets.push(
      `Критическая водная эрозия (${sample.usle.soilLossTPerHaYr.toFixed(1)} т/га·год при уклоне ${sample.usle.slopeDeg}°): интенсивный снос плодородного слоя A₁.`,
    );
    agrotechnicBullets.push(
      'Немедленно прекратить продольную вспашку; перевести участок на контурную обработку или буферное залужение.',
    );
  } else if (sample.usle.soilLossTPerHaYr >= 5) {
    riskBullets.push(
      `Умеренный плоскостной смыв (${sample.usle.soilLossTPerHaYr.toFixed(1)} т/га·год): риск постепенной деградации гумуса.`,
    );
    agrotechnicBullets.push(
      'Сохранять пожнивные остатки (мульча) и практиковать полосное размещение культур поперёк склона.',
    );
  } else {
    riskBullets.push(
      `Эрозионные потери в допустимых пределах (${sample.usle.soilLossTPerHaYr.toFixed(2)} т/га·год).`,
    );
  }

  if (liming.needsLiming) {
    riskBullets.push(
      `Повышенная кислотность (pH ${sample.ph.toFixed(1)}): блокируется доступность фосфора и молибдена, угнетаются клубеньковые бактерии.`,
    );
    agrotechnicBullets.push(
      `Внести ${liming.dolomiteTPerHa} т/га доломитовой муки (${liming.dolomiteKgPerSotka} кг/сотку) под осеннее рыхление.`,
    );
  } else {
    agrotechnicBullets.push(
      `Кислотность pH ${sample.ph.toFixed(1)} благоприятна; известкование не требуется.`,
    );
  }

  if (sample.humusPct < 3.5) {
    riskBullets.push(
      `Пониженное содержание гумуса (${sample.humusPct.toFixed(1)}%): сниженная водоудерживающая буферность.`,
    );
    agrotechnicBullets.push(
      'Заделывать сидераты (горчица белая, фацелия, люпин) и вносить полуперепревший компост 3–4 кг/м².',
    );
  } else {
    agrotechnicBullets.push(
      `Гумусовый фонд (${sample.humusPct.toFixed(1)}%, мощность A₁ ${sample.a1ThicknessCm} см) поддерживается сбалансированным выносом.`,
    );
  }

  agrotechnicBullets.push(
    `Учёт гранулометрии («${kachinsky.label}»): ${kachinsky.agronomyNote}`,
  );

  let rotationSuggestion =
    'Рекомендуемый севооборот: чистый или сидеральный пар → озимая пшеница → зернобобовые (горох/соя) → ячмень с подсевом клевера.';
  if (sample.usle.slopeDeg >= 5) {
    rotationSuggestion =
      'Почвозащитный склон-севооборот (без пропашных): многолетние бобово-злаковые травы 3 года → озимая рожь/пшеница → овёс с подсевом трав.';
  } else if (sample.hasGleying || sample.isFloodplain) {
    rotationSuggestion =
      'Пойменно-луговой режим: кормовые кострецово-клеверные смеси, овсяница луговая; избегать заезда тяжёлой техники в сырые окна.';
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
): OfflineAgroReport {
  if (samples.length === 0) {
    return {
      engineBadge: 'Автономный экспертный алгоритм',
      headline: plot?.name ?? 'Участок без проб',
      riskBullets: ['В базе участка пока нет зафиксированных точек разрезов.'],
      agrotechnicBullets: ['Заложите минимум 3–5 точек отбора по элементам рельефа.'],
      rotationSuggestion: 'После сбора проб система построит карту рисков и севооборот.',
    };
  }

  const acidSamples = samples.filter((s) => s.ph < 5.6);
  const erosionSamples = samples.filter((s) => s.usle.soilLossTPerHaYr >= 5);
  const avgBonitet = Math.round(
    samples.reduce((sum, s) => sum + s.diagnosis.bonitetScore, 0) / samples.length,
  );

  const riskBullets: string[] = [];
  if (erosionSamples.length > 0) {
    riskBullets.push(
      `Выявлено точек с повышенным смывом USLE: ${erosionSamples.length} (максимум ${Math.max(...samples.map((s) => s.usle.soilLossTPerHaYr)).toFixed(1)} т/га·год).`,
    );
  } else {
    riskBullets.push('По всему полигону эрозионный смыв остаётся в допустимых пределах (< 5 т/га).');
  }

  if (acidSamples.length > 0) {
    riskBullets.push(
      `Кислые точки (pH < 5.6): ${acidSamples.map((s) => `№${String(s.sampleNumber).padStart(2, '0')} (${s.ph.toFixed(1)})`).join(', ')}.`,
    );
  } else {
    riskBullets.push('Почвенный раствор во всех пробах близок к оптимальному диапазону pH.');
  }

  return {
    engineBadge: 'Автономный экспертный алгоритм',
    headline: `${plot?.name ?? 'Полигон'} · Средний бонитет ${avgBonitet}/100`,
    riskBullets,
    agrotechnicBullets: [
      'Дифференцируйте дозы удобрений и мелиорантов между плакорной частью, склоном и поймой.',
      'Используйте контурную обработку и залужение на участках с уклоном свыше 4°.',
      'Контролируйте баланс гумуса за счёт возврата пожнивных остатков и сидерации.',
    ],
    rotationSuggestion:
      'Дифференцированное использование: интенсивные зерновые и пропашные — строго на выровненном плато; склон — под озимые и многолетние травы.',
  };
}

export function answerOfflineAgroQuestion(
  question: string,
  sample: SoilSample | null,
): string {
  const q = question.toLowerCase();
  if (!sample) {
    return 'Выберите активную пробу в журнале, чтобы сформировать точные рекомендации (Автономный экспертный алгоритм).';
  }

  const report = generateOfflineSampleReport(sample);

  if (q.includes('кисл') || q.includes('ph') || q.includes('извест')) {
    const liming = calculateLimingPlan(sample.ph, sample.granulometry);
    return liming.needsLiming
      ? `Для пробы №${sample.sampleNumber} (pH ${sample.ph.toFixed(1)}, ${KACHINSKY_BY_ID[sample.granulometry].label}) требуется внесение ${liming.dolomiteTPerHa} т/га доломитовой муки (${liming.dolomiteKgPerSotka} кг на сотку) за 2–3 недели до внесения фосфорных удобрений.`
      : `Для пробы №${sample.sampleNumber} реакция среды pH ${sample.ph.toFixed(1)} не требует известкования. Для поддержания баланса избегайте избытка физиологически кислых аммонийных удобрений.`;
  }

  if (q.includes('смыв') || q.includes('эроз') || q.includes('склон')) {
    return `По расчёту USLE для пробы №${sample.sampleNumber} (уклон ${sample.usle.slopeDeg}°) прогнозируемый смыв составляет ${sample.usle.soilLossTPerHaYr.toFixed(2)} т/га·год. ${report.agrotechnicBullets[0]}`;
  }

  if (q.includes('севооборот') || q.includes('культур') || q.includes('сидерат')) {
    return `${report.rotationSuggestion} Для восстановления структуры почвы после уборки основной культуры посейте горчицу белую или смесь вики с овсом.`;
  }

  return `${report.headline}.\n\nРиски:\n- ${report.riskBullets.join('\n- ')}\n\nРекомендации:\n- ${report.agrotechnicBullets.join('\n- ')}`;
}
