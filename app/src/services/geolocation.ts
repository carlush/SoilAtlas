import { Geolocation, type PositionOptions } from '@capacitor/geolocation';
import { isNativePlatform } from '@/services/supabaseClient';

export interface GpsPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude: number | null;
  heading?: number | null;
  speed?: number | null;
  timestamp: number;
}

export interface GpsRequestOptions {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
}

const DEFAULT_GPS_OPTIONS: Required<GpsRequestOptions> = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
};

const PLOT_COORDS_STORAGE_KEY = 'soilatlas_plot_coords_v1';

function toGpsErrorMessage(err: unknown): Error {
  if (err instanceof Error && err.message) {
    const lower = err.message.toLowerCase();
    if (lower.includes('denied') || lower.includes('permission')) {
      return new Error('Доступ к геолокации запрещён. Разрешите GPS в настройках.');
    }
    if (lower.includes('timeout')) {
      return new Error('Превышено время ожидания GPS-сигнала. Попробуйте у окна или на открытом месте.');
    }
    if (lower.includes('unavailable') || lower.includes('disabled') || lower.includes('location services')) {
      return new Error('Служба геолокации отключена или сигнал недоступен.');
    }
    return err;
  }

  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = Number((err as { code: number }).code);
    if (code === 1) {
      return new Error('Доступ к геолокации запрещён. Разрешите GPS в браузере или настройках.');
    }
    if (code === 2) {
      return new Error('Не удалось определить местоположение (GPS-сигнал недоступен).');
    }
    if (code === 3) {
      return new Error('Тайм-аут определения GPS. Повторите попытку или выберите точку на карте.');
    }
  }

  return new Error('Не удалось получить координаты GPS.');
}

async function ensureNativeLocationPermission(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const current = await Geolocation.checkPermissions();
    if (current.location === 'granted' || current.coarseLocation === 'granted') {
      return;
    }
    const requested = await Geolocation.requestPermissions({
      permissions: ['location'],
    });
    if (requested.location !== 'granted' && requested.coarseLocation !== 'granted') {
      throw new Error('Доступ к геолокации отклонён. Разрешите GPS в настройках Android.');
    }
  } catch (err) {
    throw toGpsErrorMessage(err);
  }
}

export async function getCurrentGpsPosition(
  options?: GpsRequestOptions,
): Promise<GpsPosition> {
  const opts: PositionOptions = {
    enableHighAccuracy: options?.enableHighAccuracy ?? DEFAULT_GPS_OPTIONS.enableHighAccuracy,
    timeout: options?.timeout ?? DEFAULT_GPS_OPTIONS.timeout,
    maximumAge: options?.maximumAge ?? DEFAULT_GPS_OPTIONS.maximumAge,
  };

  if (isNativePlatform()) {
    await ensureNativeLocationPermission();
    try {
      const pos = await Geolocation.getCurrentPosition(opts);
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        altitude: pos.coords.altitude,
        heading: pos.coords.heading,
        speed: pos.coords.speed,
        timestamp: pos.timestamp,
      };
    } catch (err) {
      throw toGpsErrorMessage(err);
    }
  }

  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    throw new Error('Геолокация не поддерживается на этом устройстве.');
  }

  return new Promise<GpsPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          timestamp: pos.timestamp,
        });
      },
      (err) => {
        reject(toGpsErrorMessage(err));
      },
      opts,
    );
  });
}

export async function watchGpsPosition(
  onPosition: (pos: GpsPosition) => void,
  onError?: (error: Error) => void,
  options?: GpsRequestOptions,
): Promise<string> {
  const opts: PositionOptions = {
    enableHighAccuracy: options?.enableHighAccuracy ?? true,
    timeout: options?.timeout ?? 12000,
    maximumAge: options?.maximumAge ?? 2000,
  };

  if (isNativePlatform()) {
    await ensureNativeLocationPermission();
    const callbackId = await Geolocation.watchPosition(opts, (pos, err) => {
      if (err) {
        onError?.(toGpsErrorMessage(err));
        return;
      }
      if (!pos) return;
      onPosition({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        altitude: pos.coords.altitude,
        heading: pos.coords.heading,
        speed: pos.coords.speed,
        timestamp: pos.timestamp,
      });
    });
    return `cap:${callbackId}`;
  }

  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    throw new Error('Live GPS не поддерживается в этом браузере.');
  }

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      onPosition({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        altitude: pos.coords.altitude,
        heading: pos.coords.heading,
        speed: pos.coords.speed,
        timestamp: pos.timestamp,
      });
    },
    (err) => {
      onError?.(toGpsErrorMessage(err));
    },
    opts,
  );

  return `web:${watchId}`;
}

export async function clearGpsWatch(watchId: string): Promise<void> {
  if (!watchId) return;
  if (watchId.startsWith('cap:')) {
    await Geolocation.clearWatch({ id: watchId.slice(4) }).catch(() => undefined);
    return;
  }
  if (watchId.startsWith('web:')) {
    const numericId = Number(watchId.slice(4));
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator && !Number.isNaN(numericId)) {
      navigator.geolocation.clearWatch(numericId);
    }
  }
}

export function formatCoordsLabel(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
}

/**
 * Infers USLE rainfall erosivity preset key (tula_cfo / chernozem / non_chernozem / south_rf)
 * using reverse-geocoded administrative names first and latitude bands as offline fallback.
 */
export function inferRegionKeyFromCoords(
  lat: number,
  _lon: number,
  addressHint = '',
): string {
  const hint = addressHint.toLowerCase();

  if (
    /ленинград|санкт-петербург|новгород|псков|твер|ярослав|вологод|костром|киров|смоленск|карел|москов|москва|владимир|иванов|перм|архангел/.test(
      hint,
    )
  ) {
    return 'non_chernozem';
  }

  if (
    /краснодар|ростов|ставропол|адыге|крым|севастопол|кавказ|астрахан|волгоград|дагестан|чечн|ингуш|осети|кабардин/.test(
      hint,
    )
  ) {
    return 'south_rf';
  }

  if (
    /воронеж|белгород|курск|липецк|тамбов|орёл|орлов|саратов|пенз|самар|ульянов/.test(
      hint,
    )
  ) {
    return 'chernozem';
  }

  if (/тульск|тула|калуж|рязан|брянск/.test(hint)) {
    return 'tula_cfo';
  }

  if (lat >= 55.2) return 'non_chernozem';
  if (lat <= 48.2) return 'south_rf';
  if (lat < 53.0) return 'chernozem';
  return 'tula_cfo';
}

interface NominatimReverseResponse {
  display_name?: string;
  address?: {
    state?: string;
    region?: string;
    county?: string;
    municipality?: string;
    city?: string;
    town?: string;
    village?: string;
    hamlet?: string;
    suburb?: string;
  };
}

/**
 * Resolves human-readable Russian locality name via OpenStreetMap Nominatim
 * with instant offline fallback to formatted WGS-84 coordinates.
 */
export async function reverseGeocodeLocation(
  lat: number,
  lon: number,
): Promise<{ label: string; regionKey: string }> {
  const coordFallback = formatCoordsLabel(lat, lon);
  const baseRegion = inferRegionKeyFromCoords(lat, lon);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { label: coordFallback, regionKey: baseRegion };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat,
    )}&lon=${encodeURIComponent(lon)}&zoom=12&addressdetails=1&accept-language=ru`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      return { label: coordFallback, regionKey: baseRegion };
    }

    const data = (await res.json()) as NominatimReverseResponse;
    const addr = data.address;
    const statePart = addr?.state || addr?.region || '';
    const localPart =
      addr?.county ||
      addr?.municipality ||
      addr?.city ||
      addr?.town ||
      addr?.village ||
      addr?.hamlet ||
      addr?.suburb ||
      '';

    const parts = [statePart, localPart].filter(
      (part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx,
    );

    const hint = `${statePart} ${localPart} ${data.display_name ?? ''}`;
    const regionKey = inferRegionKeyFromCoords(lat, lon, hint);

    if (parts.length > 0) {
      return { label: parts.join(', '), regionKey };
    }

    if (data.display_name) {
      const shortDisplay = data.display_name
        .split(',')
        .slice(0, 2)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');
      if (shortDisplay) {
        return { label: shortDisplay, regionKey };
      }
    }

    return { label: coordFallback, regionKey };
  } catch {
    return { label: coordFallback, regionKey: baseRegion };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function savePlotCoordinates(plotId: string, lat: number, lon: number): void {
  if (typeof localStorage === 'undefined' || !plotId) return;
  try {
    const raw = localStorage.getItem(PLOT_COORDS_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, { lat: number; lon: number }>) : {};
    map[plotId] = { lat, lon };
    localStorage.setItem(PLOT_COORDS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPlotCoordinates(plotId?: string | null): { lat: number; lon: number } | null {
  if (typeof localStorage === 'undefined' || !plotId) return null;
  try {
    const raw = localStorage.getItem(PLOT_COORDS_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { lat: number; lon: number }>;
    const found = map[plotId];
    if (
      found &&
      typeof found.lat === 'number' &&
      typeof found.lon === 'number' &&
      Number.isFinite(found.lat) &&
      Number.isFinite(found.lon)
    ) {
      return found;
    }
    return null;
  } catch {
    return null;
  }
}
