import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  FlaskConical,
  Layers,
  Mountain,
  Scale,
} from 'lucide-react';
import {
  AiDisclaimerNote,
  AiMarkedBadge,
  formatSoilTypeDisplay,
} from '@/components/brand/AiMark';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { ClassificationSourcesCard } from '@/components/help/ClassificationSourcesCard';
import { HelpTip } from '@/components/help/HelpTip';
import { FieldClinometer } from '@/components/instruments/FieldClinometer';
import { FieldHandbookPanel } from '@/components/instruments/FieldHandbookPanel';
import { KachinskyRibbonPicker } from '@/components/instruments/KachinskyRibbonPicker';
import { SoilProfileCutaway } from '@/components/instruments/SoilProfileCutaway';
import { VernierPhScale } from '@/components/instruments/VernierPhScale';
import { FieldError } from '@/components/ui/FieldError';
import { classifySoilDokuchaev } from '@/science/dokuchaevClassifier';
import { formatA1Caption } from '@/science/horizonUtils';
import {
  CROP_SPECS,
  calculateFertilizerPlan,
  type CropKey,
} from '@/science/fertilizerCalculator';
import { KACHINSKY_BY_ID } from '@/science/kachinskyTable';
import {
  COVER_C_PRESETS,
  PRACTICE_P_PRESETS,
  calculateUsle,
  clampRFactor,
  encodePlotRegionKey,
  resolvePlotRFactor,
} from '@/science/usleCalculator';
import {
  estimateRFactorByCoords,
  getPlotCoordinates,
} from '@/services/geolocation';
import { getLevelCopy } from '@/utils/levelLabels';
import {
  SoilCalculationError,
  parseFiniteNumber,
  sanitizeNumericDraft,
  validateNumberField,
} from '@/utils/numericInput';
import type {
  EffervescenceLevel,
  ExperienceLevel,
  GranulometryType,
  HorizonLayer,
  Plot,
  SoilSample,
  SoilStructure,
} from '@/types/soil';
import { STRUCTURE_LABELS } from '@/types/soil';

export type InstrumentTab = 'usle' | 'classifier' | 'npk' | 'handbook';

interface InstrumentsPageProps {
  plot: Plot | null;
  samples: SoilSample[];
  experienceLevel: ExperienceLevel;
  defaultAreaUnit?: 'ha' | 'sotka';
  requestedSubTab?: InstrumentTab | null;
  onClearRequestedSubTab?: () => void;
  onOpenGlossary?: () => void;
}

export const InstrumentsPage: React.FC<InstrumentsPageProps> = ({
  plot,
  samples,
  experienceLevel,
  defaultAreaUnit,
  requestedSubTab,
  onClearRequestedSubTab,
  onOpenGlossary,
}) => {
  const seed = samples[0];
  const copy = getLevelCopy(experienceLevel);
  const [subTab, setSubTab] = useState<InstrumentTab>(requestedSubTab ?? 'usle');
  const [advancedUsleOpen, setAdvancedUsleOpen] = useState<boolean>(
    experienceLevel === 'pro',
  );

  useEffect(() => {
    if (!requestedSubTab) return;
    setSubTab(requestedSubTab);
    onClearRequestedSubTab?.();
  }, [requestedSubTab, onClearRequestedSubTab]);

  useEffect(() => {
    setAdvancedUsleOpen(experienceLevel === 'pro');
  }, [experienceLevel]);

  const highlightSotka = experienceLevel !== 'pro';

  // Interactive Lab Bench State (initialized from first sample of active plot)
  const [ph, setPh] = useState<number>(seed?.ph ?? 6.2);
  const [humusStr, setHumusStr] = useState<string>(String(seed?.humusPct ?? 6.8));
  const [a1ThicknessStr, setA1ThicknessStr] = useState<string>(
    String(seed?.a1ThicknessCm ?? 54),
  );
  const [granulometry, setGranulometry] = useState<GranulometryType>(
    seed?.granulometry ?? 'medium_loam',
  );
  const [structure, setStructure] = useState<SoilStructure>(
    seed?.structure ?? 'granular',
  );
  const [effervescence, setEffervescence] = useState<EffervescenceLevel>(
    seed?.effervescence ?? 'none',
  );
  const [hasPodzolDusting, setHasPodzolDusting] = useState<boolean>(
    seed?.hasPodzolDusting ?? false,
  );

  // USLE + Clinometer State
  const [clinometerDeg, setClinometerDeg] = useState<number>(
    seed?.usle.slopeDeg ?? 7.5,
  );
  const [usleSlopeDeg, setUsleSlopeDeg] = useState<number>(
    seed?.usle.slopeDeg ?? 7.5,
  );
  const [slopeLengthStr, setSlopeLengthStr] = useState<string>(
    String(seed?.usle.slopeLengthM ?? 120),
  );
  const initialR = seed?.usle.rFactor ?? resolvePlotRFactor(plot?.regionKey);
  const [rFactorValue, setRFactorValue] = useState<number>(initialR);
  const [rFactorStr, setRFactorStr] = useState<string>(String(initialR));
  const [loadedCoords, setLoadedCoords] = useState<{ lat: number; lon: number } | null>(
    seed ? { lat: seed.latitude, lon: seed.longitude } : null,
  );
  const [coverKey, setCoverKey] = useState<string>('winter_cereals');
  const [practiceKey, setPracticeKey] = useState<string>('contour');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearInstrError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  useEffect(() => {
    const nextR = seed?.usle.rFactor ?? resolvePlotRFactor(plot?.regionKey);
    setRFactorValue(nextR);
    setRFactorStr(String(nextR));
    clearInstrError('rFactor');
    setLoadedCoords(seed ? { lat: seed.latitude, lon: seed.longitude } : null);
  }, [plot?.id, plot?.regionKey, seed]);

  const [manualDokuchaevConfirmed, setManualDokuchaevConfirmed] = useState(false);

  useEffect(() => {
    setManualDokuchaevConfirmed(false);
  }, [
    ph,
    humusStr,
    a1ThicknessStr,
    granulometry,
    structure,
    effervescence,
    hasPodzolDusting,
    seed?.id,
  ]);

  // NPK & Liming State
  const resolvedDefaultAreaUnit = defaultAreaUnit ?? copy.defaultAreaUnit;
  const [cropKey, setCropKey] = useState<CropKey>('winter_wheat');
  const [targetYieldStr, setTargetYieldStr] = useState<string>('4.5');
  const [areaUnit, setAreaUnit] = useState<'ha' | 'sotka'>(resolvedDefaultAreaUnit);
  const [areaValueStr, setAreaValueStr] = useState<string>(() =>
    String(
      resolvedDefaultAreaUnit === 'sotka'
        ? Number(((plot?.areaHa ?? 1.0) * 100).toFixed(0))
        : plot?.areaHa ?? 4.8,
    ),
  );

  useEffect(() => {
    setAreaUnit((prevUnit) => {
      if (prevUnit === resolvedDefaultAreaUnit) return prevUnit;
      setAreaValueStr((prevStr) => {
        const prevVal = parseFiniteNumber(prevStr) ?? 1;
        return String(
          resolvedDefaultAreaUnit === 'sotka'
            ? Math.max(0.5, Number((prevVal * 100).toFixed(1)))
            : Math.max(0.01, Number((prevVal / 100).toFixed(2))),
        );
      });
      return resolvedDefaultAreaUnit;
    });
  }, [resolvedDefaultAreaUnit]);

  const loadFromSample = (sample: SoilSample) => {
    const nextR = clampRFactor(sample.usle.rFactor);
    setPh(sample.ph);
    setHumusStr(String(sample.humusPct));
    setA1ThicknessStr(String(sample.a1ThicknessCm));
    setGranulometry(sample.granulometry);
    setStructure(sample.structure);
    setEffervescence(sample.effervescence);
    setHasPodzolDusting(sample.hasPodzolDusting);
    setClinometerDeg(sample.usle.slopeDeg);
    setUsleSlopeDeg(sample.usle.slopeDeg);
    setSlopeLengthStr(String(sample.usle.slopeLengthM));
    setRFactorValue(nextR);
    setRFactorStr(String(nextR));
    setFieldErrors({});
    setLoadedCoords({ lat: sample.latitude, lon: sample.longitude });
    setCoverKey(sample.usle.cFactorKey);
    setPracticeKey(sample.usle.pFactorKey);
  };

  const applyRFactorValue = (nextR: number) => {
    const clamped = clampRFactor(nextR);
    setRFactorValue(clamped);
    setRFactorStr(String(clamped));
    clearInstrError('rFactor');
  };

  const handleAutoRFactorByMap = () => {
    if (loadedCoords) {
      applyRFactorValue(
        estimateRFactorByCoords(loadedCoords.lat, loadedCoords.lon, plot?.locationLabel),
      );
      return;
    }
    if (samples.length > 0) {
      const avgLat = samples.reduce((s, item) => s + item.latitude, 0) / samples.length;
      const avgLon = samples.reduce((s, item) => s + item.longitude, 0) / samples.length;
      applyRFactorValue(estimateRFactorByCoords(avgLat, avgLon, plot?.locationLabel));
      return;
    }
    const savedCoords = getPlotCoordinates(plot?.id);
    if (savedCoords) {
      applyRFactorValue(
        estimateRFactorByCoords(savedCoords.lat, savedCoords.lon, plot?.locationLabel),
      );
      return;
    }
    applyRFactorValue(resolvePlotRFactor(plot?.regionKey));
  };

  const coverPreset =
    COVER_C_PRESETS.find((c) => c.key === coverKey) ?? COVER_C_PRESETS[3];
  const practicePreset =
    PRACTICE_P_PRESETS.find((p) => p.key === practiceKey) ??
    PRACTICE_P_PRESETS[1];

  const humusVal = parseFiniteNumber(humusStr);
  const a1ThicknessVal = parseFiniteNumber(a1ThicknessStr);
  const slopeLengthVal = parseFiniteNumber(slopeLengthStr);
  const rFactorParsed = parseFiniteNumber(rFactorStr);
  const targetYieldVal = parseFiniteNumber(targetYieldStr);
  const areaValueParsed = parseFiniteNumber(areaValueStr);

  const usleState = useMemo(() => {
    const fallback = calculateUsle({
      regionKey: encodePlotRegionKey(rFactorValue),
      rFactor: rFactorValue,
      granulometry,
      humusPct: seed?.humusPct ?? 6.8,
      slopeDeg: usleSlopeDeg,
      slopeLengthM: seed?.usle.slopeLengthM ?? 120,
      cFactorKey: coverPreset.key,
      cFactor: coverPreset.cFactor,
      pFactorKey: practicePreset.key,
      pFactor: practicePreset.pFactor,
    });

    if (slopeLengthVal === null || rFactorParsed === null || humusVal === null) {
      return { data: fallback, error: null as string | null, errorField: null as string | null };
    }

    try {
      const data = calculateUsle({
        regionKey: encodePlotRegionKey(rFactorParsed),
        rFactor: rFactorParsed,
        granulometry,
        humusPct: humusVal,
        slopeDeg: usleSlopeDeg,
        slopeLengthM: slopeLengthVal,
        cFactorKey: coverPreset.key,
        cFactor: coverPreset.cFactor,
        pFactorKey: practicePreset.key,
        pFactor: practicePreset.pFactor,
      });
      return { data, error: null as string | null, errorField: null as string | null };
    } catch (err) {
      return {
        data: fallback,
        error:
          err instanceof Error
            ? err.message
            : 'Ошибка расчёта эрозии USLE и фактора LS.',
        errorField:
          err instanceof SoilCalculationError ? err.field : 'slopeLengthM',
      };
    }
  }, [
    rFactorValue,
    rFactorParsed,
    granulometry,
    humusVal,
    usleSlopeDeg,
    slopeLengthVal,
    coverPreset,
    practicePreset,
    seed,
  ]);

  const usleResult = usleState.data;

  const dokuchaevState = useMemo(() => {
    const fallback = classifySoilDokuchaev({
      humusPct: seed?.humusPct ?? 6.8,
      a1ThicknessCm: seed?.a1ThicknessCm ?? 54,
      ph,
      granulometry,
      structure,
      effervescence,
      carbonatesDepthCm: effervescence === 'none' ? null : 60,
      hasPodzolDusting,
      isFloodplain: false,
      hasGleying: false,
      moistureState: 'fresh',
      usleLossTPerHaYr: usleResult.soilLossTPerHaYr,
    });
    if (humusVal === null || a1ThicknessVal === null) {
      return { data: fallback, error: null as string | null, errorField: null as string | null };
    }
    try {
      const data = classifySoilDokuchaev({
        humusPct: humusVal,
        a1ThicknessCm: Math.round(a1ThicknessVal),
        ph,
        granulometry,
        structure,
        effervescence,
        carbonatesDepthCm: effervescence === 'none' ? null : 60,
        hasPodzolDusting,
        isFloodplain: false,
        hasGleying: false,
        moistureState: 'fresh',
        usleLossTPerHaYr: usleResult.soilLossTPerHaYr,
      });
      return { data, error: null as string | null, errorField: null as string | null };
    } catch (err) {
      return {
        data: fallback,
        error:
          err instanceof Error
            ? err.message
            : 'Ошибка расчёта классификации почвы и бонитета.',
        errorField:
          err instanceof SoilCalculationError ? err.field : 'humusPct',
      };
    }
  }, [
    humusVal,
    a1ThicknessVal,
    ph,
    granulometry,
    structure,
    effervescence,
    hasPodzolDusting,
    usleResult.soilLossTPerHaYr,
    seed,
  ]);

  const dokuchaevResult = dokuchaevState.data;

  const humusPctForPreview =
    humusVal !== null && humusVal >= 0 && humusVal <= 100
      ? humusVal
      : seed?.humusPct ?? 6.8;
  const a1ForPreview =
    a1ThicknessVal !== null && a1ThicknessVal >= 1 && a1ThicknessVal <= 300
      ? a1ThicknessVal
      : seed?.a1ThicknessCm ?? 54;

  // Live synthetic horizon profile reacting to A1 thickness, humus color, and podzol dusting
  const liveHorizons: HorizonLayer[] = useMemo(() => {
    const a1Color =
      humusPctForPreview >= 6
        ? '#282420'
        : humusPctForPreview >= 4.2
          ? '#423930'
          : humusPctForPreview >= 2.5
            ? '#5C5245'
            : '#756B5D';
    const a1End = Math.max(4, Math.round(a1ForPreview));
    const list: HorizonLayer[] = [
      {
        id: 'live-a1',
        code: 'A1',
        label: 'Гумусовый',
        topCm: 0,
        bottomCm: a1End,
        colorHex: a1Color,
      },
    ];
    let bStart = a1End;
    if (hasPodzolDusting) {
      const a2End = a1End + 12;
      list.push({
        id: 'live-a2',
        code: 'A2',
        label: 'Оподзоленный',
        topCm: a1End,
        bottomCm: a2End,
        colorHex: '#9A9284',
      });
      bStart = a2End;
    }
    const bEnd = bStart + 32;
    list.push({
      id: 'live-b',
      code: 'B',
      label: 'Иллювиальный',
      topCm: bStart,
      bottomCm: bEnd,
      colorHex: '#765539',
    });
    const cEnd = Math.max(120, bEnd + 16);
    list.push({
      id: 'live-c',
      code: 'C',
      label: 'Порода',
      topCm: bEnd,
      bottomCm: cEnd,
      colorHex: '#B1966C',
    });
    return list;
  }, [a1ForPreview, humusPctForPreview, hasPodzolDusting]);

  const liveProfileMaxDepth = useMemo(
    () => Math.max(120, liveHorizons[liveHorizons.length - 1]?.bottomCm ?? 120),
    [liveHorizons],
  );
  const liveA1Caption = useMemo(
    () => formatA1Caption(liveHorizons, a1ForPreview),
    [liveHorizons, a1ForPreview],
  );

  const fertilizerState = useMemo(() => {
    const fallbackAreaHa = areaUnit === 'ha' ? 1.0 : 0.1;
    const fallback = calculateFertilizerPlan({
      cropKey,
      targetYieldTPerHa: 4.5,
      areaHa: fallbackAreaHa,
      humusPct: humusPctForPreview,
      ph,
      granulometry,
    });
    if (targetYieldVal === null || areaValueParsed === null || humusVal === null) {
      return { data: fallback, error: null as string | null, errorField: null as string | null };
    }
    const areaHa = areaUnit === 'ha' ? areaValueParsed : areaValueParsed / 100;
    try {
      const data = calculateFertilizerPlan({
        cropKey,
        targetYieldTPerHa: targetYieldVal,
        areaHa,
        humusPct: humusVal,
        ph,
        granulometry,
      });
      return { data, error: null as string | null, errorField: null as string | null };
    } catch (err) {
      return {
        data: fallback,
        error:
          err instanceof Error
            ? err.message
            : 'Ошибка расчёта доз NPK и известкования.',
        errorField:
          err instanceof SoilCalculationError ? err.field : 'targetYield',
      };
    }
  }, [
    cropKey,
    targetYieldVal,
    areaUnit,
    areaValueParsed,
    humusVal,
    humusPctForPreview,
    ph,
    granulometry,
  ]);

  const fertilizerPlan = fertilizerState.data;

  const slopeLengthError =
    fieldErrors.slopeLengthM ??
    (usleState.errorField === 'slopeLengthM' ? usleState.error ?? undefined : undefined);
  const rFactorError =
    fieldErrors.rFactor ??
    (usleState.errorField === 'rFactor' ? usleState.error ?? undefined : undefined);
  const humusError =
    fieldErrors.humusPct ??
    (dokuchaevState.errorField === 'humusPct'
      ? dokuchaevState.error ?? undefined
      : usleState.errorField === 'humusPct'
        ? usleState.error ?? undefined
        : fertilizerState.errorField === 'humusPct'
          ? fertilizerState.error ?? undefined
          : undefined);
  const a1Error =
    fieldErrors.a1ThicknessCm ??
    (dokuchaevState.errorField === 'a1ThicknessCm'
      ? dokuchaevState.error ?? undefined
      : undefined);
  const targetYieldError =
    fieldErrors.targetYield ??
    (fertilizerState.errorField === 'targetYield'
      ? fertilizerState.error ?? undefined
      : undefined);
  const areaValueError =
    fieldErrors.areaValue ??
    (fertilizerState.errorField === 'areaValue'
      ? fertilizerState.error ?? undefined
      : undefined);

  return (
    <div className="space-y-5">
      {/* Header + Quick Sample Preset Loader */}
      <section className="atlas-surface min-w-0 p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="specimen-line break-words">
              ПОЛЕВЫЕ ПРИБОРЫ И НАУЧНОЕ ЯДРО · {plot?.name ?? 'ПОЛИГОН'}
            </div>
            <h1 className="mt-1 break-words text-2xl font-bold text-ink-primary sm:text-3xl">
              Измерительные приборы и калькуляторы
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs leading-relaxed text-ink-secondary sm:text-sm">
              <HelpTip topic="clinometer" inlineText="Уклономер" />
              <span>,</span>
              <HelpTip topic="usle" inlineText="USLE" />
              <span>,</span>
              <HelpTip topic="ph_kcl" inlineText="линейка pH (KCl)" />
              <span>,</span>
              <HelpTip topic="kachinsky" inlineText="гранулометрия Качинского" />
              <span>,</span>
              <HelpTip topic="chernozem" inlineText="классификатор Докучаева" />
              <span>и расчёт</span>
              <HelpTip topic="npk" inlineText="NPK" />
              <span>/</span>
              <HelpTip topic="lime_dolomite" inlineText="известкования" />
              <span>.</span>
            </p>
          </div>

          {/* Sub-module Switcher */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'usle', label: 'Уклономер + USLE', icon: Mountain },
                { id: 'classifier', label: 'pH · Шнур · Разрез', icon: Layers },
                { id: 'npk', label: 'NPK + Известкование', icon: FlaskConical },
                { id: 'handbook', label: 'Справочник', icon: BookMarked },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-instrument border px-3.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-pine bg-pine text-ink-onPine'
                      : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.75} className="shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sample Preset Strip */}
        {samples.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-hairline pt-3">
            <span className="mr-1 font-mono text-[10px] uppercase text-ink-muted">
              ЗАГРУЗИТЬ ДАННЫЕ ПРОБЫ:
            </span>
            {samples.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => loadFromSample(s)}
                className="min-h-[34px] rounded-instrument border border-hairline bg-paper px-2.5 font-mono text-[11px] font-medium text-ink-secondary transition-colors hover:border-pine hover:text-ink-primary"
              >
                №{String(s.sampleNumber).padStart(2, '0')} · {s.diagnosis.soilType.split(' ')[0]}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* TAB 1: FieldClinometer + USLE */}
      {subTab === 'usle' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <FieldClinometer
              angleDeg={clinometerDeg}
              onChange={(deg) => {
                setClinometerDeg(deg);
                setUsleSlopeDeg(deg);
              }}
              onCaptureAngle={(deg) => setUsleSlopeDeg(deg)}
            />
          </div>

          <div className="space-y-4 lg:col-span-7">
            {/* USLE Live Output Card */}
            <div className="atlas-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                    <HelpTip topic="water_erosion" inlineText="ВОДНАЯ ЭРОЗИЯ" />
                    <span>(</span>
                    <HelpTip topic="usle" inlineText="USLE: A = R · K · LS · C · P" />
                    <span>)</span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span
                      className={`tabular-mono text-4xl font-bold ${
                        usleResult.statusTone === 'danger'
                          ? 'text-status-danger'
                          : usleResult.statusTone === 'warn'
                            ? 'text-status-warn'
                            : 'text-pine'
                      }`}
                    >
                      {usleResult.soilLossTPerHaYr.toFixed(2)}
                    </span>
                    <span className="font-mono text-sm text-ink-secondary">
                      т/га в год
                    </span>
                  </div>
                </div>
                <StatusBadge
                  label={usleResult.riskLabel}
                  tone={usleResult.statusTone}
                />
              </div>

              {/* Risk Meter Bar */}
              <div className="mt-4">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-recessed">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${Math.min(100, (usleResult.soilLossTPerHaYr / 30) * 100)}%`,
                      backgroundColor:
                        usleResult.statusTone === 'danger'
                          ? 'var(--status-danger)'
                          : usleResult.statusTone === 'warn'
                            ? 'var(--status-warn)'
                            : 'var(--status-ok)',
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between font-mono text-[10px] text-ink-muted">
                  <span>0 (Норма &lt; 2)</span>
                  <span>5</span>
                  <span>12</span>
                  <span>25+ т/га</span>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
                {usleResult.recommendation}
              </p>

              {/* USLE Factors Breakdown (Pro or expanded) */}
              {advancedUsleOpen && (
                <div className="mt-4 grid grid-cols-5 gap-1.5 rounded-instrument border border-hairline bg-recessed p-2.5 text-center sm:gap-2">
                  <div className="min-w-0">
                    <div className="flex justify-center">
                      <HelpTip topic="r_factor" inlineText="R" />
                    </div>
                    <div className="tabular-mono mt-1 text-xs font-bold text-ink-primary">
                      {usleResult.rFactor}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex justify-center">
                      <HelpTip topic="k_factor" inlineText="K" />
                    </div>
                    <div className="tabular-mono mt-1 text-xs font-bold text-ink-primary">
                      {usleResult.kFactor}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex justify-center">
                      <HelpTip topic="ls_factor" inlineText="LS" />
                    </div>
                    <div className="tabular-mono mt-1 text-xs font-bold text-ink-primary">
                      {usleResult.lsFactor}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex justify-center">
                      <HelpTip topic="c_factor" inlineText="C" />
                    </div>
                    <div className="tabular-mono mt-1 text-xs font-bold text-ink-primary">
                      {usleResult.cFactor}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex justify-center">
                      <HelpTip topic="p_factor" inlineText="P" />
                    </div>
                    <div className="tabular-mono mt-1 text-xs font-bold text-ink-primary">
                      {usleResult.pFactor}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* USLE Parameter Selectors */}
            <div className="atlas-surface space-y-4 p-5">
              {usleState.error && (
                <FieldError message={usleState.error} className="rounded-instrument border border-status-danger/45 bg-recessed p-2.5" />
              )}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                  <span>ДЛИНА СКЛОНА L (МЕТРЫ, 0–2000)</span>
                  <HelpTip topic="ls_factor" />
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={slopeLengthStr}
                    onChange={(e) => {
                      const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                      if (next === null) return;
                      setSlopeLengthStr(next);
                      clearInstrError('slopeLengthM');
                    }}
                    onBlur={() => {
                      const normalized = slopeLengthStr.trim().replace(/,/g, '.');
                      if (!normalized) {
                        setSlopeLengthStr('120');
                        clearInstrError('slopeLengthM');
                        return;
                      }
                      const check = validateNumberField(normalized, {
                        label: 'Длина склона L (м)',
                        min: 0,
                        max: 2000,
                        unit: 'м',
                      });
                      if (check.error) {
                        setFieldErrors((prev) => ({ ...prev, slopeLengthM: check.error! }));
                      } else if (check.value !== null) {
                        setSlopeLengthStr(String(check.value));
                        clearInstrError('slopeLengthM');
                      }
                    }}
                    className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                      slopeLengthError
                        ? 'border-status-danger focus:border-status-danger'
                        : 'border-hairline focus:border-pine'
                    }`}
                  />
                </div>
                <FieldError message={slopeLengthError} />
              </div>

              <div className="border-t border-hairline pt-3">
                <button
                  type="button"
                  onClick={() => setAdvancedUsleOpen((v) => !v)}
                  className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-instrument border border-hairline bg-recessed px-3 py-2 text-left text-xs font-semibold text-ink-primary transition-colors hover:border-pine"
                >
                  <span>Расширенные научные параметры (R, K, LS, C, P)</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-ink-muted">
                    <span>
                      R={rFactorValue} · C={coverPreset.cFactor} · P={practicePreset.pFactor}
                    </span>
                    {advancedUsleOpen ? (
                      <ChevronUp size={15} strokeWidth={1.75} />
                    ) : (
                      <ChevronDown size={15} strokeWidth={1.75} />
                    )}
                  </span>
                </button>

                {advancedUsleOpen && (
                  <div className="mt-3 space-y-4">
                    <div className="rounded-instrument border border-hairline bg-recessed p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                          <span>{copy.rFactorLabel}</span>
                          <HelpTip topic="r_factor" />
                        </span>
                        <button
                          type="button"
                          onClick={handleAutoRFactorByMap}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-[4px] border border-pine/45 bg-card px-2.5 text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                        >
                          <Crosshair size={12} strokeWidth={2} />
                          <span>Авто по карте</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={40}
                          max={250}
                          step={1}
                          value={rFactorValue}
                          onChange={(e) =>
                            applyRFactorValue(Number(e.target.value))
                          }
                          aria-label="Ползунок фактора осадков R"
                          className="h-2 flex-1 cursor-pointer accent-pine"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={rFactorStr}
                          onChange={(e) => {
                            const next = sanitizeNumericDraft(e.target.value, { decimal: false });
                            if (next === null) return;
                            setRFactorStr(next);
                            clearInstrError('rFactor');
                            const parsed = Number(next);
                            if (next && Number.isFinite(parsed) && parsed >= 40 && parsed <= 250) {
                              setRFactorValue(Math.round(parsed));
                            }
                          }}
                          onBlur={() => {
                            const normalized = rFactorStr.trim().replace(/,/g, '.');
                            if (!normalized) {
                              applyRFactorValue(resolvePlotRFactor(plot?.regionKey));
                              return;
                            }
                            const check = validateNumberField(normalized, {
                              label: 'Индекс R',
                              min: 40,
                              max: 250,
                              integer: true,
                            });
                            if (check.error) {
                              setFieldErrors((prev) => ({ ...prev, rFactor: check.error! }));
                            } else if (check.value !== null) {
                              applyRFactorValue(check.value);
                            }
                          }}
                          aria-label="Числовое значение фактора R"
                          className={`tabular-mono min-h-[38px] w-20 rounded-instrument border bg-card px-2.5 text-center text-sm font-bold text-pine focus:outline-none ${
                            rFactorError
                              ? 'border-status-danger focus:border-status-danger'
                              : 'border-hairline focus:border-pine'
                          }`}
                        />
                      </div>
                      <FieldError message={rFactorError} />
                    </div>

                    <div>
                      <span className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                        <span>РАСТИТЕЛЬНЫЙ ПОКРОВ (C)</span>
                        <HelpTip topic="c_factor" />
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {COVER_C_PRESETS.map((c) => (
                          <button
                            key={c.key}
                            type="button"
                            onClick={() => setCoverKey(c.key)}
                            className={`min-h-[40px] rounded-instrument border px-2.5 py-1.5 text-left text-xs transition-colors ${
                              coverKey === c.key
                                ? 'border-pine bg-pine text-ink-onPine font-semibold'
                                : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                        <span>ПРОТИВОЭРОЗИОННЫЕ МЕРЫ (P)</span>
                        <HelpTip topic="p_factor" />
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {PRACTICE_P_PRESETS.map((p) => (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => setPracticeKey(p.key)}
                            className={`min-h-[40px] rounded-instrument border px-2.5 py-1.5 text-left text-xs transition-colors ${
                              practiceKey === p.key
                                ? 'border-pine bg-pine text-ink-onPine font-semibold'
                                : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VernierPhScale + KachinskyRibbonPicker + SoilProfileCutaway + Dokuchaev */}
      {subTab === 'classifier' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="atlas-surface p-5">
              <VernierPhScale value={ph} onChange={setPh} />
              {copy.phFieldHint && (
                <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
                  {copy.phFieldHint}
                </p>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    <span>{copy.humusLabel}</span>
                    <HelpTip topic="humus" />
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={humusStr}
                    onChange={(e) => {
                      const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                      if (next === null) return;
                      setHumusStr(next);
                      clearInstrError('humusPct');
                    }}
                    onBlur={() => {
                      const normalized = humusStr.trim().replace(/,/g, '.');
                      if (!normalized) {
                        setHumusStr(String(seed?.humusPct ?? 6.8));
                        clearInstrError('humusPct');
                        return;
                      }
                      const check = validateNumberField(normalized, {
                        label: copy.humusLabel,
                        min: 0,
                        max: 100,
                        unit: '%',
                      });
                      if (check.error) {
                        setFieldErrors((prev) => ({ ...prev, humusPct: check.error! }));
                      } else if (check.value !== null) {
                        setHumusStr(String(check.value));
                        clearInstrError('humusPct');
                      }
                    }}
                    className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                      humusError
                        ? 'border-status-danger focus:border-status-danger'
                        : 'border-hairline focus:border-pine'
                    }`}
                  />
                  <FieldError message={humusError} />
                  {copy.humusFieldHint && (
                    <p className="mt-1 text-[10px] leading-snug text-ink-muted">
                      {copy.humusFieldHint}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    <span>{copy.a1Label}</span>
                    <HelpTip topic="horizons" />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={a1ThicknessStr}
                    onChange={(e) => {
                      const next = sanitizeNumericDraft(e.target.value, { decimal: false });
                      if (next === null) return;
                      setA1ThicknessStr(next);
                      clearInstrError('a1ThicknessCm');
                    }}
                    onBlur={() => {
                      const normalized = a1ThicknessStr.trim().replace(/,/g, '.');
                      if (!normalized) {
                        setA1ThicknessStr(String(seed?.a1ThicknessCm ?? 54));
                        clearInstrError('a1ThicknessCm');
                        return;
                      }
                      const check = validateNumberField(normalized, {
                        label: copy.a1Label,
                        min: 1,
                        max: 300,
                        unit: 'см',
                        integer: true,
                      });
                      if (check.error) {
                        setFieldErrors((prev) => ({ ...prev, a1ThicknessCm: check.error! }));
                      } else if (check.value !== null) {
                        setA1ThicknessStr(String(check.value));
                        clearInstrError('a1ThicknessCm');
                      }
                    }}
                    className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                      a1Error
                        ? 'border-status-danger focus:border-status-danger'
                        : 'border-hairline focus:border-pine'
                    }`}
                  />
                  <FieldError message={a1Error} />
                </div>
              </div>

              {/* Structure & HCl / Podzol Toggles */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    <span>СТРУКТУРА ПОЧВЫ</span>
                    <HelpTip topic="structure" />
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(STRUCTURE_LABELS) as SoilStructure[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStructure(st)}
                        className={`min-h-[34px] rounded-instrument border px-2.5 text-xs transition-colors ${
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

                <div className="space-y-2">
                  <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    <span>ВСКИПАНИЕ (10% HCl) И ОПОДЗОЛИВАНИЕ</span>
                    <HelpTip topic="effervescence" />
                  </span>
                  <div className="flex flex-wrap gap-1.5">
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
                        className={`min-h-[34px] rounded-instrument border px-2.5 text-xs ${
                          effervescence === ef.id
                            ? 'border-pine bg-pine text-ink-onPine font-semibold'
                            : 'border-hairline bg-recessed text-ink-secondary'
                        }`}
                      >
                        {ef.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHasPodzolDusting((v) => !v)}
                      className={`min-h-[36px] flex-1 rounded-instrument border px-3 text-left text-xs font-medium ${
                        hasPodzolDusting
                          ? 'border-pine bg-recessed text-pine'
                          : 'border-hairline bg-paper text-ink-secondary'
                      }`}
                    >
                      {hasPodzolDusting
                        ? 'Присыпка SiO₂ / горизонт A₂: присутствует'
                        : 'Присыпка SiO₂ / горизонт A₂: не выражена'}
                    </button>
                    <HelpTip topic="podzol" />
                  </div>
                </div>
              </div>
            </div>

            <div className="atlas-surface p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                  ГРАНУЛОМЕТРИЯ И ТЕСТ КАЧИНСКОГО
                </span>
                <div className="flex items-center gap-1.5">
                  <HelpTip topic="granulometry" inlineText="Состав" />
                  <HelpTip topic="physical_clay" inlineText="Глина &lt; 0.01 мм" />
                </div>
              </div>
              <KachinskyRibbonPicker
                value={granulometry}
                onChange={setGranulometry}
              />
              <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
                <strong className="text-ink-primary">
                  {KACHINSKY_BY_ID[granulometry].label}:
                </strong>{' '}
                {KACHINSKY_BY_ID[granulometry].agronomyNote}
              </p>
            </div>
          </div>

          {/* Right Live Dokuchaev Output + Real-Time Cutaway */}
          <div className="space-y-4 lg:col-span-5">
            <div className="atlas-surface p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="specimen-line">ОПРЕДЕЛИТЕЛЬ В. В. ДОКУЧАЕВА</div>
                    {!manualDokuchaevConfirmed && <AiMarkedBadge />}
                  </div>
                  <h2 className="mt-1 break-words text-2xl font-bold text-ink-primary">
                    {formatSoilTypeDisplay({
                      soilType: dokuchaevResult.soilType,
                      source: manualDokuchaevConfirmed ? 'manual' : 'auto',
                    })}
                  </h2>
                </div>
                <StatusBadge
                  label={dokuchaevResult.stampLabel}
                  tone={dokuchaevResult.stampTone}
                />
              </div>

              <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                {dokuchaevResult.summary}
              </p>

              {manualDokuchaevConfirmed ? (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-instrument border border-hairline bg-recessed px-3 py-2 text-[11px] text-ink-secondary">
                  <span>
                    Подтверждено вручную
                    {dokuchaevResult.matchedCriteria.length > 0
                      ? ` · признаки: ${dokuchaevResult.matchedCriteria.join('; ')}`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setManualDokuchaevConfirmed(false)}
                    className="font-semibold text-ink-muted underline decoration-dotted hover:text-ink-primary"
                  >
                    Вернуть пометку ИИ
                  </button>
                </div>
              ) : (
                <div className="mt-2.5 space-y-2">
                  <AiDisclaimerNote compact />
                  <button
                    type="button"
                    onClick={() => setManualDokuchaevConfirmed(true)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-instrument border border-pine/45 bg-recessed px-2.5 text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                  >
                    <Check size={12} strokeWidth={2} />
                    <span>Подтвердить название вручную</span>
                  </button>
                </div>
              )}

              {/* Bonitet 4-axis breakdown */}
              <div className="mt-4 grid grid-cols-2 gap-2 rounded-instrument border border-hairline bg-recessed p-2.5 text-center sm:grid-cols-4">
                <div className="min-w-0">
                  <div className="flex justify-center">
                    <HelpTip topic="humus" inlineText="ГУМУС 40%" />
                  </div>
                  <div className="tabular-mono mt-1 text-sm font-bold text-ink-primary">
                    {dokuchaevResult.bonitetBreakdown.humusScore}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex justify-center">
                    <HelpTip topic="a1_horizon" inlineText="A₁ 20%" />
                  </div>
                  <div className="tabular-mono mt-1 text-sm font-bold text-ink-primary">
                    {dokuchaevResult.bonitetBreakdown.thicknessScore}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex justify-center">
                    <HelpTip topic="ph" inlineText="pH 20%" />
                  </div>
                  <div className="tabular-mono mt-1 text-sm font-bold text-ink-primary">
                    {dokuchaevResult.bonitetBreakdown.phScore}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex justify-center">
                    <HelpTip topic="structure" inlineText="СТР 20%" />
                  </div>
                  <div className="tabular-mono mt-1 text-sm font-bold text-ink-primary">
                    {dokuchaevResult.bonitetBreakdown.structureScore}
                  </div>
                </div>
              </div>
            </div>

            <div className="atlas-surface p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                    {copy.horizonHeading}
                  </span>
                  <HelpTip topic="horizons" />
                  {!manualDokuchaevConfirmed && (
                    <AiMarkedBadge label="Помечено ИИ · схема слоёв" />
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase text-pine">
                    {copy.bonitetLabel} {dokuchaevResult.bonitetScore}/100
                  </span>
                  <HelpTip topic="bonitet" />
                </div>
              </div>
              <SoilProfileCutaway
                horizons={liveHorizons}
                maxDepthCm={liveProfileMaxDepth}
              />
              <p className="mt-2.5 rounded-instrument border border-hairline bg-recessed px-3 py-2 text-xs font-medium text-ink-primary">
                {liveA1Caption.text}
              </p>
            </div>

            <ClassificationSourcesCard compact />
          </div>
        </div>
      )}

      {/* TAB 3: NPK Fertilizer & Liming Calculator */}
      {subTab === 'npk' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="atlas-surface space-y-4 p-5">
              <div className="flex items-center gap-1.5">
                <div className="specimen-line">ПАРАМЕТРЫ РАСЧЁТА NPK И CaCO₃</div>
                <HelpTip topic="npk" />
              </div>

              <div>
                <span className="mb-1.5 block font-mono text-[10px] uppercase text-ink-muted">
                  СЕЛЬСКОХОЗЯЙСТВЕННАЯ КУЛЬТУРА
                </span>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {CROP_SPECS.map((crop) => (
                    <button
                      key={crop.key}
                      type="button"
                      onClick={() => {
                        setCropKey(crop.key);
                        setTargetYieldStr(String(crop.defaultYieldTPerHa));
                        clearInstrError('targetYield');
                      }}
                      className={`min-h-[40px] rounded-instrument border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                        cropKey === crop.key
                          ? 'border-pine bg-pine text-ink-onPine font-semibold'
                          : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      {crop.label}
                    </button>
                  ))}
                </div>
              </div>

              {fertilizerState.error && (
                <FieldError message={fertilizerState.error} className="rounded-instrument border border-status-danger/45 bg-recessed p-2.5" />
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                    УРОЖАЙНОСТЬ (Т/ГА)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={targetYieldStr}
                    onChange={(e) => {
                      const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                      if (next === null) return;
                      setTargetYieldStr(next);
                      clearInstrError('targetYield');
                    }}
                    onBlur={() => {
                      const normalized = targetYieldStr.trim().replace(/,/g, '.');
                      if (!normalized) {
                        setTargetYieldStr('4.5');
                        clearInstrError('targetYield');
                        return;
                      }
                      const check = validateNumberField(normalized, {
                        label: 'Урожайность (т/га)',
                        min: 0.1,
                        max: 200,
                        unit: 'т/га',
                      });
                      if (check.error) {
                        setFieldErrors((prev) => ({ ...prev, targetYield: check.error! }));
                      } else if (check.value !== null) {
                        setTargetYieldStr(String(check.value));
                        clearInstrError('targetYield');
                      }
                    }}
                    className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                      targetYieldError
                        ? 'border-status-danger focus:border-status-danger'
                        : 'border-hairline focus:border-pine'
                    }`}
                  />
                  <FieldError message={targetYieldError} />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase text-ink-muted">
                      ПЛОЩАДЬ
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const currentVal = areaValueParsed ?? 1;
                        if (areaUnit === 'ha') {
                          setAreaUnit('sotka');
                          setAreaValueStr(String(Number((currentVal * 100).toFixed(1))));
                        } else {
                          setAreaUnit('ha');
                          setAreaValueStr(String(Number((currentVal / 100).toFixed(2))));
                        }
                        clearInstrError('areaValue');
                      }}
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-pine"
                    >
                      <Scale size={11} strokeWidth={2} />
                      <span>{areaUnit === 'ha' ? 'га ↔ сотки' : 'сотки ↔ га'}</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={areaValueStr}
                      onChange={(e) => {
                        const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                        if (next === null) return;
                        setAreaValueStr(next);
                        clearInstrError('areaValue');
                      }}
                      onBlur={() => {
                        const normalized = areaValueStr.trim().replace(/,/g, '.');
                        if (!normalized) {
                          setAreaValueStr(areaUnit === 'ha' ? '1' : '10');
                          clearInstrError('areaValue');
                          return;
                        }
                        const check = validateNumberField(normalized, {
                          label: areaUnit === 'ha' ? 'Площадь (га)' : 'Площадь (сотки)',
                          min: 0.01,
                          max: 100000,
                          unit: areaUnit === 'ha' ? 'га' : 'сот.',
                        });
                        if (check.error) {
                          setFieldErrors((prev) => ({ ...prev, areaValue: check.error! }));
                        } else if (check.value !== null) {
                          setAreaValueStr(String(check.value));
                          clearInstrError('areaValue');
                        }
                      }}
                      className={`tabular-mono min-h-[42px] w-full rounded-instrument border bg-recessed px-3 text-sm font-semibold text-ink-primary focus:outline-none ${
                        areaValueError
                          ? 'border-status-danger focus:border-status-danger'
                          : 'border-hairline focus:border-pine'
                      }`}
                    />
                    <span className="font-mono text-xs text-ink-muted">
                      {areaUnit === 'ha' ? 'га' : 'сот.'}
                    </span>
                  </div>
                  <FieldError message={areaValueError} />
                </div>
              </div>

              <VernierPhScale value={ph} onChange={setPh} />
            </div>
          </div>

          {/* Right NPK Results + Liming */}
          <div className="space-y-4 lg:col-span-7">
            <div className="atlas-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <div>
                  <div className="specimen-line">
                    ДОЗЫ ДЕЙСТВУЮЩЕГО ВЕЩЕСТВА · {fertilizerPlan.crop.label}
                  </div>
                  <div className="mt-1 font-mono text-xs text-ink-secondary">
                    Площадь: {fertilizerPlan.areaHa.toFixed(2)} га (
                    {fertilizerPlan.areaSotka.toFixed(0)} соток)
                  </div>
                </div>
                <Compass size={16} strokeWidth={1.75} className="text-pine" />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="atlas-recessed p-3.5">
                  <div className="font-mono text-[10px] uppercase text-ink-muted">
                    АЗОТ (N)
                  </div>
                  <div className="tabular-mono mt-1 text-2xl font-bold text-pine">
                    {fertilizerPlan.activeIngredientKgPerHa.n}
                    <span className="ml-1 text-xs font-normal text-ink-muted">
                      кг/га
                    </span>
                  </div>
                </div>
                <div className="atlas-recessed p-3.5">
                  <div className="font-mono text-[10px] uppercase text-ink-muted">
                    ФОСФОР (P₂O₅)
                  </div>
                  <div className="tabular-mono mt-1 text-2xl font-bold text-ink-primary">
                    {fertilizerPlan.activeIngredientKgPerHa.p2o5}
                    <span className="ml-1 text-xs font-normal text-ink-muted">
                      кг/га
                    </span>
                  </div>
                </div>
                <div className="atlas-recessed p-3.5">
                  <div className="font-mono text-[10px] uppercase text-ink-muted">
                    КАЛИЙ (K₂O)
                  </div>
                  <div className="tabular-mono mt-1 text-2xl font-bold text-ink-primary">
                    {fertilizerPlan.activeIngredientKgPerHa.k2o}
                    <span className="ml-1 text-xs font-normal text-ink-muted">
                      кг/га
                    </span>
                  </div>
                </div>
              </div>

              {fertilizerPlan.phWarning && (
                <div className="mt-3 rounded-instrument border border-status-warn/40 bg-recessed px-3.5 py-2 text-xs text-status-warn">
                  {fertilizerPlan.phWarning}
                </div>
              )}

              {highlightSotka && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-instrument border border-pine/30 bg-recessed px-3.5 py-2 text-xs text-ink-secondary">
                  <span>
                    Для дачи и огорода ориентируйтесь на выделенную колонку{' '}
                    <strong className="font-semibold text-pine">«кг / сотка»</strong>{' '}
                    (1 сотка = 100 м², это примерно 10×10 метров).
                  </span>
                  <HelpTip topic="sotka_calc" inlineText="Как считать на грядку" />
                </div>
              )}

              {/* Physical Fertilizer Weights Table */}
              <div className="mt-4 overflow-x-auto rounded-instrument border border-hairline">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-hairline bg-recessed font-mono text-[10px] uppercase text-ink-muted">
                    <tr>
                      <th className="px-3.5 py-2.5">Удобрение (тук)</th>
                      <th className="px-3 py-2.5 text-right">кг / га</th>
                      <th
                        className={`px-3 py-2.5 text-right ${
                          highlightSotka ? 'bg-recessed font-bold text-pine' : ''
                        }`}
                      >
                        кг / сотка
                      </th>
                      <th className="px-3.5 py-2.5 text-right">На участок</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium text-ink-primary">
                        Аммиачная селитра (34.4% N)
                      </td>
                      <td className="tabular-mono px-3 py-2.5 text-right">
                        {fertilizerPlan.perHa.ammoniumNitrateKgPerHa}
                      </td>
                      <td
                        className={`tabular-mono px-3 py-2.5 text-right ${
                          highlightSotka ? 'bg-recessed font-bold text-pine' : ''
                        }`}
                      >
                        {fertilizerPlan.perSotkaKg.ammoniumNitrateKgPerHa}
                      </td>
                      <td className="tabular-mono px-3.5 py-2.5 text-right font-semibold text-ink-primary">
                        {fertilizerPlan.totalPlotKg.ammoniumNitrateKgPerHa} кг
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium text-ink-primary">
                        Карбамид / Мочевина (46% N)
                      </td>
                      <td className="tabular-mono px-3 py-2.5 text-right">
                        {fertilizerPlan.perHa.ureaKgPerHa}
                      </td>
                      <td
                        className={`tabular-mono px-3 py-2.5 text-right ${
                          highlightSotka ? 'bg-recessed font-bold text-pine' : ''
                        }`}
                      >
                        {fertilizerPlan.perSotkaKg.ureaKgPerHa}
                      </td>
                      <td className="tabular-mono px-3.5 py-2.5 text-right font-semibold text-ink-primary">
                        {fertilizerPlan.totalPlotKg.ureaKgPerHa} кг
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium text-ink-primary">
                        Двойной суперфосфат (46% P₂O₅)
                      </td>
                      <td className="tabular-mono px-3 py-2.5 text-right">
                        {fertilizerPlan.perHa.superphosphateKgPerHa}
                      </td>
                      <td
                        className={`tabular-mono px-3 py-2.5 text-right ${
                          highlightSotka ? 'bg-recessed font-bold text-pine' : ''
                        }`}
                      >
                        {fertilizerPlan.perSotkaKg.superphosphateKgPerHa}
                      </td>
                      <td className="tabular-mono px-3.5 py-2.5 text-right font-semibold text-ink-primary">
                        {fertilizerPlan.totalPlotKg.superphosphateKgPerHa} кг
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-medium text-ink-primary">
                        Хлористый калий (60% K₂O)
                      </td>
                      <td className="tabular-mono px-3 py-2.5 text-right">
                        {fertilizerPlan.perHa.potassiumChlorideKgPerHa}
                      </td>
                      <td
                        className={`tabular-mono px-3 py-2.5 text-right ${
                          highlightSotka ? 'bg-recessed font-bold text-pine' : ''
                        }`}
                      >
                        {fertilizerPlan.perSotkaKg.potassiumChlorideKgPerHa}
                      </td>
                      <td className="tabular-mono px-3.5 py-2.5 text-right font-semibold text-ink-primary">
                        {fertilizerPlan.totalPlotKg.potassiumChlorideKgPerHa} кг
                      </td>
                    </tr>
                    <tr className="bg-recessed">
                      <td className="px-3.5 py-2.5 font-semibold text-pine">
                        Нитроаммофоска (16-16-16, база)
                      </td>
                      <td className="tabular-mono px-3 py-2.5 text-right">
                        {fertilizerPlan.perHa.nitroammophoskaKgPerHa}
                      </td>
                      <td
                        className={`tabular-mono px-3 py-2.5 text-right font-bold ${
                          highlightSotka ? 'bg-recessed text-pine' : ''
                        }`}
                      >
                        {fertilizerPlan.perSotkaKg.nitroammophoskaKgPerHa}
                      </td>
                      <td className="tabular-mono px-3.5 py-2.5 text-right font-bold text-pine">
                        {fertilizerPlan.totalPlotKg.nitroammophoskaKgPerHa} кг
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Liming Module */}
            <div className="atlas-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <div className="specimen-line">ИЗВЕСТКОВАНИЕ КИСЛЫХ ПОЧВ</div>
                  <HelpTip topic="lime_dolomite" />
                </div>
                <StatusBadge
                  label={
                    fertilizerPlan.liming.needsLiming
                      ? `Требуется · ${fertilizerPlan.liming.caco3TPerHa} т/га CaCO₃`
                      : 'Известкование не требуется'
                  }
                  tone={fertilizerPlan.liming.needsLiming ? 'warn' : 'ok'}
                />
              </div>

              <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                {fertilizerPlan.liming.message}
              </p>

              {fertilizerPlan.liming.needsLiming && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="atlas-recessed min-w-0 p-3">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                      <HelpTip topic="lime_dolomite" inlineText="ДОЛОМИТОВАЯ МУКА" />
                    </div>
                    <div className="tabular-mono mt-1 text-lg font-bold text-ink-primary">
                      {fertilizerPlan.liming.dolomiteTPerHa} т/га
                    </div>
                    <div className="tabular-mono text-xs text-ink-secondary">
                      {fertilizerPlan.liming.dolomiteKgPerSotka} кг / сотка
                    </div>
                  </div>
                  <div className="atlas-recessed p-3">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                      <HelpTip topic="lime_dolomite" inlineText="ГАШЁНАЯ ИЗВЕСТЬ" />
                    </div>
                    <div className="tabular-mono mt-1 text-lg font-bold text-ink-primary">
                      {fertilizerPlan.liming.slakedLimeTPerHa} т/га
                    </div>
                    <div className="tabular-mono text-xs text-ink-secondary">
                      {fertilizerPlan.liming.slakedLimeKgPerSotka} кг / сотка
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Field Reference Handbook */}
      {subTab === 'handbook' && (
        <FieldHandbookPanel onOpenGlossary={onOpenGlossary} />
      )}
    </div>
  );
};
