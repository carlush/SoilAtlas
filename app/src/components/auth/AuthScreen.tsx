import React, { useState } from 'react';
import { ArrowRight, Moon, Sun, UserCheck } from 'lucide-react';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import { continueAsGuest, loginUser, registerUser } from '@/services/authStore';
import { isSupabaseConfigured } from '@/services/supabaseClient';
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
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('');
  const [experienceLevel, setExperienceLevel] =
    useState<ExperienceLevel>('hobbyist');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Введите корректный адрес электронной почты.');
      return;
    }
    if (password.length < 6) {
      setError('Пароль должен содержать не менее 6 символов.');
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setError('Укажите имя или ФИО исследователя.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Пароли не совпадают.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerUser({
          fullName,
          organization,
          experienceLevel,
          email,
          password,
          serverUrl,
        });
      } else {
        await loginUser({ email, password, serverUrl });
      }
      onAuthenticated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось выполнить вход.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = async () => {
    setSubmitting(true);
    try {
      await continueAsGuest(experienceLevel);
      onAuthenticated();
    } finally {
      setSubmitting(false);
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
          <div className="specimen-line">SOILATLAS · ОБЛАЧНЫЙ АККАУНТ SUPABASE</div>
          <h1 className="mt-1 text-2xl font-bold text-ink-primary">
            Полевой мониторинг почв
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Войдите или зарегистрируйтесь по Email и паролю: ваши участки и пробы
            работают в поле без интернета и автоматически синхронизируются с
            облаком Supabase между устройствами.
          </p>

          {!isSupabaseConfigured() && (
            <div className="mt-3 rounded-instrument border border-status-warn/40 bg-recessed px-3 py-2 text-[11px] leading-relaxed text-status-warn">
              Облачный вход ожидает настройки ключей Supabase
              (<code className="font-mono">VITE_SUPABASE_URL</code> и{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>). Вы
              можете временно открыть локальный гостевой режим ниже.
            </div>
          )}

          {/* Tabs: Login / Register */}
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-instrument border border-hairline bg-recessed p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[38px] rounded-[4px] text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-card text-ink-primary'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              Вход
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[38px] rounded-[4px] text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-card text-ink-primary'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              Регистрация
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                    ФИО или имя
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Например: Морозов Максим"
                    className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                    Организация / Название участка
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Например: МОУ «Самарская СОШ» или Дача"
                    className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
                  />
                </div>

                <div>
                  <span className="mb-1.5 block font-mono text-[10px] uppercase text-ink-muted">
                    Уровень опыта (адаптирует интерфейс и ИИ)
                  </span>
                  <div className="space-y-1.5">
                    {LEVELS.map((lvl) => {
                      const active = experienceLevel === lvl;
                      const meta = EXPERIENCE_LEVEL_META[lvl];
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setExperienceLevel(lvl)}
                          className={`flex w-full items-start justify-between gap-2 rounded-instrument border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-pine bg-recessed'
                              : 'border-hairline bg-paper hover:border-pine/50'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold text-ink-primary">
                              {meta.label}
                            </div>
                            <div className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                              {meta.shortDesc}
                            </div>
                          </div>
                          <span
                            className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full border ${
                              active
                                ? 'border-pine bg-pine'
                                : 'border-hairline bg-transparent'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.ru"
                className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                Пароль (от 6 символов)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  Подтверждение пароля
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
            )}

            {error && (
              <div className="rounded-instrument border border-status-danger/50 bg-recessed px-3 py-2 text-xs text-status-danger">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-sm font-semibold text-ink-onPine transition-transform active:scale-[0.99]"
            >
              <span>
                {submitting
                  ? 'Проверка...'
                  : mode === 'login'
                    ? 'Войти в аккаунт'
                    : 'Создать аккаунт'}
              </span>
              <ArrowRight size={16} strokeWidth={2} />
            </button>
          </form>
        </div>

        {/* Guest Offline Mode Card */}
        <div className="atlas-surface p-4">
          {mode === 'login' && (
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
          )}

          <button
            type="button"
            onClick={handleGuest}
            disabled={submitting}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument border border-hairline bg-recessed px-4 text-xs font-semibold text-ink-primary transition-colors hover:border-pine"
          >
            <UserCheck size={15} strokeWidth={1.75} className="text-pine" />
            <span>Локальный режим без аккаунта (без облака)</span>
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md text-center font-mono text-[10px] text-ink-muted">
        МОУ «Самарская СОШ» · Local-First IndexedDB + Supabase Cloud RLS
      </div>
    </div>
  );
};
