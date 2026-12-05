import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  Cpu,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  MessageSquarePlus,
  ScanLine,
  Sparkles,
  VideoOff,
} from 'lucide-react';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { ApiKeyGuideModal } from '@/components/help/ApiKeyGuideModal';
import { HelpTip } from '@/components/help/HelpTip';
import { soilDb } from '@/db/soilDb';
import { MUNSELL_SOIL_SWATCHES } from '@/science/munsellAnalyzer';
import { generateScannerBreakdown } from '@/science/offlineAgroExpert';
import { useRegisterBackLayer } from '@/services/backNavigation';
import {
  runNeuralSoilScan,
  runVisionAiSoilScan,
  type VisionSoilAnalysis,
} from '@/services/visionAi';
import {
  MOISTURE_LABELS,
  STRUCTURE_LABELS,
  type AppSettings,
  type ExperienceLevel,
} from '@/types/soil';

interface SoilLensScannerProps {
  settings: AppSettings | undefined;
  experienceLevel: ExperienceLevel;
  initialPhotoDataUrl?: string;
  onApplyResult: (result: VisionSoilAnalysis, photoDataUrl: string) => void;
  onAskAiWithPhoto?: (photoDataUrl: string, suggestedPrompt: string) => void;
}

const REFERENCE_STRIP = MUNSELL_SOIL_SWATCHES.filter((s) =>
  ['10YR 2/1', '10YR 3/2', '10YR 4/3', '10YR 6/2', '7.5YR 4/4', '5GY 4/1'].includes(
    s.code,
  ),
);

function resizeImageToDataUrl(source: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Не удалось декодировать изображение.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Ошибка чтения файла.'));
    reader.readAsDataURL(source);
  });
}

export const SoilLensScanner: React.FC<SoilLensScannerProps> = ({
  settings,
  experienceLevel,
  initialPhotoDataUrl,
  onApplyResult,
  onAskAiWithPhoto,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    initialPhotoDataUrl,
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [scanResult, setScanResult] = useState<VisionSoilAnalysis | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [appliedFlash, setAppliedFlash] = useState(false);

  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [quickProvider, setQuickProvider] = useState<AppSettings['aiProvider']>(
    settings?.aiProvider ?? 'gemini',
  );
  const [quickKey, setQuickKey] = useState(settings?.aiApiKey ?? '');
  const [quickBaseUrl, setQuickBaseUrl] = useState(
    settings?.aiBaseUrl ?? 'https://openrouter.ai/api/v1',
  );
  const [quickModel, setQuickModel] = useState(settings?.aiModel ?? 'gemini-2.5-flash');

  useEffect(() => {
    if (!settings) return;
    setQuickProvider(settings.aiProvider === 'offline' ? 'gemini' : settings.aiProvider);
    setQuickKey(settings.aiApiKey);
    setQuickBaseUrl(settings.aiBaseUrl);
    setQuickModel(settings.aiModel);
  }, [settings]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useRegisterBackLayer(showKeyConfig, () => setShowKeyConfig(false), 'scanner-key-config');
  useRegisterBackLayer(cameraActive, stopCamera, 'scanner-camera');

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Прямой видеопоток недоступен. Используйте загрузку фото.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      setCameraError('Нет доступа к камере. Выберите снимок из галереи.');
    }
  };

  const runAnalysis = async (dataUrl: string) => {
    setAnalyzing(true);
    setAiError(null);
    try {
      const neuralResult = await runNeuralSoilScan(dataUrl);
      setScanResult(neuralResult);

      if (
        settings &&
        settings.aiProvider !== 'offline' &&
        settings.aiApiKey.trim() &&
        navigator.onLine
      ) {
        try {
          const online = await runVisionAiSoilScan(
            dataUrl,
            settings,
            experienceLevel,
          );
          setScanResult({
            ...online,
            neural: neuralResult.neural,
          });
        } catch (err) {
          setAiError(
            err instanceof Error
              ? `${err.message} Оставлен результат нейросети TF.js.`
              : 'Vision API недоступен; использована нейросеть TF.js.',
          );
        }
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveQuickVisionKey = async () => {
    const trimmedKey = quickKey.trim();
    const nextProvider = trimmedKey ? quickProvider : 'offline';
    const nextBase =
      nextProvider === 'openrouter'
        ? 'https://openrouter.ai/api/v1'
        : nextProvider === 'custom'
          ? quickBaseUrl.trim() || 'https://api.proxyapi.ru/openai/v1'
          : settings?.aiBaseUrl || 'https://openrouter.ai/api/v1';

    await soilDb.settings.update('default', {
      aiProvider: nextProvider,
      aiApiKey: trimmedKey,
      aiBaseUrl: nextBase,
      aiModel:
        quickModel.trim() ||
        (nextProvider === 'openrouter'
          ? 'google/gemini-2.5-flash'
          : nextProvider === 'custom'
            ? 'gpt-4o-mini'
            : 'gemini-2.5-flash'),
    });
    setShowKeyConfig(false);
    if (photoDataUrl) {
      const updated = await soilDb.settings.get('default');
      if (updated && updated.aiProvider !== 'offline' && updated.aiApiKey.trim()) {
        setAnalyzing(true);
        setAiError(null);
        try {
          const online = await runVisionAiSoilScan(
            photoDataUrl,
            updated,
            experienceLevel,
          );
          setScanResult((prev) => ({
            ...online,
            neural: prev?.neural,
          }));
        } catch (err) {
          setAiError(err instanceof Error ? err.message : 'Ошибка Vision API');
        } finally {
          setAnalyzing(false);
        }
      }
    }
  };

  const handleCaptureFrame = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setPhotoDataUrl(dataUrl);
    stopCamera();
    await runAnalysis(dataUrl);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setPhotoDataUrl(dataUrl);
      stopCamera();
      await runAnalysis(dataUrl);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Ошибка загрузки фото.');
    } finally {
      e.target.value = '';
    }
  };

  const handleApply = () => {
    if (!scanResult || !photoDataUrl) return;
    onApplyResult(scanResult, photoDataUrl);
    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 1800);
  };

  const hasCloudVision = Boolean(
    settings && settings.aiProvider !== 'offline' && settings.aiApiKey.trim(),
  );

  const aiBreakdown = useMemo(
    () =>
      scanResult ? generateScannerBreakdown(scanResult, experienceLevel) : null,
    [scanResult, experienceLevel],
  );

  return (
    <div className="atlas-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <div>
          <div className="specimen-line">SOILLENSSCANNER · TF.JS NEURAL + VISION AI</div>
          <h3 className="mt-0.5 flex items-center gap-1.5 text-base font-bold text-ink-primary">
            <span>Нейросетевой сканер почвы по фото</span>
            <HelpTip topic="munsell" />
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowKeyConfig((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-instrument border border-hairline bg-recessed px-2.5 font-mono text-[10px] font-medium text-ink-secondary hover:border-pine hover:text-ink-primary"
          >
            <KeyRound size={12} strokeWidth={1.75} />
            <span>{hasCloudVision ? 'Vision API' : 'Ключ Vision AI'}</span>
          </button>
          <StatusBadge
            label={hasCloudVision ? 'TF.js + Vision AI' : 'Нейросеть TF.js'}
            tone="ok"
          />
        </div>
      </div>

      {showKeyConfig && (
        <div
          className="mt-3 space-y-2.5 rounded-instrument border border-hairline bg-recessed p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase text-ink-muted">
              ПОДКЛЮЧИТЬ ОБЛАЧНУЮ VISION-МОДЕЛЬ
            </span>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-1 rounded-[4px] border border-pine/40 bg-card px-2.5 py-1 text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
            >
              <HelpCircle size={12} strokeWidth={1.75} />
              <span>Где взять ключ? (Гайд)</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'gemini', label: 'Gemini', defModel: 'gemini-2.5-flash', url: '' },
                {
                  id: 'openrouter',
                  label: 'OpenRouter',
                  defModel: 'google/gemini-2.5-flash',
                  url: 'https://openrouter.ai/api/v1',
                },
                {
                  id: 'custom',
                  label: 'OpenAI API / РФ',
                  defModel: 'gpt-4o-mini',
                  url: 'https://api.proxyapi.ru/openai/v1',
                },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setQuickProvider(p.id);
                  setQuickModel(p.defModel);
                  if (p.url) setQuickBaseUrl(p.url);
                }}
                className={`rounded-[4px] border px-2 py-1 text-[11px] font-semibold ${
                  quickProvider === p.id
                    ? 'border-pine bg-pine text-ink-onPine'
                    : 'border-hairline bg-card text-ink-secondary'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="password"
              value={quickKey}
              onChange={(e) => setQuickKey(e.target.value)}
              placeholder="API-ключ (Gemini AIza..., OpenRouter sk-or-... или ProxyAPI)"
              className="min-h-[38px] rounded-instrument border border-hairline bg-card px-2.5 font-mono text-xs text-ink-primary sm:col-span-7 focus:border-pine focus:outline-none"
            />
            <input
              type="text"
              value={quickModel}
              onChange={(e) => setQuickModel(e.target.value)}
              placeholder="Модель"
              className="min-h-[38px] rounded-instrument border border-hairline bg-card px-2.5 font-mono text-xs text-ink-primary sm:col-span-3 focus:border-pine focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveQuickVisionKey}
              className="min-h-[38px] rounded-instrument bg-pine px-3 text-xs font-semibold text-ink-onPine sm:col-span-2"
            >
              Применить
            </button>
          </div>

          {quickProvider === 'custom' && (
            <input
              type="text"
              value={quickBaseUrl}
              onChange={(e) => setQuickBaseUrl(e.target.value)}
              placeholder="Base URL (напр. https://api.proxyapi.ru/openai/v1)"
              className="min-h-[36px] w-full rounded-instrument border border-hairline bg-card px-2.5 font-mono text-[11px] text-ink-primary focus:border-pine focus:outline-none"
            />
          )}
        </div>
      )}

      {/* Viewfinder Frame + Munsell Reference Strip */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative overflow-hidden rounded-instrument border border-hairline bg-black sm:col-span-10">
          <div className="relative aspect-[4/3] w-full">
            {cameraActive ? (
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            ) : photoDataUrl ? (
              <img
                src={photoDataUrl}
                alt="Снимок образца почвы"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-recessed p-4 text-center">
                <ScanLine size={28} strokeWidth={1.5} className="text-pine" />
                <p className="mt-2 text-xs font-medium text-ink-primary">
                  Наведите камеру на свежий срез почвы или комок (рядом белый лист А4)
                </p>
                <p className="mt-1 font-mono text-[10px] text-ink-muted">
                  АНАЛИЗ ТЕКСТУРЫ (SOBEL), СТРУКТУРЫ, ВЛАЖНОСТИ И ЦВЕТА CIELAB
                </p>
              </div>
            )}

            <div className="pointer-events-none absolute inset-0">
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-[#F4F5F4]/20" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-[#F4F5F4]/20" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-[#F4F5F4]/20" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-[#F4F5F4]/20" />

              <div className="absolute left-[18%] top-[18%] h-[64%] w-[64%] border border-pine/80">
                <span className="absolute -left-px -top-px h-2.5 w-2.5 border-l-2 border-t-2 border-pine" />
                <span className="absolute -right-px -top-px h-2.5 w-2.5 border-r-2 border-t-2 border-pine" />
                <span className="absolute -bottom-px -left-px h-2.5 w-2.5 border-b-2 border-l-2 border-pine" />
                <span className="absolute -bottom-px -right-px h-2.5 w-2.5 border-b-2 border-r-2 border-pine" />
              </div>

              {analyzing && (
                <div className="absolute inset-x-0 top-1/2 h-[2px] animate-pulse bg-pine" />
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-row justify-between gap-1.5 rounded-instrument border border-hairline bg-recessed p-2 sm:col-span-2 sm:flex-col">
          {REFERENCE_STRIP.map((sw) => {
            const matched = scanResult?.munsellCode === sw.code;
            return (
              <div
                key={sw.code}
                title={`${sw.code} · ${sw.nameRu}`}
                className={`flex flex-1 items-center gap-1.5 rounded-[4px] border p-1 ${
                  matched ? 'border-pine bg-card' : 'border-transparent'
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-[2px] border border-black/25"
                  style={{ backgroundColor: sw.hex }}
                />
                <span className="hidden font-mono text-[9px] text-ink-secondary sm:inline">
                  {sw.code.replace('10YR ', '').replace('7.5YR ', '').replace('5GY ', '')}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Camera / Upload Action Controls */}
      <div className="mt-3 flex flex-wrap gap-2">
        {cameraActive ? (
          <>
            <button
              type="button"
              onClick={handleCaptureFrame}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
            >
              <Camera size={16} strokeWidth={2} />
              <span>Снять кадр и распознать</span>
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-medium text-ink-secondary"
            >
              <VideoOff size={15} strokeWidth={1.75} />
              <span>Стоп</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={startLiveCamera}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
            >
              <Camera size={16} strokeWidth={1.75} />
              <span>Включить камеру</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-instrument border border-hairline bg-recessed px-4 text-xs font-medium text-ink-primary hover:border-pine"
            >
              <ImageIcon size={16} strokeWidth={1.75} />
              <span>Загрузить фото</span>
            </button>
            {photoDataUrl && (
              <button
                type="button"
                onClick={() => runAnalysis(photoDataUrl)}
                disabled={analyzing}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-instrument border border-hairline bg-paper px-3 text-xs font-medium text-ink-primary hover:border-pine"
              >
                <Sparkles size={14} strokeWidth={1.75} className="text-pine" />
                <span>{analyzing ? 'Анализ...' : 'Повторить анализ'}</span>
              </button>
            )}
          </>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {cameraError && (
        <p className="mt-2 font-mono text-xs text-status-warn">{cameraError}</p>
      )}
      {aiError && (
        <p className="mt-2 font-mono text-xs text-status-warn">{aiError}</p>
      )}

      {/* Neural + Vision Result Card & Live AI Soil Breakdown */}
      {scanResult && (
        <div className="mt-4 space-y-3 rounded-instrument border border-hairline bg-recessed p-3.5">
          {scanResult.neural && !scanResult.neural.isLikelySoil && (
            <div className="flex items-start gap-2 rounded-instrument border border-status-warn/50 bg-card p-2.5 text-xs text-status-warn">
              <AlertTriangle size={15} strokeWidth={2} className="mt-0.5 shrink-0" />
              <div>
                <strong>Предупреждение нейросети:</strong> {scanResult.neural.sceneHint}
              </div>
            </div>
          )}

          {/* Live Level-Adapted "Разбор ИИ-почвоведа" */}
          {aiBreakdown && (
            <div className="rounded-instrument border border-pine/45 bg-card p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                  <Sparkles size={14} strokeWidth={1.75} className="text-pine" />
                  <span>{aiBreakdown.title}</span>
                </span>
                <StatusBadge label={aiBreakdown.sourceLabel} tone="ok" />
              </div>

              <p className="mt-2 text-xs leading-relaxed text-ink-primary">
                {scanResult.source === 'vision-ai'
                  ? scanResult.observation
                  : aiBreakdown.conclusion}
              </p>

              <div className="mt-2.5 space-y-1">
                <div className="font-mono text-[10px] uppercase text-ink-muted">
                  ЧТО ПРОВЕРИТЬ / СДЕЛАТЬ ДАЛЬШЕ
                </div>
                <ul className="space-y-1 text-[11px] leading-snug text-ink-secondary">
                  {aiBreakdown.nextSteps.map((stepText) => (
                    <li key={stepText} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pine" />
                      <span>{stepText}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {onAskAiWithPhoto && photoDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onAskAiWithPhoto(
                      photoDataUrl,
                      `Разбери эту фотографию почвы (определено как ${scanResult.suggestedSoilType}, Munsell ${scanResult.munsellCode}, гумус ${scanResult.estimatedHumusRange}). Что посадить и как улучшить участок?`,
                    )
                  }
                  className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-instrument border border-pine bg-recessed px-3 text-xs font-semibold text-pine transition-colors hover:bg-pine hover:text-ink-onPine"
                >
                  <MessageSquarePlus size={14} strokeWidth={1.75} />
                  <span>Спросить ИИ по этому фото</span>
                  <ArrowRight size={13} strokeWidth={2} />
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2.5">
            <div className="flex items-center gap-2.5">
              {scanResult.neural && (
                <span
                  className="h-7 w-7 rounded-[4px] border border-hairline"
                  style={{ backgroundColor: scanResult.neural.colorMatch.bestMatch.hex }}
                />
              )}
              <div>
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-bold text-ink-primary">
                  <HelpTip
                    topic="munsell"
                    inlineText={`Munsell ${scanResult.munsellCode}`}
                  />
                  <span>·</span>
                  <HelpTip
                    topic="humus"
                    inlineText={`Гумус ${scanResult.estimatedHumusRange}`}
                  />
                </div>
                <div className="text-xs font-semibold text-ink-primary">
                  {scanResult.suggestedSoilType}
                </div>
              </div>
            </div>
            <span className="flex flex-wrap items-center gap-1 font-mono text-[10px] text-ink-muted">
              <HelpTip
                topic="structure"
                inlineText={STRUCTURE_LABELS[scanResult.visibleStructure]}
              />
              <span>·</span>
              <HelpTip
                topic="moisture"
                inlineText={MOISTURE_LABELS[scanResult.moistureState]}
              />
            </span>
          </div>

          {scanResult.neural && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <Cpu size={11} strokeWidth={1.75} className="text-pine" />
                  <span>ВЕРОЯТНОСТИ КЛАССОВ ПОЧВ (TF.JS)</span>
                </span>
                <HelpTip
                  topic="munsell"
                  inlineText={`ΔE ${scanResult.neural.colorMatch.deltaE}`}
                />
              </div>
              <div className="space-y-1">
                {scanResult.neural.soilProbabilities.map((item) => (
                  <div key={item.label} className="flex items-center gap-2 text-[11px]">
                    <span className="w-44 truncate text-ink-secondary">
                      {item.label}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-card">
                      <div
                        className="h-full bg-pine"
                        style={{ width: `${Math.round(item.probability * 100)}%` }}
                      />
                    </div>
                    <span className="tabular-mono w-9 text-right font-mono text-[10px] font-semibold text-ink-primary">
                      {Math.round(item.probability * 100)}%
                    </span>
                  </div>
                ))}
              </div>

              {experienceLevel === 'pro' && (
                <div className="grid grid-cols-3 gap-1.5 pt-1 font-mono text-[10px] text-ink-secondary sm:grid-cols-6">
                  <div className="rounded-[4px] bg-card px-2 py-1">
                    <div className="text-ink-muted">SOBEL</div>
                    <div className="tabular-mono font-semibold text-ink-primary">
                      {scanResult.neural.features.sobelEdgeMean.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-[4px] bg-card px-2 py-1">
                    <div className="text-ink-muted">ДИСП.</div>
                    <div className="tabular-mono font-semibold text-ink-primary">
                      {scanResult.neural.features.localBlockVariance.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-[4px] bg-card px-2 py-1">
                    <div className="text-ink-muted">ТРЕЩ.</div>
                    <div className="tabular-mono font-semibold text-ink-primary">
                      {Math.round(scanResult.neural.features.darkValleyCrackRatio * 100)}%
                    </div>
                  </div>
                  <div className="rounded-[4px] bg-card px-2 py-1">
                    <div className="text-ink-muted">SiO₂</div>
                    <div className="tabular-mono font-semibold text-ink-primary">
                      {Math.round(scanResult.neural.features.bleachedSilicaRatio * 100)}%
                    </div>
                  </div>
                  <div className="rounded-[4px] bg-card px-2 py-1">
                    <div className="text-ink-muted">БЛЕСК</div>
                    <div className="tabular-mono font-semibold text-ink-primary">
                      {Math.round(scanResult.neural.features.specularWetSheenRatio * 100)}%
                    </div>
                  </div>
                  <div className="rounded-[4px] bg-card px-2 py-1">
                    <div className="text-ink-muted">L*</div>
                    <div className="tabular-mono font-semibold text-ink-primary">
                      {scanResult.neural.features.labL.toFixed(0)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleApply}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
          >
            <Check size={15} strokeWidth={2} />
            <span>
              {appliedFlash
                ? 'Параметры применены к форме пробы'
                : 'Подставить в форму пробы'}
            </span>
          </button>
        </div>
      )}

      <ApiKeyGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onApplyPreset={async (preset) => {
          if (preset.provider === 'offline') {
            setQuickKey('');
            await soilDb.settings.update('default', {
              aiProvider: 'offline',
              aiApiKey: '',
            });
            setShowKeyConfig(false);
            return;
          }
          setQuickProvider(preset.provider);
          setQuickModel(preset.model);
          if (preset.baseUrl) setQuickBaseUrl(preset.baseUrl);
        }}
      />
    </div>
  );
};
