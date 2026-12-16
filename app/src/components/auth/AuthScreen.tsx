import React, { useState } from 'react';
import { Moon, Sun, UserCheck } from 'lucide-react';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import { CloudAuthPanel } from '@/components/auth/CloudAuthPanel';
import { APP_VERSION } from '@/config/appVersion';
import { continueAsGuest } from '@/services/authStore';
import { formatDetailedError } from '@/utils/errorFormat';
import {
  EXPERIENCE_LEVEL_META,
  type ExperienceLevel,
  type ThemeMode,
} from '@/types/soil';

interface AuthScreenProps {
  serverUrl: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: () => void;
}

const LEVELS: ExperienceLevel[] = ['beginner', 'hobbyist', 'pro'];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  serverUrl,
  theme,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [experienceLevel, setExperienceLevel] =
    useState<ExperienceLevel>('hobbyist');
  const [guestSubmitting, setGuestSubmitting] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);

  const handleGuest = async () => {
    setGuestSubmitting(true);
    setGuestError(null);
    try {
      await continueAsGuest(experienceLevel);
      onAuthenticated();
    } catch (err) {
      setGuestError(formatDetailedError(err, 'Не удалось запустить гостевой режим.'));
    } finally {
      setGuestSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-paper p-4 text-ink-primary sm:p-6">
      {/* Top Bar */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <AtlasEmblem size={30} />
          <div className="flex items-center gap-1.5 text-lg font-bold tracking-tight">
            <span>Почвовед</span>
            <span className="h-2 w-2 rounded-full bg-pine" aria-hidden="true" />
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex min-h-[40px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-3 font-mono text-[11px] text-ink-secondary hover:border-pine"
          aria-label="Переключить тему"
        >
          {theme === 'light' ? (
            <Moon size={15} strokeWidth={1.75} />
          ) : (
            <Sun size={15} strokeWidth={1.75} className="text-ochre" />
          )}
          <span>{theme === 'light' ? 'Тёмная' : 'Светлая'}</span>
        </button>
      </div>

      {/* Main Auth Card */}
      <div className="mx-auto my-6 w-full max-w-md space-y-4">
        <div className="atlas-surface p-5 sm:p-6">
          <div className="specimen-line">SOILATLAS · ОБЛАЧНЫЙ АККАУНТ</div>
          <h1 className="mt-1 text-2xl font-bold text-ink-primary">
            Полевой мониторинг почв
          </h1>
          <p className="mb-4 mt-1 text-xs leading-relaxed text-ink-secondary">
            SoilAtlas помогает отмечать на карте места исследования, сохранять фотографии
            и сравнивать слои почвы. Войдите по паролю, коду на почту или через Яндекс ID.
          </p>

          <CloudAuthPanel
            serverUrl={serverUrl}
            initialExperienceLevel={experienceLevel}
            onExperienceLevelChange={setExperienceLevel}
            onAuthenticated={onAuthenticated}
          />
        </div>

        {/* Guest Offline Mode Card */}
        <div className="atlas-surface p-4">
          <div className="mb-3">
            <div className="mb-1.5 font-mono text-[10px] uppercase text-ink-muted">
              УРОВЕНЬ ДЛЯ ГОСТЕВОГО ВХОДА
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setExperienceLevel(lvl)}
                  className={`min-h-[34px] rounded-[5px] border px-2 text-xs font-semibold ${
                    experienceLevel === lvl
                      ? 'border-pine bg-pine text-ink-onPine'
                      : 'border-hairline bg-recessed text-ink-secondary'
                  }`}
                >
                  {EXPERIENCE_LEVEL_META[lvl].label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleGuest}
            disabled={guestSubmitting}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument border border-hairline bg-recessed px-4 text-xs font-semibold text-ink-primary transition-colors hover:border-pine disabled:opacity-50"
          >
            <UserCheck size={15} strokeWidth={1.75} className="text-pine" />
            <span>
              {guestSubmitting
                ? 'Вход...'
                : 'Локальный режим без аккаунта (без облака)'}
            </span>
          </button>
          {guestError && (
            <div className="mt-2 rounded-instrument border border-status-danger/50 bg-recessed px-3 py-2 text-xs text-status-danger">
              {guestError}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto w-full max-w-md text-center font-mono text-[10px] text-ink-muted">
        SoilAtlas v{APP_VERSION} · МОУ «Самарская СОШ» · Автономная база + облачная синхронизация
      </div>
    </div>
  );
};
