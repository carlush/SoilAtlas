import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Cpu,
  Image as ImageIcon,
  KeyRound,
  ScanLine,
  Sparkles,
  VideoOff,
} from 'lucide-react';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { soilDb } from '@/db/soilDb';
import { MUNSELL_SOIL_SWATCHES } from '@/science/munsellAnalyzer';
import {
  runNeuralSoilScan,
  runVisionAiSoilScan,
  type VisionSoilAnalysis,
} from '@/services/visionAi';
import {
  MOISTURE_LABELS,
  STRUCTURE_LABELS,
  type AppSettings,
} from '@/types/soil';

interface SoilLensScannerProps {
  settings: AppSettings | undefined;
  initialPhotoDataUrl?: string;
  onApplyResult: (result: VisionSoilAnalysis, photoDataUrl: string) => void;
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
  initialPhotoDataUrl,
  onApplyResult,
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

  // Quick Inline Vision AI Config Drawer
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [quickProvider, setQuickProvider] = useState<AppSettings['aiProvider']>(
    settings?.aiProvider ?? 'gemini',
  );
  const [quickKey, setQuickKey] = useState(settings?.aiApiKey ?? '');
  const [quickModel, setQuickModel] = useState(settings?.aiModel ?? 'gemini-2.5-flash');

  useEffect(() => {
    if (!settings) return;
    setQuickProvider(settings.aiProvider === 'offline' ? 'gemini' : settings.aiProvider);
    setQuickKey(settings.aiApiKey);
    setQuickModel(settings.aiModel);
  }, [settings]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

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
      // 1. Always run real in-browser TensorFlow.js neural network + texture CV pipeline
      const neuralResult = await runNeuralSoilScan(dataUrl);
      setScanResult(neuralResult);

      // 2. If cloud Vision AI key is configured, also run multimodal Vision LLM & combine
      if (
        settings &&
        settings.aiProvider !== 'offline' &&
        settings.aiApiKey.trim() &&
        navigator.onLine
      ) {
        try {
          const online = await runVisionAiSoilScan(dataUrl, settings);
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

  const handleSaveQuickVisionKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = quickKey.trim();
    const nextProvider = trimmedKey ? quickProvider : 'offline';
    const nextBase =
      nextProvider === 'openrouter'
        ? 'https://openrouter.ai/api/v1'
        : settings?.aiBaseUrl || 'https://openrouter.ai/api/v1';

    await soilDb.settings.update('default', {
      aiProvider: nextProvider,
      aiApiKey: trimmedKey,
      aiBaseUrl: nextBase,
      aiModel: quickModel.trim() || (nextProvider === 'openrouter' ? 'google/gemini-2.5-flash' : 'gemini-2.5-flash'),
    });
    setShowKeyConfig(false);
    if (photoDataUrl) {
      const updated = await soilDb.settings.get('default');
      if (updated && updated.aiProvider !== 'offline' && updated.aiApiKey.trim()) {
        setAnalyzing(true);
        setAiError(null);
        try {
          const online = await runVisionAiSoilScan(photoDataUrl, updated);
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

  return (
    <div className="atlas-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <div>
          <div className="specimen-line">SOILLENSSCANNER · TF.JS NEURAL + VISION AI</div>
          <h3 className="mt-0.5 text-base font-bold text-ink-primary">
            Нейросетевой сканер почвы по фото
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

      {/* Inline Quick Vision API Key Drawer */}
      {showKeyConfig && (
        <form
          onSubmit={handleSaveQuickVisionKey}
          className="mt-3 space-y-2.5 rounded-instrument border border-hairline bg-recessed p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase text-ink-muted">
              ПОДКЛЮЧИТЬ ОБЛАЧНУЮ VISION-МОДЕЛЬ (GEMINI / OPENROUTER)
            </span>
            <div className="flex gap-1">
              {(
                [
                  { id: 'gemini', label: 'Gemini', defModel: 'gemini-2.5-flash' },
                  { id: 'openrouter', label: 'OpenRouter', defModel: 'google/gemini-2.5-flash' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setQuickProvider(p.id);
                    setQuickModel(p.defModel);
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
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="password"
              value={quickKey}
              onChange={(e) => setQuickKey(e.target.value)}
              placeholder="API-ключ (Gemini AIza... или OpenRouter sk-or-...)"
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
              type="submit"
              className="min-h-[38px] rounded-instrument bg-pine px-3 text-xs font-semibold text-ink-onPine sm:col-span-2"
            >
              Применить
            </button>
          </div>
        </form>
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
                  Наведите камеру на свежий срез почвы или комок в руке
                </p>
                <p className="mt-1 font-mono text-[10px] text-ink-muted">
                  АНАЛИЗ ТЕКСТУРЫ (SOBEL), СТРУКТУРЫ, ВЛАЖНОСТИ И ЦВЕТА CIELAB
                </p>
              </div>
            )}

            {/* Optical Reticle Grid & Corner Brackets */}
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-[#F4F5F4]/20" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-[#F4F5F4]/20" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-[#F4F5F4]/20" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-[#F4F5F4]/20" />

              {/* Central Analysis Crop Box */}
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

        {/* Munsell Reference Strip */}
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

      {/* Neural + Vision Result Card */}
      {scanResult && (
        <div className="mt-4 space-y-3 rounded-instrument border border-hairline bg-recessed p-3.5">
          {/* Non-Soil Rejection Warning if detected */}
          {scanResult.neural && !scanResult.neural.isLikelySoil && (
            <div className="flex items-start gap-2 rounded-instrument border border-status-warn/50 bg-card p-2.5 text-xs text-status-warn">
              <AlertTriangle size={15} strokeWidth={2} className="mt-0.5 shrink-0" />
              <div>
                <strong>Предупреждение нейросети:</strong> {scanResult.neural.sceneHint}
              </div>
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
                <div className="font-mono text-xs font-bold text-ink-primary">
                  Munsell {scanResult.munsellCode} · Гумус {scanResult.estimatedHumusRange}
                </div>
                <div className="text-xs font-semibold text-ink-primary">
                  {scanResult.suggestedSoilType}
                </div>
              </div>
            </div>
            <StatusBadge
              label={
                scanResult.source === 'vision-ai'
                  ? 'Vision AI'
                  : 'TF.js Нейросеть'
              }
              tone={
                scanResult.neural && !scanResult.neural.isLikelySoil
                  ? 'warn'
                  : 'ok'
              }
            />
          </div>

          {/* Real TF.js Neural Network Top-3 Class Probabilities */}
          {scanResult.neural && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <Cpu size={11} strokeWidth={1.75} className="text-pine" />
                  <span>ВЕРОЯТНОСТИ КЛАССОВ ПОЧВ (TF.JS)</span>
                </span>
                <span>
                  СТРУКТУРА: {STRUCTURE_LABELS[scanResult.visibleStructure]} (
                  {Math.round(scanResult.neural.structureProbability * 100)}%)
                </span>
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

              {/* Multi-modal Texture & Feature Metrics Strip */}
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

              {scanResult.neural.usedMobileNet &&
                scanResult.neural.mobileNetTopLabels.length > 0 && (
                  <div className="font-mono text-[10px] text-ink-muted">
                    MobileNetV2 сцена:{' '}
                    <span className="text-ink-secondary">
                      {scanResult.neural.mobileNetTopLabels.slice(0, 3).join(' · ')}
                    </span>
                  </div>
                )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="font-mono text-[10px] text-ink-muted">СТРУКТУРА: </span>
              <span className="font-medium text-ink-primary">
                {STRUCTURE_LABELS[scanResult.visibleStructure]}
              </span>
            </div>
            <div>
              <span className="font-mono text-[10px] text-ink-muted">ВЛАЖНОСТЬ: </span>
              <span className="font-medium text-ink-primary">
                {MOISTURE_LABELS[scanResult.moistureState]}
              </span>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-ink-secondary">
            {scanResult.observation}
          </p>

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
    </div>
  );
};
