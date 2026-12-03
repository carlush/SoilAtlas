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
}

export interface SoilSample {
  id: string;
  plotId: string;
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
  updatedAt: string;
  syncStatus: 'local' | 'synced';
}

export interface Plot {
  id: string;
  name: string;
  locationLabel: string;
  areaHa: number;
  regionKey: string;
  description: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiReportRecord {
  id: string;
  plotId: string;
  sampleId?: string;
  engine: 'offline' | 'gemini' | 'openrouter' | 'custom';
  prompt: string;
  response: string;
  createdAt: string;
}

export type ThemeMode = 'light' | 'dark';

export type NavTab = 'atlas' | 'journal' | 'capture' | 'instruments' | 'passport';

export interface AppSettings {
  id: 'default';
  theme: ThemeMode;
  activePlotId: string;
  aiProvider: 'offline' | 'gemini' | 'openrouter' | 'custom';
  aiApiKey: string;
  aiBaseUrl: string;
  aiModel: string;
  serverUrl: string;
  researcherName: string;
  institutionName: string;
  lastSyncAt?: string;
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
