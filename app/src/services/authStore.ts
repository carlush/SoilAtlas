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

function translateSupabaseError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Неверный email или пароль.';
  }
  if (lower.includes('user already registered')) {
    return 'Аккаунт с таким email уже зарегистрирован.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email ещё не подтверждён. Проверьте почту и перейдите по ссылке из письма.';
  }
  if (lower.includes('password should be at least')) {
    return 'Пароль должен содержать не менее 6 символов.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Нет соединения с облаком Supabase. Проверьте интернет.';
  }
  return message;
}

/**
 * Completely wipes local workspace tables on logout or account switch so data
 * from different cloud accounts never mixes in IndexedDB.
 */
export async function clearLocalWorkspaceData(): Promise<void> {
  await soilDb.transaction(
    'rw',
    [soilDb.plots, soilDb.samples, soilDb.aiReports, soilDb.users, soilDb.settings],
    async () => {
      await soilDb.plots.clear();
      await soilDb.samples.clear();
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

export async function registerUser(input: RegisterInput): Promise<UserProfile> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const organization = input.organization.trim() || 'Полевой участок';

  if (!supabase || !isSupabaseConfigured()) {
    throw new Error(
      'Supabase не настроен: задайте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.',
    );
  }

  const { data, error } = await supabase.auth.signUp({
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
    throw new Error(translateSupabaseError(error.message));
  }
  if (!data.user) {
    throw new Error('Не удалось создать учётную запись.');
  }
  if (!data.session) {
    throw new Error(
      'Аккаунт создан. Подтвердите email по ссылке из письма, затем выполните вход.',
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

  // Guarantee clean profile row exists in Supabase (empty journal: 0 plots, 0 samples)
  const { error: profileUpsertErr } = await supabase.from('profiles').upsert(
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

  if (!supabase || !isSupabaseConfigured()) {
    throw new Error(
      'Supabase не настроен: задайте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.',
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: input.password,
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
  if (!data.user) {
    throw new Error('Не удалось войти в аккаунт.');
  }

  // Strictly clear previous user's local IndexedDB data before hydrating new account
  await clearLocalWorkspaceData();

  const { data: cloudProfile, error: profileErr } = await supabase
    .from('profiles')
    .select('full_name, organization, experience_level')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileErr) {
    await soilDb.settings
      .update('default', { lastSyncError: `profiles read: ${profileErr.message}` })
      .catch(() => undefined);
  }

  const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
  const rawLevel =
    cloudProfile?.experience_level ??
    (typeof meta.experience_level === 'string' ? meta.experience_level : 'hobbyist');
  const experienceLevel: ExperienceLevel =
    rawLevel === 'beginner' || rawLevel === 'hobbyist' || rawLevel === 'pro'
      ? rawLevel
      : 'hobbyist';

  const profile: UserProfile = {
    id: data.user.id,
    email: data.user.email ?? email,
    fullName:
      cloudProfile?.full_name ||
      (typeof meta.full_name === 'string' && meta.full_name) ||
      email.split('@')[0],
    organization:
      cloudProfile?.organization ||
      (typeof meta.organization === 'string' && meta.organization) ||
      'Полевой участок',
    experienceLevel,
    mode: 'supabase',
    createdAt: data.user.created_at ?? new Date().toISOString(),
  };

  await activateUserSession(profile);
  // Pull plots, samples & history from cloud immediately after sign-in
  await syncWithSupabase().catch(() => undefined);

  return profile;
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
  }
  await clearLocalWorkspaceData();

  // In web browser mode keep fast guest demo immediately accessible with clean workspace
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
