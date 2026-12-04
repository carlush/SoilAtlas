import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { HELP_GLOSSARY, type HelpTopicId } from '@/data/helpGlossary';
import { useRegisterBackLayer } from '@/services/backNavigation';

interface HelpTipProps {
  topic?: HelpTopicId;
  title?: string;
  text?: string;
  fieldTip?: string;
  impact?: string;
  className?: string;
}

/**
 * Interactive (?) popover explaining soil terms in plain Russian without cluttering screens.
 */
export const HelpTip: React.FC<HelpTipProps> = ({
  topic,
  title,
  text,
  fieldTip,
  impact,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const tipId = useId();

  useRegisterBackLayer(open, () => setOpen(false), `help-tip-${tipId}`);

  const entry = topic ? HELP_GLOSSARY[topic] : undefined;
  const finalTitle = title ?? entry?.title ?? 'Справка';
  const finalText = text ?? entry?.text ?? '';
  const finalFieldTip = fieldTip ?? entry?.fieldTip;
  const finalImpact = impact ?? entry?.impact;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  return (
    <span ref={rootRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={`Подсказка: ${finalTitle}`}
        aria-expanded={open}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-hairline bg-recessed text-ink-secondary transition-colors hover:border-pine hover:text-pine"
      >
        <HelpCircle size={13} strokeWidth={1.85} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={finalTitle}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-3 bottom-20 z-50 rounded-sheet border border-pine/50 bg-card p-4 text-left sm:absolute sm:inset-auto sm:left-0 sm:top-full sm:mt-2 sm:w-80"
        >
          <div className="flex items-start justify-between gap-2 border-b border-hairline pb-2">
            <span className="text-xs font-bold text-ink-primary">{finalTitle}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-hairline text-ink-muted hover:text-ink-primary"
              aria-label="Закрыть подсказку"
            >
              <X size={13} strokeWidth={1.75} />
            </button>
          </div>

          <div className="mt-2.5 space-y-2 text-xs leading-relaxed">
            <p className="text-ink-primary">{finalText}</p>
            {finalFieldTip && (
              <div className="rounded-[5px] border border-hairline bg-recessed px-2.5 py-2 text-[11px] text-ink-secondary">
                <strong className="text-pine">В поле:</strong> {finalFieldTip}
              </div>
            )}
            {finalImpact && (
              <p className="text-[11px] text-ink-muted">
                <strong className="text-ink-secondary">Зачем нужно:</strong> {finalImpact}
              </p>
            )}
          </div>
        </div>
      )}
    </span>
  );
};
