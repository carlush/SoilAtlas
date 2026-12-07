import { SoilCalculationError } from '@/utils/numericInput';
import type {
  EffervescenceLevel,
  GranulometryType,
  MoistureState,
  SoilDiagnosis,
  SoilStructure,
} from '@/types/soil';

export interface DokuchaevInput {
  humusPct: number;
  a1ThicknessCm: number;
  ph: number;
  granulometry: GranulometryType;
  structure: SoilStructure;
  effervescence: EffervescenceLevel;
  carbonatesDepthCm: number | null;
  hasPodzolDusting: boolean;
  isFloodplain: boolean;
  hasGleying: boolean;
  moistureState: MoistureState;
  usleLossTPerHaYr?: number;
}

export interface DokuchaevResult extends SoilDiagnosis {
  matchedCriteria: string[];
  bonitetBreakdown: {
    humusScore: number;
    thicknessScore: number;
    phScore: number;
    structureScore: number;
  };
}

const STRUCTURE_POINTS: Record<SoilStructure, number> = {
  granular: 100,
  crumb: 88,
  nutty: 76,
  silty: 55,
  cloddy: 46,
  platy: 38,
};

const GRANULOMETRY_POINTS: Record<GranulometryType, number> = {
  medium_loam: 100,
  light_loam: 86,
  heavy_loam: 84,
  sandy_loam: 68,
  clay: 62,
  sand: 42,
};

/**
 * Deterministic soil classifier grounded in V. V. Dokuchaev genetic soil science.
 */
export function classifySoilDokuchaev(input: DokuchaevInput): DokuchaevResult {
  if (!Number.isFinite(input.humusPct) || input.humusPct < 0 || input.humusPct > 100) {
    throw new SoilCalculationError(
      'humusPct',
      'Оценка бонитета / классификация Докучаева',
      `Ошибка расчёта бонитета: некорректное значение гумуса (${input.humusPct}%). Укажите от 0 до 100%.`,
    );
  }
  if (!Number.isFinite(input.a1ThicknessCm) || input.a1ThicknessCm <= 0) {
    throw new SoilCalculationError(
      'a1ThicknessCm',
      'Оценка мощности гумусового горизонта',
      `Ошибка расчёта бонитета: мощность горизонта A₁ (${input.a1ThicknessCm} см) должна быть больше 0.`,
    );
  }
  if (!Number.isFinite(input.ph) || input.ph <= 0 || input.ph > 14) {
    throw new SoilCalculationError(
      'ph',
      'Оценка кислотности (бонитет)',
      `Ошибка расчёта бонитета: некорректный pH (${input.ph}).`,
    );
  }

  const humusScore = Math.round(Math.min(100, Math.max(0, (input.humusPct / 7.2) * 100)));
  const thicknessScore = Math.round(
    Math.min(100, Math.max(0, (input.a1ThicknessCm / 55) * 100)),
  );
  const phScore = Math.round(
    Math.max(0, Math.min(100, 100 - Math.abs(input.ph - 6.5) * 38)),
  );
  const structureScore = Math.round(
    (STRUCTURE_POINTS[input.structure] + GRANULOMETRY_POINTS[input.granulometry]) / 2,
  );

  const bonitetScore = Math.round(
    humusScore * 0.4 +
      thicknessScore * 0.2 +
      phScore * 0.2 +
      structureScore * 0.2,
  );

  const matchedCriteria: string[] = [];
  let soilType = 'Серая лесная';
  let confidence: 'high' | 'medium' | 'preliminary' = 'medium';
  let summary = '';

  if (
    input.hasGleying &&
    (input.moistureState === 'wet' || input.moistureState === 'damp') &&
    !input.isFloodplain
  ) {
    soilType = 'Болотная / Лугово-болотная';
    confidence = 'high';
    matchedCriteria.push('Сизоватые и ржавые пятна оглеения', 'Стойкое переувлажнение профиля');
    summary =
      'Гидроморфная почва с признаками анаэробного оглеения; без осушения непригодна для озимых и пропашных культур.';
  } else if (input.isFloodplain) {
    soilType = 'Аллювиальная (пойменная)';
    confidence = 'high';
    matchedCriteria.push('Пойменное залегание и слоистость аллювия');
    if (input.hasGleying) {
      matchedCriteria.push('Признаки глеевого горизонта в нижней части');
    }
    summary =
      'Плодородная пойменная почва с высокой влагообеспеченностью; требует контроля весеннего затопления и уплотнения.';
  } else if (
    input.humusPct >= 6.5 &&
    input.a1ThicknessCm >= 45 &&
    input.ph >= 6.4 &&
    input.ph <= 7.8 &&
    (input.effervescence === 'strong' ||
      input.effervescence === 'weak' ||
      (input.carbonatesDepthCm !== null && input.carbonatesDepthCm <= 65))
  ) {
    soilType = 'Чернозём типичный';
    confidence = 'high';
    matchedCriteria.push(
      `Высокий гумус ${input.humusPct.toFixed(1)}% (≥ 6.5%)`,
      `Мощный горизонт A₁ ${input.a1ThicknessCm} см (≥ 45 см)`,
      'Нейтральная реакция и высокое залегание карбонатов',
    );
    summary =
      'Высокоплодородный зернистый чернозём с оптимальным карбонатным буфером и мощным гумусовым профилем.';
  } else if (
    input.humusPct >= 5.5 &&
    input.a1ThicknessCm >= 40 &&
    input.ph >= 5.6 &&
    input.ph <= 6.7 &&
    input.effervescence === 'none'
  ) {
    soilType = 'Чернозём выщелоченный';
    confidence = 'high';
    matchedCriteria.push(
      `Гумус ${input.humusPct.toFixed(1)}% и мощность A₁ ${input.a1ThicknessCm} см`,
      `Слабокислая/близкая к нейтральной pH ${input.ph.toFixed(1)}`,
      'Выщелочен от карбонатов в горизонте A₁ (нет вскипания)',
    );
    summary =
      'Классическая плодородная почва лесостепи с вымытыми карбонатами в иллювиальную зону и устойчивым гумусовым балансом.';
  } else if (
    input.humusPct >= 4.2 &&
    input.ph >= 4.7 &&
    input.ph <= 6.1 &&
    (input.hasPodzolDusting || input.a1ThicknessCm >= 32)
  ) {
    soilType = 'Чернозём оподзоленный';
    confidence = input.hasPodzolDusting ? 'high' : 'medium';
    matchedCriteria.push(
      `Средний гумус ${input.humusPct.toFixed(1)}%`,
      `Подкисленная среда pH ${input.ph.toFixed(1)}`,
    );
    if (input.hasPodzolDusting) {
      matchedCriteria.push('Кремнезёмистая присыпка SiO₂ на гранях агрегатов');
    }
    summary =
      'Переходный подтип чернозёма с признаками элювиирования и закисления; хорошо отзывается на известкование.';
  } else if (
    input.humusPct >= 3.4 &&
    input.a1ThicknessCm >= 25 &&
    input.ph >= 5.1 &&
    input.ph <= 6.4
  ) {
    soilType = 'Тёмно-серая лесная';
    confidence = 'high';
    matchedCriteria.push(
      `Гумус ${input.humusPct.toFixed(1)}% (диапазон 3.5–5.5%)`,
      `Мощность A₁ ${input.a1ThicknessCm} см и ореховато-комковатый профиль`,
    );
    summary =
      'Ценная лесостепная почва; при распашке на склонах требует противоэрозионного удержания гумусового горизонта.';
  } else if (
    input.humusPct < 2.5 &&
    input.a1ThicknessCm < 22 &&
    input.ph < 5.5
  ) {
    soilType = 'Дерново-подзолистая';
    confidence = input.hasPodzolDusting ? 'high' : 'medium';
    matchedCriteria.push(
      `Низкий гумус ${input.humusPct.toFixed(1)}% (< 2.5%)`,
      `Тонкий горизонт A₁ ${input.a1ThicknessCm} см (< 22 см)`,
      `Кислая реакция pH ${input.ph.toFixed(1)}`,
    );
    summary =
      'Почва с бедным гумусовым слоем и кислой реакцией; нуждается в регулярном внесении органики и известковании.';
  } else {
    soilType = input.humusPct >= 2.8 ? 'Серая лесная' : 'Светло-серая лесная';
    confidence = 'medium';
    matchedCriteria.push(
      `Гумус ${input.humusPct.toFixed(1)}% и мощность A₁ ${input.a1ThicknessCm} см`,
      `Реакция почвенного раствора pH ${input.ph.toFixed(1)}`,
    );
    summary =
      'Лесная почва умеренного плодородия с тенденцией к распылению пахотного слоя и оподзоливанию.';
  }

  // Determine intuitive status pill label & tone
  let stampLabel = `Оптимум · ${bonitetScore}`;
  let stampTone: 'ok' | 'warn' | 'danger' = 'ok';

  if (input.usleLossTPerHaYr !== undefined && input.usleLossTPerHaYr >= 12) {
    stampLabel = 'Опасность смыва';
    stampTone = 'danger';
  } else if (input.ph < 5.2) {
    stampLabel = 'Требует известкования';
    stampTone = 'warn';
  } else if (
    input.isFloodplain &&
    (input.moistureState === 'damp' || input.moistureState === 'wet')
  ) {
    stampLabel = 'Пойменное увлажнение';
    stampTone = 'warn';
  } else if (input.usleLossTPerHaYr !== undefined && input.usleLossTPerHaYr >= 5) {
    stampLabel = 'Риск эрозии';
    stampTone = 'warn';
  } else if (bonitetScore >= 75) {
    stampLabel = `Оптимум · ${bonitetScore}`;
    stampTone = 'ok';
  } else if (bonitetScore >= 58) {
    stampLabel = `Норма · ${bonitetScore}`;
    stampTone = 'ok';
  } else {
    stampLabel = `Истощение · ${bonitetScore}`;
    stampTone = 'danger';
  }

  return {
    soilType,
    bonitetScore,
    confidence,
    stampLabel,
    stampTone,
    summary,
    matchedCriteria,
    bonitetBreakdown: {
      humusScore,
      thicknessScore,
      phScore,
      structureScore,
    },
  };
}
