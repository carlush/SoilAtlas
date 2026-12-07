import { Geolocation, type PositionOptions } from '@capacitor/geolocation';
import { clampRFactor, encodePlotRegionKey } from '@/science/usleCalculator';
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
    const rawMsg = err.message.trim();
    const lower = rawMsg.toLowerCase();
    if (lower.includes('denied') || lower.includes('permission')) {
      return new Error(`Доступ к геолокации запрещён. Разрешите GPS в настройках. [GPS: ${rawMsg}]`);
    }
    if (lower.includes('timeout')) {
      return new Error(`Превышено время ожидания GPS-сигнала. [GPS Timeout: ${rawMsg}]`);
    }
    if (lower.includes('unavailable') || lower.includes('disabled') || lower.includes('location services')) {
      return new Error(`Служба геолокации отключена или сигнал недоступен. [GPS: ${rawMsg}]`);
    }
    return new Error(`[GPS: ${rawMsg}]`);
  }

  if (typeof err === 'object' && err !== null && 'code' in err) {
    const obj = err as { code: number; message?: string };
    const code = Number(obj.code);
    const detail = obj.message ? ` · ${obj.message}` : '';
    if (code === 1) {
      return new Error(`Доступ к геолокации запрещён (GPS code=1${detail}).`);
    }
    if (code === 2) {
      return new Error(`Местоположение недоступно (GPS code=2${detail}).`);
    }
    if (code === 3) {
      return new Error(`Тайм-аут определения GPS (GPS code=3${detail}).`);
    }
    return new Error(`[GPS code=${code}${detail}]`);
  }

  return new Error(`Не удалось получить координаты GPS: ${String(err)}`);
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
 * Estimates USLE rainfall erosivity factor R (40..250) from coordinates & locality hint.
 * Interpolates latitude/longitude climate gradients so every point on the map receives a tuned R.
 */
export function estimateRFactorByCoords(
  lat: number,
  lon: number,
  addressHint = '',
): number {
  const hint = addressHint.toLowerCase();

  if (/сочи|адлер|туапсе|абхаз/.test(hint)) return 195;
  if (/мурманск|ямал|таймыр|воркут/.test(hint)) return 55;
  if (/астрахан|калмык/.test(hint)) return 75;

  let baseR: number;
  if (lat >= 65) {
    baseR = 55;
  } else if (lat >= 56) {
    baseR = 95 - ((lat - 56) / 9) * 40;
  } else if (lat >= 53) {
    baseR = 128 - ((lat - 53) / 3) * 33;
  } else if (lat >= 48) {
    baseR = 150 - ((lat - 48) / 5) * 22;
  } else if (lat >= 42) {
    baseR = 195 - ((lat - 42) / 6) * 45;
  } else if (lat >= 0) {
    baseR = 205;
  } else {
    // Southern hemisphere latitude symmetry fallback
    const absLat = Math.abs(lat);
    baseR = absLat > 50 ? 90 : 145;
  }

  // Arid Lower Volga / Caspian lowland (~45-49N, 44-50E) and deep continental East
  if (lat >= 45 && lat <= 49.5 && lon >= 44 && lon <= 52) {
    baseR -= 35;
  } else if (lon > 65 && lon < 128) {
    baseR -= 15;
  } else if (lon >= 128 && lat < 50) {
    // Monsoon Primorye
    baseR += 25;
  }

  if (/тульск|тула/.test(hint) && Math.abs(baseR - 120) < 12) return 120;
  if (/москов|москва/.test(hint) && Math.abs(baseR - 95) < 12) return 95;

  return clampRFactor(baseR);
}

/**
 * Infers USLE rainfall erosivity preset key (tula_cfo / chernozem / non_chernozem / south_rf)
 * using reverse-geocoded administrative names first and latitude bands as offline fallback.
 */
export function inferRegionKeyFromCoords(
  lat: number,
  lon: number,
  addressHint = '',
): string {
  return encodePlotRegionKey(estimateRFactorByCoords(lat, lon, addressHint));
}

export interface LocationSearchResult {
  id: string;
  label: string;
  shortLabel: string;
  latitude: number;
  longitude: number;
  rFactor: number;
  regionKey: string;
  isCoordinateInput?: boolean;
}

interface NominatimAddress {
  state?: string;
  region?: string;
  county?: string;
  municipality?: string;
  city?: string;
  town?: string;
  village?: string;
  hamlet?: string;
  suburb?: string;
  road?: string;
}

interface NominatimReverseResponse {
  display_name?: string;
  address?: NominatimAddress;
}

interface NominatimSearchItem {
  place_id?: number;
  lat: string;
  lon: string;
  display_name?: string;
  address?: NominatimAddress;
}

function buildShortLocalityLabel(
  addr: NominatimAddress | undefined,
  displayName?: string,
): string {
  const statePart = addr?.state || addr?.region || '';
  const localPart =
    addr?.city ||
    addr?.town ||
    addr?.village ||
    addr?.hamlet ||
    addr?.county ||
    addr?.municipality ||
    addr?.suburb ||
    '';

  const parts = [statePart, localPart].filter(
    (part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx,
  );
  if (addr?.road && localPart) {
    return `${localPart}, ${addr.road}`;
  }
  if (parts.length > 0) {
    return parts.join(', ');
  }
  if (displayName) {
    const shortDisplay = displayName
      .split(',')
      .slice(0, 2)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');
    if (shortDisplay) return shortDisplay;
  }
  return '';
}

/**
 * Parses direct decimal coordinate inputs like "54.193, 37.617" or "54.193 37.617".
 */
export function parseCoordinateQuery(
  raw: string,
): { latitude: number; longitude: number } | null {
  const cleaned = raw
    .trim()
    .replace(/[°NnSsEeWwСЮВЗсювз]/g, ' ')
    .replace(/\s+/g, ' ');
  const match =
    /^(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)$/.exec(
      cleaned,
    );
  if (!match) return null;

  const lat = Number.parseFloat(match[1].replace(',', '.'));
  const lon = Number.parseFloat(match[2].replace(',', '.'));
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }
  return {
    latitude: Number(lat.toFixed(5)),
    longitude: Number(lon.toFixed(5)),
  };
}

/**
 * Searches settlements, streets, and regions via OpenStreetMap Nominatim
 * (`format=json&limit=5&accept-language=ru`) and supports direct `lat, lon` coordinate input.
 */
export async function searchLocationByQuery(
  query: string,
  externalSignal?: AbortSignal,
): Promise<LocationSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const parsedCoords = parseCoordinateQuery(trimmed);
  if (parsedCoords) {
    const { latitude, longitude } = parsedCoords;
    const rFactor = estimateRFactorByCoords(latitude, longitude);
    const coordStr = formatCoordsLabel(latitude, longitude);
    const directResult: LocationSearchResult = {
      id: `coord-${latitude}-${longitude}`,
      label: `Точка по координатам · ${coordStr}`,
      shortLabel: coordStr,
      latitude,
      longitude,
      rFactor,
      regionKey: encodePlotRegionKey(rFactor),
      isCoordinateInput: true,
    };

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const rev = await reverseGeocodeLocation(latitude, longitude);
        if (rev.label && rev.label !== coordStr) {
          directResult.label = `${rev.label} (${coordStr})`;
          directResult.shortLabel = rev.label;
          directResult.rFactor = rev.rFactor;
          directResult.regionKey = rev.regionKey;
        }
      } catch {
        // Keep instant offline coordinate result
      }
    }
    return [directResult];
  }

  if (trimmed.length < 2) return [];
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return [];
  }

  const controller = new AbortController();
  const abortHandler = () => controller.abort();
  externalSignal?.addEventListener('abort', abortHandler);
  const timeout = window.setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&accept-language=ru&q=${encodeURIComponent(
      trimmed,
    )}`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];

    const items = (await res.json()) as NominatimSearchItem[];
    return items
      .map((item, idx): LocationSearchResult | null => {
        const lat = Number.parseFloat(item.lat);
        const lon = Number.parseFloat(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

        const roundedLat = Number(lat.toFixed(5));
        const roundedLon = Number(lon.toFixed(5));
        const shortLabel =
          buildShortLocalityLabel(item.address, item.display_name) ||
          formatCoordsLabel(roundedLat, roundedLon);
        const hint = `${shortLabel} ${item.display_name ?? ''}`;
        const rFactor = estimateRFactorByCoords(roundedLat, roundedLon, hint);

        return {
          id: String(item.place_id ?? `${roundedLat}-${roundedLon}-${idx}`),
          label: item.display_name || shortLabel,
          shortLabel,
          latitude: roundedLat,
          longitude: roundedLon,
          rFactor,
          regionKey: encodePlotRegionKey(rFactor),
        };
      })
      .filter((x): x is LocationSearchResult => x !== null);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abortHandler);
  }
}

/**
 * Resolves human-readable Russian locality name via OpenStreetMap Nominatim
 * with instant offline fallback to formatted WGS-84 coordinates.
 */
export async function reverseGeocodeLocation(
  lat: number,
  lon: number,
): Promise<{ label: string; regionKey: string; rFactor: number }> {
  const coordFallback = formatCoordsLabel(lat, lon);
  const baseR = estimateRFactorByCoords(lat, lon);
  const baseRegion = encodePlotRegionKey(baseR);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { label: coordFallback, regionKey: baseRegion, rFactor: baseR };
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
      return { label: coordFallback, regionKey: baseRegion, rFactor: baseR };
    }

    const data = (await res.json()) as NominatimReverseResponse;
    const shortLabel = buildShortLocalityLabel(data.address, data.display_name);
    const hint = `${shortLabel} ${data.display_name ?? ''}`;
    const rFactor = estimateRFactorByCoords(lat, lon, hint);
    const regionKey = encodePlotRegionKey(rFactor);

    return {
      label: shortLabel || coordFallback,
      regionKey,
      rFactor,
    };
  } catch {
    return { label: coordFallback, regionKey: baseRegion, rFactor: baseR };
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
