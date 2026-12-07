import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, Mail, RefreshCw } from 'lucide-react';
import { PasswordStrengthHint } from '@/components/auth/PasswordStrengthHint';
import {
  completePasswordResetWithOtp,
  isValidEmailFormat,
  loginUser,
  registerUser,
  requestPasswordResetCode,
  sendEmailOtpCode,
  validatePasswordStrength,
  verifyEmailOtpLogin,
} from '@/services/authStore';
import { isSupabaseConfigured } from '@/services/supabaseClient';
import { startYandexOAuthLogin } from '@/services/yandexAuth';
import { formatDetailedError } from '@/utils/errorFormat';
import { EXPERIENCE_LEVEL_META, type ExperienceLevel } from '@/types/soil';

interface CloudAuthPanelProps {
  serverUrl: string;
  initialExperienceLevel?: ExperienceLevel;
  compactExperienceSelector?: boolean;
  onExperienceLevelChange?: (level: ExperienceLevel) => void;
  onAuthenticated: () => void;
}

const LEVELS: ExperienceLevel[] = ['beginner', 'hobbyist', 'pro'];
const OTP_RESEND_SECONDS = 60;

export const CloudAuthPanel: React.FC<CloudAuthPanelProps> = ({
  serverUrl,
  initialExperienceLevel = 'hobbyist',
  compactExperienceSelector = false,
  onExperienceLevelChange,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');

  // Shared credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Registration metadata
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    initialExperienceLevel,
  );

  // Email OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpToken, setOtpToken] = useState('');

  // Forgot password (2-step recovery)
  const [forgotMode, setForgotMode] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Cooldown & status feedback
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [yandexSubmitting, setYandexSubmitting] = useState(false);

  const handleYandexLogin = async () => {
    clearFeedback();
    setYandexSubmitting(true);
    try {
      await startYandexOAuthLogin();
    } catch (err) {
      setError(
        formatDetailedError(err, 'Не удалось начать вход через Яндекс ID.'),
      );
    } finally {
      setYandexSubmitting(false);
    }
  };

  useEffect(() => {
    setExperienceLevel(initialExperienceLevel);
  }, [initialExperienceLevel]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const clearFeedback = () => {
    setError(null);
    setInfo(null);
  };

  const resetSensitiveFields = () => {
    setPassword('');
    setConfirmPassword('');
    setOtpToken('');
    setResetToken('');
    setNewPassword('');
    setConfirmNewPassword('');
  };

  const handleEmailChange = (nextEmail: string) => {
    setEmail(nextEmail);
    if (otpSent) {
      setOtpSent(false);
      setOtpToken('');
    }
    if (forgotMode && resetStep === 'confirm') {
      setResetStep('request');
      setResetToken('');
    }
  };

  const handleSelectLevel = (lvl: ExperienceLevel) => {
    setExperienceLevel(lvl);
    onExperienceLevelChange?.(lvl);
  };

  const handleSendOtp = async () => {
    clearFeedback();
    if (!isValidEmailFormat(email)) {
      setError('Введите корректный адрес электронной почты.');
      return;
    }

    setSubmitting(true);
    try {
      await sendEmailOtpCode(email);
      setOtpSent(true);
      setOtpToken('');
      setResendCooldown(OTP_RESEND_SECONDS);
      setInfo(
        `6-значный код отправлен на ${email.trim().toLowerCase()}. Введите его ниже.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось отправить одноразовый код.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendRecoveryCode = async () => {
    clearFeedback();
    if (!isValidEmailFormat(email)) {
      setError('Введите корректный адрес электронной почты.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordResetCode(email);
      setResetStep('confirm');
      setResetToken('');
      setResendCooldown(OTP_RESEND_SECONDS);
      setInfo(
        `Код восстановления отправлен на ${email.trim().toLowerCase()}. Введите код из письма и новый пароль.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось отправить код восстановления.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!isValidEmailFormat(email)) {
      setError('Введите корректный адрес электронной почты.');
      return;
    }

    // 1) 2-step Password Reset inside app
    if (mode === 'login' && forgotMode) {
      if (resetStep === 'request') {
        await handleSendRecoveryCode();
        return;
      }

      if (resetToken.replace(/\D/g, '').length !== 6) {
        setError('Введите 6-значный код восстановления из письма.');
        return;
      }
      const pwdCheck = validatePasswordStrength(newPassword);
      if (!pwdCheck.valid) {
        setError(pwdCheck.message ?? 'Новый пароль не соответствует требованиям.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setError('Новые пароли не совпадают.');
        return;
      }

      setSubmitting(true);
      try {
        await completePasswordResetWithOtp({
          email,
          token: resetToken,
          newPassword,
        });
        resetSensitiveFields();
        onAuthenticated();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Не удалось сбросить пароль.',
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // 2) Email OTP Login
    if (mode === 'login' && loginMethod === 'otp') {
      if (!otpSent) {
        await handleSendOtp();
        return;
      }
      if (otpToken.replace(/\D/g, '').length !== 6) {
        setError('Введите 6-значный одноразовый код из письма.');
        return;
      }

      setSubmitting(true);
      try {
        await verifyEmailOtpLogin({ email, token: otpToken });
        resetSensitiveFields();
        onAuthenticated();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Не удалось подтвердить код.',
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // 3) Email + Password Login
    if (mode === 'login') {
      if (!password) {
        setError('Введите пароль.');
        return;
      }
      setSubmitting(true);
      try {
        await loginUser({ email, password, serverUrl });
        resetSensitiveFields();
        onAuthenticated();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось выполнить вход.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // 4) Registration
    if (!fullName.trim()) {
      setError('Укажите имя или ФИО исследователя.');
      return;
    }
    const pwdCheck = validatePasswordStrength(password);
    if (!pwdCheck.valid) {
      setError(pwdCheck.message ?? 'Пароль не соответствует требованиям безопасности.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Пароли не совпадают.');
      return;
    }

    setSubmitting(true);
    try {
      await registerUser({
        fullName,
        organization,
        experienceLevel,
        email,
        password,
        serverUrl,
      });
      resetSensitiveFields();
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать аккаунт.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {!isSupabaseConfigured() && (
        <div className="rounded-instrument border border-status-warn/40 bg-recessed px-3 py-2 text-[11px] leading-relaxed text-status-warn">
          Облачный вход ожидает настройки ключей Supabase (
          <code className="font-mono">VITE_SUPABASE_URL</code> и{' '}
          <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>). Формы и
          проверки готовы; отправка писем заработает при подключённом проекте Supabase.
        </div>
      )}

      {/* Main Auth Mode Tabs: Login / Register */}
      {!forgotMode && (
        <div className="grid grid-cols-2 gap-1 rounded-instrument border border-hairline bg-recessed p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              clearFeedback();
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
              setForgotMode(false);
              clearFeedback();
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
      )}

      {/* Login Method Switcher: Password vs Email OTP */}
      {mode === 'login' && !forgotMode && (
        <div
          className="grid grid-cols-2 gap-1 rounded-instrument border border-hairline bg-paper p-1"
          role="tablist"
          aria-label="Способ входа в аккаунт"
        >
          <button
            type="button"
            role="tab"
            aria-selected={loginMethod === 'password'}
            onClick={() => {
              setLoginMethod('password');
              clearFeedback();
            }}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-[4px] px-2 text-xs font-semibold transition-colors ${
              loginMethod === 'password'
                ? 'bg-pine text-ink-onPine'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <KeyRound size={13} strokeWidth={1.85} className="shrink-0" />
            <span>По паролю</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={loginMethod === 'otp'}
            onClick={() => {
              setLoginMethod('otp');
              clearFeedback();
            }}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-[4px] px-2 text-xs font-semibold transition-colors ${
              loginMethod === 'otp'
                ? 'bg-pine text-ink-onPine'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Mail size={13} strokeWidth={1.85} className="shrink-0" />
            <span>По коду на почту</span>
          </button>
        </div>
      )}

      {/* Forgot Password Header Strip */}
      {mode === 'login' && forgotMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-instrument border border-hairline bg-recessed px-3 py-2">
          <div>
            <div className="font-mono text-[10px] uppercase text-pine">
              ВОССТАНОВЛЕНИЕ ДОСТУПА
            </div>
            <div className="text-xs font-semibold text-ink-primary">
              {resetStep === 'request'
                ? 'Шаг 1 из 2: запрос 6-значного кода'
                : 'Шаг 2 из 2: код из письма и новый пароль'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setForgotMode(false);
              setResetStep('request');
              setResetToken('');
              setNewPassword('');
              setConfirmNewPassword('');
              clearFeedback();
            }}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-[4px] border border-hairline bg-card px-2.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
          >
            <ArrowLeft size={13} strokeWidth={1.8} />
            <span>Ко входу</span>
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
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
              {compactExperienceSelector ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => handleSelectLevel(lvl)}
                      className={`min-h-[36px] rounded-instrument border px-2 text-xs font-semibold ${
                        experienceLevel === lvl
                          ? 'border-pine bg-pine text-ink-onPine'
                          : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      {EXPERIENCE_LEVEL_META[lvl].label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {LEVELS.map((lvl) => {
                    const active = experienceLevel === lvl;
                    const meta = EXPERIENCE_LEVEL_META[lvl];
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => handleSelectLevel(lvl)}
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
              )}
            </div>
          </>
        )}

        {/* Email field (always shown) */}
        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
            Email
          </label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => handleEmailChange(e.target.value)}
            placeholder="name@example.ru"
            className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
          />
        </div>

        {/* Mode: Password Login */}
        {mode === 'login' && !forgotMode && loginMethod === 'password' && (
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block font-mono text-[10px] uppercase text-ink-muted">
                Пароль
              </label>
              <button
                type="button"
                onClick={() => {
                  setForgotMode(true);
                  setResetStep('request');
                  clearFeedback();
                }}
                className="text-[11px] font-semibold text-sky-600 underline decoration-dotted underline-offset-2 hover:text-sky-500 dark:text-sky-400"
              >
                Забыли пароль?
              </button>
            </div>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
            />
          </div>
        )}

        {/* Mode: Email OTP Login */}
        {mode === 'login' && !forgotMode && loginMethod === 'otp' && otpSent && (
          <div className="space-y-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                6-значный код из письма
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]{6}"
                value={otpToken}
                onChange={(e) =>
                  setOtpToken(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="000000"
                className="tabular-mono min-h-[44px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-center text-lg font-bold tracking-[0.28em] text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                disabled={submitting || resendCooldown > 0}
                onClick={handleSendOtp}
                className="inline-flex items-center gap-1.5 font-medium text-pine disabled:opacity-50"
              >
                <RefreshCw size={12} strokeWidth={2} />
                <span>
                  {resendCooldown > 0
                    ? `Отправить повторно (${resendCooldown} с)`
                    : 'Отправить код повторно'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtpToken('');
                  clearFeedback();
                }}
                className="text-ink-muted underline hover:text-ink-primary"
              >
                Сменить адрес
              </button>
            </div>
          </div>
        )}

        {/* Mode: Forgot Password Step 2 */}
        {mode === 'login' && forgotMode && resetStep === 'confirm' && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                6-значный код восстановления
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]{6}"
                value={resetToken}
                onChange={(e) =>
                  setResetToken(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="000000"
                className="tabular-mono min-h-[44px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-center text-lg font-bold tracking-[0.28em] text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                Новый пароль (от 8 символов)
              </label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
              />
              <PasswordStrengthHint password={newPassword} />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                Подтверждение нового пароля
              </label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                disabled={submitting || resendCooldown > 0}
                onClick={handleSendRecoveryCode}
                className="inline-flex items-center gap-1.5 font-medium text-pine disabled:opacity-50"
              >
                <RefreshCw size={12} strokeWidth={2} />
                <span>
                  {resendCooldown > 0
                    ? `Отправить повторно (${resendCooldown} с)`
                    : 'Отправить код повторно'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Mode: Registration Passwords */}
        {mode === 'register' && (
          <>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                Пароль (от 8 символов)
              </label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
              />
              <PasswordStrengthHint password={password} />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                Подтверждение пароля
              </label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
              />
            </div>
          </>
        )}

        {info && (
          <div className="rounded-instrument border border-pine/45 bg-recessed px-3 py-2 text-xs text-pine">
            {info}
          </div>
        )}

        {error && (
          <div className="rounded-instrument border border-status-danger/50 bg-recessed px-3 py-2 text-xs text-status-danger">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || yandexSubmitting}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-sm font-semibold text-ink-onPine transition-transform active:scale-[0.99] disabled:opacity-50"
        >
          <span>
            {submitting
              ? 'Проверка...'
              : mode === 'register'
                ? 'Создать аккаунт'
                : forgotMode
                  ? resetStep === 'request'
                    ? 'Отправить код восстановления'
                    : 'Сменить пароль и войти'
                  : loginMethod === 'otp'
                    ? otpSent
                      ? 'Подтвердить код и войти'
                      : 'Получить код'
                    : 'Войти в аккаунт'}
          </span>
          <ArrowRight size={16} strokeWidth={2} />
        </button>
      </form>

      {mode === 'login' && !forgotMode && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase text-ink-muted">
            <span className="h-px flex-1 bg-hairline" />
            <span>или быстрый вход</span>
            <span className="h-px flex-1 bg-hairline" />
          </div>

          <button
            type="button"
            onClick={handleYandexLogin}
            disabled={submitting || yandexSubmitting}
            className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-instrument border border-[#34363C] bg-[#18191B] px-4 text-sm font-semibold text-white transition-colors hover:border-[#FC3F1D]/80 hover:bg-[#222428] disabled:opacity-50"
          >
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FC3F1D] font-sans text-xs font-extrabold leading-none text-white"
              aria-hidden="true"
            >
              Я
            </span>
            <span>
              {yandexSubmitting ? 'Переход в Яндекс ID...' : 'Войти через Яндекс'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
