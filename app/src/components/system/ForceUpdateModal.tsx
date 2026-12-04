import React, { useEffect, useState } from 'react';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  addApkDownloadProgressListener,
  downloadAndInstallApk,
  type ApkDownloadProgress,
  type AppUpdateInfo,
} from '@/services/appUpdater';
import { useRegisterBackLayer } from '@/services/backNavigation';
import { isNativePlatform } from '@/services/supabaseClient';

interface ForceUpdateModalProps {
  updateInfo: AppUpdateInfo | null;
  onLockedBackPress?: () => void;
}

/**
 * Mandatory blocking update modal on Android APK when a newer GitHub Release exists.
 * Downloads APK directly inside the app with progress UI and falls back to browser on error.
 */
export const ForceUpdateModal: React.FC<ForceUpdateModalProps> = ({
  updateInfo,
  onLockedBackPress,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<ApkDownloadProgress | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useRegisterBackLayer(
    Boolean(updateInfo),
    () => {
      onLockedBackPress?.();
    },
    'force-update-lock',
  );

  useEffect(() => {
    setDownloading(false);
    setProgress(null);
    setNeedsPermission(false);
    setErrorMessage(null);
  }, [updateInfo?.tagName]);

  useEffect(() => {
    if (!updateInfo || !isNativePlatform()) return;
    let disposed = false;
    let handle: PluginListenerHandle | null = null;
    const promise = addApkDownloadProgressListener((ev) => {
      if (!disposed) {
        setProgress(ev);
      }
    });
    if (promise) {
      promise
        .then((listener) => {
          if (disposed) {
            void listener.remove();
          } else {
            handle = listener;
          }
        })
        .catch(() => undefined);
    }
    return () => {
      disposed = true;
      if (handle) {
        void handle.remove();
      }
    };
  }, [updateInfo]);

  if (!updateInfo) return null;

  const isNative = isNativePlatform();

  const handleNativeInstall = async () => {
    setDownloading(true);
    setErrorMessage(null);
    setNeedsPermission(false);
    setProgress({ percent: 0, downloadedMb: 0, totalMb: 0 });
    try {
      const result = await downloadAndInstallApk(
        updateInfo.downloadUrl,
        `SoilAtlas-v${updateInfo.latestVersion}.apk`,
      );
      if (result.needsPermission) {
        setNeedsPermission(true);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Не удалось скачать APK напрямую. Попробуйте установить через браузер.',
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="force-update-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-sheet border border-pine/60 bg-card">
        <div className="border-b border-hairline px-5 py-4">
          <div className="specimen-line flex items-center gap-1.5 text-pine">
            <RefreshCw size={12} strokeWidth={2} />
            <span>ОБЯЗАТЕЛЬНОЕ ОБНОВЛЕНИЕ APK</span>
          </div>
          <h2
            id="force-update-title"
            className="mt-1 text-xl font-bold text-ink-primary"
          >
            Доступно обновление
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="rounded-[4px] border border-hairline bg-recessed px-2 py-0.5 text-ink-secondary">
              Установлена: v{updateInfo.currentVersion}
            </span>
            <span className="rounded-[4px] bg-pine px-2 py-0.5 font-bold text-ink-onPine">
              Новая: {updateInfo.tagName}
            </span>
          </div>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4">
          <div className="text-xs font-semibold text-ink-primary">
            {updateInfo.releaseName}
          </div>
          <div className="max-h-52 overflow-y-auto rounded-instrument border border-hairline bg-recessed p-3.5 text-xs leading-relaxed text-ink-secondary whitespace-pre-line">
            {updateInfo.changelog}
          </div>

          {downloading && (
            <div className="space-y-1.5 rounded-instrument border border-pine/40 bg-recessed p-3">
              <div className="flex items-center justify-between font-mono text-[11px] text-ink-primary">
                <span>Загрузка APK-пакета...</span>
                <span className="font-bold text-pine">
                  {progress?.percent ?? 0}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-paper">
                <div
                  className="h-full rounded-full bg-pine transition-all duration-150"
                  style={{
                    width: `${Math.min(100, Math.max(0, progress?.percent ?? 0))}%`,
                  }}
                />
              </div>
              <div className="font-mono text-[10px] text-ink-muted">
                {progress && progress.totalMb > 0
                  ? `${progress.downloadedMb.toFixed(1)} из ${progress.totalMb.toFixed(1)} МБ`
                  : progress && progress.downloadedMb > 0
                    ? `Загружено ${progress.downloadedMb.toFixed(1)} МБ`
                    : 'Соединение с сервером GitHub Releases...'}
              </div>
            </div>
          )}

          {needsPermission && (
            <div className="flex items-start gap-2 rounded-instrument border border-ochre/60 bg-recessed p-3 text-xs text-ink-primary">
              <ShieldAlert size={16} className="mt-0.5 shrink-0 text-ochre" />
              <div className="leading-relaxed">
                Разрешите установку из неизвестных источников для «Почвоведа» в
                открывшихся настройках Android, затем вернитесь и нажмите кнопку
                <strong> «Продолжить установку»</strong> ниже.
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="flex items-start gap-2 rounded-instrument border border-terracotta/60 bg-recessed p-3 text-xs text-terracotta">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div className="leading-relaxed">{errorMessage}</div>
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-ink-muted">
            Все сохранённые на устройстве пробы останутся на месте и продолжат
            синхронизироваться с вашим аккаунтом.
          </p>
        </div>

        <div className="space-y-2 border-t border-hairline bg-recessed p-4">
          {isNative ? (
            <>
              <button
                type="button"
                onClick={() => void handleNativeInstall()}
                disabled={downloading}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-sm font-bold text-ink-onPine transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                {downloading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Download size={16} strokeWidth={2} />
                )}
                <span>
                  {downloading
                    ? `Скачивание... ${progress?.percent ?? 0}%`
                    : needsPermission
                      ? 'Продолжить установку'
                      : 'Скачать и установить'}
                </span>
              </button>

              {(errorMessage || needsPermission) && (
                <a
                  href={updateInfo.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-card px-3 text-xs font-medium text-ink-secondary hover:border-pine hover:text-ink-primary"
                >
                  <span>Скачать через браузер</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </>
          ) : (
            <a
              href={updateInfo.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-sm font-bold text-ink-onPine transition-transform active:scale-[0.98]"
            >
              <Download size={16} strokeWidth={2} />
              <span>Скачать и обновить</span>
              <ExternalLink size={14} strokeWidth={2} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
