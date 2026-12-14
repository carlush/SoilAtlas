import { soilDb } from './soilDb';
import { classifySoilDokuchaev } from '@/science/dokuchaevClassifier';
import { calculateUsle } from '@/science/usleCalculator';
import { isSupabaseConfigured } from '@/services/supabaseClient';
import type { AppSettings, Plot, SoilSample } from '@/types/soil';

export const DEMO_PLOT_ID = 'plot-samarsky-school';

export const DEMO_PLOT_SAMARSKY: Plot = {
  id: DEMO_PLOT_ID,
  name: 'Пришкольный учебно-опытный участок (п. Самарский)',
  locationLabel: 'Тульская обл., Куркинский МО, п. Самарский',
  areaHa: 4.8,
  regionKey: 'tula_cfo',
  description:
    'Учебный полигон МОУ «Самарская СОШ» на водоразделе рек Дона и Непрядвы. Включает плакорную пашню, склон балки южной экспозиции, старый плодовый сад, опушку лесополосы и пойму ручья.',
  isDemo: true,
  createdAt: '2026-10-10T08:00:00.000Z',
  updatedAt: '2026-10-16T14:20:00.000Z',
};

function buildSample(
  base: Omit<SoilSample, 'usle' | 'diagnosis'> & {
    usleInput: {
      regionKey: string;
      rFactor: number;
      slopeDeg: number;
      slopeLengthM: number;
      cFactorKey: string;
      cFactor: number;
      pFactorKey: string;
      pFactor: number;
    };
  },
): SoilSample {
  const usle = calculateUsle({
    ...base.usleInput,
    granulometry: base.granulometry,
    humusPct: base.humusPct,
  });
  const dok = classifySoilDokuchaev({
    humusPct: base.humusPct,
    a1ThicknessCm: base.a1ThicknessCm,
    ph: base.ph,
    granulometry: base.granulometry,
    structure: base.structure,
    effervescence: base.effervescence,
    carbonatesDepthCm: base.carbonatesDepthCm,
    hasPodzolDusting: base.hasPodzolDusting,
    isFloodplain: base.isFloodplain,
    hasGleying: base.hasGleying,
    moistureState: base.moistureState,
    usleLossTPerHaYr: usle.soilLossTPerHaYr,
  });

  const { usleInput: _unused, ...rest } = base;
  return {
    ...rest,
    usle: {
      regionKey: usle.regionKey,
      rFactor: usle.rFactor,
      slopeDeg: usle.slopeDeg,
      slopeLengthM: usle.slopeLengthM,
      cFactorKey: usle.cFactorKey,
      cFactor: usle.cFactor,
      pFactorKey: usle.pFactorKey,
      pFactor: usle.pFactor,
      kFactor: usle.kFactor,
      lsFactor: usle.lsFactor,
      soilLossTPerHaYr: usle.soilLossTPerHaYr,
      riskClass: usle.riskClass,
    },
    diagnosis: {
      soilType: dok.soilType,
      bonitetScore: dok.bonitetScore,
      confidence: dok.confidence,
      stampLabel: dok.stampLabel,
      stampTone: dok.stampTone,
      summary: dok.summary,
    },
  };
}

export const DEMO_SAMPLES_SAMARSKY: SoilSample[] = [
  buildSample({
    id: 'sample-samarsky-01',
    plotId: DEMO_PLOT_ID,
    sampleNumber: 1,
    title: 'Водораздельное плато · Опытная делянка №1',
    collectedAt: '2026-10-14T09:15:00.000Z',
    latitude: 53.4168,
    longitude: 38.6422,
    altitudeM: 214,
    gpsAccuracyM: 3.4,
    ph: 6.2,
    humusPct: 6.8,
    moisturePct: 24,
    moistureState: 'fresh',
    granulometry: 'medium_loam',
    a1ThicknessCm: 54,
    structure: 'granular',
    effervescence: 'none',
    carbonatesDepthCm: 92,
    hasPodzolDusting: false,
    isFloodplain: false,
    hasGleying: false,
    reliefPosition: 'Ровное водораздельное плато (уклон 1.5°)',
    vegetation: 'Стерня озимой пшеницы с пожнивными остатками',
    notes:
      'Хорошо оструктуренный тёмно-серый почти чёрный гумусовый горизонт A₁ с обилием ходов дождевых червей. Переход в иллювиальный горизонт постепенный, карбонаты в форме псевдомицелия обнаружены на 92 см.',
    munsellCode: '10YR 2/1',
    horizons: [
      { id: 'h-01-a0', code: 'A0', label: 'Пожнивный слой', topCm: 0, bottomCm: 4, colorHex: '#4E4436' },
      { id: 'h-01-a1', code: 'A1', label: 'Гумусовый', topCm: 4, bottomCm: 58, colorHex: '#2C2722', munsellCode: '10YR 2/1' },
      { id: 'h-01-b', code: 'B', label: 'Переходный иллювиальный', topCm: 58, bottomCm: 92, colorHex: '#6E553B', munsellCode: '10YR 4/3' },
      { id: 'h-01-c', code: 'C', label: 'Лёссовидный суглинок', topCm: 92, bottomCm: 120, colorHex: '#B1966C', munsellCode: '10YR 6/4' },
    ],
    usleInput: {
      regionKey: 'tula_cfo',
      rFactor: 120,
      slopeDeg: 1.5,
      slopeLengthM: 90,
      cFactorKey: 'winter_cereals',
      cFactor: 0.15,
      pFactorKey: 'contour',
      pFactor: 0.55,
    },
    updatedAt: '2026-10-14T09:40:00.000Z',
    syncStatus: 'local',
  }),
  buildSample({
    id: 'sample-samarsky-02',
    plotId: DEMO_PLOT_ID,
    sampleNumber: 2,
    title: 'Южный склон балки · Пахотный клин',
    collectedAt: '2026-10-14T11:05:00.000Z',
    latitude: 53.4159,
    longitude: 38.6448,
    altitudeM: 198,
    gpsAccuracyM: 4.1,
    ph: 5.9,
    humusPct: 4.4,
    moisturePct: 16,
    moistureState: 'dry',
    granulometry: 'light_loam',
    a1ThicknessCm: 31,
    structure: 'silty',
    effervescence: 'none',
    carbonatesDepthCm: null,
    hasPodzolDusting: false,
    isFloodplain: false,
    hasGleying: false,
    reliefPosition: 'Выпуклый склон южной экспозиции (уклон 7.5°)',
    vegetation: 'Вспашка вдоль склона под пропашные культуры',
    notes:
      'Заметны следы плоскостного смыва и микропромоины после осенних дождей. Пахотный слой распылён, при высыхании образует тонкую корку.',
    munsellCode: '10YR 3/2',
    horizons: [
      { id: 'h-02-a1', code: 'A1', label: 'Пахотный (смытый)', topCm: 0, bottomCm: 31, colorHex: '#494137', munsellCode: '10YR 3/2' },
      { id: 'h-02-b', code: 'B', label: 'Ореховатый иллювиальный', topCm: 31, bottomCm: 76, colorHex: '#7A5B3C', munsellCode: '7.5YR 4/4' },
      { id: 'h-02-c', code: 'C', label: 'Покровный суглинок', topCm: 76, bottomCm: 120, colorHex: '#A58B65', munsellCode: '10YR 5/4' },
    ],
    usleInput: {
      regionKey: 'tula_cfo',
      rFactor: 120,
      slopeDeg: 7.5,
      slopeLengthM: 165,
      cFactorKey: 'row_crops',
      cFactor: 0.45,
      pFactorKey: 'up_down',
      pFactor: 1.0,
    },
    updatedAt: '2026-10-14T11:30:00.000Z',
    syncStatus: 'local',
  }),
  buildSample({
    id: 'sample-samarsky-03',
    plotId: DEMO_PLOT_ID,
    sampleNumber: 3,
    title: 'Пришкольный плодовый сад · Междурядье',
    collectedAt: '2026-10-14T13:20:00.000Z',
    latitude: 53.4146,
    longitude: 38.6414,
    altitudeM: 207,
    gpsAccuracyM: 3.8,
    ph: 4.9,
    humusPct: 5.1,
    moisturePct: 27,
    moistureState: 'moist',
    granulometry: 'heavy_loam',
    a1ThicknessCm: 36,
    structure: 'crumb',
    effervescence: 'none',
    carbonatesDepthCm: null,
    hasPodzolDusting: true,
    isFloodplain: false,
    hasGleying: false,
    reliefPosition: 'Пологий склон (уклон 2.2°)',
    vegetation: 'Старые яблони, разреженное разнотравье и клевер',
    notes:
      'В нижней части гумусового горизонта на гранях структурных отдельностей прослеживается белёсая кремнезёмистая присыпка. Сильная обменная кислотность сдерживает усвоение фосфора.',
    munsellCode: '10YR 3/1',
    horizons: [
      { id: 'h-03-a0', code: 'A0', label: 'Садовая дернина', topCm: 0, bottomCm: 5, colorHex: '#433C2E' },
      { id: 'h-03-a1', code: 'A1', label: 'Гумусово-элювиальный', topCm: 5, bottomCm: 41, colorHex: '#3B342D', munsellCode: '10YR 3/1' },
      { id: 'h-03-a2', code: 'A2', label: 'Присыпка SiO₂', topCm: 41, bottomCm: 52, colorHex: '#948C7E', munsellCode: '10YR 6/2' },
      { id: 'h-03-b', code: 'B', label: 'Плотный глинистый', topCm: 52, bottomCm: 95, colorHex: '#735338', munsellCode: '7.5YR 4/4' },
      { id: 'h-03-c', code: 'C', label: 'Материнская порода', topCm: 95, bottomCm: 120, colorHex: '#9F8660', munsellCode: '10YR 5/4' },
    ],
    usleInput: {
      regionKey: 'tula_cfo',
      rFactor: 120,
      slopeDeg: 2.2,
      slopeLengthM: 75,
      cFactorKey: 'perennial_grass',
      cFactor: 0.02,
      pFactorKey: 'contour',
      pFactor: 0.55,
    },
    updatedAt: '2026-10-14T13:55:00.000Z',
    syncStatus: 'local',
  }),
  buildSample({
    id: 'sample-samarsky-04',
    plotId: DEMO_PLOT_ID,
    sampleNumber: 4,
    title: 'Северная лесополоса · Опушечная проба',
    collectedAt: '2026-10-15T10:10:00.000Z',
    latitude: 53.4176,
    longitude: 38.6463,
    altitudeM: 211,
    gpsAccuracyM: 5.0,
    ph: 5.4,
    humusPct: 3.3,
    moisturePct: 29,
    moistureState: 'moist',
    granulometry: 'medium_loam',
    a1ThicknessCm: 23,
    structure: 'nutty',
    effervescence: 'none',
    carbonatesDepthCm: null,
    hasPodzolDusting: true,
    isFloodplain: false,
    hasGleying: false,
    reliefPosition: 'Приводораздельный пологий склон (уклон 3.4°)',
    vegetation: 'Берёзово-дубовая полоса, сныть, лесное разнотравье',
    notes:
      'Выражена лесная подстилка 4 см. Горизонт B чёткой ореховатой структуры с глянцевыми тёмными плёнками по граням агрегатов.',
    munsellCode: '10YR 4/2',
    horizons: [
      { id: 'h-04-a0', code: 'A0', label: 'Лесной опад', topCm: 0, bottomCm: 4, colorHex: '#4F402E' },
      { id: 'h-04-a1', code: 'A1', label: 'Серый гумусовый', topCm: 4, bottomCm: 27, colorHex: '#595146', munsellCode: '10YR 4/2' },
      { id: 'h-04-a2', code: 'A2', label: 'Оподзоленный', topCm: 27, bottomCm: 42, colorHex: '#9C9486', munsellCode: '10YR 6/2' },
      { id: 'h-04-b', code: 'B', label: 'Ореховатый иллювиальный', topCm: 42, bottomCm: 92, colorHex: '#7E5D3E', munsellCode: '7.5YR 4/4' },
      { id: 'h-04-c', code: 'C', label: 'Покровный суглинок', topCm: 92, bottomCm: 120, colorHex: '#A68D67', munsellCode: '10YR 5/4' },
    ],
    usleInput: {
      regionKey: 'tula_cfo',
      rFactor: 120,
      slopeDeg: 3.4,
      slopeLengthM: 60,
      cFactorKey: 'forest_sod',
      cFactor: 0.005,
      pFactorKey: 'contour',
      pFactor: 0.55,
    },
    updatedAt: '2026-10-15T10:40:00.000Z',
    syncStatus: 'local',
  }),
  buildSample({
    id: 'sample-samarsky-05',
    plotId: DEMO_PLOT_ID,
    sampleNumber: 5,
    title: 'Низина у ручья · Пойменный луг',
    collectedAt: '2026-10-15T14:35:00.000Z',
    latitude: 53.4134,
    longitude: 38.6479,
    altitudeM: 184,
    gpsAccuracyM: 4.5,
    ph: 6.7,
    humusPct: 5.2,
    moisturePct: 68,
    moistureState: 'damp',
    granulometry: 'heavy_loam',
    a1ThicknessCm: 39,
    structure: 'crumb',
    effervescence: 'weak',
    carbonatesDepthCm: 74,
    hasPodzolDusting: false,
    isFloodplain: true,
    hasGleying: true,
    reliefPosition: 'Центральная пойма безымянного ручья (уклон 0.5°)',
    vegetation: 'Осоково-злаковое луговое разнотравье, кострец',
    notes:
      'Грунтовые воды вскрыты шурфом на глубине 96 см. В нижней части профиля наблюдаются ржаво-охристые примазки и сизоватые пятна оглеения.',
    munsellCode: '10YR 3/1',
    horizons: [
      { id: 'h-05-a0', code: 'A0', label: 'Плотная луговая дернина', topCm: 0, bottomCm: 6, colorHex: '#3B3A2C' },
      { id: 'h-05-a1', code: 'A1', label: 'Аллювиальный гумусовый', topCm: 6, bottomCm: 45, colorHex: '#33302B', munsellCode: '10YR 3/1' },
      { id: 'h-05-b', code: 'B', label: 'Слоистый аллювий', topCm: 45, bottomCm: 84, colorHex: '#635B4C', munsellCode: '2.5Y 4/2' },
      { id: 'h-05-g', code: 'G', label: 'Глеевый горизонт', topCm: 84, bottomCm: 120, colorHex: '#5B6765', munsellCode: '5GY 4/1' },
    ],
    usleInput: {
      regionKey: 'tula_cfo',
      rFactor: 120,
      slopeDeg: 0.5,
      slopeLengthM: 45,
      cFactorKey: 'perennial_grass',
      cFactor: 0.02,
      pFactorKey: 'strip_cropping',
      pFactor: 0.3,
    },
    updatedAt: '2026-10-15T15:00:00.000Z',
    syncStatus: 'local',
  }),
];

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  theme: 'light',
  activePlotId: '',
  activeUserId: undefined,
  showHints: true,
  dismissedHints: [],
  onboardedUsers: [],
  navLayout: 'auto',
  compactMode: false,
  defaultAreaUnit: 'sotka',
  showMascotButton: true,
  aiMode: isSupabaseConfigured() ? 'medium' : 'light',
  aiProvider: isSupabaseConfigured() ? 'gemini' : 'offline',
  aiApiKey: '',
  aiBaseUrl: '',
  aiModel: 'gemini-4-hydrogen',
  aiModeManualOffline: !isSupabaseConfigured(),
  serverUrl: 'http://localhost:5080',
  researcherName: 'Исследователь',
  institutionName: 'Полевой участок',
};

let seedingPromise: Promise<void> | null = null;

/**
 * Ensures Dexie IndexedDB contains default app settings cleanly without
 * pre-filling demo plots or samples on clean start / new registration.
 */
export async function ensureSeedData(): Promise<void> {
  if (seedingPromise) {
    return seedingPromise;
  }

  seedingPromise = (async () => {
    const existingSettings = await soilDb.settings.get('default');

    if (!existingSettings) {
      await soilDb.settings.put(DEFAULT_SETTINGS);
    } else {
      const activeUser = existingSettings.activeUserId
        ? await soilDb.users.get(existingSettings.activeUserId).catch(() => undefined)
        : undefined;
      const fallbackAreaUnit =
        activeUser?.experienceLevel === 'pro' ? 'ha' : 'sotka';

      if (
        existingSettings.showHints === undefined ||
        !Array.isArray(existingSettings.dismissedHints) ||
        !Array.isArray(existingSettings.onboardedUsers) ||
        existingSettings.navLayout === undefined ||
        existingSettings.compactMode === undefined ||
        existingSettings.defaultAreaUnit === undefined ||
        existingSettings.showMascotButton === undefined
      ) {
        await soilDb.settings.update('default', {
          showHints: existingSettings.showHints ?? true,
          dismissedHints: existingSettings.dismissedHints ?? [],
          onboardedUsers: existingSettings.onboardedUsers ?? [],
          navLayout: existingSettings.navLayout ?? 'auto',
          compactMode: existingSettings.compactMode ?? false,
          defaultAreaUnit: existingSettings.defaultAreaUnit ?? fallbackAreaUnit,
          showMascotButton: existingSettings.showMascotButton ?? true,
        });
      }
    }
  })();

  return seedingPromise;
}

/**
 * Explicitly loads the Samarsky training plot & 5 soil samples only when
 * requested by the user ("Загрузить демо-примеры"). Scoped per userId so
 * multiple cloud accounts never collide on primary keys.
 */
export async function restoreSamarskyDemo(userId?: string): Promise<void> {
  const settings = await soilDb.settings.get('default');
  const resolvedUserId = userId ?? settings?.activeUserId;
  const suffix =
    resolvedUserId && resolvedUserId !== 'guest-local'
      ? `-${resolvedUserId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`
      : '';
  const targetPlotId = suffix ? `${DEMO_PLOT_ID}${suffix}` : DEMO_PLOT_ID;

  const now = new Date().toISOString();
  const plotToSave: Plot = {
    ...DEMO_PLOT_SAMARSKY,
    id: targetPlotId,
    userId: resolvedUserId,
    updatedAt: now,
  };

  const samplesToSave: SoilSample[] = DEMO_SAMPLES_SAMARSKY.map((s) => ({
    ...s,
    id: suffix ? `${s.id}${suffix}` : s.id,
    plotId: targetPlotId,
    userId: resolvedUserId,
    syncStatus: 'local',
    updatedAt: now,
  }));

  const rotationsToSave = [
    {
      id: `demo-rot-1${suffix}`,
      plotId: targetPlotId,
      userId: resolvedUserId,
      year: 2024,
      season: 'full' as const,
      zoneLabel: 'Учебная делянка А',
      cropKey: 'potato',
      cropName: 'Картофель',
      yieldNotes: 'Умеренный урожай, отмечен проволочник на краю склона.',
      updatedAt: now,
      syncStatus: 'local' as const,
    },
    {
      id: `demo-rot-2${suffix}`,
      plotId: targetPlotId,
      userId: resolvedUserId,
      year: 2025,
      season: 'full' as const,
      zoneLabel: 'Полевой контур Б',
      cropKey: 'winter_wheat',
      cropName: 'Пшеница озимая',
      yieldNotes: 'Хорошее кущение по выщелоченному чернозёму.',
      updatedAt: now,
      syncStatus: 'local' as const,
    },
    {
      id: `demo-rot-3${suffix}`,
      plotId: targetPlotId,
      userId: resolvedUserId,
      year: 2025,
      season: 'autumn' as const,
      zoneLabel: 'Учебная делянка А',
      cropKey: 'white_mustard',
      cropName: 'Горчица белая',
      yieldNotes: 'Сидеральная заделка в верхние 10 см перед зимой.',
      updatedAt: now,
      syncStatus: 'local' as const,
    },
  ];

  await soilDb.transaction(
    'rw',
    [soilDb.plots, soilDb.samples, soilDb.cropRotations, soilDb.settings],
    async () => {
      await soilDb.plots.put(plotToSave);
      await soilDb.samples.where('plotId').equals(targetPlotId).delete();
      await soilDb.samples.bulkPut(samplesToSave);
      await soilDb.cropRotations.where('plotId').equals(targetPlotId).delete();
      await soilDb.cropRotations.bulkPut(rotationsToSave);
      await soilDb.settings.update('default', { activePlotId: targetPlotId });
    },
  );
}
