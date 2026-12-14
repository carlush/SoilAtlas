import type { User } from '@supabase/supabase-js';
import { soilDb } from '@/db/soilDb';
import {
  isNativePlatform,
  isSupabaseConfigured,
  supabase,
} from '@/services/supabaseClient';
import {
  pushProfileSettingsToSupabase,
  syncWithSupabase,
} from '@/services/supabaseSync';
import type { ExperienceLevel, UserProfile } from '@/types/soil';

export interface RegisterInput {
  fullName: string;
  organization: string;
  experienceLevel: ExperienceLevel;
  email: string;
  password: string;
  serverUrl: string;
}

export interface LoginInput {
  email: string;
  password: string;
  serverUrl: string;
}

export interface OtpVerifyInput {
  email: string;
  token: string;
}

export interface PasswordResetConfirmInput {
  email: string;
  token: string;
  newPassword: string;
}

export interface PasswordValidationResult {
  valid: boolean;
  hasMinLength: boolean;
  hasLetter: boolean;
  hasDigit: boolean;
  message: string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailFormat(rawEmail: string): boolean {
  return EMAIL_RE.test(rawEmail.trim());
}

/**
 * Checks minimum password security policy: >= 8 chars, at least 1 letter & 1 digit.
 */
export function validatePasswordStrength(
  password: string,
): PasswordValidationResult {
  const hasMinLength = password.length >= 8;
  const hasLetter = /\p{L}/u.test(password);
  const hasDigit = /\d/.test(password);
  const valid = hasMinLength && hasLetter && hasDigit;

  let message: string | null = null;
  if (!hasMinLength) {
    message = 'Пароль должен содержать минимум 8 символов.';
  } else if (!hasLetter || !hasDigit) {
    message = 'Пароль должен включать хотя бы одну букву и одну цифру.';
  }

  return {
    valid,
    hasMinLength,
    hasLetter,
    hasDigit,
    message,
  };
}

interface AuthErrorLike {
  code?: string;
  status?: number;
  message?: string;
}

/**
 * Maps Supabase Auth / network / rate-limit errors into safe, user-friendly Russian messages
 * without leaking internal server details or stack context.
 */
export function translateSupabaseError(errOrMessage: unknown): string {
  let code = '';
  let status: number | undefined;
  let message = '';

  if (typeof errOrMessage === 'string') {
    message = errOrMessage;
  } else if (errOrMessage && typeof errOrMessage === 'object') {
    const obj = errOrMessage as AuthErrorLike;
    code = typeof obj.code === 'string' ? obj.code.toLowerCase() : '';
    status = typeof obj.status === 'number' ? obj.status : undefined;
    message = typeof obj.message === 'string' ? obj.message : '';
  }

  const lower = message.toLowerCase();
  const detailSuffix = message
    ? ` [${status ?? code ?? 'Auth'}: ${message}]`
    : code || status !== undefined
      ? ` [${status ?? code}]`
      : '';

  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_sms_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    status === 429 ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('you can only request this after')
  ) {
    return `Слишком много запросов на отправку писем. Подождите 1 минуту и попробуйте снова.${detailSuffix}`;
  }

  if (
    code === 'invalid_credentials' ||
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials')
  ) {
    return `Неверный email или пароль.${detailSuffix}`;
  }

  if (
    code === 'otp_expired' ||
    code === 'otp_disabled' ||
    lower.includes('otp_expired') ||
    lower.includes('token has expired') ||
    (lower.includes('expired') && (lower.includes('otp') || lower.includes('token'))) ||
    (lower.includes('invalid') && (lower.includes('otp') || lower.includes('token')))
  ) {
    return `Одноразовый код неверен или срок его действия истёк. Запросите новый код.${detailSuffix}`;
  }

  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    lower.includes('user already registered')
  ) {
    return `Аккаунт с этим email уже зарегистрирован. Войдите по паролю, по коду или через Яндекс ID.${detailSuffix}`;
  }

  if (
    code === 'email_not_confirmed' ||
    lower.includes('email not confirmed')
  ) {
    return `Email ещё не подтверждён. Введите код из письма или подтвердите почту по ссылке.${detailSuffix}`;
  }

  if (
    code === 'same_password' ||
    lower.includes('new password should be different')
  ) {
    return `Новый пароль должен отличаться от текущего.${detailSuffix}`;
  }

  if (
    code === 'weak_password' ||
    lower.includes('password should be at least')
  ) {
    return `Пароль слишком простой. Используйте минимум 8 символов, хотя бы одну букву и цифру.${detailSuffix}`;
  }

  if (
    code === 'email_address_invalid' ||
    code === 'validation_failed' ||
    lower.includes('unable to validate email')
  ) {
    return `Проверьте правильность адреса электронной почты.${detailSuffix}`;
  }

  if (code === 'signup_disabled' || lower.includes('signups not allowed')) {
    return `Регистрация новых аккаунтов временно отключена в настройках облака.${detailSuffix}`;
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('timeout') ||
    lower.includes('load failed')
  ) {
    return `[Network Error: ${message || 'Failed to fetch'}] Нет соединения с облачным сервером.`;
  }

  return `Ошибка авторизации:${detailSuffix || ' неизвестный ответ облачного сервера'}`;
}

export function assertSupabaseReady(): NonNullable<typeof supabase> {
  if (!supabase || !isSupabaseConfigured()) {
    throw new Error(
      '[Config Error: ключи VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY не заданы в сборке]',
    );
  }
  return supabase;
}

/**
 * Completely wipes local workspace tables and cached auth artifacts on logout or account switch.
 */
export async function clearLocalWorkspaceData(): Promise<void> {
  await soilDb.transaction(
    'rw',
    [
      soilDb.plots,
      soilDb.samples,
      soilDb.cropRotations,
      soilDb.aiReports,
      soilDb.users,
      soilDb.settings,
    ],
    async () => {
      await soilDb.plots.clear();
      await soilDb.samples.clear();
      await soilDb.cropRotations.clear();
      await soilDb.aiReports.clear();
      await soilDb.users.clear();
      const existing = await soilDb.settings.get('default');
      if (existing) {
        await soilDb.settings.update('default', {
          activeUserId: undefined,
          activePlotId: '',
          lastSyncAt: undefined,
          lastSyncError: '',
        });
      }
    },
  );
}

function purgeResidualAuthStorage(): void {
  const stores: Array<Storage | undefined> = [
    typeof window !== 'undefined' ? window.localStorage : undefined,
    typeof window !== 'undefined' ? window.sessionStorage : undefined,
  ];
  for (const store of stores) {
    if (!store) continue;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (!key) continue;
        if (
          key === 'soilatlas-supabase-auth' ||
          key === 'soilatlas_plot_coords_v1' ||
          (key.startsWith('sb-') && key.endsWith('-auth-token'))
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => store.removeItem(key));
    } catch {
      // Ignore restricted storage contexts
    }
  }
}

async function activateUserSession(profile: UserProfile): Promise<void> {
  await soilDb.users.put(profile);
  const existingSettings = await soilDb.settings.get('default');
  const showHintsDefault = profile.experienceLevel !== 'pro';
  const fallbackUnit = profile.experienceLevel === 'pro' ? 'ha' : 'sotka';
  await soilDb.settings.update('default', {
    activeUserId: profile.id,
    researcherName: profile.fullName,
    institutionName: profile.organization || 'Полевой участок',
    showHints: showHintsDefault,
    defaultAreaUnit: existingSettings?.defaultAreaUnit ?? fallbackUnit,
  });
}

export async function hydrateSupabaseUserSession(
  client: NonNullable<typeof supabase>,
  authUser: User,
  fallbackEmail: string,
): Promise<UserProfile> {
  // Strictly clear previous account's IndexedDB state before loading the signed-in account
  await clearLocalWorkspaceData();

  const { data: cloudProfile, error: profileErr } = await client
    .from('profiles')
    .select('full_name, organization, experience_level')
    .eq('id', authUser.id)
    .maybeSingle();

  if (profileErr) {
    await soilDb.settings
      .update('default', { lastSyncError: `profiles read: ${profileErr.message}` })
      .catch(() => undefined);
  }

  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const rawLevel =
    cloudProfile?.experience_level ??
    (typeof meta.experience_level === 'string' ? meta.experience_level : 'hobbyist');
  const experienceLevel: ExperienceLevel =
    rawLevel === 'beginner' || rawLevel === 'hobbyist' || rawLevel === 'pro'
      ? rawLevel
      : 'hobbyist';

  const resolvedEmail = authUser.email ?? fallbackEmail;
  const profile: UserProfile = {
    id: authUser.id,
    email: resolvedEmail,
    fullName:
      cloudProfile?.full_name ||
      (typeof meta.full_name === 'string' && meta.full_name) ||
      resolvedEmail.split('@')[0],
    organization:
      cloudProfile?.organization ||
      (typeof meta.organization === 'string' && meta.organization) ||
      'Полевой участок',
    experienceLevel,
    mode: 'supabase',
    createdAt: authUser.created_at ?? new Date().toISOString(),
  };

  if (!cloudProfile) {
    try {
      await client
        .from('profiles')
        .upsert(
          {
            id: profile.id,
            email: profile.email,
            full_name: profile.fullName,
            organization: profile.organization,
            experience_level: profile.experienceLevel,
            researcher_name: profile.fullName,
            institution_name: profile.organization,
          },
          { onConflict: 'id' },
        );
    } catch {
      // Best-effort initial profile row creation; local profile remains valid offline
    }
  }

  await activateUserSession(profile);
  // Pull plots, samples & history from Supabase immediately after authentication
  await syncWithSupabase().catch(() => undefined);

  return profile;
}

export async function registerUser(input: RegisterInput): Promise<UserProfile> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const organization = input.organization.trim() || 'Полевой участок';

  if (!isValidEmailFormat(email)) {
    throw new Error('Введите корректный адрес электронной почты.');
  }
  const pwdCheck = validatePasswordStrength(input.password);
  if (!pwdCheck.valid) {
    throw new Error(pwdCheck.message ?? 'Пароль не соответствует требованиям.');
  }

  const client = assertSupabaseReady();

  const { data, error } = await client.auth.signUp({
    email,
    password: input.password,
    options: {
      data: {
        full_name: fullName,
        organization,
        experience_level: input.experienceLevel,
      },
    },
  });

  if (error) {
    throw new Error(translateSupabaseError(error));
  }
  if (!data.user) {
    throw new Error('Не удалось создать учётную запись.');
  }
  if (!data.session) {
    throw new Error(
      'Аккаунт создан. Подтвердите email кодом или ссылкой из письма, затем войдите.',
    );
  }

  await clearLocalWorkspaceData();

  const profile: UserProfile = {
    id: data.user.id,
    email: data.user.email ?? email,
    fullName,
    organization,
    experienceLevel: input.experienceLevel,
    mode: 'supabase',
    createdAt: data.user.created_at ?? new Date().toISOString(),
  };

  await activateUserSession(profile);

  const { error: profileUpsertErr } = await client.from('profiles').upsert(
    {
      id: profile.id,
      email: profile.email,
      full_name: profile.fullName,
      organization: profile.organization,
      experience_level: profile.experienceLevel,
      researcher_name: profile.fullName,
      institution_name: profile.organization,
    },
    { onConflict: 'id' },
  );

  await soilDb.settings.update('default', {
    lastSyncAt: profileUpsertErr ? undefined : new Date().toISOString(),
    lastSyncError: profileUpsertErr ? `profiles: ${profileUpsertErr.message}` : '',
  });

  return profile;
}

export async function loginUser(input: LoginInput): Promise<UserProfile> {
  const email = input.email.trim().toLowerCase();
  if (!isValidEmailFormat(email)) {
    throw new Error('Введите корректный адрес электронной почты.');
  }
  if (!input.password) {
    throw new Error('Введите пароль.');
  }

  const client = assertSupabaseReady();

  const { data, error } = await client.auth.signInWithPassword({
    email,
    password: input.password,
  });

  if (error) {
    throw new Error(translateSupabaseError(error));
  }
  if (!data.user) {
    throw new Error('Не удалось войти в аккаунт.');
  }

  return hydrateSupabaseUserSession(client, data.user, email);
}

/**
 * Step 1 of Email OTP login: sends a 6-digit one-time verification code to the email address.
 */
export async function sendEmailOtpCode(rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  if (!isValidEmailFormat(email)) {
    throw new Error('Введите корректный адрес электронной почты.');
  }

  const client = assertSupabaseReady();
  const { error } = await client.auth.signInWithOtp({ email });
  if (error) {
    throw new Error(translateSupabaseError(error));
  }
}

/**
 * Step 2 of Email OTP login: verifies the 6-digit code and syncs the user's Supabase workspace.
 */
export async function verifyEmailOtpLogin(
  input: OtpVerifyInput,
): Promise<UserProfile> {
  const email = input.email.trim().toLowerCase();
  const token = input.token.replace(/\D/g, '');

  if (!isValidEmailFormat(email)) {
    throw new Error('Введите корректный адрес электронной почты.');
  }
  if (token.length !== 6) {
    throw new Error('Введите 6-значный код подтверждения из письма.');
  }

  const client = assertSupabaseReady();
  const { data, error } = await client.auth.verifyOtp({
    email,
    token,
    type: 'email',
  });

  if (error) {
    throw new Error(translateSupabaseError(error));
  }
  if (!data.user || !data.session) {
    throw new Error('Не удалось подтвердить код входа. Запросите новый код.');
  }

  return hydrateSupabaseUserSession(client, data.user, email);
}

/**
 * Step 1 of in-app password reset: triggers recovery email containing a 6-digit token.
 */
export async function requestPasswordResetCode(rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  if (!isValidEmailFormat(email)) {
    throw new Error('Введите корректный адрес электронной почты.');
  }

  const client = assertSupabaseReady();
  const { error } = await client.auth.resetPasswordForEmail(email);
  if (error) {
    throw new Error(translateSupabaseError(error));
  }
}

/**
 * Step 2 of in-app password reset: verifies the 6-digit recovery code and updates password.
 */
export async function completePasswordResetWithOtp(
  input: PasswordResetConfirmInput,
): Promise<UserProfile> {
  const email = input.email.trim().toLowerCase();
  const token = input.token.replace(/\D/g, '');

  if (!isValidEmailFormat(email)) {
    throw new Error('Введите корректный адрес электронной почты.');
  }
  if (token.length !== 6) {
    throw new Error('Введите 6-значный код восстановления из письма.');
  }
  const pwdCheck = validatePasswordStrength(input.newPassword);
  if (!pwdCheck.valid) {
    throw new Error(pwdCheck.message ?? 'Пароль не соответствует требованиям.');
  }

  const client = assertSupabaseReady();
  const { data: verifyData, error: verifyErr } = await client.auth.verifyOtp({
    email,
    token,
    type: 'recovery',
  });

  if (verifyErr) {
    throw new Error(translateSupabaseError(verifyErr));
  }
  if (!verifyData.user) {
    throw new Error('Код восстановления недействителен. Запросите новый.');
  }

  const { data: updateData, error: updateErr } = await client.auth.updateUser({
    password: input.newPassword,
  });

  if (updateErr) {
    throw new Error(translateSupabaseError(updateErr));
  }

  const activeUser = updateData.user ?? verifyData.user;
  return hydrateSupabaseUserSession(client, activeUser, email);
}

/**
 * Updates password for the currently signed-in Supabase user (e.g. from SettingsModal).
 */
export async function changeAccountPassword(newPassword: string): Promise<void> {
  const pwdCheck = validatePasswordStrength(newPassword);
  if (!pwdCheck.valid) {
    throw new Error(pwdCheck.message ?? 'Пароль не соответствует требованиям.');
  }

  const client = assertSupabaseReady();
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) {
    throw new Error(translateSupabaseError(error));
  }
}

export async function continueAsGuest(
  experienceLevel: ExperienceLevel = 'hobbyist',
): Promise<UserProfile> {
  const guestId = 'guest-local';
  const existing = await soilDb.users.get(guestId);
  const profile: UserProfile = existing
    ? { ...existing, experienceLevel }
    : {
        id: guestId,
        email: 'guest@local.soilatlas',
        fullName: 'Гость (полевой режим)',
        organization: 'Автономный участок',
        experienceLevel,
        mode: 'guest',
        createdAt: new Date().toISOString(),
      };

  await activateUserSession(profile);
  return profile;
}

export async function ensureWebGuestSession(): Promise<UserProfile> {
  const settings = await soilDb.settings.get('default');
  if (settings?.activeUserId) {
    const existing = await soilDb.users.get(settings.activeUserId);
    if (existing) return existing;
  }
  return continueAsGuest('hobbyist');
}

export async function updateUserExperienceLevel(
  user: UserProfile,
  nextLevel: ExperienceLevel,
): Promise<void> {
  const updated: UserProfile = { ...user, experienceLevel: nextLevel };
  await soilDb.users.put(updated);
  await soilDb.settings.update('default', {
    showHints: nextLevel !== 'pro',
  });

  if (user.mode === 'supabase') {
    await pushProfileSettingsToSupabase({ experienceLevel: nextLevel }).catch(
      () => undefined,
    );
  }
}

export async function logoutUser(): Promise<void> {
  if (supabase) {
    await supabase.auth.signOut().catch(() => undefined);
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
  purgeResidualAuthStorage();
  await clearLocalWorkspaceData();

  // In web browser mode keep fast guest mode ready with an empty local workspace
  if (!isNativePlatform()) {
    await continueAsGuest('hobbyist');
  }
}

export function isUserOnboarded(
  userId: string | undefined,
  onboardedUsers: string[] | undefined,
): boolean {
  if (!userId) return true;
  if (onboardedUsers?.includes(userId)) return true;
  try {
    return window.localStorage.getItem(`soilatlas_onboarded_${userId}`) === '1';
  } catch {
    return false;
  }
}

export async function markUserOnboarded(userId: string): Promise<void> {
  try {
    window.localStorage.setItem(`soilatlas_onboarded_${userId}`, '1');
  } catch {
    // Ignore storage quota errors
  }
  const current = await soilDb.settings.get('default');
  const existing = current?.onboardedUsers ?? [];
  if (!existing.includes(userId)) {
    await soilDb.settings.update('default', {
      onboardedUsers: [...existing, userId],
    });
  }
}
