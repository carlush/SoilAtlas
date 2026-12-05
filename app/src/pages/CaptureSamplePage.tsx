import React, { useEffect, useMemo, useState } from 'react';
import {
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
import { StatusBadge } from '@/components/brand/StatusBadge';
import { HelpTip } from '@/components/help/HelpTip';
import { KachinskyRibbonPicker } from '@/components/instruments/KachinskyRibbonPicker';
import { SoilProfileCutaway } from '@/components/instruments/SoilProfileCutaway';
import { VernierPhScale } from '@/components/instruments/VernierPhScale';
import { MiniPinMap } from '@/components/map/MiniPinMap';
import { SoilLensScanner } from '@/components/scanner/SoilLensScanner';
import { soilDb } from '@/db/soilDb';
import { classifySoilDokuchaev } from '@/science/dokuchaevClassifier';
import {
  calculateUsle,
  resolvePlotRFactor,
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
import { getLevelCopy } from '@/utils/levelLabels';
import {
  GRANULOMETRY_LABELS,
  MOISTURE_LABELS,
  STRUCTURE_LABELS,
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

function createDefaultHorizons(): HorizonLayer[] {
  return [
    { id: 'new-a0', code: 'A0', label: 'Дернина / опад', topCm: 0, bottomCm: 4, colorHex: '#4E4436' },
    { id: 'new-a1', code: 'A1', label: 'Гумусовый', topCm: 4, bottomCm: 44, colorHex: '#2C2722' },
    { id: 'new-b', code: 'B', label: 'Иллювиальный', topCm: 44, bottomCm: 84, colorHex: '#735338' },
    { id: 'new-c', code: 'C', label: 'Материнская порода', topCm: 84, bottomCm: 120, colorHex: '#B1966C' },
  ];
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
  const [latitude, setLatitude] = useState(fallbackCoords.lat);
  const [longitude, setLongitude] = useState(fallbackCoords.lon);
  const [altitudeM, setAltitudeM] = useState<number>(fallbackCoords.alt);
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | undefined>(
    fallbackCoords.acc,
  );
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(
    initialCoordsDraft
      ? initialCoordsDraft.gpsAccuracyM
        ? `Координаты с карты (GPS ±${initialCoordsDraft.gpsAccuracyM.toFixed(1)} м)`
        : 'Координаты перенесены с точки на карте'
      : null,
  );
  const [showPinMap, setShowPinMap] = useState(false);

  useEffect(() => {
    if (!initialCoordsDraft) return;
    setLatitude(initialCoordsDraft.latitude);
    setLongitude(initialCoordsDraft.longitude);
    if (typeof initialCoordsDraft.altitudeM === 'number') {
      setAltitudeM(initialCoordsDraft.altitudeM);
    }
    setGpsAccuracyM(initialCoordsDraft.gpsAccuracyM);
    setGpsStatus(
      initialCoordsDraft.gpsAccuracyM
        ? `Координаты с карты (GPS ±${initialCoordsDraft.gpsAccuracyM.toFixed(1)} м)`
        : 'Координаты перенесены с точки на карте',
    );
  }, [initialCoordsDraft]);

  useRegisterBackLayer(showPinMap, () => setShowPinMap(false), 'capture-pin-map');

  const [ph, setPh] = useState(editingSample?.ph ?? 6.1);
  const [humusPct, setHumusPct] = useState(editingSample?.humusPct ?? 5.2);
  const [moisturePct, setMoisturePct] = useState(editingSample?.moisturePct ?? 24);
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
  const [carbonatesDepthCm, setCarbonatesDepthCm] = useState<string>(
    editingSample?.carbonatesDepthCm ? String(editingSample.carbonatesDepthCm) : '',
  );
  const [hasPodzolDusting, setHasPodzolDusting] = useState(
    editingSample?.hasPodzolDusting ?? false,
  );
  const [isFloodplain, setIsFloodplain] = useState(
    editingSample?.isFloodplain ?? false,
  );
  const [hasGleying, setHasGleying] = useState(editingSample?.hasGleying ?? false);

  const [slopeDeg, setSlopeDeg] = useState(editingSample?.usle.slopeDeg ?? 2.0);
  const [slopeLengthM, setSlopeLengthM] = useState(
    editingSample?.usle.slopeLengthM ?? 100,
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
  const [horizons, setHorizons] = useState<HorizonLayer[]>(
    editingSample?.horizons ?? createDefaultHorizons(),
  );
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(
    experienceLevel === 'pro',
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setAdvancedOpen(experienceLevel === 'pro');
  }, [experienceLevel]);

  const a1Horizon = horizons.find((h) => h.code === 'A1');
  const a1ThicknessCm = a1Horizon
    ? Math.max(5, a1Horizon.bottomCm - a1Horizon.topCm)
    : editingSample?.a1ThicknessCm ?? 35;

  const resolvedPlotR = resolvePlotRFactor(plot?.regionKey);
  const resolvedRegionKey = plot?.regionKey ?? `r:${resolvedPlotR}`;

  const liveUsle = useMemo(
    () =>
      calculateUsle({
        regionKey: resolvedRegionKey,
        rFactor: editingSample?.usle.rFactor ?? resolvedPlotR,
        granulometry,
        humusPct,
        slopeDeg,
        slopeLengthM,
        cFactorKey: editingSample?.usle.cFactorKey ?? 'winter_cereals',
        cFactor: editingSample?.usle.cFactor ?? 0.15,
        pFactorKey: editingSample?.usle.pFactorKey ?? 'contour',
        pFactor: editingSample?.usle.pFactor ?? 0.55,
      }),
    [resolvedRegionKey, resolvedPlotR, granulometry, humusPct, slopeDeg, slopeLengthM, editingSample],
  );

  const liveDiagnosis = useMemo(
    () =>
      classifySoilDokuchaev({
        humusPct,
        a1ThicknessCm,
        ph,
        granulometry,
        structure,
        effervescence,
        carbonatesDepthCm: carbonatesDepthCm
          ? Number.parseInt(carbonatesDepthCm, 10) || null
          : null,
        hasPodzolDusting,
        isFloodplain,
        hasGleying,
        moistureState,
        usleLossTPerHaYr: liveUsle.soilLossTPerHaYr,
      }),
    [
      humusPct,
      a1ThicknessCm,
      ph,
      granulometry,
      structure,
      effervescence,
      carbonatesDepthCm,
      hasPodzolDusting,
      isFloodplain,
      hasGleying,
      moistureState,
      liveUsle.soilLossTPerHaYr,
    ],
  );

  const handleAcquireGps = async () => {
    setGpsLoading(true);
    setGpsStatus('Определение GPS-координат...');
    try {
      const pos = await getCurrentGpsPosition({
        enableHighAccuracy: true,
        timeout: 9000,
      });
      setLatitude(Number(pos.latitude.toFixed(5)));
      setLongitude(Number(pos.longitude.toFixed(5)));
      if (pos.altitude !== null) {
        setAltitudeM(Math.round(pos.altitude));
      }
      setGpsAccuracyM(Number(pos.accuracy.toFixed(1)));
      setGpsStatus(`Точка зафиксирована (GPS ±${pos.accuracy.toFixed(1)} м)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GPS-сигнал недоступен';
      setGpsStatus(`${msg} Выберите точку вручную на карте.`);
      setShowPinMap(true);
    } finally {
      setGpsLoading(false);
    }
  };

  const handleApplyScanner = (result: VisionSoilAnalysis, photo: string) => {
    setPhotoDataUrl(photo);
    setMunsellCode(result.munsellCode);
    setHumusPct(result.humusMidpointPct);
    setStructure(result.visibleStructure);
    setMoistureState(result.moistureState);
    if (!notes.trim()) {
      setNotes(result.observation);
    } else {
      setNotes((prev) => `${prev}\n[Сканер ${result.munsellCode}]: ${result.observation}`);
    }
    setScannerDraftNotice(
      `Черновик обновлён по фото: Munsell ${result.munsellCode}, гумус ~${result.humusMidpointPct.toFixed(1)}%. Проверьте форму ниже и сохраните пробу.`,
    );
  };

  const updateHorizon = (id: string, patch: Partial<HorizonLayer>) => {
    setHorizons((prev) =>
      prev.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    );
  };

  const addHorizon = () => {
    const last = horizons[horizons.length - 1];
    const start = last ? last.bottomCm : 0;
    const end = Math.min(160, start + 25);
    setHorizons((prev) => [
      ...prev,
      {
        id: `h-${Date.now()}`,
        code: 'B',
        label: 'Новый горизонт',
        topCm: start,
        bottomCm: end,
        colorHex: DEFAULT_HORIZON_COLORS.B,
      },
    ]);
  };

  const removeHorizon = (id: string) => {
    if (horizons.length <= 1) return;
    setHorizons((prev) => prev.filter((h) => h.id !== id));
  };

  const handleSaveSample = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const now = new Date().toISOString();
      let targetPlotId = plot?.id ?? '';

      if (!targetPlotId) {
        const autoPlotId = `plot-${Date.now()}`;
        await soilDb.plots.put({
          id: autoPlotId,
          userId: activeUserId,
          name: 'Мой полевой участок',
          locationLabel: settings?.institutionName || formatCoordsLabel(latitude, longitude),
          areaHa: 1.0,
          regionKey: inferRegionKeyFromCoords(latitude, longitude),
          description: 'Создано при записи первой пробы.',
          createdAt: now,
          updatedAt: now,
        });
        savePlotCoordinates(autoPlotId, latitude, longitude);
        await soilDb.settings.update('default', { activePlotId: autoPlotId });
        targetPlotId = autoPlotId;
      }

      const sortedHorizons = [...horizons].sort((a, b) => a.topCm - b.topCm);
      const sample: SoilSample = {
        id: editingSample?.id ?? `sample-${Date.now()}`,
        plotId: targetPlotId,
        userId: editingSample?.userId ?? activeUserId,
        sampleNumber: editingSample?.sampleNumber ?? nextNumber,
        title: title.trim() || `Точка №${nextNumber}`,
        collectedAt: editingSample?.collectedAt ?? now,
        latitude,
        longitude,
        altitudeM,
        gpsAccuracyM,
        ph,
        humusPct,
        moisturePct,
        moistureState,
        granulometry,
        a1ThicknessCm,
        structure,
        effervescence,
        carbonatesDepthCm: carbonatesDepthCm
          ? Number.parseInt(carbonatesDepthCm, 10) || null
          : null,
        hasPodzolDusting,
        isFloodplain,
        hasGleying,
        reliefPosition: reliefPosition.trim() || 'Полевая точка',
        vegetation: vegetation.trim() || 'Естественный покров / пашня',
        notes: notes.trim() || liveDiagnosis.summary,
        munsellCode,
        photoDataUrl,
        horizons: sortedHorizons,
        usle: {
          regionKey: liveUsle.regionKey,
          rFactor: liveUsle.rFactor,
          slopeDeg: liveUsle.slopeDeg,
          slopeLengthM: liveUsle.slopeLengthM,
          cFactorKey: liveUsle.cFactorKey,
          cFactor: liveUsle.cFactor,
          pFactorKey: liveUsle.pFactorKey,
          pFactor: liveUsle.pFactor,
          kFactor: liveUsle.kFactor,
          lsFactor: liveUsle.lsFactor,
          soilLossTPerHaYr: liveUsle.soilLossTPerHaYr,
          riskClass: liveUsle.riskClass,
        },
        diagnosis: {
          soilType: liveDiagnosis.soilType,
          bonitetScore: liveDiagnosis.bonitetScore,
          confidence: liveDiagnosis.confidence,
          stampLabel: liveDiagnosis.stampLabel,
          stampTone: liveDiagnosis.stampTone,
          summary: liveDiagnosis.summary,
        },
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
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveSample} className="space-y-5">
      {/* Input Mode Switcher (at the very top) */}
      <section className="atlas-surface p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="specimen-line">РЕЖИМ ВВОДА ПРОБЫ</div>
            <div className="mt-0.5 text-xs text-ink-secondary">
              {inputMode === 'manual'
                ? 'Прямой ввод полевых замеров — для хранения и расчёта без фото'
                : 'Нейросеть или Vision AI заполнит форму параметров как черновик по фото'}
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-instrument border border-pine/45 bg-card px-4 py-2.5 text-xs text-ink-primary">
          <span className="flex items-center gap-2 font-medium">
            <Check size={15} strokeWidth={2} className="shrink-0 text-pine" />
            <span>{scannerDraftNotice}</span>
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
      )}

      {/* Header + Live Diagnosis */}
      <section className="atlas-surface min-w-0 p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="specimen-line">
              {editingSample
                ? `РЕДАКТИРОВАНИЕ ПРОБЫ №${String(editingSample.sampleNumber).padStart(2, '0')}`
                : `${copy.captureTitlePrefix}${String(nextNumber).padStart(2, '0')}`}
            </div>
            <h1 className="mt-1 break-words text-2xl font-bold text-ink-primary sm:text-3xl">
              {liveDiagnosis.soilType}
            </h1>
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
              disabled={saving}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-instrument bg-pine px-5 text-sm font-semibold text-ink-onPine transition-transform active:scale-[0.98]"
            >
              <Save size={16} strokeWidth={2} />
              <span>{editingSample ? 'Сохранить изменения' : 'Записать в дневник'}</span>
            </button>
          </div>
        </div>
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
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm font-medium text-ink-primary focus:border-pine focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  ШИРОТА (N)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={latitude}
                  onChange={(e) => setLatitude(Number(e.target.value) || 0)}
                  className="tabular-mono min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-2.5 text-xs font-semibold text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  ДОЛГОТА (E)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={longitude}
                  onChange={(e) => setLongitude(Number(e.target.value) || 0)}
                  className="tabular-mono min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-2.5 text-xs font-semibold text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  ВЫСОТА (М)
                </label>
                <input
                  type="number"
                  value={altitudeM}
                  onChange={(e) => setAltitudeM(Number(e.target.value) || 0)}
                  className="tabular-mono min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-2.5 text-xs font-semibold text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
            </div>

            {gpsStatus && (
              <div className="font-mono text-[11px] text-pine">{gpsStatus}</div>
            )}

            {showPinMap && (
              <MiniPinMap
                latitude={latitude}
                longitude={longitude}
                onChange={(lat, lon) => {
                  setLatitude(lat);
                  setLongitude(lon);
                }}
                onSelectLocation={(res) => {
                  setLatitude(res.latitude);
                  setLongitude(res.longitude);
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

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>{copy.humusLabel}</span>
                  <HelpTip topic="humus" />
                </label>
                <input
                  type="number"
                  min={0.2}
                  max={18}
                  step={0.1}
                  value={humusPct}
                  onChange={(e) => setHumusPct(Number(e.target.value) || 0.2)}
                  className="tabular-mono min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm font-semibold text-ink-primary focus:border-pine focus:outline-none"
                />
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
                  type="number"
                  min={2}
                  max={95}
                  step={1}
                  value={moisturePct}
                  onChange={(e) => setMoisturePct(Number(e.target.value) || 5)}
                  className="tabular-mono min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm font-semibold text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>УКЛОН (°)</span>
                  <HelpTip topic="clinometer" />
                </label>
                <input
                  type="number"
                  min={0}
                  max={45}
                  step={0.5}
                  value={slopeDeg}
                  onChange={(e) => setSlopeDeg(Number(e.target.value) || 0)}
                  className="tabular-mono min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm font-semibold text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>СКЛОН λ (М)</span>
                  <HelpTip topic="ls_factor" />
                </label>
                <input
                  type="number"
                  min={5}
                  max={1000}
                  step={5}
                  value={slopeLengthM}
                  onChange={(e) => setSlopeLengthM(Number(e.target.value) || 20)}
                  className="tabular-mono min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm font-semibold text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
            </div>

            <KachinskyRibbonPicker value={granulometry} onChange={setGranulometry} />

            {/* Moisture & Structure */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>ПОЛЕВОЕ УВЛАЖНЕНИЕ</span>
                  <HelpTip topic="moisture" />
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(MOISTURE_LABELS) as MoistureState[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMoistureState(m)}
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
                <span className="mb-1.5 flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                  <span>СТРУКТУРА ПОЧВЫ</span>
                  <HelpTip topic="structure" />
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(STRUCTURE_LABELS) as SoilStructure[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStructure(st)}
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
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                ПОЛЕВЫЕ ЗАМЕТКИ
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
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
              <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-pine">
                <HelpTip
                  topic="a1_horizon"
                  inlineText={`A₁ = ${a1ThicknessCm} СМ`}
                />
                <span>·</span>
                <HelpTip topic="munsell" inlineText={munsellCode} />
              </span>
            </div>
            <SoilProfileCutaway horizons={horizons} />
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
                        type="number"
                        placeholder="см"
                        value={carbonatesDepthCm}
                        onChange={(e) => setCarbonatesDepthCm(e.target.value)}
                        className="tabular-mono h-[36px] w-20 rounded-instrument border border-hairline bg-recessed px-2 text-xs text-ink-primary focus:border-pine focus:outline-none"
                      />
                    </div>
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
                    {horizons.map((h) => (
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
                                  updateHorizon(h.id, {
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
                            disabled={horizons.length <= 1}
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
                            onChange={(e) => updateHorizon(h.id, { label: e.target.value })}
                            className="col-span-12 min-h-[36px] min-w-0 rounded-instrument border border-hairline bg-card px-2.5 text-xs text-ink-primary focus:border-pine focus:outline-none sm:col-span-6"
                          />
                          <input
                            type="number"
                            min={0}
                            max={200}
                            value={h.topCm}
                            onChange={(e) =>
                              updateHorizon(h.id, { topCm: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="tabular-mono col-span-6 min-h-[36px] min-w-0 rounded-instrument border border-hairline bg-card px-2 text-xs text-ink-primary focus:border-pine focus:outline-none sm:col-span-3"
                          />
                          <input
                            type="number"
                            min={1}
                            max={250}
                            value={h.bottomCm}
                            onChange={(e) =>
                              updateHorizon(h.id, {
                                bottomCm: Math.max(h.topCm + 1, Number(e.target.value) || 10),
                              })
                            }
                            className="tabular-mono col-span-6 min-h-[36px] min-w-0 rounded-instrument border border-hairline bg-card px-2 text-xs text-ink-primary focus:border-pine focus:outline-none sm:col-span-3"
                          />
                        </div>

                        <div className="mt-2 flex items-center gap-1.5">
                          {HORIZON_COLOR_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => updateHorizon(h.id, { colorHex: hex })}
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
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  );
};
