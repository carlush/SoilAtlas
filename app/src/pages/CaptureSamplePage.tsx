import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  Crosshair,
  Layers,
  Loader2,
  PencilLine,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  AiDisclaimerNote,
  AiMarkedBadge,
  formatSoilTypeDisplay,
} from '@/components/brand/AiMark';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { HelpTip } from '@/components/help/HelpTip';
import { KachinskyRibbonPicker } from '@/components/instruments/KachinskyRibbonPicker';
import { SoilProfileCutaway } from '@/components/instruments/SoilProfileCutaway';
import { VernierPhScale } from '@/components/instruments/VernierPhScale';
import { MiniPinMap } from '@/components/map/MiniPinMap';
import { SoilLensScanner } from '@/components/scanner/SoilLensScanner';
import { FieldError } from '@/components/ui/FieldError';
import { soilDb } from '@/db/soilDb';
import {
  classifySoilDokuchaev,
  type DokuchaevResult,
} from '@/science/dokuchaevClassifier';
import { formatA1Caption } from '@/science/horizonUtils';
import {
  calculateUsle,
  resolvePlotRFactor,
  type UsleComputationResult,
} from '@/science/usleCalculator';
import { useRegisterBackLayer } from '@/services/backNavigation';
import {
  formatCoordsLabel,
  getCurrentGpsPosition,
  getPlotCoordinates,
  inferRegionKeyFromCoords,
  savePlotCoordinates,
} from '@/services/geolocation';
import { triggerBackgroundSupabaseSync } from '@/services/supabaseSync';
import type { VisionSoilAnalysis } from '@/services/visionAi';
import { formatDetailedError } from '@/utils/errorFormat';
import { getLevelCopy } from '@/utils/levelLabels';
import {
  SoilCalculationError,
  parseFiniteNumber,
  sanitizeNumericDraft,
  scrollToFirstFieldError,
  validateNumberField,
} from '@/utils/numericInput';
import {
  GRANULOMETRY_LABELS,
  MOISTURE_LABELS,
  STRUCTURE_LABELS,
  canEditPlot,
  type AppSettings,
  type EffervescenceLevel,
  type ExperienceLevel,
  type GranulometryType,
  type HorizonCode,
  type HorizonLayer,
  type MoistureState,
  type NavTab,
  type Plot,
  type SoilSample,
  type SoilStructure,
} from '@/types/soil';

export interface CaptureCoordsDraft {
  latitude: number;
  longitude: number;
  altitudeM?: number;
  gpsAccuracyM?: number;
}

export type CaptureInputMode = 'manual' | 'ai_scanner';

interface CaptureSamplePageProps {
  plot: Plot | null;
  samples: SoilSample[];
  settings: AppSettings | undefined;
  experienceLevel: ExperienceLevel;
  activeUserId?: string;
  editingSample: SoilSample | null;
  initialCoordsDraft?: CaptureCoordsDraft | null;
  initialInputMode?: CaptureInputMode;
  onClearCoordsDraft?: () => void;
  onClearEditing: () => void;
  onAskAiWithPhoto: (photoDataUrl: string, suggestedPrompt: string) => void;
  onNavigate: (tab: NavTab) => void;
}

const DEFAULT_HORIZON_COLORS: Record<HorizonCode, string> = {
  A0: '#4E4436',
  A1: '#2C2722',
  A2: '#9A9284',
  B: '#735338',
  C: '#B1966C',
  G: '#5B6765',
};

const HORIZON_CODES: HorizonCode[] = ['A0', 'A1', 'A2', 'B', 'C', 'G'];

const HORIZON_COLOR_SWATCHES = [
  '#282420',
  '#3B342D',
  '#4E4436',
  '#5E5549',
  '#735338',
  '#9A9284',
  '#B1966C',
  '#5B6765',
];

interface HorizonDraft extends HorizonLayer {
  topCmStr: string;
  bottomCmStr: string;
}

function createDefaultHorizons(): HorizonLayer[] {
  return [
    { id: 'new-a0', code: 'A0', label: 'Дернина / опад', topCm: 0, bottomCm: 4, colorHex: '#4E4436' },
    { id: 'new-a1', code: 'A1', label: 'Гумусовый', topCm: 4, bottomCm: 44, colorHex: '#2C2722' },
    { id: 'new-b', code: 'B', label: 'Иллювиальный', topCm: 44, bottomCm: 84, colorHex: '#735338' },
    { id: 'new-c', code: 'C', label: 'Материнская порода', topCm: 84, bottomCm: 120, colorHex: '#B1966C' },
  ];
}

function toHorizonDrafts(layers: HorizonLayer[]): HorizonDraft[] {
  return layers.map((layer) => ({
    ...layer,
    topCmStr: String(layer.topCm),
    bottomCmStr: String(layer.bottomCm),
  }));
}

export const CaptureSamplePage: React.FC<CaptureSamplePageProps> = ({
  plot,
  samples,
  settings,
  experienceLevel,
  activeUserId,
  editingSample,
  initialCoordsDraft,
  initialInputMode = 'manual',
  onClearCoordsDraft,
  onClearEditing,
  onAskAiWithPhoto,
  onNavigate,
}) => {
  const canEdit = canEditPlot(plot);
  const nextNumber =
    samples.length > 0
      ? Math.max(...samples.map((s) => s.sampleNumber)) + 1
      : 1;

  const fallbackCoords = useMemo(() => {
    if (editingSample) {
      return {
        lat: editingSample.latitude,
        lon: editingSample.longitude,
        alt: editingSample.altitudeM ?? 180,
        acc: editingSample.gpsAccuracyM,
      };
    }
    if (initialCoordsDraft) {
      return {
        lat: initialCoordsDraft.latitude,
        lon: initialCoordsDraft.longitude,
        alt: initialCoordsDraft.altitudeM ?? 180,
        acc: initialCoordsDraft.gpsAccuracyM,
      };
    }
    if (samples.length > 0) {
      const last = samples[samples.length - 1];
      return {
        lat: last.latitude,
        lon: last.longitude,
        alt: last.altitudeM ?? 180,
        acc: undefined,
      };
    }
    const plotCenter = getPlotCoordinates(plot?.id);
    if (plotCenter) {
      return {
        lat: plotCenter.lat,
        lon: plotCenter.lon,
        alt: 180,
        acc: undefined,
      };
    }
    return {
      lat: 55.7558,
      lon: 37.6173,
      alt: 180,
      acc: undefined,
    };
  }, [editingSample, initialCoordsDraft, samples, plot?.id]);

  const [inputMode, setInputMode] = useState<CaptureInputMode>(initialInputMode);
  const [scannerDraftNotice, setScannerDraftNotice] = useState<string | null>(null);
  const copy = getLevelCopy(experienceLevel);

  useEffect(() => {
    setInputMode(initialInputMode);
  }, [initialInputMode]);

  const [title, setTitle] = useState(
    editingSample?.title ?? `Точка разреза №${String(nextNumber).padStart(2, '0')}`,
  );
  const [latitudeStr, setLatitudeStr] = useState(String(fallbackCoords.lat));
  const [longitudeStr, setLongitudeStr] = useState(String(fallbackCoords.lon));
  const [altitudeStr, setAltitudeStr] = useState<string>(
    fallbackCoords.alt !== undefined && fallbackCoords.alt !== null
      ? String(fallbackCoords.alt)
      : '',
  );
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | undefined>(
    fallbackCoords.acc,
  );
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(
    initialCoordsDraft
      ? initialCoordsDraft.gpsAccuracyM
        ? `Координаты с карты (GPS ±${initialCoordsDraft.gpsAccuracyM.toFixed(1)} м)`
        : 'Координаты перенесены с точки на карте'
      : null,
  );
  const [showPinMap, setShowPinMap] = useState(false);

  const [ph, setPh] = useState(editingSample?.ph ?? 6.1);
  const [humusStr, setHumusStr] = useState<string>(
    String(editingSample?.humusPct ?? 5.2),
  );
  const [moistureStr, setMoistureStr] = useState<string>(
    String(editingSample?.moisturePct ?? 24),
  );
  const [moistureState, setMoistureState] = useState<MoistureState>(
    editingSample?.moistureState ?? 'fresh',
  );
  const [granulometry, setGranulometry] = useState<GranulometryType>(
    editingSample?.granulometry ?? 'medium_loam',
  );
  const [structure, setStructure] = useState<SoilStructure>(
    editingSample?.structure ?? 'granular',
  );
  const [effervescence, setEffervescence] = useState<EffervescenceLevel>(
    editingSample?.effervescence ?? 'none',
  );
  const [carbonatesDepthStr, setCarbonatesDepthStr] = useState<string>(
    editingSample?.carbonatesDepthCm !== null && editingSample?.carbonatesDepthCm !== undefined
      ? String(editingSample.carbonatesDepthCm)
      : '',
  );
  const [hasPodzolDusting, setHasPodzolDusting] = useState(
    editingSample?.hasPodzolDusting ?? false,
  );
  const [isFloodplain, setIsFloodplain] = useState(
    editingSample?.isFloodplain ?? false,
  );
  const [hasGleying, setHasGleying] = useState(editingSample?.hasGleying ?? false);

  const [slopeDegStr, setSlopeDegStr] = useState<string>(
    String(editingSample?.usle.slopeDeg ?? 2.0),
  );
  const [slopeLengthStr, setSlopeLengthStr] = useState<string>(
    String(editingSample?.usle.slopeLengthM ?? 100),
  );

  const [reliefPosition, setReliefPosition] = useState(
    editingSample?.reliefPosition ?? 'Пологий водораздельный склон',
  );
  const [vegetation, setVegetation] = useState(
    editingSample?.vegetation ?? 'Разнотравье / пашня',
  );
  const [notes, setNotes] = useState(editingSample?.notes ?? '');
  const [munsellCode, setMunsellCode] = useState(editingSample?.munsellCode ?? '10YR 3/2');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    editingSample?.photoDataUrl,
  );
  const [horizonDrafts, setHorizonDrafts] = useState<HorizonDraft[]>(
    toHorizonDrafts(editingSample?.horizons ?? createDefaultHorizons()),
  );
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(
    experienceLevel === 'pro',
  );
  const [diagnosisSource, setDiagnosisSource] = useState<'auto' | 'manual'>(
    editingSample?.diagnosis.source ?? 'auto',
  );
  const [manualSoilType, setManualSoilType] = useState<string>(
    editingSample?.diagnosis.soilType ?? '',
  );
  const [isEditingSoilType, setIsEditingSoilType] = useState(false);
  const [aiAutofilledFields, setAiAutofilledFields] = useState<string[]>(
    editingSample?.aiAutofilledFields ?? [],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});

  const clearAiFieldMark = (field: string) => {
    setAiAutofilledFields((prev) =>
      prev.includes(field) ? prev.filter((item) => item !== field) : prev,
    );
  };

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  };

  useEffect(() => {
    if (!initialCoordsDraft) return;
    setLatitudeStr(String(initialCoordsDraft.latitude));
    setLongitudeStr(String(initialCoordsDraft.longitude));
    if (typeof initialCoordsDraft.altitudeM === 'number') {
      setAltitudeStr(String(initialCoordsDraft.altitudeM));
    }
    setGpsAccuracyM(initialCoordsDraft.gpsAccuracyM);
    clearFieldError('latitude');
    clearFieldError('longitude');
    clearFieldError('altitudeM');
    setGpsError(null);
    setGpsStatus(
      initialCoordsDraft.gpsAccuracyM
        ? `Координаты с карты (GPS ±${initialCoordsDraft.gpsAccuracyM.toFixed(1)} м)`
        : 'Координаты перенесены с точки на карте',
    );
  }, [initialCoordsDraft]);

  useRegisterBackLayer(showPinMap, () => setShowPinMap(false), 'capture-pin-map');

  useEffect(() => {
    setAdvancedOpen(experienceLevel === 'pro');
  }, [experienceLevel]);

  const parsedLatitude = parseFiniteNumber(latitudeStr);
  const parsedLongitude = parseFiniteNumber(longitudeStr);
  const mapPreviewLat =
    parsedLatitude !== null && parsedLatitude >= -90 && parsedLatitude <= 90
      ? parsedLatitude
      : fallbackCoords.lat;
  const mapPreviewLon =
    parsedLongitude !== null && parsedLongitude >= -180 && parsedLongitude <= 180
      ? parsedLongitude
      : fallbackCoords.lon;

  const horizons: HorizonLayer[] = useMemo(
    () =>
      horizonDrafts.map(({ topCmStr, bottomCmStr, ...rest }) => {
        const parsedTop = parseFiniteNumber(topCmStr);
        const parsedBottom = parseFiniteNumber(bottomCmStr);
        return {
          ...rest,
          topCm: parsedTop !== null ? Math.round(parsedTop) : rest.topCm,
          bottomCm: parsedBottom !== null ? Math.round(parsedBottom) : rest.bottomCm,
        };
      }),
    [horizonDrafts],
  );

  const a1Horizon = horizons.find((h) => h.code === 'A1');
  const a1ThicknessCm = a1Horizon
    ? Math.max(5, a1Horizon.bottomCm - a1Horizon.topCm)
    : editingSample?.a1ThicknessCm ?? 35;
  const a1Caption = useMemo(
    () => formatA1Caption(horizons, a1ThicknessCm),
    [horizons, a1ThicknessCm],
  );

  const resolvedPlotR = resolvePlotRFactor(plot?.regionKey);
  const resolvedRegionKey = plot?.regionKey ?? `r:${resolvedPlotR}`;

  const parsedHumus = parseFiniteNumber(humusStr);
  const parsedSlopeDeg = parseFiniteNumber(slopeDegStr);
  const parsedSlopeLength = parseFiniteNumber(slopeLengthStr);
  const parsedCarbonatesDepth = parseFiniteNumber(carbonatesDepthStr);

  const usleState = useMemo((): {
    result: UsleComputationResult;
    error: { field: string; message: string } | null;
  } => {
    const rFactor = editingSample?.usle.rFactor ?? resolvedPlotR;
    const cFactorKey = editingSample?.usle.cFactorKey ?? 'winter_cereals';
    const cFactor = editingSample?.usle.cFactor ?? 0.15;
    const pFactorKey = editingSample?.usle.pFactorKey ?? 'contour';
    const pFactor = editingSample?.usle.pFactor ?? 0.55;

    const previewFallback = calculateUsle({
      regionKey: resolvedRegionKey,
      rFactor,
      granulometry,
      humusPct: editingSample?.humusPct ?? 5.2,
      slopeDeg: editingSample?.usle.slopeDeg ?? 2.0,
      slopeLengthM: editingSample?.usle.slopeLengthM ?? 100,
      cFactorKey,
      cFactor,
      pFactorKey,
      pFactor,
    });

    if (parsedHumus === null || parsedSlopeDeg === null || parsedSlopeLength === null) {
      return { result: previewFallback, error: null };
    }

    try {
      const computed = calculateUsle({
        regionKey: resolvedRegionKey,
        rFactor,
        granulometry,
        humusPct: parsedHumus,
        slopeDeg: parsedSlopeDeg,
        slopeLengthM: parsedSlopeLength,
        cFactorKey,
        cFactor,
        pFactorKey,
        pFactor,
      });
      return { result: computed, error: null };
    } catch (err) {
      const field =
        err instanceof SoilCalculationError ? err.field : 'slopeLengthM';
      return {
        result: previewFallback,
        error: {
          field,
          message:
            err instanceof Error
              ? err.message
              : 'Ошибка расчёта эрозии USLE и фактора LS.',
        },
      };
    }
  }, [
    resolvedRegionKey,
    resolvedPlotR,
    granulometry,
    parsedHumus,
    parsedSlopeDeg,
    parsedSlopeLength,
    editingSample,
  ]);

  const liveUsle = usleState.result;

  const diagnosisState = useMemo((): {
    result: DokuchaevResult;
    error: { field: string; message: string } | null;
  } => {
    const safeHumus =
      parsedHumus !== null && parsedHumus >= 0 && parsedHumus <= 100
        ? parsedHumus
        : editingSample?.humusPct ?? 5.2;

    const fallbackDiag = classifySoilDokuchaev({
      humusPct: editingSample?.humusPct ?? 5.2,
      a1ThicknessCm: 35,
      ph,
      granulometry,
      structure,
      effervescence,
      carbonatesDepthCm: null,
      hasPodzolDusting,
      isFloodplain,
      hasGleying,
      moistureState,
      usleLossTPerHaYr: liveUsle.soilLossTPerHaYr,
    });

    try {
      const computed = classifySoilDokuchaev({
        humusPct: safeHumus,
        a1ThicknessCm,
        ph,
        granulometry,
        structure,
        effervescence,
        carbonatesDepthCm:
          parsedCarbonatesDepth !== null ? Math.round(parsedCarbonatesDepth) : null,
        hasPodzolDusting,
        isFloodplain,
        hasGleying,
        moistureState,
        usleLossTPerHaYr: liveUsle.soilLossTPerHaYr,
      });
      return { result: computed, error: null };
    } catch (err) {
      return {
        result: fallbackDiag,
        error: {
          field: err instanceof SoilCalculationError ? err.field : 'humusPct',
          message:
            err instanceof Error
              ? err.message
              : 'Ошибка классификации почвы и расчёта бонитета.',
        },
      };
    }
  }, [
    parsedHumus,
    a1ThicknessCm,
    ph,
    granulometry,
    structure,
    effervescence,
    parsedCarbonatesDepth,
    hasPodzolDusting,
    isFloodplain,
    hasGleying,
    moistureState,
    liveUsle.soilLossTPerHaYr,
    editingSample?.humusPct,
  ]);

  const liveDiagnosis = diagnosisState.result;

  const mergedErrors = useMemo(() => {
    const out: Record<string, string> = { ...errors };
    if (usleState.error && !out[usleState.error.field]) {
      out[usleState.error.field] = usleState.error.message;
    }
    if (diagnosisState.error && !out[diagnosisState.error.field]) {
      out[diagnosisState.error.field] = diagnosisState.error.message;
    }
    return out;
  }, [errors, usleState.error, diagnosisState.error]);

  const fieldLabelForKey = (key: string): string => {
    if (key === 'title') return 'Название точки';
    if (key === 'latitude') return 'Широта (N)';
    if (key === 'longitude') return 'Долгота (E)';
    if (key === 'altitudeM') return 'Высота (м)';
    if (key === 'humusPct') return copy.humusLabel;
    if (key === 'moisturePct') return 'Влажность (%)';
    if (key === 'slopeDeg') return 'Уклон (°)';
    if (key === 'slopeLengthM') return 'Склон L (м)';
    if (key === 'carbonatesDepthCm') return 'Глубина карбонатов (см)';
    if (key.startsWith('horizon:')) return 'Горизонты профиля (см)';
    return key;
  };

  const errorFieldNames = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    Object.keys(mergedErrors).forEach((k) => {
      const label = fieldLabelForKey(k);
      if (!seen.has(label)) {
        seen.add(label);
        names.push(label);
      }
    });
    return names;
  }, [mergedErrors, copy.humusLabel]);

  const handleAcquireGps = async () => {
    setGpsLoading(true);
    setGpsError(null);
    setGpsStatus('Определение GPS-координат...');
    try {
      const pos = await getCurrentGpsPosition({
        enableHighAccuracy: true,
        timeout: 9000,
      });
      setLatitudeStr(String(Number(pos.latitude.toFixed(5))));
      setLongitudeStr(String(Number(pos.longitude.toFixed(5))));
      if (pos.altitude !== null) {
        setAltitudeStr(String(Math.round(pos.altitude)));
      }
      setGpsAccuracyM(Number(pos.accuracy.toFixed(1)));
      clearFieldError('latitude');
      clearFieldError('longitude');
      clearFieldError('altitudeM');
      setGpsStatus(`Точка зафиксирована (GPS ±${pos.accuracy.toFixed(1)} м)`);
    } catch (err) {
      const msg = formatDetailedError(err, 'GPS-сигнал недоступен');
      setGpsError(`${msg} Выберите точку вручную на карте.`);
      setGpsStatus(null);
      setShowPinMap(true);
    } finally {
      setGpsLoading(false);
    }
  };

  const handleApplyScanner = (result: VisionSoilAnalysis, photo: string) => {
    setPhotoDataUrl(photo);
    setMunsellCode(result.munsellCode);
    setHumusStr(String(result.humusMidpointPct));
    clearFieldError('humusPct');
    setStructure(result.visibleStructure);
    setMoistureState(result.moistureState);
    if (!notes.trim()) {
      setNotes(result.observation);
    } else {
      setNotes((prev) => `${prev}\n[Сканер ${result.munsellCode}]: ${result.observation}`);
    }
    setAiAutofilledFields(['munsellCode', 'humusPct', 'structure', 'moistureState', 'notes']);
    setDiagnosisSource('auto');
    setIsEditingSoilType(false);
    setScannerDraftNotice(
      `Черновик обновлён по фото: Munsell ${result.munsellCode}, гумус ~${result.humusMidpointPct.toFixed(1)}%. Сверьте поля ниже и сохраните пробу.`,
    );
  };

  const updateHorizonDraft = (id: string, patch: Partial<HorizonDraft>) => {
    setHorizonDrafts((prev) =>
      prev.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    );
  };

  const addHorizon = () => {
    const last = horizonDrafts[horizonDrafts.length - 1];
    const lastBottom = last ? parseFiniteNumber(last.bottomCmStr) ?? last.bottomCm : 0;
    const start = Math.max(0, Math.round(lastBottom));
    const end = Math.min(250, start + 25);
    setHorizonDrafts((prev) => [
      ...prev,
      {
        id: `h-${Date.now()}`,
        code: 'B',
        label: 'Новый горизонт',
        topCm: start,
        bottomCm: end,
        topCmStr: String(start),
        bottomCmStr: String(end),
        colorHex: DEFAULT_HORIZON_COLORS.B,
      },
    ]);
  };

  const removeHorizon = (id: string) => {
    if (horizonDrafts.length <= 1) return;
    setHorizonDrafts((prev) => prev.filter((h) => h.id !== id));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[`horizon:${id}:topCm`];
      delete next[`horizon:${id}:bottomCm`];
      return next;
    });
  };

  const validateSingleNumericField = (
    key: string,
    raw: string,
    opts: Parameters<typeof validateNumberField>[1],
    setter: (next: string) => void,
  ) => {
    const normalized = raw.trim().replace(/,/g, '.');
    if (normalized === '' && opts.required === false) {
      setter('');
      clearFieldError(key);
      return;
    }
    const check = validateNumberField(normalized, opts);
    if (check.error) {
      setErrors((prev) => ({ ...prev, [key]: check.error! }));
    } else if (check.value !== null) {
      setter(String(check.value));
      clearFieldError(key);
    }
  };

  const handleSaveSample = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSavedNotice(null);

    if (!canEdit) {
      setSaveError(
        'Для этого участка установлена роль «Наблюдатель» — добавление и изменение проб недоступны. Переключите участок в шапке сверху.',
      );
      return;
    }

    const nextErrors: Record<string, string> = {};
    const orderedKeys: string[] = [
      'title',
      'latitude',
      'longitude',
      'altitudeM',
      'humusPct',
      'moisturePct',
      'slopeDeg',
      'slopeLengthM',
      'carbonatesDepthCm',
    ];

    if (!title.trim()) {
      nextErrors.title = 'Обязательное поле «Название точки»: укажите наименование или номер.';
    }

    const latCheck = validateNumberField(latitudeStr, {
      label: 'Широта (N)',
      min: -90,
      max: 90,
      required: true,
    });
    if (latCheck.error || latCheck.value === null) {
      nextErrors.latitude = latCheck.error ?? 'Укажите корректную широту (-90..90).';
    }

    const lonCheck = validateNumberField(longitudeStr, {
      label: 'Долгота (E)',
      min: -180,
      max: 180,
      required: true,
    });
    if (lonCheck.error || lonCheck.value === null) {
      nextErrors.longitude = lonCheck.error ?? 'Укажите корректную долготу (-180..180).';
    }

    const altCheck = validateNumberField(altitudeStr, {
      label: 'Высота (м)',
      min: -500,
      max: 9000,
      unit: 'м',
      required: false,
    });
    if (altCheck.error) {
      nextErrors.altitudeM = altCheck.error;
    }

    const humusCheck = validateNumberField(humusStr, {
      label: copy.humusLabel,
      min: 0,
      max: 100,
      unit: '%',
      required: true,
    });
    if (humusCheck.error || humusCheck.value === null) {
      nextErrors.humusPct = humusCheck.error ?? 'Укажите запас перегноя от 0 до 100%.';
    }

    const moistureCheck = validateNumberField(moistureStr, {
      label: 'Влажность (%)',
      min: 0,
      max: 100,
      unit: '%',
      required: true,
    });
    if (moistureCheck.error || moistureCheck.value === null) {
      nextErrors.moisturePct = moistureCheck.error ?? 'Укажите влажность от 0 до 100%.';
    }

    const slopeDegCheck = validateNumberField(slopeDegStr, {
      label: 'Уклон (°)',
      min: 0,
      max: 90,
      unit: '°',
      required: true,
    });
    if (slopeDegCheck.error || slopeDegCheck.value === null) {
      nextErrors.slopeDeg = slopeDegCheck.error ?? 'Укажите уклон от 0 до 90°.';
    }

    const slopeLengthCheck = validateNumberField(slopeLengthStr, {
      label: 'Склон L (м)',
      min: 0,
      max: 2000,
      unit: 'м',
      required: true,
    });
    if (slopeLengthCheck.error || slopeLengthCheck.value === null) {
      nextErrors.slopeLengthM = slopeLengthCheck.error ?? 'Укажите длину склона от 0 до 2000 м.';
    }

    const carbCheck = validateNumberField(carbonatesDepthStr, {
      label: 'Глубина карбонатов (см)',
      min: 0,
      max: 500,
      unit: 'см',
      integer: true,
      required: false,
    });
    if (carbCheck.error) {
      nextErrors.carbonatesDepthCm = carbCheck.error;
    }

    let hasAdvancedError = Boolean(nextErrors.carbonatesDepthCm);
    const validatedHorizons: HorizonLayer[] = [];

    for (const h of horizonDrafts) {
      const topKey = `horizon:${h.id}:topCm`;
      const botKey = `horizon:${h.id}:bottomCm`;
      orderedKeys.push(topKey, botKey);

      const topCheck = validateNumberField(h.topCmStr, {
        label: `Верх ${h.code} (см)`,
        min: 0,
        max: 500,
        unit: 'см',
        integer: true,
        required: true,
      });
      const botCheck = validateNumberField(h.bottomCmStr, {
        label: `Низ ${h.code} (см)`,
        min: 1,
        max: 500,
        unit: 'см',
        integer: true,
        required: true,
      });

      if (topCheck.error || topCheck.value === null) {
        nextErrors[topKey] = topCheck.error ?? 'Укажите верхнюю границу горизонта.';
        hasAdvancedError = true;
      }
      if (botCheck.error || botCheck.value === null) {
        nextErrors[botKey] = botCheck.error ?? 'Укажите нижнюю границу горизонта.';
        hasAdvancedError = true;
      } else if (topCheck.value !== null && botCheck.value <= topCheck.value) {
        nextErrors[botKey] = `Нижняя граница (${botCheck.value} см) должна быть больше верхней (${topCheck.value} см).`;
        hasAdvancedError = true;
      }

      if (topCheck.value !== null && botCheck.value !== null && botCheck.value > topCheck.value) {
        validatedHorizons.push({
          id: h.id,
          code: h.code,
          label: h.label,
          topCm: topCheck.value,
          bottomCm: botCheck.value,
          colorHex: h.colorHex,
          munsellCode: h.munsellCode,
        });
      }
    }

    let computedUsle: UsleComputationResult | null = null;
    let computedDiagnosis: DokuchaevResult | null = null;

    if (
      humusCheck.value !== null &&
      slopeDegCheck.value !== null &&
      slopeLengthCheck.value !== null
    ) {
      try {
        computedUsle = calculateUsle({
          regionKey: resolvedRegionKey,
          rFactor: editingSample?.usle.rFactor ?? resolvedPlotR,
          granulometry,
          humusPct: humusCheck.value,
          slopeDeg: slopeDegCheck.value,
          slopeLengthM: slopeLengthCheck.value,
          cFactorKey: editingSample?.usle.cFactorKey ?? 'winter_cereals',
          cFactor: editingSample?.usle.cFactor ?? 0.15,
          pFactorKey: editingSample?.usle.pFactorKey ?? 'contour',
          pFactor: editingSample?.usle.pFactor ?? 0.55,
        });
      } catch (err) {
        const targetField =
          err instanceof SoilCalculationError ? err.field : 'slopeLengthM';
        nextErrors[targetField] =
          err instanceof Error
            ? err.message
            : 'Ошибка расчёта эрозии USLE и фактора LS.';
      }
    }

    if (computedUsle && humusCheck.value !== null) {
      const a1Layer = validatedHorizons.find((layer) => layer.code === 'A1');
      const finalA1 = a1Layer
        ? Math.max(1, a1Layer.bottomCm - a1Layer.topCm)
        : editingSample?.a1ThicknessCm ?? 35;
      try {
        computedDiagnosis = classifySoilDokuchaev({
          humusPct: humusCheck.value,
          a1ThicknessCm: finalA1,
          ph,
          granulometry,
          structure,
          effervescence,
          carbonatesDepthCm: carbCheck.value !== null ? Math.round(carbCheck.value) : null,
          hasPodzolDusting,
          isFloodplain,
          hasGleying,
          moistureState,
          usleLossTPerHaYr: computedUsle.soilLossTPerHaYr,
        });
      } catch (err) {
        const targetField =
          err instanceof SoilCalculationError ? err.field : 'humusPct';
        nextErrors[targetField] =
          err instanceof Error
            ? err.message
            : 'Ошибка расчёта классификации и бонитета почвы.';
      }
    }

    if (Object.keys(nextErrors).length > 0 || !computedUsle || !computedDiagnosis) {
      setErrors(nextErrors);
      if (hasAdvancedError) {
        setAdvancedOpen(true);
      }
      window.setTimeout(() => {
        scrollToFirstFieldError(orderedKeys, nextErrors, fieldRefs.current);
      }, 45);
      return;
    }

    setErrors({});
    setSaving(true);

    try {
      const lat = latCheck.value!;
      const lon = lonCheck.value!;
      const now = new Date().toISOString();
      let targetPlotId = plot?.id ?? '';

      if (!targetPlotId) {
        const autoPlotId = `plot-${Date.now()}`;
        await soilDb.plots.put({
          id: autoPlotId,
          userId: activeUserId,
          name: 'Мой полевой участок',
          locationLabel: settings?.institutionName || formatCoordsLabel(lat, lon),
          areaHa: 1.0,
          regionKey: inferRegionKeyFromCoords(lat, lon),
          description: 'Создано при записи первой пробы.',
          createdAt: now,
          updatedAt: now,
        });
        savePlotCoordinates(autoPlotId, lat, lon);
        await soilDb.settings.update('default', { activePlotId: autoPlotId });
        targetPlotId = autoPlotId;
      }

      const sortedHorizons = [...validatedHorizons].sort((a, b) => a.topCm - b.topCm);
      const finalA1Layer = sortedHorizons.find((layer) => layer.code === 'A1');
      const finalA1Thickness = finalA1Layer
        ? Math.max(1, finalA1Layer.bottomCm - finalA1Layer.topCm)
        : editingSample?.a1ThicknessCm ?? 35;

      const sample: SoilSample = {
        id: editingSample?.id ?? `sample-${Date.now()}`,
        plotId: targetPlotId,
        userId: editingSample?.userId ?? activeUserId,
        sampleNumber: editingSample?.sampleNumber ?? nextNumber,
        title: title.trim(),
        collectedAt: editingSample?.collectedAt ?? now,
        latitude: lat,
        longitude: lon,
        altitudeM: altCheck.value !== null ? altCheck.value : undefined,
        gpsAccuracyM,
        ph,
        humusPct: humusCheck.value!,
        moisturePct: moistureCheck.value!,
        moistureState,
        granulometry,
        a1ThicknessCm: finalA1Thickness,
        structure,
        effervescence,
        carbonatesDepthCm: carbCheck.value !== null ? Math.round(carbCheck.value) : null,
        hasPodzolDusting,
        isFloodplain,
        hasGleying,
        reliefPosition: reliefPosition.trim() || 'Полевая точка',
        vegetation: vegetation.trim() || 'Естественный покров / пашня',
        notes: notes.trim() || computedDiagnosis.summary,
        munsellCode,
        photoDataUrl,
        horizons: sortedHorizons,
        usle: {
          regionKey: computedUsle.regionKey,
          rFactor: computedUsle.rFactor,
          slopeDeg: computedUsle.slopeDeg,
          slopeLengthM: computedUsle.slopeLengthM,
          cFactorKey: computedUsle.cFactorKey,
          cFactor: computedUsle.cFactor,
          pFactorKey: computedUsle.pFactorKey,
          pFactor: computedUsle.pFactor,
          kFactor: computedUsle.kFactor,
          lsFactor: computedUsle.lsFactor,
          soilLossTPerHaYr: computedUsle.soilLossTPerHaYr,
          riskClass: computedUsle.riskClass,
        },
        diagnosis: {
          soilType:
            diagnosisSource === 'manual' && manualSoilType.trim()
              ? manualSoilType.trim()
              : computedDiagnosis.soilType,
          bonitetScore: computedDiagnosis.bonitetScore,
          confidence: computedDiagnosis.confidence,
          stampLabel: computedDiagnosis.stampLabel,
          stampTone: computedDiagnosis.stampTone,
          summary: computedDiagnosis.summary,
          source: diagnosisSource,
          matchedCriteria: computedDiagnosis.matchedCriteria,
        },
        aiAutofilledFields:
          aiAutofilledFields.length > 0 ? aiAutofilledFields : undefined,
        updatedAt: now,
        syncStatus: 'local',
      };

      await soilDb.samples.put(sample);
      await soilDb.plots.update(targetPlotId, { updatedAt: now });
      triggerBackgroundSupabaseSync();
      setSavedNotice(`Проба №${String(sample.sampleNumber).padStart(2, '0')} сохранена в базу.`);
      onClearEditing();
      onClearCoordsDraft?.();
      onNavigate('journal');
    } catch (err) {
      setSaveError(
        `Не удалось сохранить пробу: ${formatDetailedError(err, 'Ошибка записи в IndexedDB')}`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveSample} noValidate className="space-y-5">
      {!canEdit && (
        <section
          role="alert"
          className="rounded-instrument border border-status-warn bg-status-warn/10 p-4 text-xs text-ink-primary"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle size={16} className="mt-0.5 shrink-0 text-status-warn" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-bold">
                Общий участок «{plot?.name}» открыт в режиме «Наблюдатель»
              </div>
              <p className="text-ink-secondary">
                Вы можете изучать показатели, но сохранение новых или правка чужих проб отключены.
                Выберите другой участок сверху или попросите владельца выдать права «Редактор».
              </p>
            </div>
          </div>
        </section>
      )}
      {/* Input Mode Switcher (at the very top) */}
      <section className="atlas-surface p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="specimen-line">РЕЖИМ ВВОДА ПРОБЫ</div>
            <div className="mt-0.5 text-xs text-ink-secondary">
              {inputMode === 'manual'
                ? 'Прямой ввод полевых замеров — для хранения и расчёта без фото'
                : 'ИИ-Почвовед заполнит форму параметров как черновик по фото'}
            </div>
          </div>

          <div
            className="grid grid-cols-2 gap-1.5 rounded-instrument border border-hairline bg-recessed p-1 sm:w-auto"
            role="tablist"
            aria-label="Режим ввода новой пробы"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'manual'}
              onClick={() => setInputMode('manual')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[5px] px-3 text-xs font-semibold transition-colors ${
                inputMode === 'manual'
                  ? 'bg-pine text-ink-onPine'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <PencilLine size={14} strokeWidth={2} />
              <span>Вручную</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'ai_scanner'}
              onClick={() => setInputMode('ai_scanner')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[5px] px-3 text-xs font-semibold transition-colors ${
                inputMode === 'ai_scanner'
                  ? 'bg-pine text-ink-onPine'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Camera size={14} strokeWidth={2} />
              <span>Сканер по фото (ИИ)</span>
            </button>
          </div>
        </div>
      </section>

      {inputMode === 'ai_scanner' && (
        <SoilLensScanner
          settings={settings}
          experienceLevel={experienceLevel}
          initialPhotoDataUrl={photoDataUrl}
          onApplyResult={handleApplyScanner}
          onAskAiWithPhoto={onAskAiWithPhoto}
        />
      )}

      {scannerDraftNotice && (
        <div className="space-y-2 rounded-instrument border border-pine/45 bg-card px-4 py-3 text-xs text-ink-primary">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex min-w-0 flex-wrap items-center gap-2 font-medium">
              <Check size={15} strokeWidth={2} className="shrink-0 text-pine" />
              <span>{scannerDraftNotice}</span>
              <AiMarkedBadge />
            </span>
            {inputMode === 'ai_scanner' && (
              <button
                type="button"
                onClick={() => setInputMode('manual')}
                className="rounded-[5px] border border-pine/40 bg-recessed px-2.5 py-1 font-mono text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
              >
                Перейти к форме параметров →
              </button>
            )}
          </div>
          <AiDisclaimerNote compact />
        </div>
      )}

      {/* Header + Live Diagnosis */}
      <section className="atlas-surface min-w-0 p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="specimen-line">
                {editingSample
                  ? `РЕДАКТИРОВАНИЕ ПРОБЫ №${String(editingSample.sampleNumber).padStart(2, '0')}`
                  : `${copy.captureTitlePrefix}${String(nextNumber).padStart(2, '0')}`}
              </div>
              {diagnosisSource === 'auto' && <AiMarkedBadge />}
            </div>

            {isEditingSoilType ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={manualSoilType}
                  onChange={(e) => setManualSoilType(e.target.value)}
                  placeholder="Введите название почвы"
                  className="min-h-[40px] min-w-[220px] flex-1 rounded-instrument border border-hairline bg-recessed px-3 text-sm font-semibold text-ink-primary focus:border-pine focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (manualSoilType.trim()) {
                      setDiagnosisSource('manual');
                    }
                    setIsEditingSoilType(false);
                  }}
                  className="min-h-[40px] rounded-instrument bg-pine px-3 text-xs font-semibold text-ink-onPine"
                >
                  Сохранить название
                </button>
              </div>
            ) : (
              <h1 className="mt-1 break-words text-2xl font-bold text-ink-primary sm:text-3xl">
                {formatSoilTypeDisplay({
                  soilType:
                    diagnosisSource === 'manual' && manualSoilType.trim()
                      ? manualSoilType.trim()
                      : liveDiagnosis.soilType,
                  source: diagnosisSource,
                })}
              </h1>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1">
                {copy.bonitetLabel} {liveDiagnosis.bonitetScore}/100
                <HelpTip topic="bonitet" />
              </span>
              <span>·</span>
              <HelpTip
                topic="granulometry"
                inlineText={GRANULOMETRY_LABELS[granulometry]}
              />
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                {copy.usleLabel} {liveUsle.soilLossTPerHaYr.toFixed(2)} т/га·год
                <HelpTip topic="usle" />
              </span>
            </div>

            {diagnosisSource === 'manual' ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                <span>
                  Подтверждено вручную
                  {liveDiagnosis.matchedCriteria.length > 0
                    ? ` · признаки: ${liveDiagnosis.matchedCriteria.slice(0, 4).join('; ')}`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!manualSoilType.trim()) {
                      setManualSoilType(liveDiagnosis.soilType);
                    }
                    setIsEditingSoilType(true);
                  }}
                  className="font-semibold text-pine underline decoration-dotted"
                >
                  Изменить
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDiagnosisSource('auto');
                    setIsEditingSoilType(false);
                  }}
                  className="font-semibold text-ink-muted underline decoration-dotted hover:text-ink-primary"
                >
                  Авто (ИИ)
                </button>
              </div>
            ) : (
              <div className="mt-2.5 space-y-2">
                <AiDisclaimerNote compact />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setManualSoilType(liveDiagnosis.soilType);
                      setDiagnosisSource('manual');
                      setIsEditingSoilType(false);
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-instrument border border-pine/45 bg-recessed px-2.5 text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                  >
                    <Check size={12} strokeWidth={2} />
                    <span>Подтвердить название вручную</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setManualSoilType(liveDiagnosis.soilType);
                      setDiagnosisSource('manual');
                      setIsEditingSoilType(true);
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-instrument border border-hairline bg-recessed px-2.5 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
                  >
                    <PencilLine size={12} strokeWidth={1.8} />
                    <span>Указать своё</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge
              label={liveDiagnosis.stampLabel}
              tone={liveDiagnosis.stampTone}
            />
            {editingSample && (
              <button
                type="button"
                onClick={() => {
                  onClearEditing();
                  onNavigate('journal');
                }}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-instrument border border-hairline bg-paper px-3 text-xs font-medium text-ink-secondary"
              >
                <X size={15} strokeWidth={1.75} className="shrink-0" />
                <span>Отмена</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving || !canEdit}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-instrument bg-pine px-5 text-sm font-semibold text-ink-onPine transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <Save size={16} strokeWidth={2} />
              <span>{editingSample ? 'Сохранить изменения' : 'Добавить в дневник'}</span>
            </button>
          </div>
        </div>
        {(errorFieldNames.length > 0 || saveError) && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-instrument border border-status-danger/55 bg-recessed px-3.5 py-2.5 text-xs font-medium text-status-danger"
          >
            <AlertCircle size={15} strokeWidth={2} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1 space-y-0.5">
              {errorFieldNames.length > 0 && (
                <div>Исправьте поля: {errorFieldNames.join(', ')}</div>
              )}
              {saveError && <div>{saveError}</div>}
            </div>
          </div>
        )}
        {savedNotice && (
          <div className="mt-3 flex items-center gap-2 rounded-instrument border border-pine/40 bg-recessed px-3 py-2 font-mono text-xs text-pine">
            <Check size={14} strokeWidth={2} />
            <span>{savedNotice}</span>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {/* GPS & Metadata */}
          <div className="atlas-surface space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
              <span className="specimen-line">КООРДИНАТЫ И ПРИВЯЗКА ТОЧКИ</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={handleAcquireGps}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument bg-pine px-3 text-xs font-semibold text-ink-onPine disabled:opacity-60"
                >
                  {gpsLoading ? (
                    <Loader2 size={14} strokeWidth={2} className="animate-spin" />
                  ) : (
                    <Crosshair size={14} strokeWidth={2} />
                  )}
                  <span>Авто-GPS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPinMap((v) => !v)}
                  className="inline-flex min-h-[38px] items-center rounded-instrument border border-hairline bg-recessed px-3 text-xs font-medium text-ink-primary"
                >
                  {showPinMap ? 'Скрыть карту' : 'Пин на карте'}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                НАЗВАНИЕ ТОЧКИ / ГРЯДКИ
              </label>
              <input
                ref={(el) => {
                  fieldRefs.current.title = el;
                }}
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  clearFieldError('title');
                }}
                onBlur={() => {
                  if (!title.trim()) {
                    setErrors((prev) => ({
                      ...prev,
                      title: 'Обязательное поле «Название точки»: укажите наименование или номер.',
                    }));
                  }
                }}
                className={`min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-medium text-ink-primary focus:outline-none ${
                  mergedErrors.title
                    ? 'border-status-danger focus:border-status-danger'
                    : 'border-hairline focus:border-pine'
                }`}
              />
              <FieldError message={mergedErrors.title} />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  ШИРОТА (N)
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.latitude = el;
                  }}
                  type="text"
                  inputMode="decimal"
                  value={latitudeStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, {
                      decimal: true,
                      allowNegative: true,
                    });
                    if (next === null) return;
                    setLatitudeStr(next);
                    clearFieldError('latitude');
                  }}
                  onBlur={() =>
                    validateSingleNumericField(
                      'latitude',
                      latitudeStr,
                      { label: 'Широта (N)', min: -90, max: 90, required: true },
                      setLatitudeStr,
                    )
                  }
                  className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-2.5 text-xs font-semibold text-ink-primary focus:outline-none ${
                    mergedErrors.latitude
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={mergedErrors.latitude} />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  ДОЛГОТА (E)
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.longitude = el;
                  }}
                  type="text"
                  inputMode="decimal"
                  value={longitudeStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, {
                      decimal: true,
                      allowNegative: true,
                    });
                    if (next === null) return;
                    setLongitudeStr(next);
                    clearFieldError('longitude');
                  }}
                  onBlur={() =>
                    validateSingleNumericField(
                      'longitude',
                      longitudeStr,
                      { label: 'Долгота (E)', min: -180, max: 180, required: true },
                      setLongitudeStr,
                    )
                  }
                  className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-2.5 text-xs font-semibold text-ink-primary focus:outline-none ${
                    mergedErrors.longitude
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={mergedErrors.longitude} />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  ВЫСОТА (М)
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.altitudeM = el;
                  }}
                  type="text"
                  inputMode="decimal"
                  placeholder="необяз."
                  value={altitudeStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, {
                      decimal: true,
                      allowNegative: true,
                    });
                    if (next === null) return;
                    setAltitudeStr(next);
                    clearFieldError('altitudeM');
                  }}
                  onBlur={() =>
                    validateSingleNumericField(
                      'altitudeM',
                      altitudeStr,
                      { label: 'Высота (м)', min: -500, max: 9000, unit: 'м', required: false },
                      setAltitudeStr,
                    )
                  }
                  className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-2.5 text-xs font-semibold text-ink-primary focus:outline-none ${
                    mergedErrors.altitudeM
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={mergedErrors.altitudeM} />
              </div>
            </div>

            {gpsStatus && (
              <div className="font-mono text-[11px] text-pine">{gpsStatus}</div>
            )}
            {gpsError && (
              <div
                role="alert"
                className="flex items-start gap-1.5 rounded-instrument border border-status-danger/45 bg-recessed px-3 py-2 text-xs text-status-danger"
              >
                <AlertCircle size={14} strokeWidth={2} className="mt-0.5 shrink-0" />
                <span className="min-w-0 break-words">{gpsError}</span>
              </div>
            )}

            {showPinMap && (
              <MiniPinMap
                latitude={mapPreviewLat}
                longitude={mapPreviewLon}
                onChange={(lat, lon) => {
                  setLatitudeStr(String(lat));
                  setLongitudeStr(String(lon));
                  clearFieldError('latitude');
                  clearFieldError('longitude');
                }}
                onSelectLocation={(res) => {
                  setLatitudeStr(String(res.latitude));
                  setLongitudeStr(String(res.longitude));
                  clearFieldError('latitude');
                  clearFieldError('longitude');
                  setGpsError(null);
                  setGpsStatus(`Найдено: ${res.shortLabel} (R = ${res.rFactor})`);
                }}
              />
            )}
          </div>

          {/* Core Physical & Chemical Inputs */}
          <div className="atlas-surface space-y-4 p-5">
            <div>
              <VernierPhScale value={ph} onChange={setPh} />
              {copy.phFieldHint && (
                <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
                  {copy.phFieldHint}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 flex flex-wrap items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>{copy.humusLabel}</span>
                  <HelpTip topic="humus" />
                  {aiAutofilledFields.includes('humusPct') && <AiMarkedBadge />}
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.humusPct = el;
                  }}
                  type="text"
                  inputMode="decimal"
                  value={humusStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                    if (next === null) return;
                    setHumusStr(next);
                    clearFieldError('humusPct');
                    clearAiFieldMark('humusPct');
                  }}
                  onBlur={() =>
                    validateSingleNumericField(
                      'humusPct',
                      humusStr,
                      { label: copy.humusLabel, min: 0, max: 100, unit: '%', required: true },
                      setHumusStr,
                    )
                  }
                  className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                    mergedErrors.humusPct
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={mergedErrors.humusPct} />
                {copy.humusFieldHint && (
                  <p className="mt-1 text-[10px] leading-snug text-ink-muted">
                    {copy.humusFieldHint}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>ВЛАЖН. (%)</span>
                  <HelpTip topic="moisture" />
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.moisturePct = el;
                  }}
                  type="text"
                  inputMode="decimal"
                  value={moistureStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                    if (next === null) return;
                    setMoistureStr(next);
                    clearFieldError('moisturePct');
                  }}
                  onBlur={() =>
                    validateSingleNumericField(
                      'moisturePct',
                      moistureStr,
                      { label: 'Влажность (%)', min: 0, max: 100, unit: '%', required: true },
                      setMoistureStr,
                    )
                  }
                  className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                    mergedErrors.moisturePct
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={mergedErrors.moisturePct} />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>УКЛОН (°)</span>
                  <HelpTip topic="clinometer" />
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.slopeDeg = el;
                  }}
                  type="text"
                  inputMode="decimal"
                  value={slopeDegStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                    if (next === null) return;
                    setSlopeDegStr(next);
                    clearFieldError('slopeDeg');
                  }}
                  onBlur={() =>
                    validateSingleNumericField(
                      'slopeDeg',
                      slopeDegStr,
                      { label: 'Уклон (°)', min: 0, max: 90, unit: '°', required: true },
                      setSlopeDegStr,
                    )
                  }
                  className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                    mergedErrors.slopeDeg
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={mergedErrors.slopeDeg} />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>СКЛОН L (М)</span>
                  <HelpTip topic="ls_factor" />
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.slopeLengthM = el;
                  }}
                  type="text"
                  inputMode="decimal"
                  value={slopeLengthStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                    if (next === null) return;
                    setSlopeLengthStr(next);
                    clearFieldError('slopeLengthM');
                  }}
                  onBlur={() =>
                    validateSingleNumericField(
                      'slopeLengthM',
                      slopeLengthStr,
                      { label: 'Склон L (м)', min: 0, max: 2000, unit: 'м', required: true },
                      setSlopeLengthStr,
                    )
                  }
                  className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                    mergedErrors.slopeLengthM
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={mergedErrors.slopeLengthM} />
              </div>
            </div>

            <KachinskyRibbonPicker value={granulometry} onChange={setGranulometry} />

            {/* Moisture & Structure */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 flex flex-wrap items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>ПОЛЕВОЕ УВЛАЖНЕНИЕ</span>
                  <HelpTip topic="moisture" />
                  {aiAutofilledFields.includes('moistureState') && <AiMarkedBadge />}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(MOISTURE_LABELS) as MoistureState[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMoistureState(m);
                        clearAiFieldMark('moistureState');
                      }}
                      className={`min-h-[34px] rounded-instrument border px-2.5 text-xs ${
                        moistureState === m
                          ? 'border-pine bg-pine text-ink-onPine font-semibold'
                          : 'border-hairline bg-recessed text-ink-secondary'
                      }`}
                    >
                      {MOISTURE_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 flex flex-wrap items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>СТРУКТУРА ПОЧВЫ</span>
                  <HelpTip topic="structure" />
                  {aiAutofilledFields.includes('structure') && <AiMarkedBadge />}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(STRUCTURE_LABELS) as SoilStructure[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setStructure(st);
                        clearAiFieldMark('structure');
                      }}
                      className={`min-h-[34px] rounded-instrument border px-2.5 text-xs ${
                        structure === st
                          ? 'border-pine bg-pine text-ink-onPine font-semibold'
                          : 'border-hairline bg-recessed text-ink-secondary'
                      }`}
                    >
                      {STRUCTURE_LABELS[st]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                <span>ПОЛЕВЫЕ ЗАМЕТКИ</span>
                {aiAutofilledFields.includes('notes') && <AiMarkedBadge />}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  clearAiFieldMark('notes');
                }}
                placeholder="Что посажено сейчас, червороины, корка, наблюдения..."
                className="w-full rounded-instrument border border-hairline bg-recessed px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Live Cutaway + Collapsible Advanced Scientific Parameters */}
        <div className="min-w-0 space-y-5 lg:col-span-5">
          <div className="atlas-surface min-w-0 p-4 sm:p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                <Layers size={13} strokeWidth={1.75} className="shrink-0 text-pine" />
                <span>ЖИВОЙ РАЗРЕЗ ПРОФИЛЯ</span>
                <HelpTip topic="horizons" />
              </span>
              <span className="flex shrink-0 flex-wrap items-center gap-1 font-mono text-[10px] text-pine">
                <HelpTip
                  topic="a1_horizon"
                  inlineText={`A₁ = ${a1ThicknessCm} СМ`}
                />
                <span>·</span>
                <HelpTip topic="munsell" inlineText={munsellCode} />
                {aiAutofilledFields.includes('munsellCode') && <AiMarkedBadge />}
              </span>
            </div>
            <SoilProfileCutaway horizons={horizons} />
            <p className="mt-2.5 rounded-instrument border border-hairline bg-recessed px-3 py-2 text-xs font-medium text-ink-primary">
              {a1Caption.text}
            </p>
          </div>

          {/* Collapsible Advanced Scientific Panel for beginner/hobbyist */}
          <div className="atlas-surface min-w-0 overflow-hidden">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-recessed sm:px-5"
              aria-expanded={advancedOpen}
            >
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[10px] uppercase text-pine">
                  НАУЧНЫЕ ПАРАМЕТРЫ
                </div>
                <div className="text-xs font-bold text-ink-primary">
                  Расширенные научные параметры (горизонты A₀–G, HCl, SiO₂)
                </div>
              </div>
              <ChevronDown
                size={16}
                strokeWidth={1.75}
                className={`shrink-0 text-ink-muted transition-transform ${
                  advancedOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {advancedOpen && (
              <div className="space-y-4 border-t border-hairline p-4 sm:p-5">
                {/* Effervescence + Genetic Flags */}
                <div className="space-y-3">
                  <div>
                    <span className="mb-1.5 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                      <span>ВСКИПАНИЕ (HCl / УКСУС) И КАРБОНАТЫ (СМ)</span>
                      <HelpTip topic="effervescence" />
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'none', label: 'Нет' },
                          { id: 'weak', label: 'Слабое' },
                          { id: 'strong', label: 'Бурное' },
                        ] as const
                      ).map((ef) => (
                        <button
                          key={ef.id}
                          type="button"
                          onClick={() => setEffervescence(ef.id)}
                          className={`min-h-[36px] rounded-instrument border px-2.5 text-xs ${
                            effervescence === ef.id
                              ? 'border-pine bg-pine text-ink-onPine font-semibold'
                              : 'border-hairline bg-recessed text-ink-secondary'
                          }`}
                        >
                          {ef.label}
                        </button>
                      ))}
                      <input
                        ref={(el) => {
                          fieldRefs.current.carbonatesDepthCm = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        placeholder="см"
                        value={carbonatesDepthStr}
                        onChange={(e) => {
                          const next = sanitizeNumericDraft(e.target.value, {
                            decimal: false,
                          });
                          if (next === null) return;
                          setCarbonatesDepthStr(next);
                          clearFieldError('carbonatesDepthCm');
                        }}
                        onBlur={() =>
                          validateSingleNumericField(
                            'carbonatesDepthCm',
                            carbonatesDepthStr,
                            {
                              label: 'Глубина карбонатов (см)',
                              min: 0,
                              max: 500,
                              unit: 'см',
                              integer: true,
                              required: false,
                            },
                            setCarbonatesDepthStr,
                          )
                        }
                        className={`tabular-mono h-[36px] w-20 rounded-instrument border bg-recessed px-2 text-xs text-ink-primary focus:outline-none ${
                          mergedErrors.carbonatesDepthCm
                            ? 'border-status-danger focus:border-status-danger'
                            : 'border-hairline focus:border-pine'
                        }`}
                      />
                    </div>
                    <FieldError message={mergedErrors.carbonatesDepthCm} />
                  </div>

                  <div>
                    <span className="mb-1.5 block font-mono text-[10px] uppercase text-ink-muted">
                      ГЕНЕТИЧЕСКИЕ ПРИЗНАКИ
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setHasPodzolDusting((v) => !v)}
                          className={`min-h-[34px] rounded-instrument border px-2.5 text-xs ${
                            hasPodzolDusting
                              ? 'border-pine bg-recessed font-semibold text-pine'
                              : 'border-hairline bg-paper text-ink-secondary'
                          }`}
                        >
                          Присыпка SiO₂ (A₂)
                        </button>
                        <HelpTip topic="podzol" />
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setIsFloodplain((v) => !v)}
                          className={`min-h-[34px] rounded-instrument border px-2.5 text-xs ${
                            isFloodplain
                              ? 'border-pine bg-recessed font-semibold text-pine'
                              : 'border-hairline bg-paper text-ink-secondary'
                          }`}
                        >
                          Пойма / слоистость
                        </button>
                        <HelpTip topic="alluvial" />
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setHasGleying((v) => !v)}
                          className={`min-h-[34px] rounded-instrument border px-2.5 text-xs ${
                            hasGleying
                              ? 'border-pine bg-recessed font-semibold text-pine'
                              : 'border-hairline bg-paper text-ink-secondary'
                          }`}
                        >
                          Оглеение (G)
                        </button>
                        <HelpTip topic="gley" />
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                        РЕЛЬЕФ
                      </label>
                      <input
                        type="text"
                        value={reliefPosition}
                        onChange={(e) => setReliefPosition(e.target.value)}
                        className="min-h-[38px] w-full rounded-instrument border border-hairline bg-recessed px-2.5 text-xs text-ink-primary focus:border-pine focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                        РАСТИТЕЛЬНОСТЬ
                      </label>
                      <input
                        type="text"
                        value={vegetation}
                        onChange={(e) => setVegetation(e.target.value)}
                        className="min-h-[38px] w-full rounded-instrument border border-hairline bg-recessed px-2.5 text-xs text-ink-primary focus:border-pine focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Horizon Layers Editor */}
                <div className="border-t border-hairline pt-3">
                  <div className="flex items-center justify-between pb-2.5">
                    <span className="flex items-center gap-1.5 specimen-line">
                      <span>КОНСТРУКТОР ГОРИЗОНТОВ</span>
                      <HelpTip topic="horizons" />
                    </span>
                    <button
                      type="button"
                      onClick={addHorizon}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-instrument bg-pine px-2.5 text-xs font-semibold text-ink-onPine"
                    >
                      <Plus size={13} strokeWidth={2} />
                      <span>Слой</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {horizonDrafts.map((h) => {
                      const topKey = `horizon:${h.id}:topCm`;
                      const botKey = `horizon:${h.id}:bottomCm`;
                      return (
                        <div
                          key={h.id}
                          className="rounded-instrument border border-hairline bg-recessed p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1">
                              {HORIZON_CODES.map((code) => (
                                <button
                                  key={code}
                                  type="button"
                                  onClick={() =>
                                    updateHorizonDraft(h.id, {
                                      code,
                                      colorHex: DEFAULT_HORIZON_COLORS[code],
                                    })
                                  }
                                  className={`h-7 rounded-[4px] border px-2 font-mono text-[11px] font-bold ${
                                    h.code === code
                                      ? 'border-pine bg-pine text-ink-onPine'
                                      : 'border-hairline bg-card text-ink-secondary'
                                  }`}
                                >
                                  {code}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => removeHorizon(h.id)}
                              disabled={horizonDrafts.length <= 1}
                              className="text-ink-muted hover:text-status-danger disabled:opacity-30"
                              aria-label="Удалить горизонт"
                            >
                              <Trash2 size={14} strokeWidth={1.75} />
                            </button>
                          </div>

                          <div className="mt-2.5 grid grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={h.label}
                              onChange={(e) =>
                                updateHorizonDraft(h.id, { label: e.target.value })
                              }
                              className="col-span-12 min-h-[36px] min-w-0 rounded-instrument border border-hairline bg-card px-2.5 text-xs text-ink-primary focus:border-pine focus:outline-none sm:col-span-6"
                            />
                            <div className="col-span-6 sm:col-span-3">
                              <input
                                ref={(el) => {
                                  fieldRefs.current[topKey] = el;
                                }}
                                type="text"
                                inputMode="numeric"
                                value={h.topCmStr}
                                onChange={(e) => {
                                  const next = sanitizeNumericDraft(e.target.value, {
                                    decimal: false,
                                  });
                                  if (next === null) return;
                                  updateHorizonDraft(h.id, { topCmStr: next });
                                  clearFieldError(topKey);
                                }}
                                aria-label={`Верх горизонта ${h.code} (см)`}
                                className={`tabular-mono min-h-[36px] w-full min-w-0 rounded-instrument border bg-card px-2 text-xs text-ink-primary focus:outline-none ${
                                  mergedErrors[topKey]
                                    ? 'border-status-danger focus:border-status-danger'
                                    : 'border-hairline focus:border-pine'
                                }`}
                              />
                              <FieldError message={mergedErrors[topKey]} />
                            </div>
                            <div className="col-span-6 sm:col-span-3">
                              <input
                                ref={(el) => {
                                  fieldRefs.current[botKey] = el;
                                }}
                                type="text"
                                inputMode="numeric"
                                value={h.bottomCmStr}
                                onChange={(e) => {
                                  const next = sanitizeNumericDraft(e.target.value, {
                                    decimal: false,
                                  });
                                  if (next === null) return;
                                  updateHorizonDraft(h.id, { bottomCmStr: next });
                                  clearFieldError(botKey);
                                }}
                                aria-label={`Низ горизонта ${h.code} (см)`}
                                className={`tabular-mono min-h-[36px] w-full min-w-0 rounded-instrument border bg-card px-2 text-xs text-ink-primary focus:outline-none ${
                                  mergedErrors[botKey]
                                    ? 'border-status-danger focus:border-status-danger'
                                    : 'border-hairline focus:border-pine'
                                }`}
                              />
                              <FieldError message={mergedErrors[botKey]} />
                            </div>
                          </div>

                          <div className="mt-2 flex items-center gap-1.5">
                            {HORIZON_COLOR_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => updateHorizonDraft(h.id, { colorHex: hex })}
                                aria-label={`Цвет ${hex}`}
                                style={{ backgroundColor: hex }}
                                className={`h-5 w-5 rounded-[3px] border ${
                                  h.colorHex === hex
                                    ? 'scale-110 border-pine ring-1 ring-pine'
                                    : 'border-black/25'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Submit + Validation Summary Bar */}
      <section className="atlas-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 flex-1">
          {errorFieldNames.length > 0 || saveError ? (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs font-medium text-status-danger"
            >
              <AlertCircle size={15} strokeWidth={2} className="mt-0.5 shrink-0" />
              <div className="min-w-0 space-y-0.5">
                {errorFieldNames.length > 0 && (
                  <div>Исправьте поля: {errorFieldNames.join(', ')}</div>
                )}
                {saveError && <div>{saveError}</div>}
              </div>
            </div>
          ) : (
            <div className="text-xs text-ink-secondary">
              Проверьте замеры и сохраните пробу в полевой журнал.
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {editingSample && (
            <button
              type="button"
              onClick={() => {
                onClearEditing();
                onNavigate('journal');
              }}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-instrument border border-hairline bg-paper px-3 text-xs font-medium text-ink-secondary"
            >
              <X size={15} strokeWidth={1.75} className="shrink-0" />
              <span>Отмена</span>
            </button>
          )}
          <button
            type="submit"
            disabled={saving || !canEdit}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-instrument bg-pine px-5 text-sm font-semibold text-ink-onPine transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <Save size={16} strokeWidth={2} />
            <span>{editingSample ? 'Сохранить изменения' : 'Добавить в дневник'}</span>
          </button>
        </div>
      </section>
    </form>
  );
};
