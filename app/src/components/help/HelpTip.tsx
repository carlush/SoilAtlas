import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, HelpCircle, X } from 'lucide-react';
import { HELP_GLOSSARY, type HelpTopicId } from '@/data/helpGlossary';
import { useRegisterBackLayer } from '@/services/backNavigation';
import { canOpenGlossaryTopic, openGlossaryTopic } from '@/services/glossaryNav';

interface HelpTipProps {
  topic?: HelpTopicId;
  title?: string;
  text?: string;
  fieldTip?: string;
  impact?: string;
  practicalMeaning?: string;
  inlineText?: string;
  className?: string;
}

/**
 * Interactive (?) or inline clickable term trigger opening a viewport-clamped popover
 * with practical meaning and one-click jump to the Glossary tab.
 */
export const HelpTip: React.FC<HelpTipProps> = ({
  topic,
  title,
  text,
  fieldTip,
  impact,
  practicalMeaning,
  inlineText,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const tipId = useId();

  useRegisterBackLayer(open, () => setOpen(false), `help-tip-${tipId}`);

  const entry = topic ? HELP_GLOSSARY[topic] : undefined;
  const finalTitle = title ?? entry?.title ?? 'Справка';
  const finalText = text ?? entry?.text ?? '';
  const finalProDefinition = entry?.proDefinition;
  const finalFieldTip = fieldTip ?? entry?.fieldTip;
  const finalPractical = practicalMeaning ?? entry?.practicalMeaning;
  const finalImpact = impact ?? entry?.impact;
  const glossaryAvailable = canOpenGlossaryTopic();

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return;

    const updatePosition = () => {
      const margin = 12;
      if (window.innerWidth < 640) {
        setPopoverStyle({
          position: 'fixed',
          left: margin,
          right: margin,
          bottom: 'calc(5.2rem + var(--safe-bottom))',
          maxHeight: '65dvh',
        });
        return;
      }

      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;

      const popWidth = Math.min(320, window.innerWidth - margin * 2);
      const clampedLeft = Math.max(
        margin,
        Math.min(rect.left, window.innerWidth - popWidth - margin),
      );
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const openAbove = spaceBelow < 240 && rect.top > 240;

      if (openAbove) {
        setPopoverStyle({
          position: 'fixed',
          left: clampedLeft,
          bottom: Math.max(margin, window.innerHeight - rect.top + 8),
          width: popWidth,
          maxHeight: Math.max(180, rect.top - margin - 8),
        });
      } else {
        setPopoverStyle({
          position: 'fixed',
          left: clampedLeft,
          top: Math.min(window.innerHeight - 160, rect.bottom + 8),
          width: popWidth,
          maxHeight: Math.max(180, window.innerHeight - rect.bottom - margin - 8),
        });
      }
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideTrigger = Boolean(rootRef.current?.contains(target));
      const insidePopover = Boolean(popoverRef.current?.contains(target));
      if (!insideTrigger && !insidePopover) {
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
    <span ref={rootRef} className={`relative inline-flex max-w-full min-w-0 items-baseline ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => e.stopPropagation()}
        aria-label={`Подсказка: ${finalTitle}`}
        aria-expanded={open}
        className={
          inlineText
            ? 'inline-flex max-w-full min-w-0 items-baseline text-left font-medium leading-snug text-sky-600 underline decoration-dotted underline-offset-[3px] transition-colors hover:text-sky-500 dark:text-sky-400 dark:hover:text-sky-300'
            : 'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-hairline bg-recessed text-sky-600 transition-colors hover:border-sky-500 hover:text-sky-500 dark:text-sky-400 dark:hover:border-sky-400 dark:hover:text-sky-300'
        }
      >
        {inlineText ? (
          <span className="min-w-0 break-words">{inlineText}</span>
        ) : (
          <HelpCircle size={12} strokeWidth={2} />
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={finalTitle}
            style={popoverStyle}
            onClick={(e) => e.stopPropagation()}
            className="z-[90] overflow-y-auto rounded-sheet border border-pine bg-card p-4 text-left"
          >
            <div className="flex items-start justify-between gap-2 border-b border-hairline pb-2">
              <div className="min-w-0 flex-1">
                {entry?.category && (
                  <div className="font-mono text-[9px] uppercase tracking-[0.06em] text-pine">
                    {entry.category}
                  </div>
                )}
                <span className="block break-words text-xs font-bold text-ink-primary">
                  {finalTitle}
                </span>
              </div>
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
              <p className="break-words text-ink-primary">{finalText}</p>
              {finalProDefinition && (
                <div className="break-words rounded-[5px] border border-hairline bg-recessed px-2.5 py-2 text-[11px] text-ink-secondary">
                  <strong className="font-mono text-[10px] uppercase text-pine">
                    Научно (Профи):
                  </strong>{' '}
                  {finalProDefinition}
                </div>
              )}
              {finalPractical && (
                <div className="break-words rounded-[5px] border border-hairline bg-paper px-2.5 py-2 text-[11px] text-ink-secondary">
                  <strong className="text-ink-primary">На практике:</strong> {finalPractical}
                </div>
              )}
              {finalFieldTip && (
                <div className="break-words rounded-[5px] border border-hairline bg-recessed px-2.5 py-2 text-[11px] text-ink-secondary">
                  <strong className="text-pine">В поле:</strong> {finalFieldTip}
                </div>
              )}
              {finalImpact && (
                <p className="break-words text-[11px] text-ink-muted">
                  <strong className="text-ink-secondary">Зачем нужно:</strong> {finalImpact}
                </p>
              )}
              {glossaryAvailable && (
                <div className="border-t border-hairline pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      openGlossaryTopic(topic);
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[5px] border border-pine bg-recessed px-3 text-[11px] font-semibold text-pine transition-colors hover:bg-pine hover:text-ink-onPine"
                  >
                    <BookOpen size={12} strokeWidth={2} className="shrink-0" />
                    <span>Все термины</span>
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
};
