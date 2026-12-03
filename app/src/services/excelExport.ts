import * as XLSX from 'xlsx';
import { calculateFertilizerPlan } from '@/science/fertilizerCalculator';
import { classifyUsleLoss } from '@/science/usleCalculator';
import {
  EFFERVESCENCE_LABELS,
  GRANULOMETRY_LABELS,
  MOISTURE_LABELS,
  STRUCTURE_LABELS,
  type AppSettings,
  type Plot,
  type SoilSample,
} from '@/types/soil';

function safeSheetFilename(name: string): string {
  return name.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
}

/**
 * Generates a 4-sheet Excel Agrochemical Passport workbook via SheetJS.
 */
export function exportAgrochemicalPassportExcel(
  plot: Plot,
  samples: SoilSample[],
  settings: AppSettings | undefined,
): void {
  const wb = XLSX.utils.book_new();

  const avgPh =
    samples.length > 0
      ? Number((samples.reduce((s, x) => s + x.ph, 0) / samples.length).toFixed(2))
      : 0;
  const avgHumus =
    samples.length > 0
      ? Number((samples.reduce((s, x) => s + x.humusPct, 0) / samples.length).toFixed(2))
      : 0;
  const avgBonitet =
    samples.length > 0
      ? Math.round(
          samples.reduce((s, x) => s + x.diagnosis.bonitetScore, 0) / samples.length,
        )
      : 0;

  // Sheet 1: Plot Summary
  const summaryRows = [
    ['АГРОХИМИЧЕСКИЙ ПАСПОРТ ПОЧВЕННОГО УЧАСТКА'],
    ['Наименование полигона', plot.name],
    ['Расположение', plot.locationLabel],
    ['Площадь (га)', plot.areaHa],
    ['Исследователи', settings?.researcherName ?? 'М. А. Морозов, Д. Н. Самсонова'],
    ['Учреждение', settings?.institutionName ?? 'МОУ «Самарская СОШ»'],
    ['Дата выгрузки', new Date().toLocaleDateString('ru-RU')],
    ['Количество точек разрезов', samples.length],
    ['Средний pH (KCl)', avgPh],
    ['Средний гумус (%)', avgHumus],
    ['Средний балл бонитета (0–100)', avgBonitet],
    ['Точек с риском эрозии (≥ 5 т/га)', samples.filter((s) => s.usle.soilLossTPerHaYr >= 5).length],
    ['Точек, требующих известкования (pH < 5.6)', samples.filter((s) => s.ph < 5.6).length],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 42 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, '1. Сводка участка');

  // Sheet 2: Field Samples Journal
  const journalRows = samples.map((s) => ({
    '№ пробы': s.sampleNumber,
    'Точка отбора': s.title,
    'Дата': new Date(s.collectedAt).toLocaleDateString('ru-RU'),
    'Широта (N)': s.latitude,
    'Долгота (E)': s.longitude,
    'Высота (м)': s.altitudeM ?? '',
    'Тип почвы (Докучаев)': s.diagnosis.soilType,
    'Бонитет (0-100)': s.diagnosis.bonitetScore,
    'pH (KCl)': s.ph,
    'Гумус (%)': s.humusPct,
    'Мощность A1 (см)': s.a1ThicknessCm,
    'Мехсостав (Качинский)': GRANULOMETRY_LABELS[s.granulometry],
    'Структура': STRUCTURE_LABELS[s.structure],
    'Влажность': `${MOISTURE_LABELS[s.moistureState]} (${s.moisturePct}%)`,
    'Вскипание HCl': EFFERVESCENCE_LABELS[s.effervescence],
    'Munsell': s.munsellCode ?? '',
    'Примечание': s.notes,
  }));
  const wsJournal = XLSX.utils.json_to_sheet(journalRows);
  XLSX.utils.book_append_sheet(wb, wsJournal, '2. Журнал проб');

  // Sheet 3: USLE Erosion Assessment
  const usleRows = samples.map((s) => {
    const risk = classifyUsleLoss(s.usle.soilLossTPerHaYr);
    return {
      '№ пробы': s.sampleNumber,
      'Точка': s.title,
      'R (осадки)': s.usle.rFactor,
      'K (податливость)': s.usle.kFactor,
      'Уклон (°)': s.usle.slopeDeg,
      'Длина склона (м)': s.usle.slopeLengthM,
      'LS': s.usle.lsFactor,
      'C (покров)': s.usle.cFactor,
      'P (обработка)': s.usle.pFactor,
      'Смыв A (т/га·год)': s.usle.soilLossTPerHaYr,
      'Класс риска': risk.riskLabel,
      'Рекомендация': risk.recommendation,
    };
  });
  const wsUsle = XLSX.utils.json_to_sheet(usleRows);
  XLSX.utils.book_append_sheet(wb, wsUsle, '3. Оценка эрозии USLE');

  // Sheet 4: Fertilizer & Liming Plan (calculated per sample for Winter Wheat baseline)
  const fertRows = samples.map((s) => {
    const plan = calculateFertilizerPlan({
      cropKey: 'winter_wheat',
      targetYieldTPerHa: 4.5,
      areaHa: plot.areaHa,
      humusPct: s.humusPct,
      ph: s.ph,
      granulometry: s.granulometry,
    });
    return {
      '№ пробы': s.sampleNumber,
      'Точка': s.title,
      'pH': s.ph,
      'N (кг д.в./га)': plan.activeIngredientKgPerHa.n,
      'P2O5 (кг д.в./га)': plan.activeIngredientKgPerHa.p2o5,
      'K2O (кг д.в./га)': plan.activeIngredientKgPerHa.k2o,
      'Амм. селитра (кг/га)': plan.perHa.ammoniumNitrateKgPerHa,
      'Суперфосфат дв. (кг/га)': plan.perHa.superphosphateKgPerHa,
      'Калий хлористый (кг/га)': plan.perHa.potassiumChlorideKgPerHa,
      'Нитроаммофоска 16-16-16 (кг/га)': plan.perHa.nitroammophoskaKgPerHa,
      'Известкование (т/га CaCO3)': plan.liming.needsLiming
        ? plan.liming.caco3TPerHa
        : 0,
      'Доломитовая мука (кг/сотка)': plan.liming.needsLiming
        ? plan.liming.dolomiteKgPerSotka
        : 0,
    };
  });
  const wsFert = XLSX.utils.json_to_sheet(fertRows);
  XLSX.utils.book_append_sheet(wb, wsFert, '4. План удобрений');

  const filename = `Агрохимический_паспорт_${safeSheetFilename(plot.name)}.xlsx`;
  XLSX.writeFile(wb, filename);
}
