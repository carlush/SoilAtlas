import React from 'react';
import { BookMarked } from 'lucide-react';
import {
  CLASSIFICATION_AND_SOURCES,
  CLASSIFICATION_AND_SOURCES_TITLE,
} from '@/data/methodologySources';

interface ClassificationSourcesCardProps {
  compact?: boolean;
  className?: string;
}

export const ClassificationSourcesCard: React.FC<
  ClassificationSourcesCardProps
> = ({ compact = false, className = '' }) => {
  return (
    <section
      className={`atlas-surface min-w-0 ${compact ? 'p-3.5' : 'p-4 sm:p-5'} ${className}`}
      aria-label={CLASSIFICATION_AND_SOURCES_TITLE}
    >
      <div className="flex items-center gap-2">
        <BookMarked size={15} strokeWidth={1.85} className="shrink-0 text-pine" />
        <h3 className="text-xs font-bold uppercase tracking-[0.04em] text-ink-primary sm:text-sm">
          {CLASSIFICATION_AND_SOURCES_TITLE}
        </h3>
      </div>

      <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-secondary">
        {CLASSIFICATION_AND_SOURCES.map((item) => (
          <li
            key={item.id}
            className="flex items-start gap-2 rounded-instrument border border-hairline bg-recessed px-3 py-2"
          >
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pine" />
            <div className="min-w-0">
              <span className="font-semibold text-ink-primary">{item.title}</span>{' '}
              <span>— {item.scope}.</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
