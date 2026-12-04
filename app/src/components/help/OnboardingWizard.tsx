import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Compass,
  HelpCircle,
  KeyRound,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { ApiKeyGuideModal } from '@/components/help/ApiKeyGuideModal';
import { soilDb } from '@/db/soilDb';
import { useRegisterBackLayer } from '@/services/backNavigation';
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
  const [aiProvider, setAiProvider] = useState<AppSettings['aiProvider']>(
    settings?.aiProvider && settings.aiProvider !== 'offline'
      ? settings.aiProvider
      : 'gemini',
  );
  const [aiKey, setAiKey] = useState(settings?.aiApiKey ?? '');
  const [aiBaseUrl, setAiBaseUrl] = useState(
    settings?.aiBaseUrl ?? 'https://openrouter.ai/api/v1',
  );
  const [aiModel, setAiModel] = useState(settings?.aiModel ?? 'gemini-2.5-flash');
  const [guideOpen, setGuideOpen] = useState(false);

  useRegisterBackLayer(true, onClose, 'onboarding-wizard');

  const totalSteps = 4;
  const progressPct = ((step + 1) / totalSteps) * 100;

  const saveAiChoice = async (offline: boolean) => {
    const cleanKey = offline ? '' : aiKey.trim();
    const finalProvider = offline || !cleanKey ? 'offline' : aiProvider;
    const resolvedBaseUrl =
      finalProvider === 'openrouter'
        ? 'https://openrouter.ai/api/v1'
        : finalProvider === 'custom'
          ? aiBaseUrl.trim() || 'https://api.proxyapi.ru/openai/v1'
          : settings?.aiBaseUrl || 'https://openrouter.ai/api/v1';

    await soilDb.settings.update('default', {
      aiProvider: finalProvider,
      aiApiKey: cleanKey,
      aiBaseUrl: resolvedBaseUrl,
      aiModel:
        aiModel.trim() ||
        (finalProvider === 'openrouter'
          ? 'google/gemini-2.5-flash'
          : finalProvider === 'custom'
            ? 'gpt-4o-mini'
            : 'gemini-2.5-flash'),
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
              НАСТРОЙКА ПОМОЩНИКА · ШАГ {step + 1} ИЗ {totalSteps}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-[4px] border border-hairline px-2 py-1 font-mono text-[10px] text-ink-muted hover:text-ink-primary"
            >
              <span>Пропустить</span>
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
        <div className="max-h-[70dvh] space-y-4 overflow-y-auto p-5">
          {step === 0 && (
            <>
              <div>
                <h2 className="text-xl font-bold text-ink-primary">
                  Кто вы и как работать с приложением?
                </h2>
                <p className="mt-1 text-xs text-ink-secondary">
                  Мы подстроим язык подсказок, сложность экранов и стиль ответов ИИ
                  под ваш опыт. Переключить режим можно в любой момент в шапке.
                </p>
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
                        <Check size={16} strokeWidth={2.2} className="mt-0.5 text-pine" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-instrument border border-hairline bg-recessed p-3 text-center">
                <div>
                  <div className="font-mono text-[10px] font-bold text-pine">01</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-ink-primary">
                    Сфоткай землю
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[10px] font-bold text-pine">02</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-ink-primary">
                    Уточни параметры
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[10px] font-bold text-pine">03</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-ink-primary">
                    План и отчёт
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div>
                <h2 className="text-xl font-bold text-ink-primary">
                  Режим ИИ-почвоведа и сканера
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Вы можете подключить ключ Gemini / OpenRouter для глубокого
                  анализа фотографий в облаке или работать полностью автономно:
                  встроенная нейросеть TF.js, цветомер и все формулы работают без
                  интернета.
                </p>
              </div>

              <div className="space-y-3 rounded-instrument border border-hairline bg-recessed p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    <KeyRound size={12} strokeWidth={1.75} className="text-pine" />
                    <span>API-КЛЮЧ (ПО ЖЕЛАНИЮ)</span>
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
                      { id: 'gemini', label: 'Gemini', def: 'gemini-2.5-flash', url: '' },
                      {
                        id: 'openrouter',
                        label: 'OpenRouter',
                        def: 'google/gemini-2.5-flash',
                        url: 'https://openrouter.ai/api/v1',
                      },
                      {
                        id: 'custom',
                        label: 'OpenAI API / РФ',
                        def: 'gpt-4o-mini',
                        url: 'https://api.proxyapi.ru/openai/v1',
                      },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAiProvider(p.id);
                        setAiModel(p.def);
                        if (p.url) setAiBaseUrl(p.url);
                      }}
                      className={`rounded-[4px] border px-2 py-1 text-[11px] font-semibold ${
                        aiProvider === p.id
                          ? 'border-pine bg-pine text-ink-onPine'
                          : 'border-hairline bg-card text-ink-secondary'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <input
                  type="password"
                  value={aiKey}
                  onChange={(e) => setAiKey(e.target.value)}
                  placeholder="Вставьте ключ (AIza..., sk-or-... или ключ ProxyAPI) либо оставьте пустым"
                  className="min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 font-mono text-xs text-ink-primary focus:border-pine focus:outline-none"
                />

                {aiProvider === 'custom' && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={aiBaseUrl}
                      onChange={(e) => setAiBaseUrl(e.target.value)}
                      placeholder="Base URL (напр. https://api.proxyapi.ru/openai/v1)"
                      className="min-h-[38px] w-full rounded-instrument border border-hairline bg-card px-2.5 font-mono text-[11px] text-ink-primary focus:border-pine focus:outline-none"
                    />
                    <input
                      type="text"
                      value={aiModel}
                      onChange={(e) => setAiModel(e.target.value)}
                      placeholder="Модель (gpt-4o-mini)"
                      className="min-h-[38px] w-full rounded-instrument border border-hairline bg-card px-2.5 font-mono text-[11px] text-ink-primary focus:border-pine focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  setAiKey('');
                  await saveAiChoice(true);
                  setStep(2);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument border border-hairline bg-paper px-4 text-xs font-semibold text-ink-primary hover:border-pine"
              >
                <WifiOff size={15} strokeWidth={1.75} className="text-pine" />
                <span>Работать полностью офлайн без ключа</span>
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h2 className="text-xl font-bold text-ink-primary">
                  Как правильно снимать почву в поле
                </h2>
                <p className="mt-1 text-xs text-ink-secondary">
                  Три простых правила повышают точность цветомера и нейросети:
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-3 rounded-instrument border border-hairline bg-recessed p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-pine font-mono text-xs font-bold text-ink-onPine">
                    01
                  </span>
                  <div>
                    <div className="text-xs font-bold text-ink-primary">
                      Белый лист А4 рядом для баланса белого
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      Положите рядом уголок белого листа — так камера не исказит
                      оттенок гумуса и железа.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-instrument border border-hairline bg-recessed p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-pine font-mono text-xs font-bold text-ink-onPine">
                    02
                  </span>
                  <div>
                    <div className="text-xs font-bold text-ink-primary">
                      Снимайте в ровной тени, без бликов солнца
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      Прикройте срез от прямых лучей зонтом или телом, снимайте
                      свежий срез лопаткой на расстоянии 20–30 см.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-instrument border border-hairline bg-recessed p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-pine font-mono text-xs font-bold text-ink-onPine">
                    03
                  </span>
                  <div>
                    <div className="text-xs font-bold text-ink-primary">
                      Проверка карбонатов 9% уксусом
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      Если под рукой нет соляной кислоты (HCl), капните обычным
                      столовым уксусом: пузырьки покажут наличие извести.
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-sheet bg-pine text-ink-onPine">
                  <Sparkles size={22} strokeWidth={1.75} />
                </div>
                <h2 className="mt-3 text-2xl font-bold text-ink-primary">
                  Всё готово к работе!
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  В базе уже загружен демонстрационный участок п. Самарский с 5
                  реальными пробами. Пройдите короткий тур по кнопкам или начните
                  сразу.
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartTour();
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-sm font-semibold text-ink-onPine"
                >
                  <Compass size={17} strokeWidth={1.75} />
                  <span>Пройти интерактивный тур по кнопкам (6 шагов)</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument border border-hairline bg-recessed px-4 text-xs font-semibold text-ink-primary hover:border-pine"
                >
                  <Camera size={15} strokeWidth={1.75} />
                  <span>Сразу к работе</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between border-t border-hairline bg-recessed px-5 py-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-3 text-xs font-medium text-ink-primary disabled:opacity-35"
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
            <span>Назад</span>
          </button>

          {step < totalSteps - 1 ? (
            <button
              type="button"
              onClick={async () => {
                if (step === 1) {
                  await saveAiChoice(!aiKey.trim());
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
      </div>

      <ApiKeyGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onApplyPreset={(preset) => {
          if (preset.provider === 'offline') {
            setAiKey('');
            setAiProvider('gemini');
            return;
          }
          setAiProvider(preset.provider);
          setAiModel(preset.model);
          if (preset.baseUrl) setAiBaseUrl(preset.baseUrl);
        }}
      />
    </div>
  );
};
