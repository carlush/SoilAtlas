import {
  APP_VERSION,
  GITHUB_LATEST_RELEASE_API,
} from '@/config/appVersion';
import { isNativePlatform } from '@/services/supabaseClient';

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseName: string;
  changelog: string;
  downloadUrl: string;
}

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
}

interface GitHubLatestRelease {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

function parseSemverParts(version: string): [number, number, number] {
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0] ?? '';
  const parts = cleaned.split('.').map((p) => {
    const n = Number.parseInt(p.replace(/[^\d]/g, ''), 10);
    return Number.isFinite(n) ? n : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function compareSemver(remoteVersion: string, localVersion: string): number {
  const [rMaj, rMin, rPat] = parseSemverParts(remoteVersion);
  const [lMaj, lMin, lPat] = parseSemverParts(localVersion);

  if (rMaj !== lMaj) return rMaj > lMaj ? 1 : -1;
  if (rMin !== lMin) return rMin > lMin ? 1 : -1;
  if (rPat !== lPat) return rPat > lPat ? 1 : -1;
  return 0;
}

/**
 * Checks GitHub Releases API for a newer Android APK when running natively online.
 * Silently returns null if offline or unreachable so field usage is never blocked.
 */
export async function checkForAndroidAppUpdate(): Promise<AppUpdateInfo | null> {
  if (!isNativePlatform() || !navigator.onLine) {
    return null;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const release = (await res.json()) as GitHubLatestRelease;
    const tagName = release.tag_name?.trim();
    if (!tagName) {
      return null;
    }

    if (compareSemver(tagName, APP_VERSION) <= 0) {
      return null;
    }

    const apkAsset = release.assets?.find((a) =>
      a.name.toLowerCase().endsWith('.apk'),
    );
    const downloadUrl =
      apkAsset?.browser_download_url ||
      release.html_url ||
      'https://github.com/carlush/SoilAtlas/releases/latest';

    return {
      currentVersion: APP_VERSION,
      latestVersion: tagName.replace(/^v/i, ''),
      tagName,
      releaseName: release.name?.trim() || `Версия ${tagName}`,
      changelog:
        release.body?.trim() ||
        'Вышла новая версия приложения «Почвовед» с обновлениями и исправлениями.',
      downloadUrl,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
