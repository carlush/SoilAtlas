import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Compass,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { SoilMascot } from '@/components/brand/SoilMascot';
import { soilDb } from '@/db/soilDb';
import { useRegisterBackLayer } from '@/services/backNavigation';
import { isSupabaseConfigured } from '@/services/supabaseClient';
import { triggerBackgroundSupabaseSync } from '@/services/supabaseSync';
import {
  EXPERIENCE_LEVEL_META,
  type AppSettings,
  type ExperienceLevel,
} from '@/types/soil';

interface OnboardingWizardProps {
  experienceLevel: ExperienceLevel;
  onChangeExperienceLevel: (level: ExperienceLevel) => Promise<void>;
  settings: AppSettings | undefined;
  onStartTour: () => void;
  onClose: () => void;
}

const LEVELS: ExperienceLevel[] = ['beginner', 'hobbyist', 'pro'];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  experienceLevel,
  onChangeExperienceLevel,
  settings,
  onStartTour,
  onClose,
}) => {
  const [step, setStep] = useState(0);
  const [cloudAiEnabled, setCloudAiEnabled] = useState<boolean>(
    isSupabaseConfigured() &&
      !(settings?.aiProvider === 'offline' && settings?.aiModeManualOffline),
  );

  useRegisterBackLayer(true, onClose, 'onboarding-wizard');

  const totalSteps = 4;
  const progressPct = ((step + 1) / totalSteps) * 100;

  const saveAiChoice = async (useOfflineOnly: boolean) => {
    await soilDb.settings.update('default', {
      aiProvider: useOfflineOnly ? 'offline' : 'gemini',
      aiApiKey: '',
      aiBaseUrl: '',
      aiModel: 'gemini-4-hydrogen',
      aiModeManualOffline: useOfflineOnly,
    });
    triggerBackgroundSupabaseSync();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Стартовый онбординг Почвовед"
    >
      <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-sheet border border-hairline bg-card">
        {/* Progress Header */}
        <div className="border-b border-hairline p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-pine">
              {step === 0
                ? 'ДОБРО ПОЖАЛОВАТЬ В SOILATLAS'
                : `НАСТРОЙКА ПОМОЩНИКА · ШАГ ${step + 1} ИЗ ${totalSteps}`}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-[4px] border border-hairline px-2 py-1 font-mono text-[10px] text-ink-muted hover:text-ink-primary"
            >
              <span>Закрыть</span>
              <X size={12} strokeWidth={1.75} />
            </button>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-recessed">
            <div
              className="h-full bg-pine transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Step Content */}
        <div className="max-h-[72dvh] space-y-4 overflow-y-auto p-5">
          {step === 0 && (
            <>
              <div className="flex flex-col items-center text-center sm:flex-row sm:items-center sm:gap-4 sm:text-left">
                <SoilMascot mood="greet" size={82} />
                <div className="mt-2 sm:mt-0">
                  <div className="specimen-line text-pine">ПОЛЕВОЙ АССИСТЕНТ</div>
                  <h2 className="mt-1 text-xl font-bold text-ink-primary sm:text-2xl">
                    Привет! Я Почвовед
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    Помогу создать участок на карте, проанализировать почву по фото
                    или вручную и рассчитать удобрения и эрозию.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex w-full items-center justify-between gap-3 rounded-sheet border border-pine bg-pine p-4 text-left text-ink-onPine transition-transform active:scale-[0.99]"
                >
                  <div>
                    <div className="text-sm font-bold sm:text-base">
                      Я здесь впервые — покажи, как работать
                    </div>
                    <div className="mt-0.5 text-xs opacity-90">
                      Выбор уровня опыта, памятка съёмки и живое обучение по экранам
                    </div>
                  </div>
                  <ArrowRight size={18} strokeWidth={2.2} className="shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="flex w-full items-center justify-between gap-3 rounded-sheet border border-hairline bg-recessed p-4 text-left text-ink-primary transition-colors hover:border-pine/60"
                >
                  <div>
                    <div className="text-sm font-bold">
                      Уже пользовался — сразу к делу
                    </div>
                    <div className="mt-0.5 text-xs text-ink-secondary">
                      Мгновенно закрыть знакомство и запомнить мой выбор
                    </div>
                  </div>
                  <Check size={17} strokeWidth={2} className="shrink-0 text-pine" />
                </button>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="flex items-start gap-3">
                <SoilMascot mood="hint" size={56} />
                <div>
                  <h2 className="text-lg font-bold text-ink-primary sm:text-xl">
                    Выберите ваш уровень опыта
                  </h2>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Я подстрою язык подсказок, сложность экранов и ответы ИИ под
                    ваши задачи. Переключить можно в любой момент в шапке.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {LEVELS.map((lvl) => {
                  const active = experienceLevel === lvl;
                  const meta = EXPERIENCE_LEVEL_META[lvl];
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onChangeExperienceLevel(lvl)}
                      className={`flex w-full items-start justify-between gap-2 rounded-instrument border p-3 text-left transition-colors ${
                        active
                          ? 'border-pine bg-recessed'
                          : 'border-hairline bg-paper hover:border-pine/50'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold text-ink-primary">
                          {meta.label}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-secondary">
                          {meta.shortDesc}
                        </div>
                      </div>
                      {active && (
                        <Check size={16} strokeWidth={2.2} className="mt-0.5 shrink-0 text-pine" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onStartTour}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument border border-pine/50 bg-recessed px-4 text-xs font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
              >
                <Compass size={15} strokeWidth={2} />
                <span>Запустить живое обучение сейчас</span>
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div className="flex items-start gap-3">
                <SoilMascot mood="hint" size={56} />
                <div>
                  <h2 className="text-lg font-bold text-ink-primary sm:text-xl">
                    ИИ-сканер и правила полевой съёмки
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    Встроенная нейросеть TF.js работает полностью офлайн без ключа и
                    VPN. Облачный ключ подключается по желанию.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 rounded-instrument border border-hairline bg-recessed p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    <Sparkles size={12} strokeWidth={1.75} className="text-pine" />
                    <span>РЕЖИМ ИИ-ПОЧВОВЕДА</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setCloudAiEnabled(true)}
                    className={`rounded-instrument border p-2.5 text-left text-xs transition-colors ${
                      cloudAiEnabled
                        ? 'border-pine bg-pine text-ink-onPine font-semibold'
                        : 'border-hairline bg-card text-ink-secondary'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <Sparkles size={13} />
                      <span>Gemini 4 Hydrogen (Облако)</span>
                    </div>
                    <div className="mt-1 text-[11px] opacity-90">
                      Работает через Supabase без ключа на устройстве и без VPN.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCloudAiEnabled(false)}
                    className={`rounded-instrument border p-2.5 text-left text-xs transition-colors ${
                      !cloudAiEnabled
                        ? 'border-pine bg-pine text-ink-onPine font-semibold'
                        : 'border-hairline bg-card text-ink-secondary'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <WifiOff size={13} />
                      <span>Только офлайн (TF.js)</span>
                    </div>
                    <div className="mt-1 text-[11px] opacity-90">
                      Полностью автономная нейросеть TF.js и локальный алгоритм.
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded-instrument border border-hairline bg-paper p-2.5">
                  <div className="font-mono text-[10px] font-bold text-pine">01 · БАЛАНС БЕЛОГО</div>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    Положите рядом уголок белого листа А4 для точного цвета Munsell.
                  </p>
                </div>
                <div className="rounded-instrument border border-hairline bg-paper p-2.5">
                  <div className="font-mono text-[10px] font-bold text-pine">02 · РОВНАЯ ТЕНЬ</div>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    Прикройте свежий срез от прямых бликов солнца, дистанция 20–30 см.
                  </p>
                </div>
                <div className="rounded-instrument border border-hairline bg-paper p-2.5">
                  <div className="font-mono text-[10px] font-bold text-pine">03 · ПРОБА УКСУСОМ</div>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    9% столовый уксус заменит HCl для проверки вскипания карбонатов.
                  </p>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="flex flex-col items-center text-center">
                <SoilMascot mood="success" size={84} />
                <div className="specimen-line mt-2 inline-flex items-center gap-1 text-pine">
                  <Sparkles size={11} strokeWidth={2} />
                  <span>ВСЁ НАСТРОЕНО</span>
                </div>
                <h2 className="mt-1 text-2xl font-bold text-ink-primary">
                  Дневник чист и готов к работе!
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  Ваш полевой журнал начинается с чистого листа: создайте свой первый
                  участок по точке на карте или GPS и добавьте первую пробу — вручную
                  или с помощью ИИ-сканера.
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={onStartTour}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-sm font-semibold text-ink-onPine"
                >
                  <Compass size={17} strokeWidth={1.75} />
                  <span>Запустить живое обучение (тур по экранам)</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument border border-hairline bg-recessed px-4 text-xs font-semibold text-ink-primary hover:border-pine"
                >
                  <Camera size={15} strokeWidth={1.75} />
                  <span>Сразу в полевой журнал</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer Controls (hidden on welcome choice screen 0) */}
        {step > 0 && (
          <div className="flex items-center justify-between border-t border-hairline bg-recessed px-5 py-3">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-3 text-xs font-medium text-ink-primary"
            >
              <ArrowLeft size={14} strokeWidth={1.75} />
              <span>Назад</span>
            </button>

            {step < totalSteps - 1 ? (
              <button
                type="button"
                onClick={async () => {
                  if (step === 2) {
                    await saveAiChoice(!cloudAiEnabled);
                  }
                  setStep((s) => Math.min(totalSteps - 1, s + 1));
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
              >
                <span>Далее</span>
                <ArrowRight size={14} strokeWidth={2} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
              >
                <span>Готово</span>
                <Check size={14} strokeWidth={2} />
              </button>
            )}
          </div>
        )}
      </div>

    </div>
  );
};
