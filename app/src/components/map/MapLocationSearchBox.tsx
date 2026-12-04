import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import {
  searchLocationByQuery,
  type LocationSearchResult,
} from '@/services/geolocation';

interface MapLocationSearchBoxProps {
  placeholder?: string;
  compact?: boolean;
  onSelect: (result: LocationSearchResult) => void;
}

/**
 * Address & coordinate search input with 400ms Nominatim debounce and dropdown hits.
 */
export const MapLocationSearchBox: React.FC<MapLocationSearchBoxProps> = ({
  placeholder = 'Поиск города, посёлка, улицы или 54.193, 37.617',
  compact = false,
  onSelect,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const suppressNextSearchRef = useRef(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  // Close dropdown only on outside pointer click
  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  useEffect(() => {
    if (suppressNextSearchRef.current) {
      suppressNextSearchRef.current = false;
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setSearchedOnce(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const hits = await searchLocationByQuery(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      setResults(hits);
      setActiveIdx(0);
      setLoading(false);
      setSearchedOnce(true);
      setOpen(true);
    }, 400);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleChoose = (item: LocationSearchResult) => {
    suppressNextSearchRef.current = true;
    setQuery(item.shortLabel || item.label);
    setResults([]);
    setOpen(false);
    setSearchedOnce(false);
    onSelect(item);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (results.length > 0) {
        e.preventDefault();
        setOpen(true);
        setActiveIdx((i) => (i + 1) % results.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      if (results.length > 0) {
        e.preventDefault();
        setOpen(true);
        setActiveIdx((i) => (i - 1 + results.length) % results.length);
      }
      return;
    }
    if (e.key === 'Escape') {
      if (open) {
        e.stopPropagation();
        setOpen(false);
      }
      return;
    }
    if (e.key === 'Enter') {
      // Never submit parent <form> (e.g., Create Plot) from search input
      e.preventDefault();
      if (results.length > 0) {
        handleChoose(results[Math.min(activeIdx, results.length - 1)]);
      }
    }
  };

  const showDropdown =
    open && query.trim().length >= 2 && (results.length > 0 || (!loading && searchedOnce));

  return (
    <div ref={rootRef} className="relative z-30">
      <div className="relative flex items-center">
        <Search
          size={compact ? 14 : 15}
          strokeWidth={1.85}
          className="pointer-events-none absolute left-3 text-ink-muted"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Поиск адреса, города или координат на карте"
          className={`w-full rounded-instrument border border-hairline bg-paper pl-8 pr-8 text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none ${
            compact ? 'min-h-[36px] text-xs' : 'min-h-[40px] text-xs sm:text-sm'
          }`}
        />
        <div className="absolute right-2 flex items-center gap-1">
          {loading && <Loader2 size={14} className="animate-spin text-pine" />}
          {query && !loading && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setOpen(false);
              }}
              aria-label="Очистить поиск адреса"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] text-ink-muted hover:text-ink-primary"
            >
              <X size={13} strokeWidth={1.85} />
            </button>
          )}
        </div>
      </div>

      {showDropdown && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1 max-h-60 overflow-y-auto rounded-instrument border border-pine/45 bg-card p-1"
        >
          {results.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-ink-muted">
              Ничего не найдено. Попробуйте другой запрос или координаты (например, 54.193, 37.617).
            </div>
          ) : (
            results.map((item, idx) => {
              const highlighted = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={highlighted}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => handleChoose(item)}
                  className={`flex w-full items-start justify-between gap-2 rounded-[5px] px-2.5 py-2 text-left transition-colors ${
                    highlighted ? 'bg-recessed' : 'hover:bg-recessed/70'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <MapPin
                      size={14}
                      strokeWidth={1.85}
                      className="mt-0.5 shrink-0 text-pine"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-ink-primary">
                        {item.shortLabel}
                      </div>
                      <div className="line-clamp-1 font-mono text-[10px] text-ink-muted">
                        {item.label}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-[4px] border border-hairline bg-paper px-1.5 py-0.5 font-mono text-[10px] font-semibold text-pine">
                    R={item.rFactor}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
