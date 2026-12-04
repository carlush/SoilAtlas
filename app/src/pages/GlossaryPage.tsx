import React, { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_LIST,
  type GlossaryCategory,
} from '@/data/helpGlossary';

type CategoryFilter = 'Все' | GlossaryCategory;

export const GlossaryPage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('Все');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_LIST.filter((entry) => {
      if (category !== 'Все' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.term.toLowerCase().includes(q) ||
        entry.plainName.toLowerCase().includes(q) ||
        entry.text.toLowerCase().includes(q) ||
        entry.fieldTip.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <section className="atlas-surface min-w-0 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="specimen-line flex items-center gap-1.5 text-pine">
              <BookOpen size={12} strokeWidth={1.85} className="shrink-0" />
              <span>СПРАВОЧНИК ТЕРМИНОВ · {GLOSSARY_LIST.length} СТАТЕЙ</span>
            </div>
            <h1 className="mt-1 break-words text-2xl font-bold text-ink-primary sm:text-3xl">
              Словарь почвоведа и дачника
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary sm:text-sm">
              Простые объяснения агрохимических терминов, шкал и приборов с практическими подсказками для работы в поле.
            </p>
          </div>

          <div className="shrink-0 self-start rounded-instrument border border-hairline bg-recessed px-3 py-1.5 font-mono text-[11px] text-ink-secondary sm:self-auto">
            Найдено: <strong className="text-pine">{filtered.length}</strong> / {GLOSSARY_LIST.length}
          </div>
        </div>

        {/* Search & Category Filters */}
        <div className="mt-4 space-y-3 border-t border-hairline pt-4">
          <div className="relative min-w-0">
            <Search
              size={15}
              strokeWidth={1.85}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="text"
              role="searchbox"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Найти термин (гумус, pH, доломитка, USLE, Манселл)..."
              aria-label="Поиск по словарю терминов"
              className="min-h-[42px] w-full min-w-0 rounded-instrument border border-hairline bg-recessed pl-9 pr-9 text-xs text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Очистить поиск"
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-ink-muted hover:text-ink-primary"
              >
                <X size={14} strokeWidth={1.8} />
              </button>
            )}
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Категории словаря"
          >
            {(['Все', ...GLOSSARY_CATEGORIES] as const).map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[34px] shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-pine bg-pine text-ink-onPine'
                      : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Glossary Cards Grid */}
      {filtered.length === 0 ? (
        <section className="atlas-surface p-6 text-center sm:p-8">
          <div className="specimen-line">СОВПАДЕНИЙ НЕТ</div>
          <p className="mt-1.5 text-base font-bold text-ink-primary">
            По запросу «{query}» термины не найдены
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Попробуйте сбросить категорию на «Все» или ввести более короткое слово.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('Все');
            }}
            className="mt-4 inline-flex min-h-[38px] items-center rounded-instrument border border-hairline bg-recessed px-4 text-xs font-semibold text-ink-primary hover:border-pine"
          >
            Сбросить фильтры
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="atlas-surface flex min-w-0 flex-col justify-between p-4 sm:p-5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-base font-bold leading-snug text-ink-primary">
                      {item.plainName}
                    </h2>
                    <div className="mt-0.5 break-words font-mono text-[10px] uppercase tracking-[0.05em] text-pine">
                      {item.term}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-hairline bg-recessed px-2.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                    {item.category}
                  </span>
                </div>

                <p className="mt-2.5 break-words text-xs leading-relaxed text-ink-secondary sm:text-[13px]">
                  {item.text}
                </p>
              </div>

              <div className="mt-3 rounded-[5px] border border-hairline bg-recessed px-3 py-2 text-[11px] leading-relaxed text-ink-secondary">
                <strong className="text-pine">В поле:</strong> {item.fieldTip}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
