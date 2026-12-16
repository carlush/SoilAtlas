import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import L from 'leaflet';
import {
  ArrowRight,
  Compass,
  Crosshair,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  X,
} from 'lucide-react';
import {
  AiDisclaimerNote,
  AiMarkedBadge,
  formatSoilTypeDisplay,
  isAutoDiagnosis,
} from '@/components/brand/AiMark';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { HelpTip } from '@/components/help/HelpTip';
import { MapLocationSearchBox } from '@/components/map/MapLocationSearchBox';
import {
  computeHorizonStripWidthsPct,
  formatA1Caption,
} from '@/science/horizonUtils';
import { notifyAppToast } from '@/services/appNotifications';
import { useRegisterBackLayer } from '@/services/backNavigation';
import {
  clearGpsWatch,
  getCurrentGpsPosition,
  getPlotCoordinates,
  watchGpsPosition,
  type GpsPosition,
  type LocationSearchResult,
} from '@/services/geolocation';
import { formatDetailedError } from '@/utils/errorFormat';
import {
  GRANULOMETRY_LABELS,
  canEditPlot,
  formatSpecimenHeader,
  type Plot,
  type SoilSample,
  type ThemeMode,
} from '@/types/soil';

interface AtlasPageProps {
  plot: Plot | null;
  samples: SoilSample[];
  theme: ThemeMode;
  onEditSample: (sample: SoilSample) => void;
  onInspectSampleInJournal: (sample: SoilSample) => void;
  onCreateSampleAtCoords: (coords: {
    latitude: number;
    longitude: number;
    altitudeM?: number;
    gpsAccuracyM?: number;
  }) => void;
}

type BasemapId = 'scheme' | 'satellite' | 'topo';
type MetricLayerId = 'bonitet' | 'ph' | 'usle';

function getMarkerColor(sample: SoilSample, layer: MetricLayerId): string {
  if (layer === 'bonitet') {
    if (sample.diagnosis.bonitetScore >= 75) return '#22C55E';
    if (sample.diagnosis.bonitetScore >= 58) return '#F59E0B';
    return '#EF4444';
  }
  if (layer === 'ph') {
    if (sample.ph < 5.5) return '#EF4444';
    if (sample.ph < 6.0) return '#F59E0B';
    if (sample.ph <= 7.3) return '#22C55E';
    return '#38BDF8';
  }
  if (sample.usle.soilLossTPerHaYr < 2) return '#22C55E';
  if (sample.usle.soilLossTPerHaYr < 5) return '#34D399';
  if (sample.usle.soilLossTPerHaYr < 12) return '#F59E0B';
  return '#EF4444';
}

function getMarkerTextColor(hex: string): string {
  return hex === '#EF4444' ? '#FFFFFF' : '#08110B';
}

export const AtlasPage: React.FC<AtlasPageProps> = ({
  plot,
  samples,
  theme,
  onEditSample,
  onInspectSampleInJournal,
  onCreateSampleAtCoords,
}) => {
  const canEdit = canEditPlot(plot);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const userLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const searchLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const watchIdRef = useRef<string | null>(null);
  const centeredOnLiveGpsRef = useRef(false);
  const lastFittedKeyRef = useRef('');

  const [basemap, setBasemap] = useState<BasemapId>('scheme');
  const [metricLayer, setMetricLayer] = useState<MetricLayerId>('bonitet');
  const [selectedSample, setSelectedSample] = useState<SoilSample | null>(null);
  const [searchedPlace, setSearchedPlace] = useState<LocationSearchResult | null>(null);
  const [liveGpsActive, setLiveGpsActive] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [captureLocating, setCaptureLocating] = useState(false);
  const [gpsPosition, setGpsPosition] = useState<GpsPosition | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  useRegisterBackLayer(
    selectedSample !== null,
    () => setSelectedSample(null),
    'atlas-sample-sheet',
  );

  const initialView = useMemo<{ coords: [number, number]; zoom: number }>(() => {
    if (samples.length > 0) {
      const lat =
        samples.reduce((sum, s) => sum + s.latitude, 0) / samples.length;
      const lon =
        samples.reduce((sum, s) => sum + s.longitude, 0) / samples.length;
      return { coords: [lat, lon], zoom: 15 };
    }
    const savedPlotCoords = getPlotCoordinates(plot?.id);
    if (savedPlotCoords) {
      return { coords: [savedPlotCoords.lat, savedPlotCoords.lon], zoom: 14 };
    }
    return { coords: [55.7558, 37.6173], zoom: 5 };
  }, [samples, plot?.id]);

  // Mount Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: initialView.coords,
      zoom: initialView.zoom,
      zoomControl: true,
      attributionControl: true,
    });

    const markersGroup = L.layerGroup().addTo(map);
    const userLayerGroup = L.layerGroup().addTo(map);
    const searchLayerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersGroupRef.current = markersGroup;
    userLayerGroupRef.current = userLayerGroup;
    searchLayerGroupRef.current = searchLayerGroup;

    return () => {
      if (watchIdRef.current) {
        void clearGpsWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersGroupRef.current = null;
      userLayerGroupRef.current = null;
      searchLayerGroupRef.current = null;
    };
    // Map mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update basemap tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.removeFrom(map);
    }

    let url = '';
    let attribution = '';
    if (basemap === 'satellite') {
      url =
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      attribution = 'Tiles &copy; Esri';
    } else if (basemap === 'topo') {
      url = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';
      attribution = '&copy; OpenTopoMap (CC-BY-SA)';
    } else {
      url = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
      attribution = '&copy; OpenStreetMap contributors';
    }

    tileLayerRef.current = L.tileLayer(url, {
      maxZoom: 19,
      attribution,
    }).addTo(map);
  }, [basemap, theme]);

  // Update custom SVG markers
  useEffect(() => {
    const map = mapRef.current;
    const group = markersGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (samples.length === 0) return;

    samples.forEach((sample) => {
      const bg = getMarkerColor(sample, metricLayer);
      const fg = getMarkerTextColor(bg);
      const num = String(sample.sampleNumber).padStart(2, '0');
      const isSelected = selectedSample?.id === sample.id;

      const svgHtml = `
        <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
          <svg width="36" height="42" viewBox="0 0 36 42" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="3" y="3" width="30" height="28" rx="6" fill="${bg}" stroke="${isSelected ? '#FFFFFF' : '#08110B'}" stroke-width="${isSelected ? '2.5' : '1.75'}"/>
            <path d="M14 31 L18 39 L22 31 Z" fill="${bg}" stroke="#08110B" stroke-width="1.2"/>
            <text x="18" y="21" text-anchor="middle" fill="${fg}" font-family="JetBrains Mono, monospace" font-size="12" font-weight="700">${num}</text>
          </svg>
        </div>
      `;

      const icon = L.divIcon({
        className: 'soilatlas-svg-pin',
        html: svgHtml,
        iconSize: [36, 42],
        iconAnchor: [18, 39],
      });

      const marker = L.marker([sample.latitude, sample.longitude], { icon });
      marker.on('click', () => {
        setSelectedSample(sample);
      });
      marker.addTo(group);
    });
  }, [samples, metricLayer, selectedSample?.id]);

  // Fit bounds when plot or sample set changes (without hijacking user pan/zoom on marker clicks)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const boundsKey = `${plot?.id ?? 'none'}:${samples
      .map((s) => `${s.id}@${s.latitude},${s.longitude}`)
      .join('|')}`;
    if (lastFittedKeyRef.current === boundsKey) return;
    lastFittedKeyRef.current = boundsKey;

    if (samples.length === 0) {
      map.setView(initialView.coords, initialView.zoom);
      return;
    }

    const latLngs: L.LatLngExpression[] = samples.map((s) => [
      s.latitude,
      s.longitude,
    ]);
    if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [46, 46], maxZoom: 16 });
    } else {
      map.setView(latLngs[0], 15);
    }
  }, [plot?.id, samples, initialView]);

  // Render Live GPS pulsing dot + accuracy circle
  useEffect(() => {
    const map = mapRef.current;
    const userGroup = userLayerGroupRef.current;
    if (!map || !userGroup) return;

    userGroup.clearLayers();
    if (!liveGpsActive || !gpsPosition) return;

    const { latitude, longitude, accuracy } = gpsPosition;

    L.circle([latitude, longitude], {
      radius: Math.max(4, Math.min(accuracy, 2500)),
      color: '#2563EB',
      fillColor: '#3B82F6',
      fillOpacity: 0.14,
      weight: 1.5,
      interactive: false,
    }).addTo(userGroup);

    const pulseIcon = L.divIcon({
      className: 'soil-gps-marker',
      html: `<div class="soil-gps-beacon"><div class="soil-gps-beacon-ring"></div><div class="soil-gps-beacon-core"></div></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });

    L.marker([latitude, longitude], {
      icon: pulseIcon,
      interactive: false,
      zIndexOffset: 500,
    }).addTo(userGroup);

    if (!centeredOnLiveGpsRef.current) {
      centeredOnLiveGpsRef.current = true;
      map.setView([latitude, longitude], Math.max(map.getZoom(), 16), {
        animate: true,
      });
    }
  }, [liveGpsActive, gpsPosition]);

  const stopLiveGps = async () => {
    if (watchIdRef.current) {
      await clearGpsWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    centeredOnLiveGpsRef.current = false;
    setLiveGpsActive(false);
    setGpsLoading(false);
  };

  const handleToggleLiveGps = async () => {
    if (liveGpsActive) {
      await stopLiveGps();
      return;
    }

    setGpsError(null);
    setGpsLoading(true);
    centeredOnLiveGpsRef.current = false;
    setLiveGpsActive(true);

    try {
      const initial = await getCurrentGpsPosition({
        enableHighAccuracy: true,
        timeout: 10000,
      });
      setGpsPosition(initial);
      setGpsLoading(false);
    } catch (err) {
      setGpsLoading(false);
      const detailed = formatDetailedError(err, 'GPS недоступен');
      setGpsError(detailed);
      notifyAppToast('warn', `Геолокация: ${detailed}`);
    }

    try {
      const watchId = await watchGpsPosition(
        (pos) => {
          setGpsPosition(pos);
          setGpsError(null);
          setGpsLoading(false);
        },
        (err) => {
          const detailed = formatDetailedError(err, 'Ошибка Live GPS');
          setGpsError(detailed);
          setGpsLoading(false);
          notifyAppToast('warn', `Live GPS: ${detailed}`);
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 2000 },
      );
      watchIdRef.current = watchId;
    } catch (err) {
      const detailed = formatDetailedError(err, 'Live GPS недоступен');
      setGpsError(detailed);
      setLiveGpsActive(false);
      setGpsLoading(false);
      notifyAppToast('warn', `Live GPS: ${detailed}`);
    }
  };

  // Render searched place pin
  useEffect(() => {
    const group = searchLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!searchedPlace) return;

    const searchIcon = L.divIcon({
      className: 'soil-search-pin',
      html: `<div style="width:24px;height:24px;border-radius:9999px;background:#22C55E;border:2.5px solid #08110B;display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:700;color:#08110B;">+</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });

    L.marker([searchedPlace.latitude, searchedPlace.longitude], {
      icon: searchIcon,
      zIndexOffset: 450,
    }).addTo(group);
  }, [searchedPlace]);

  const handleSelectSearchPlace = (res: LocationSearchResult) => {
    setSearchedPlace(res);
    mapRef.current?.flyTo([res.latitude, res.longitude], 14, {
      animate: true,
      duration: 0.75,
    });
  };

  const handleCaptureHere = async () => {
    if (liveGpsActive && gpsPosition) {
      onCreateSampleAtCoords({
        latitude: Number(gpsPosition.latitude.toFixed(5)),
        longitude: Number(gpsPosition.longitude.toFixed(5)),
        altitudeM:
          gpsPosition.altitude !== null
            ? Math.round(gpsPosition.altitude)
            : undefined,
        gpsAccuracyM: Number(gpsPosition.accuracy.toFixed(1)),
      });
      return;
    }

    if (searchedPlace) {
      onCreateSampleAtCoords({
        latitude: searchedPlace.latitude,
        longitude: searchedPlace.longitude,
      });
      return;
    }

    setCaptureLocating(true);
    setGpsError(null);
    try {
      const pos = await getCurrentGpsPosition({
        enableHighAccuracy: true,
        timeout: 7000,
      });
      setGpsPosition(pos);
      onCreateSampleAtCoords({
        latitude: Number(pos.latitude.toFixed(5)),
        longitude: Number(pos.longitude.toFixed(5)),
        altitudeM: pos.altitude !== null ? Math.round(pos.altitude) : undefined,
        gpsAccuracyM: Number(pos.accuracy.toFixed(1)),
      });
    } catch (err) {
      const detailed = formatDetailedError(err, 'GPS недоступен');
      setGpsError(detailed);
      notifyAppToast('warn', `GPS не сработал (${detailed}) — взята точка центра карты.`);
      const center = mapRef.current?.getCenter();
      if (center) {
        onCreateSampleAtCoords({
          latitude: Number(center.lat.toFixed(5)),
          longitude: Number(center.lng.toFixed(5)),
        });
      } else {
        onCreateSampleAtCoords({
          latitude: Number(initialView.coords[0].toFixed(5)),
          longitude: Number(initialView.coords[1].toFixed(5)),
        });
      }
    } finally {
      setCaptureLocating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls & Map Canvas */}
      <section className="atlas-surface min-w-0 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-hairline p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="specimen-line break-words">
              ПОЧВЕННЫЙ АТЛАС · {plot?.name ?? 'ПОЛИГОН'}
            </div>
            <h1 className="mt-0.5 break-words text-xl font-bold text-ink-primary sm:text-2xl">
              Интерактивная карта разрезов
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            {/* Basemap Selector */}
            <div className="flex rounded-instrument border border-hairline bg-recessed p-0.5">
              {(
                [
                  { id: 'scheme', label: 'Схема' },
                  { id: 'satellite', label: 'Спутник' },
                  { id: 'topo', label: 'Топо' },
                ] as const
              ).map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => setBasemap(bm.id)}
                  className={`min-h-[34px] rounded-[4px] px-2.5 text-xs font-medium transition-colors ${
                    basemap === bm.id
                      ? 'bg-card text-ink-primary font-semibold'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {bm.label}
                </button>
              ))}
            </div>

            {/* Analytical Layer Selector */}
            <div className="flex items-center gap-1.5">
              <div className="flex rounded-instrument border border-hairline bg-recessed p-0.5">
                {(
                  [
                    { id: 'bonitet', label: 'Бонитет' },
                    { id: 'ph', label: 'pH' },
                    { id: 'usle', label: 'USLE' },
                  ] as const
                ).map((layer) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => setMetricLayer(layer.id)}
                    className={`min-h-[34px] rounded-[4px] px-2.5 text-xs font-medium transition-colors ${
                      metricLayer === layer.id
                        ? 'bg-pine text-ink-onPine font-semibold'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {layer.label}
                  </button>
                ))}
              </div>
              <HelpTip
                topic={
                  metricLayer === 'bonitet'
                    ? 'bonitet'
                    : metricLayer === 'ph'
                      ? 'ph_kcl'
                      : 'usle'
                }
              />
            </div>
          </div>
        </div>

        {/* Address / Coordinates Search Bar for Main Map */}
        <div className="relative z-30 border-b border-hairline bg-recessed px-4 py-2.5">
          <MapLocationSearchBox
            placeholder="Найти город, посёлок, улицу или 54.193, 37.617..."
            onSelect={handleSelectSearchPlace}
          />
          {searchedPlace && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-instrument border border-pine/40 bg-card px-2.5 py-1.5 text-xs">
              <div className="min-w-0 truncate">
                <span className="font-semibold text-ink-primary">
                  {searchedPlace.shortLabel}
                </span>
                <span className="ml-2 inline-flex items-center gap-1 font-mono text-[10px] text-pine">
                  <span>
                    {searchedPlace.latitude.toFixed(4)}° N, {searchedPlace.longitude.toFixed(4)}° E ·
                  </span>
                  <HelpTip topic="r_factor" inlineText={`R = ${searchedPlace.rFactor}`} />
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      onCreateSampleAtCoords({
                        latitude: searchedPlace.latitude,
                        longitude: searchedPlace.longitude,
                      })
                    }
                    className="rounded-[4px] bg-pine px-2 py-1 text-[11px] font-semibold text-ink-onPine"
                  >
                    Поставить пробу
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSearchedPlace(null)}
                  aria-label="Убрать метку поиска"
                  className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-hairline text-ink-muted hover:text-ink-primary"
                >
                  <X size={12} strokeWidth={2} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Map Element */}
        <div
          className={`relative isolate h-[420px] w-full bg-recessed sm:h-[500px] ${
            theme === 'dark' && basemap === 'scheme' ? 'osm-dark-tiles' : ''
          }`}
        >
          <div ref={mapContainerRef} className="relative z-10 h-full w-full" />

          {/* Live GPS & Quick Sample Capture Floating Controls */}
          <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={handleToggleLiveGps}
              className={`pointer-events-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument border px-3 py-1.5 text-xs font-semibold transition-colors ${
                liveGpsActive
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : 'border-hairline bg-card text-ink-primary hover:border-pine'
              }`}
              aria-pressed={liveGpsActive}
            >
              {gpsLoading ? (
                <Loader2 size={14} strokeWidth={2} className="animate-spin" />
              ) : (
                <Navigation size={14} strokeWidth={2} />
              )}
              <span>
                {liveGpsActive
                  ? gpsPosition
                    ? `Live GPS (±${Math.round(gpsPosition.accuracy)} м)`
                    : 'Live GPS (поиск...)'
                  : 'Где я (Live GPS)'}
              </span>
            </button>

            {canEdit && (
              <button
                type="button"
                disabled={captureLocating}
                onClick={handleCaptureHere}
                className="pointer-events-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument border border-pine bg-pine px-3 py-1.5 text-xs font-semibold text-ink-onPine transition-transform active:scale-[0.98] disabled:opacity-65"
              >
                {captureLocating ? (
                  <Loader2 size={14} strokeWidth={2} className="animate-spin" />
                ) : (
                  <Plus size={14} strokeWidth={2.2} />
                )}
                <span>Поставить пробу здесь</span>
              </button>
            )}

            {liveGpsActive && gpsPosition && (
              <button
                type="button"
                onClick={() => {
                  mapRef.current?.setView(
                    [gpsPosition.latitude, gpsPosition.longitude],
                    Math.max(mapRef.current.getZoom(), 16),
                    { animate: true },
                  );
                }}
                className="pointer-events-auto inline-flex min-h-[32px] items-center gap-1 rounded-instrument border border-hairline bg-card px-2.5 font-mono text-[10px] font-medium text-ink-secondary hover:border-[#2563EB] hover:text-ink-primary"
              >
                <Crosshair size={12} strokeWidth={2} className="text-[#3B82F6]" />
                <span>Центрировать</span>
              </button>
            )}
          </div>

          {/* Live GPS / Error Status Pill */}
          {(gpsError || (liveGpsActive && gpsPosition)) && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 max-w-[calc(100%-6rem)]">
              <div
                className={`rounded-instrument border px-2.5 py-1 font-mono text-[10px] ${
                  gpsError
                    ? 'border-terracotta/50 bg-card text-terracotta'
                    : 'border-hairline bg-card text-ink-secondary'
                }`}
              >
                {gpsError
                  ? gpsError
                  : gpsPosition
                    ? `${gpsPosition.latitude.toFixed(5)}° N, ${gpsPosition.longitude.toFixed(5)}° E · точность ±${Math.round(gpsPosition.accuracy)} м`
                    : ''}
              </div>
            </div>
          )}
        </div>

        {/* Analytical Legend Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-card px-4 py-2.5 font-mono text-[11px] text-ink-secondary">
          <div className="flex min-w-0 items-center gap-2">
            <Layers size={14} strokeWidth={1.75} className="shrink-0 text-pine" />
            <span className="truncate">
              Слой:{' '}
              <strong className="text-ink-primary">
                {metricLayer === 'bonitet'
                  ? 'Интегральный бонитет (0–100)'
                  : metricLayer === 'ph'
                    ? 'Кислотность pH (KCl)'
                    : 'Водная эрозия USLE (т/га·год)'}
              </strong>
            </span>
            <HelpTip
              topic={
                metricLayer === 'bonitet'
                  ? 'bonitet'
                  : metricLayer === 'ph'
                    ? 'ph'
                    : 'usle'
              }
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10px]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
              {metricLayer === 'bonitet'
                ? '≥ 75 Оптимум'
                : metricLayer === 'ph'
                  ? '6.0–7.3 Норма'
                  : '< 5 Допустимо'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
              {metricLayer === 'bonitet'
                ? '58–74 Средне'
                : metricLayer === 'ph'
                  ? '5.5–5.9 Слабокисл.'
                  : '5–12 Риск'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
              {metricLayer === 'bonitet'
                ? '< 58 Низкий'
                : metricLayer === 'ph'
                  ? '< 5.5 Кислая'
                  : '≥ 12 Опасно'}
            </span>
          </div>
        </div>
      </section>

      {/* Coordinate Ledger */}
      <section className="atlas-surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
          <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-ink-secondary">
            <Compass size={14} strokeWidth={1.75} className="text-pine" />
            <span>КООРДИНАТНАЯ ВЕДОМОСТЬ ({samples.length})</span>
          </span>
          <span className="font-mono text-[11px] text-ink-muted">WGS-84</span>
        </div>

        <div className="divide-y divide-hairline">
          {samples.length === 0 ? (
            <div className="p-6 text-center text-xs text-ink-secondary">
              На карте пока нет точек. Добавьте первую пробу через кнопку «+» или загрузите демо-примеры в Дневнике.
            </div>
          ) : (
            samples.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedSample(s)}
              className="flex w-full min-w-0 flex-col gap-3 px-4 py-3.5 text-left transition-colors hover:bg-recessed sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <span
                    style={{
                      backgroundColor: getMarkerColor(s, metricLayer),
                      color: getMarkerTextColor(getMarkerColor(s, metricLayer)),
                    }}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-instrument font-mono text-[11px] font-bold"
                  >
                    {String(s.sampleNumber).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 break-words text-base font-semibold text-ink-primary">
                    {formatSoilTypeDisplay(s.diagnosis)}
                  </span>
                  {(isAutoDiagnosis(s.diagnosis) ||
                    (s.aiAutofilledFields?.length ?? 0) > 0) && (
                    <AiMarkedBadge />
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-ink-muted">
                  <span className="inline-flex shrink-0 items-center gap-1">
                    <MapPin size={12} strokeWidth={1.6} className="shrink-0" />
                    {s.latitude.toFixed(4)}° N, {s.longitude.toFixed(4)}° E
                  </span>
                  {s.altitudeM !== undefined && <span className="shrink-0">H = {s.altitudeM} м</span>}
                  <span className="min-w-0 break-words">{s.title}</span>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <div className="tabular-mono text-xs text-ink-secondary">
                  pH <strong className="text-ink-primary">{s.ph.toFixed(1)}</strong> ·{' '}
                  USLE{' '}
                  <strong className="text-ink-primary">
                    {s.usle.soilLossTPerHaYr.toFixed(1)}
                  </strong>
                </div>
                <StatusBadge
                  label={s.diagnosis.stampLabel}
                  tone={s.diagnosis.stampTone}
                />
              </div>
            </button>
          ))
          )}
        </div>
      </section>

      {/* Bottom Sheet for Clicked Map Pin */}
      <AnimatePresence>
        {selectedSample && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
            <div
              className="fixed inset-0"
              onClick={() => setSelectedSample(null)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ y: '100%', opacity: 0.8 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0.8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="relative z-10 flex max-h-[90dvh] w-full max-w-lg min-w-0 flex-col overflow-hidden rounded-t-sheet border border-hairline bg-card sm:rounded-sheet"
              role="dialog"
              aria-modal="true"
            >
              <div className="flex items-start justify-between gap-3 border-b border-hairline px-5 pb-3 pt-4">
                <div className="min-w-0 flex-1">
                  <div className="specimen-line break-words">
                    {formatSpecimenHeader(selectedSample)}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-xl font-bold text-ink-primary">
                      {formatSoilTypeDisplay(selectedSample.diagnosis)}
                    </h2>
                    {(isAutoDiagnosis(selectedSample.diagnosis) ||
                      (selectedSample.aiAutofilledFields?.length ?? 0) > 0) && (
                      <AiMarkedBadge />
                    )}
                  </div>
                  <p className="break-words text-xs text-ink-secondary">
                    {selectedSample.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSample(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-instrument border border-hairline text-ink-secondary hover:text-ink-primary"
                  aria-label="Закрыть шторку"
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>

              <div className="flex-1 space-y-3.5 overflow-y-auto overflow-x-hidden px-5 py-3.5">
                {selectedSample.photoDataUrl && (
                  <img
                    src={selectedSample.photoDataUrl}
                    alt={selectedSample.title}
                    className="h-32 w-full rounded-instrument border border-hairline object-cover"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge
                    label={selectedSample.diagnosis.stampLabel}
                    tone={selectedSample.diagnosis.stampTone}
                  />
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-ink-secondary">
                    <HelpTip
                      topic="granulometry"
                      inlineText={GRANULOMETRY_LABELS[selectedSample.granulometry]}
                    />
                    {selectedSample.munsellCode && (
                      <HelpTip topic="munsell" inlineText={selectedSample.munsellCode} />
                    )}
                  </div>
                </div>

                {isAutoDiagnosis(selectedSample.diagnosis) && (
                  <AiDisclaimerNote compact />
                )}

                {/* Mini Proportional Horizons */}
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2 font-mono text-[10px] text-ink-muted">
                    <HelpTip topic="horizons" inlineText="Горизонты профиля" />
                    <HelpTip
                      topic="a1_horizon"
                      inlineText={`A₁ = ${selectedSample.a1ThicknessCm} см`}
                    />
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-[3px] border border-hairline">
                    {(() => {
                      const max = Math.max(
                        100,
                        selectedSample.horizons[selectedSample.horizons.length - 1]
                          ?.bottomCm ?? 120,
                      );
                      const widths = computeHorizonStripWidthsPct(
                        selectedSample.horizons,
                        max,
                      );
                      return selectedSample.horizons.map((h, hIdx) => (
                        <div
                          key={h.id}
                          style={{
                            width: `${widths[hIdx] ?? 0}%`,
                            backgroundColor: h.colorHex,
                          }}
                        />
                      ));
                    })()}
                  </div>
                  <div className="mt-1.5 text-[11px] font-medium text-ink-secondary">
                    {
                      formatA1Caption(
                        selectedSample.horizons,
                        selectedSample.a1ThicknessCm,
                      ).text
                    }
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-instrument border border-hairline bg-recessed p-3 text-center sm:grid-cols-4">
                  <div className="min-w-0">
                    <div className="flex items-center justify-center font-mono text-[10px] text-ink-muted">
                      <HelpTip topic="ph_kcl" inlineText="pH (KCl)" />
                    </div>
                    <div className="tabular-mono text-base font-bold text-pine">
                      {selectedSample.ph.toFixed(1)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center justify-center font-mono text-[10px] text-ink-muted">
                      <HelpTip topic="humus" inlineText="ГУМУС" />
                    </div>
                    <div className="tabular-mono text-base font-bold text-ink-primary">
                      {selectedSample.humusPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center justify-center font-mono text-[10px] text-ink-muted">
                      <HelpTip topic="bonitet" inlineText="БОНИТЕТ" />
                    </div>
                    <div className="tabular-mono text-base font-bold text-ink-primary">
                      {selectedSample.diagnosis.bonitetScore}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center justify-center font-mono text-[10px] text-ink-muted">
                      <HelpTip topic="usle" inlineText="USLE" />
                    </div>
                    <div className="tabular-mono text-base font-bold text-ink-primary">
                      {selectedSample.usle.soilLossTPerHaYr.toFixed(1)}
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center gap-2 border-t border-hairline bg-card px-5 py-3"
                style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}
              >
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const s = selectedSample;
                      setSelectedSample(null);
                      onEditSample(s);
                    }}
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3.5 text-xs font-medium text-ink-primary"
                  >
                    <Pencil size={14} strokeWidth={1.75} className="shrink-0" />
                    <span>Редактировать</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const s = selectedSample;
                    setSelectedSample(null);
                    onInspectSampleInJournal(s);
                  }}
                  className="inline-flex min-h-[42px] min-w-[160px] flex-1 items-center justify-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
                >
                  <span className="truncate">Открыть полный разрез</span>
                  <ArrowRight size={14} strokeWidth={2} className="shrink-0" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
