import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  APP_VERSION,
  GITHUB_LATEST_RELEASE_API,
} from '@/config/appVersion';
import { isNativePlatform } from '@/services/supabaseClient';
import { formatDetailedError } from '@/utils/errorFormat';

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

export type ManualUpdateCheckResult =
  | { status: 'up-to-date'; currentVersion: string; latestVersion: string }
  | { status: 'update-available'; info: AppUpdateInfo }
  | { status: 'error'; message: string };

async function queryLatestRelease(timeoutMs = 5000): Promise<ManualUpdateCheckResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { status: 'error', message: 'Нет подключения к интернету.' };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return {
        status: 'error',
        message: `[${res.status}: ${errBody.slice(0, 180) || res.statusText || 'GitHub Releases API error'}]`,
      };
    }

    const release = (await res.json()) as GitHubLatestRelease;
    const tagName = release.tag_name?.trim();
    if (!tagName) {
      return { status: 'error', message: 'Не найден тег последнего релиза.' };
    }

    const latestClean = tagName.replace(/^v/i, '');
    if (compareSemver(tagName, APP_VERSION) <= 0) {
      return {
        status: 'up-to-date',
        currentVersion: APP_VERSION,
        latestVersion: latestClean,
      };
    }

    const apkAsset = release.assets?.find((a) =>
      a.name.toLowerCase().endsWith('.apk'),
    );
    const downloadUrl =
      apkAsset?.browser_download_url ||
      release.html_url ||
      'https://github.com/carlush/SoilAtlas/releases/latest';

    return {
      status: 'update-available',
      info: {
        currentVersion: APP_VERSION,
        latestVersion: latestClean,
        tagName,
        releaseName: release.name?.trim() || `Версия ${tagName}`,
        changelog:
          release.body?.trim() ||
          'Вышла новая версия приложения «Почвовед» с обновлениями и исправлениями.',
        downloadUrl,
      },
    };
  } catch (err) {
    return {
      status: 'error',
      message: `Не удалось связаться с GitHub Releases: ${formatDetailedError(err)}`,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Checks GitHub Releases API for a newer Android APK when running natively online.
 * Silently returns null if offline or unreachable so field usage is never blocked.
 */
export async function checkForAndroidAppUpdate(): Promise<AppUpdateInfo | null> {
  if (!isNativePlatform() || !navigator.onLine) {
    return null;
  }
  const result = await queryLatestRelease(4500);
  return result.status === 'update-available' ? result.info : null;
}

/**
 * Manual update check invoked from Settings on both Android and Web.
 */
export async function checkForAppUpdateManual(): Promise<ManualUpdateCheckResult> {
  return queryLatestRelease(6000);
}

export interface ApkDownloadProgress {
  percent: number;
  downloadedMb: number;
  totalMb: number;
}

export interface ApkDownloadStartResult {
  started: boolean;
  needsPermission?: boolean;
}

interface ApkUpdaterPlugin {
  downloadAndInstall(options: {
    url: string;
    fileName?: string;
  }): Promise<ApkDownloadStartResult>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: ApkDownloadProgress) => void,
  ): Promise<PluginListenerHandle>;
}

const ApkUpdater = registerPlugin<ApkUpdaterPlugin>('ApkUpdater');

export function addApkDownloadProgressListener(
  listener: (progress: ApkDownloadProgress) => void,
): Promise<PluginListenerHandle> | null {
  if (!isNativePlatform()) return null;
  return ApkUpdater.addListener('downloadProgress', listener);
}

export async function downloadAndInstallApk(
  url: string,
  fileName?: string,
): Promise<ApkDownloadStartResult> {
  if (!isNativePlatform()) {
    return { started: false };
  }
  return ApkUpdater.downloadAndInstall({ url, fileName });
}
