import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { MapLocationSearchBox } from '@/components/map/MapLocationSearchBox';
import type { LocationSearchResult } from '@/services/geolocation';

interface MiniPinMapProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lon: number) => void;
  onSelectLocation?: (result: LocationSearchResult) => void;
  showSearch?: boolean;
  zoom?: number;
  heightClass?: string;
}

/**
 * Interactive Leaflet mini-map with integrated OpenStreetMap Nominatim location search
 * for picking GPS coordinates of a plot or soil pit.
 */
export const MiniPinMap: React.FC<MiniPinMapProps> = ({
  latitude,
  longitude,
  onChange,
  onSelectLocation,
  showSearch = true,
  zoom = 14,
  heightClass = 'h-44',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom,
      attributionControl: false,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const icon = L.divIcon({
      className: 'soil-pin-marker',
      html: `<div style="width:22px;height:22px;border-radius:6px;background:#22C55E;border:2px solid #08110B;display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;color:#08110B;">+</div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    const marker = L.marker([latitude, longitude], {
      icon,
      draggable: true,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeRef.current(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onChangeRef.current(
        Number(e.latlng.lat.toFixed(5)),
        Number(e.latlng.lng.toFixed(5)),
      );
    });

    mapRef.current = map;
    markerRef.current = marker;

    const invalidateTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(invalidateTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map once; coordinate updates happen in effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!marker || !map) return;

    const prev = marker.getLatLng();
    const dist = Math.abs(prev.lat - latitude) + Math.abs(prev.lng - longitude);
    marker.setLatLng([latitude, longitude]);

    if (dist > 0.25 && map.getZoom() < 12) {
      map.flyTo([latitude, longitude], 13, { animate: true, duration: 0.65 });
    } else if (dist > 0.00001) {
      map.panTo([latitude, longitude], { animate: true });
    }
  }, [latitude, longitude]);

  const handleSearchPick = (res: LocationSearchResult) => {
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([res.latitude, res.longitude]);
      mapRef.current.flyTo(
        [res.latitude, res.longitude],
        Math.max(mapRef.current.getZoom(), 14),
        { animate: true, duration: 0.7 },
      );
    }
    if (onSelectLocation) {
      onSelectLocation(res);
    } else {
      onChangeRef.current(res.latitude, res.longitude);
    }
  };

  return (
    <div className="space-y-2">
      {showSearch && (
        <MapLocationSearchBox
          compact
          placeholder="Найти город, село, улицу или 54.193, 37.617..."
          onSelect={handleSearchPick}
        />
      )}
      <div
        ref={containerRef}
        className={`relative isolate z-10 ${heightClass} w-full overflow-hidden rounded-instrument border border-hairline bg-recessed`}
      />
    </div>
  );
};
