export type ExperienceLevel = 'beginner' | 'hobbyist' | 'pro';

export const EXPERIENCE_LEVEL_META: Record<
  ExperienceLevel,
  { label: string; shortDesc: string; audienceTag: string }
> = {
  beginner: {
    label: 'Новичок',
    shortDesc: 'Я только начинаю. Покажи по шагам, как описать почву.',
    audienceTag: 'Обучение и шаг за шагом',
  },
  hobbyist: {
    label: 'Любитель',
    shortDesc: 'Хочу получить понятные выводы и практические рекомендации по участку.',
    audienceTag: 'Практические выводы и советы',
  },
  pro: {
    label: 'Профи',
    shortDesc: 'Хочу видеть названия слоёв, формулы и подробные расчёты.',
    audienceTag: 'Полная научная панель',
  },
};

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  organization: string;
  experienceLevel: ExperienceLevel;
  mode: 'supabase' | 'server' | 'local' | 'guest';
  jwtToken?: string;
  passwordHash?: string;
  createdAt: string;
}

export type GranulometryType =
  | 'sand'
  | 'sandy_loam'
  | 'light_loam'
  | 'medium_loam'
  | 'heavy_loam'
  | 'clay';

export type MoistureState = 'dry' | 'fresh' | 'moist' | 'damp' | 'wet';

export type SoilStructure =
  | 'granular'
  | 'crumb'
  | 'nutty'
  | 'silty'
  | 'cloddy'
  | 'platy';

export type EffervescenceLevel = 'none' | 'weak' | 'strong';

export type HorizonCode = 'A0' | 'A1' | 'A2' | 'B' | 'C' | 'G';

export interface HorizonLayer {
  id: string;
  code: HorizonCode;
  label: string;
  topCm: number;
  bottomCm: number;
  colorHex: string;
  munsellCode?: string;
  notes?: string;
}

export type UsleRiskClass =
  | 'tolerable'
  | 'weak'
  | 'moderate'
  | 'strong'
  | 'catastrophic';

export interface UsleParameters {
  regionKey: string;
  rFactor: number;
  slopeDeg: number;
  slopeLengthM: number;
  cFactorKey: string;
  cFactor: number;
  pFactorKey: string;
  pFactor: number;
  kFactor: number;
  lsFactor: number;
  soilLossTPerHaYr: number;
  riskClass: UsleRiskClass;
}

export interface SoilDiagnosis {
  soilType: string;
  bonitetScore: number;
  confidence: 'high' | 'medium' | 'preliminary';
  stampLabel: string;
  stampTone: 'ok' | 'warn' | 'danger';
  summary: string;
  source?: 'auto' | 'manual';
  matchedCriteria?: string[];
}

export interface SoilSample {
  id: string;
  plotId: string;
  userId?: string;
  sampleNumber: number;
  title: string;
  collectedAt: string;
  latitude: number;
  longitude: number;
  altitudeM?: number;
  gpsAccuracyM?: number;
  ph: number;
  humusPct: number;
  moisturePct: number;
  moistureState: MoistureState;
  granulometry: GranulometryType;
  a1ThicknessCm: number;
  structure: SoilStructure;
  effervescence: EffervescenceLevel;
  carbonatesDepthCm: number | null;
  hasPodzolDusting: boolean;
  isFloodplain: boolean;
  hasGleying: boolean;
  reliefPosition: string;
  vegetation: string;
  notes: string;
  munsellCode?: string;
  photoDataUrl?: string;
  horizons: HorizonLayer[];
  usle: UsleParameters;
  diagnosis: SoilDiagnosis;
  aiAutofilledFields?: string[];
  updatedAt: string;
  syncStatus: 'local' | 'synced';
}

export type PlotMemberRole = 'owner' | 'editor' | 'viewer';

export const PLOT_ROLE_META: Record<
  PlotMemberRole,
  { label: string; shortDesc: string }
> = {
  owner: {
    label: 'Владелец',
    shortDesc: 'Полный доступ: пробы, севооборот, участники и настройки участка',
  },
  editor: {
    label: 'Редактор',
    shortDesc: 'Может добавлять и редактировать пробы и журнал севооборота',
  },
  viewer: {
    label: 'Наблюдатель',
    shortDesc: 'Только просмотр карты, дневника, паспорта и рекомендаций',
  },
};

export interface Plot {
  id: string;
  userId?: string;
  name: string;
  locationLabel: string;
  areaHa: number;
  regionKey: string;
  description: string;
  isDemo?: boolean;
  sharedRole?: PlotMemberRole;
  ownerEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export function canEditPlot(plot?: Plot | null): boolean {
  return !plot?.sharedRole || plot.sharedRole === 'owner' || plot.sharedRole === 'editor';
}

export function isPlotOwner(plot?: Plot | null): boolean {
  return !plot?.sharedRole || plot.sharedRole === 'owner';
}

export type CropSeason = 'spring' | 'summer' | 'autumn' | 'full';

export const CROP_SEASON_LABELS: Record<CropSeason, string> = {
  full: 'Основной сезон',
  spring: 'Весна',
  summer: 'Лето (пожнивной)',
  autumn: 'Осень / озимый',
};

export interface CropRotationEntry {
  id: string;
  plotId: string;
  userId?: string;
  year: number;
  season: CropSeason;
  zoneLabel?: string;
  cropKey: string;
  cropName: string;
  yieldNotes?: string;
  updatedAt: string;
  syncStatus: 'local' | 'synced';
}

export interface PlotMember {
  id: string;
  plotId: string;
  userId: string;
  memberEmail: string;
  displayName?: string;
  role: PlotMemberRole;
  createdAt: string;
}

export interface PlotInvite {
  id: string;
  plotId: string;
  code: string;
  role: 'editor' | 'viewer';
  createdBy: string;
  isActive: boolean;
  createdAt: string;
  expiresAt?: string;
}

export type AiIntelligenceLevel = 'light' | 'medium' | 'high';

export const AI_LEVEL_META: Record<
  AiIntelligenceLevel,
  {
    label: string;
    shortDesc: string;
    thinkingMode: 'fast' | 'thinking';
    isCloud: boolean;
  }
> = {
  light: {
    label: 'Лёгкий',
    shortDesc: 'Встроенный локальный алгоритм — быстро работает даже без интернета.',
    thinkingMode: 'fast',
    isCloud: false,
  },
  medium: {
    label: 'Средний',
    shortDesc: 'Обычный быстрый облачный режим без лишних размышлений.',
    thinkingMode: 'fast',
    isCloud: true,
  },
  high: {
    label: 'Высокий',
    shortDesc: 'Глубокий режим рассуждений для сложных расчётов и анализа проб.',
    thinkingMode: 'thinking',
    isCloud: true,
  },
};

export interface AiReportRecord {
  id: string;
  plotId: string;
  userId?: string;
  sampleId?: string;
  attachedPlotIds?: string[];
  attachedSampleIds?: string[];
  attachedSummaryLabels?: string[];
  engine: 'offline' | 'gemini' | 'openrouter' | 'custom';
  aiMode?: AiIntelligenceLevel;
  experienceLevel?: ExperienceLevel;
  thinkingMode?: 'fast' | 'thinking';
  thoughts?: string;
  prompt: string;
  response: string;
  photoDataUrl?: string;
  createdAt: string;
}

export type ThemeMode = 'light' | 'dark';

export type NavLayout = 'auto' | 'bottom' | 'sidebar';

export type NavTab =
  | 'atlas'
  | 'journal'
  | 'capture'
  | 'instruments'
  | 'passport';

export interface AppSettings {
  id: 'default';
  theme: ThemeMode;
  activePlotId: string;
  activeUserId?: string;
  showHints: boolean;
  dismissedHints: string[];
  onboardedUsers: string[];
  navLayout?: NavLayout;
  compactMode?: boolean;
  defaultAreaUnit?: 'ha' | 'sotka';
  showMascotButton?: boolean;
  aiMode?: AiIntelligenceLevel;
  aiProvider: 'offline' | 'gemini' | 'openrouter' | 'custom';
  aiApiKey: string;
  aiBaseUrl: string;
  aiModel: string;
  aiModeManualOffline?: boolean;
  serverUrl: string;
  researcherName: string;
  institutionName: string;
  lastSyncAt?: string;
  lastSyncError?: string;
}

export function resolveAiMode(
  settings?: Pick<AppSettings, 'aiMode' | 'aiProvider' | 'aiModeManualOffline'>,
): AiIntelligenceLevel {
  if (
    settings?.aiMode === 'light' ||
    settings?.aiMode === 'medium' ||
    settings?.aiMode === 'high'
  ) {
    return settings.aiMode;
  }
  if (settings?.aiProvider === 'offline' && settings?.aiModeManualOffline) {
    return 'light';
  }
  return 'medium';
}

export const GRANULOMETRY_LABELS: Record<GranulometryType, string> = {
  sand: 'Песок',
  sandy_loam: 'Супесь',
  light_loam: 'Лёгкий суглинок',
  medium_loam: 'Средний суглинок',
  heavy_loam: 'Тяжёлый суглинок',
  clay: 'Глина',
};

export const MOISTURE_LABELS: Record<MoistureState, string> = {
  dry: 'Сухая',
  fresh: 'Свежая',
  moist: 'Влажная',
  damp: 'Сырая',
  wet: 'Мокрая',
};

export const STRUCTURE_LABELS: Record<SoilStructure, string> = {
  granular: 'Зернистая',
  crumb: 'Комковатая',
  nutty: 'Ореховатая',
  silty: 'Пылеватая',
  cloddy: 'Глыбистая',
  platy: 'Плитчатая',
};

export const EFFERVESCENCE_LABELS: Record<EffervescenceLevel, string> = {
  none: 'Не вскипает',
  weak: 'Слабое вскипание',
  strong: 'Бурное вскипание',
};

export function formatSpecimenHeader(sample: SoilSample): string {
  const num = String(sample.sampleNumber).padStart(2, '0');
  const lat = sample.latitude.toFixed(4);
  const lon = sample.longitude.toFixed(4);
  const dateObj = new Date(sample.collectedAt);
  const months = [
    'ЯНВ',
    'ФЕВ',
    'МАР',
    'АПР',
    'МАЙ',
    'ИЮН',
    'ИЮЛ',
    'АВГ',
    'СЕН',
    'ОКТ',
    'НОЯ',
    'ДЕК',
  ];
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = months[dateObj.getMonth()] ?? 'ОКТ';
  return `ПРОБА №${num} · ${lat}° N, ${lon}° E · ${day} ${month} · A₁ ${sample.a1ThicknessCm} СМ`;
}
