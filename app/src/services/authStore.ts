import { soilDb } from '@/db/soilDb';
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

interface ServerAuthResponse {
  token: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    organization: string;
    experienceLevel: ExperienceLevel;
    createdAt: string;
  };
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic digest if non-secure HTTP context lacks crypto.subtle
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 3500,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function activateUserSession(profile: UserProfile): Promise<void> {
  await soilDb.users.put(profile);
  const showHintsDefault = profile.experienceLevel !== 'pro';
  await soilDb.settings.update('default', {
    activeUserId: profile.id,
    researcherName: profile.fullName,
    institutionName: profile.organization || 'Частный участок',
    showHints: showHintsDefault,
  });
}

export async function registerUser(input: RegisterInput): Promise<UserProfile> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const organization = input.organization.trim() || 'Полевой участок';
  const passwordHash = await sha256Hex(`${email}::${input.password}`);
  const cleanServer = input.serverUrl.trim().replace(/\/+$/, '');

  if (cleanServer && navigator.onLine) {
    try {
      const res = await fetchWithTimeout(`${cleanServer}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          fullName,
          organization,
          experienceLevel: input.experienceLevel,
          password: input.password,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as ServerAuthResponse;
        const profile: UserProfile = {
          id: data.user.id,
          email: data.user.email,
          fullName: data.user.fullName,
          organization: data.user.organization,
          experienceLevel: data.user.experienceLevel,
          mode: 'server',
          jwtToken: data.token,
          passwordHash,
          createdAt: data.user.createdAt,
        };
        await activateUserSession(profile);
        return profile;
      }

      if (res.status === 409 || res.status === 400) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error ?? 'Пользователь с таким email уже существует.');
      }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('уже существует') || err.message.includes('Пароль'))
      ) {
        throw err;
      }
      // Server unreachable -> fall back cleanly to Local-First registration
    }
  }

  const existing = await soilDb.users.where('email').equals(email).first();
  if (existing) {
    throw new Error('Локальный аккаунт с таким email уже существует.');
  }

  const localProfile: UserProfile = {
    id: `local-${Date.now()}`,
    email,
    fullName,
    organization,
    experienceLevel: input.experienceLevel,
    mode: 'local',
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  await activateUserSession(localProfile);
  return localProfile;
}

export async function loginUser(input: LoginInput): Promise<UserProfile> {
  const email = input.email.trim().toLowerCase();
  const passwordHash = await sha256Hex(`${email}::${input.password}`);
  const cleanServer = input.serverUrl.trim().replace(/\/+$/, '');

  if (cleanServer && navigator.onLine) {
    try {
      const res = await fetchWithTimeout(`${cleanServer}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: input.password,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as ServerAuthResponse;
        const profile: UserProfile = {
          id: data.user.id,
          email: data.user.email,
          fullName: data.user.fullName,
          organization: data.user.organization,
          experienceLevel: data.user.experienceLevel,
          mode: 'server',
          jwtToken: data.token,
          passwordHash,
          createdAt: data.user.createdAt,
        };
        await activateUserSession(profile);
        return profile;
      }

      if (res.status === 401) {
        throw new Error('Неверный email или пароль.');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('Неверный email')) {
        throw err;
      }
      // Server offline -> verify against cached local IndexedDB user
    }
  }

  const localUser = await soilDb.users.where('email').equals(email).first();
  if (!localUser || localUser.passwordHash !== passwordHash) {
    throw new Error(
      'Неверный email/пароль или сервер недоступен (для первого офлайн-входа создайте локальный аккаунт).',
    );
  }

  await activateUserSession({ ...localUser, mode: localUser.jwtToken ? 'server' : 'local' });
  return localUser;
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

export async function updateUserExperienceLevel(
  user: UserProfile,
  nextLevel: ExperienceLevel,
): Promise<void> {
  const updated: UserProfile = { ...user, experienceLevel: nextLevel };
  await soilDb.users.put(updated);
  await soilDb.settings.update('default', {
    showHints: nextLevel !== 'pro',
  });

  if (user.mode === 'server' && user.jwtToken && navigator.onLine) {
    const settings = await soilDb.settings.get('default');
    const cleanServer = settings?.serverUrl.trim().replace(/\/+$/, '');
    if (cleanServer) {
      fetchWithTimeout(`${cleanServer}/api/auth/level`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.jwtToken}`,
        },
        body: JSON.stringify({ experienceLevel: nextLevel }),
      }).catch(() => undefined);
    }
  }
}

export async function logoutUser(): Promise<void> {
  await soilDb.settings.update('default', { activeUserId: undefined });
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
