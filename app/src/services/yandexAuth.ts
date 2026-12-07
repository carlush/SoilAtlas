import { Browser } from '@capacitor/browser';
import {
  assertSupabaseReady,
  hydrateSupabaseUserSession,
  translateSupabaseError,
} from '@/services/authStore';
import { isNativePlatform } from '@/services/supabaseClient';
import {
  extractEdgeFunctionError,
  formatDetailedError,
} from '@/utils/errorFormat';
import type { UserProfile } from '@/types/soil';

export const ANDROID_YANDEX_REDIRECT_URI = 'soilatlas://auth/yandex';
const YANDEX_STATE_MARKER = 'soilatlas_yandex_oauth';
const PENDING_REDIRECT_STORAGE_KEY = 'soilatlas_yandex_redirect_uri';

/**
 * Resolves exact OAuth redirect_uri matching Yandex OAuth App settings
 * (custom Android deep-link natively, current web origin+pathname on PWA).
 */
export function getYandexRedirectUri(): string {
  if (isNativePlatform()) {
    return ANDROID_YANDEX_REDIRECT_URI;
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return ANDROID_YANDEX_REDIRECT_URI;
}

/**
 * Resolves public Yandex OAuth Client ID either from Vite env or `yandex-auth` Edge Function config.
 * Note: OAuth client_id is public; client_secret stays exclusively in Supabase Secrets.
 */
async function resolveYandexClientId(): Promise<string> {
  const buildTimeId = (import.meta.env.VITE_YANDEX_CLIENT_ID ?? '').trim();
  if (buildTimeId) return buildTimeId;

  const client = assertSupabaseReady();
  const { data, error } = await client.functions.invoke('yandex-auth', {
    body: { action: 'config' },
  });

  if (error) {
    throw await extractEdgeFunctionError(error, 'yandex-auth');
  }

  const payload = data as { clientId?: string; error?: string } | null;
  if (payload?.error) {
    throw new Error(payload.error);
  }
  const clientId = payload?.clientId?.trim() ?? '';
  if (!clientId) {
    throw new Error('[500: YANDEX_CLIENT_ID is not configured in Supabase Secrets]');
  }
  return clientId;
}

/**
 * Initiates Yandex ID OAuth 2.0 Authorization Code flow in system browser (Android Custom Tabs) or web tab.
 */
export async function startYandexOAuthLogin(): Promise<void> {
  try {
    const clientId = await resolveYandexClientId();
    const redirectUri = getYandexRedirectUri();

    try {
      window.sessionStorage.setItem(PENDING_REDIRECT_STORAGE_KEY, redirectUri);
      window.localStorage.setItem(PENDING_REDIRECT_STORAGE_KEY, redirectUri);
    } catch {
      // Ignore storage failures in private webviews
    }

    const authUrl = new URL('https://oauth.yandex.ru/authorize');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('state', YANDEX_STATE_MARKER);
    authUrl.searchParams.set('force_confirm', 'yes');

    if (isNativePlatform()) {
      await Browser.open({ url: authUrl.toString() });
    } else {
      window.location.assign(authUrl.toString());
    }
  } catch (err) {
    throw new Error(formatDetailedError(err, 'Не удалось запустить вход через Яндекс ID'));
  }
}

export function isYandexOAuthCallbackUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  if (rawUrl.startsWith(ANDROID_YANDEX_REDIRECT_URI)) {
    return true;
  }
  try {
    const parsed = new URL(rawUrl);
    const state = parsed.searchParams.get('state');
    const hasOAuthParam =
      parsed.searchParams.has('code') || parsed.searchParams.has('error');
    if (!hasOAuthParam) return false;
    return state === YANDEX_STATE_MARKER;
  } catch {
    return false;
  }
}

function readStoredRedirectUri(): string {
  try {
    return (
      window.sessionStorage.getItem(PENDING_REDIRECT_STORAGE_KEY) ||
      window.localStorage.getItem(PENDING_REDIRECT_STORAGE_KEY) ||
      getYandexRedirectUri()
    );
  } catch {
    return getYandexRedirectUri();
  }
}

function clearStoredRedirectUri(): void {
  try {
    window.sessionStorage.removeItem(PENDING_REDIRECT_STORAGE_KEY);
    window.localStorage.removeItem(PENDING_REDIRECT_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

/**
 * Handles Yandex OAuth redirect callback URL (deep link on Android or browser redirect on Web),
 * exchanges `code` via `yandex-auth` Edge Function, and signs user in via `supabase.auth.verifyOtp`.
 */
export async function completeYandexOAuthFromUrl(
  rawUrl: string,
): Promise<UserProfile> {
  if (isNativePlatform()) {
    await Browser.close().catch(() => undefined);
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch (err) {
    throw new Error(
      `[Callback Error: некорректный URL возврата (${formatDetailedError(err)})]`,
    );
  }

  const oauthError = parsed.searchParams.get('error');
  const oauthErrorDesc = parsed.searchParams.get('error_description');
  if (oauthError) {
    throw new Error(
      `[Yandex OAuth: ${oauthError}${oauthErrorDesc ? ` — ${oauthErrorDesc}` : ''}]`,
    );
  }

  const code = parsed.searchParams.get('code')?.trim();
  if (!code) {
    throw new Error('[Yandex OAuth: в ответе отсутствует parameter code]');
  }

  const redirectUri = readStoredRedirectUri();
  clearStoredRedirectUri();

  const client = assertSupabaseReady();
  const { data, error } = await client.functions.invoke('yandex-auth', {
    body: {
      action: 'exchange',
      code,
      redirect_uri: redirectUri,
    },
  });

  if (error) {
    throw await extractEdgeFunctionError(error, 'yandex-auth');
  }

  const payload = data as {
    hashed_token?: string;
    email?: string;
    full_name?: string;
    error?: string;
  } | null;

  if (payload?.error) {
    throw new Error(payload.error);
  }
  if (!payload?.hashed_token || !payload.email) {
    throw new Error(
      '[Edge Function yandex-auth: не получен hashed_token или email для входа в Supabase]',
    );
  }

  const { data: verifyData, error: verifyErr } = await client.auth.verifyOtp({
    token_hash: payload.hashed_token,
    type: 'magiclink',
  });

  if (verifyErr) {
    throw new Error(translateSupabaseError(verifyErr));
  }
  if (!verifyData.user || !verifyData.session) {
    throw new Error(
      '[Supabase Auth verifyOtp: сессия не создана после проверки токена Яндекс ID]',
    );
  }

  return hydrateSupabaseUserSession(client, verifyData.user, payload.email);
}

/**
 * Checks current Web URL on mount for Yandex OAuth callback parameters and removes them cleanly.
 */
export async function consumeWebYandexCallbackIfPresent(): Promise<UserProfile | null> {
  if (typeof window === 'undefined' || isNativePlatform()) return null;
  const href = window.location.href;
  if (!isYandexOAuthCallbackUrl(href)) return null;

  try {
    return await completeYandexOAuthFromUrl(href);
  } finally {
    try {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('code');
      cleanUrl.searchParams.delete('state');
      cleanUrl.searchParams.delete('cid');
      cleanUrl.searchParams.delete('error');
      cleanUrl.searchParams.delete('error_description');
      window.history.replaceState({}, document.title, cleanUrl.toString());
    } catch {
      // Ignore history replacement error
    }
  }
}
