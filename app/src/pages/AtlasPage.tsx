import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import L from 'leaflet';
import { ArrowRight, Compass, Layers, MapPin, Pencil, X } from 'lucide-react';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { useRegisterBackLayer } from '@/services/backNavigation';
import {
  GRANULOMETRY_LABELS,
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
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<BasemapId>('scheme');
  const [metricLayer, setMetricLayer] = useState<MetricLayerId>('bonitet');
  const [selectedSample, setSelectedSample] = useState<SoilSample | null>(null);

  useRegisterBackLayer(
    selectedSample !== null,
    () => setSelectedSample(null),
    'atlas-sample-sheet',
  );

  const center = useMemo<[number, number]>(() => {
    if (samples.length === 0) return [53.4154, 38.6431];
    const lat =
      samples.reduce((sum, s) => sum + s.latitude, 0) / samples.length;
    const lon =
      samples.reduce((sum, s) => sum + s.longitude, 0) / samples.length;
    return [lat, lon];
  }, [samples]);

  // Mount Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center,
      zoom: 15,
      zoomControl: true,
      attributionControl: true,
    });

    const markersGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersGroupRef.current = markersGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersGroupRef.current = null;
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

  // Update custom SVG markers & fit bounds
  useEffect(() => {
    const map = mapRef.current;
    const group = markersGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (samples.length === 0) return;

    const latLngs: L.LatLngExpression[] = [];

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
      latLngs.push([sample.latitude, sample.longitude]);
    });

    if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [46, 46], maxZoom: 16 });
    } else {
      map.setView(latLngs[0], 15);
    }
  }, [samples, metricLayer, selectedSample?.id]);

  return (
    <div className="space-y-5">
      {/* Controls & Map Canvas */}
      <section className="atlas-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-hairline p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="specimen-line">
              ПОЧВЕННЫЙ АТЛАС · {plot?.name ?? 'ПОЛИГОН'}
            </div>
            <h1 className="mt-0.5 text-xl font-bold text-ink-primary sm:text-2xl">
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
          </div>
        </div>

        {/* Map Element */}
        <div
          className={`relative h-[420px] w-full bg-recessed sm:h-[500px] ${
            theme === 'dark' && basemap === 'scheme' ? 'osm-dark-tiles' : ''
          }`}
        >
          <div ref={mapContainerRef} className="h-full w-full z-10" />
        </div>

        {/* Analytical Legend Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-card px-4 py-2.5 font-mono text-[11px] text-ink-secondary">
          <div className="flex items-center gap-2">
            <Layers size={14} strokeWidth={1.75} className="text-pine" />
            <span>
              Слой:{' '}
              <strong className="text-ink-primary">
                {metricLayer === 'bonitet'
                  ? 'Интегральный бонитет (0–100)'
                  : metricLayer === 'ph'
                    ? 'Кислотность pH (KCl)'
                    : 'Водная эрозия USLE (т/га·год)'}
              </strong>
            </span>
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
              className="flex w-full flex-col gap-3 px-4 py-3.5 text-left transition-colors hover:bg-recessed/60 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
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
                  <span className="text-base font-semibold text-ink-primary">
                    {s.diagnosis.soilType}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} strokeWidth={1.6} />
                    {s.latitude.toFixed(4)}° N, {s.longitude.toFixed(4)}° E
                  </span>
                  {s.altitudeM !== undefined && <span>H = {s.altitudeM} м</span>}
                  <span>{s.title}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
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
              className="relative z-10 w-full max-w-lg rounded-t-sheet border border-hairline bg-card p-5 sm:rounded-sheet"
              role="dialog"
              aria-modal="true"
            >
              <div className="flex items-start justify-between gap-3 border-b border-hairline pb-3">
                <div>
                  <div className="specimen-line">
                    {formatSpecimenHeader(selectedSample)}
                  </div>
                  <h2 className="mt-1 text-xl font-bold text-ink-primary">
                    {selectedSample.diagnosis.soilType}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {selectedSample.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSample(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-instrument border border-hairline text-ink-secondary hover:text-ink-primary"
                  aria-label="Закрыть шторку"
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>

              <div className="mt-3.5 space-y-3.5">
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
                  <span className="font-mono text-xs text-ink-secondary">
                    {GRANULOMETRY_LABELS[selectedSample.granulometry]}
                  </span>
                </div>

                {/* Mini Proportional Horizons */}
                <div className="flex h-3 w-full overflow-hidden rounded-[3px] border border-hairline">
                  {selectedSample.horizons.map((h) => {
                    const max = Math.max(
                      100,
                      selectedSample.horizons[selectedSample.horizons.length - 1]
                        ?.bottomCm ?? 120,
                    );
                    return (
                      <div
                        key={h.id}
                        style={{
                          width: `${Math.max(4, ((h.bottomCm - h.topCm) / max) * 100)}%`,
                          backgroundColor: h.colorHex,
                        }}
                      />
                    );
                  })}
                </div>

                <div className="grid grid-cols-4 gap-2 rounded-instrument border border-hairline bg-recessed p-3 text-center">
                  <div>
                    <div className="font-mono text-[10px] text-ink-muted">pH</div>
                    <div className="tabular-mono text-base font-bold text-pine">
                      {selectedSample.ph.toFixed(1)}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] text-ink-muted">ГУМУС</div>
                    <div className="tabular-mono text-base font-bold text-ink-primary">
                      {selectedSample.humusPct.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] text-ink-muted">БОНИТЕТ</div>
                    <div className="tabular-mono text-base font-bold text-ink-primary">
                      {selectedSample.diagnosis.bonitetScore}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] text-ink-muted">USLE</div>
                    <div className="tabular-mono text-base font-bold text-ink-primary">
                      {selectedSample.usle.soilLossTPerHaYr.toFixed(1)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const s = selectedSample;
                    setSelectedSample(null);
                    onEditSample(s);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3.5 text-xs font-medium text-ink-primary"
                >
                  <Pencil size={14} strokeWidth={1.75} />
                  <span>Редактировать</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const s = selectedSample;
                    setSelectedSample(null);
                    onInspectSampleInJournal(s);
                  }}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
                >
                  <span>Открыть полный разрез</span>
                  <ArrowRight size={14} strokeWidth={2} />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
