import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Search, X } from 'lucide-react';
import { ClassificationSourcesCard } from '@/components/help/ClassificationSourcesCard';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_LIST,
  type GlossaryCategory,
  type HelpTopicId,
} from '@/data/helpGlossary';
import { useRegisterBackLayer } from '@/services/backNavigation';

interface GlossaryModalProps {
  open: boolean;
  focusedTopicId?: HelpTopicId | null;
  onClearFocusedTopic?: () => void;
  onClose: () => void;
}

type CategoryFilter = 'Все' | GlossaryCategory;

export const GlossaryModal: React.FC<GlossaryModalProps> = ({
  open,
  focusedTopicId,
  onClearFocusedTopic,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const cardRefs = useRef<Partial<Record<HelpTopicId, HTMLElement | null>>>({});
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('Все');
  const [highlightedId, setHighlightedId] = useState<HelpTopicId | null>(null);

  useRegisterBackLayer(open, onClose, 'glossary-modal');

  useEffect(() => {
    if (!open) {
      setHighlightedId(null);
      return;
    }
    setQuery('');
    if (focusedTopicId) {
      setCategory('Все');
      setHighlightedId(focusedTopicId);
    }
    const focusTimer = focusedTopicId
      ? null
      : window.setTimeout(() => inputRef.current?.focus(), 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, focusedTopicId, onClose]);

  useEffect(() => {
    if (!open || !focusedTopicId) return;
    const targetId = focusedTopicId;
    const scrollTimer = window.setTimeout(() => {
      const targetEl = cardRefs.current[targetId];
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      onClearFocusedTopic?.();
    }, 120);
    return () => window.clearTimeout(scrollTimer);
  }, [open, focusedTopicId, onClearFocusedTopic]);

  useEffect(() => {
    if (!highlightedId) return;
    const fadeTimer = window.setTimeout(() => {
      setHighlightedId(null);
    }, 4500);
    return () => window.clearTimeout(fadeTimer);
  }, [highlightedId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_LIST.filter((entry) => {
      if (category !== 'Все' && entry.category !== category) return false;
      if (!q) return true;
      const haystack = [
        entry.term,
        entry.plainName,
        entry.text,
        entry.proDefinition,
        entry.practicalMeaning ?? '',
        entry.fieldTip,
        ...(entry.synonyms ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, category]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="glossary-modal-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-sheet border border-hairline bg-card">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <div className="specimen-line flex items-center gap-1.5 text-pine">
              <BookOpen size={12} strokeWidth={1.85} className="shrink-0" />
              <span className="truncate">СПРАВОЧНИК ТЕРМИНОВ · {GLOSSARY_LIST.length} СТАТЕЙ</span>
            </div>
            <h2
              id="glossary-modal-title"
              className="mt-1 break-words text-xl font-bold text-ink-primary"
            >
              Словарь почвоведа и дачника
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть словарь терминов"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-instrument border border-hairline text-ink-secondary hover:bg-recessed"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="space-y-3 border-b border-hairline bg-recessed px-4 py-3 sm:px-5">
          <div className="relative">
            <Search
              size={15}
              strokeWidth={1.85}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Найти термин (гумус, pH, доломитка, USLE, Манселл)..."
              aria-label="Поиск по словарю терминов"
              className="min-h-[40px] w-full rounded-instrument border border-hairline bg-paper pl-9 pr-3 text-xs text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Категории словаря">
            {(['Все', ...GLOSSARY_CATEGORIES] as const).map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[32px] rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-pine bg-pine text-ink-onPine'
                      : 'border-hairline bg-card text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Terms Grid */}
        <div className="space-y-2.5 overflow-y-auto p-5">
          <ClassificationSourcesCard compact />
          {filtered.length === 0 ? (
            <div className="rounded-instrument border border-hairline bg-recessed p-5 text-center text-xs text-ink-muted">
              По запросу «{query}» термины не найдены.
            </div>
          ) : (
            filtered.map((item) => {
              const isHighlighted = highlightedId === item.id;
              return (
                <article
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  id={`modal-term-${item.id}`}
                  className={`rounded-instrument border bg-paper p-3.5 transition-colors ${
                    isHighlighted ? 'border-pine ring-1 ring-pine' : 'border-hairline'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-sm font-bold text-ink-primary">
                        {item.plainName}
                      </h3>
                      <div className="mt-0.5 break-words font-mono text-[10px] uppercase tracking-[0.05em] text-pine">
                        {item.term}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-hairline bg-recessed px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                      {item.category}
                    </span>
                  </div>

                  <p className="mt-2 break-words text-xs leading-relaxed text-ink-secondary">
                    {item.text}
                  </p>

                  {item.proDefinition && (
                    <div className="mt-2 break-words rounded-[5px] border border-hairline bg-recessed px-2.5 py-1.5 text-[11px] text-ink-secondary">
                      <strong className="font-mono text-[10px] uppercase text-pine">
                        Научно (Профи):
                      </strong>{' '}
                      {item.proDefinition}
                    </div>
                  )}

                  {item.practicalMeaning && (
                    <div className="mt-2 break-words rounded-[5px] border border-hairline bg-card px-2.5 py-1.5 text-[11px] text-ink-secondary">
                      <strong className="text-ink-primary">На практике:</strong>{' '}
                      {item.practicalMeaning}
                    </div>
                  )}

                  <div className="mt-2 break-words rounded-[5px] border border-hairline bg-recessed px-2.5 py-1.5 text-[11px] text-ink-secondary">
                    <strong className="text-pine">В поле:</strong> {item.fieldTip}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
