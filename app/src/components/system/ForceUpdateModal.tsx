import React from 'react';
import { Download, ExternalLink, RefreshCw } from 'lucide-react';
import type { AppUpdateInfo } from '@/services/appUpdater';
import { useRegisterBackLayer } from '@/services/backNavigation';

interface ForceUpdateModalProps {
  updateInfo: AppUpdateInfo | null;
  onLockedBackPress?: () => void;
}

/**
 * Mandatory blocking update modal on Android APK when a newer GitHub Release exists.
 * Deliberately provides no close or dismiss button.
 */
export const ForceUpdateModal: React.FC<ForceUpdateModalProps> = ({
  updateInfo,
  onLockedBackPress,
}) => {
  useRegisterBackLayer(
    Boolean(updateInfo),
    () => {
      onLockedBackPress?.();
    },
    'force-update-lock',
  );

  if (!updateInfo) return null;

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
          <div className="max-h-56 overflow-y-auto rounded-instrument border border-hairline bg-recessed p-3.5 text-xs leading-relaxed text-ink-secondary whitespace-pre-line">
            {updateInfo.changelog}
          </div>
          <p className="text-[11px] leading-relaxed text-ink-muted">
            Для продолжения работы установите актуальную версию из системного
            браузера. Все сохранённые на устройстве пробы сохранятся и продолжат
            синхронизироваться с вашим аккаунтом.
          </p>
        </div>

        <div className="border-t border-hairline bg-recessed p-4">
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
        </div>
      </div>
    </div>
  );
};
