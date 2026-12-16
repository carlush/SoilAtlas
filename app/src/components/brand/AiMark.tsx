import React from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';
import type { SoilDiagnosis } from '@/types/soil';

export const AI_DISCLAIMER_TEXT =
  'Сделано ИИ — возможны неточности, сверяйте данные вручную';

export function isAutoDiagnosis(
  diagnosis?: Pick<SoilDiagnosis, 'source'> | null,
): boolean {
  return diagnosis?.source !== 'manual';
}

export function formatSoilTypeDisplay(
  diagnosis: Pick<SoilDiagnosis, 'soilType' | 'source'>,
): string {
  if (!isAutoDiagnosis(diagnosis)) {
    return diagnosis.soilType;
  }
  const clean = diagnosis.soilType.trim();
  if (/^похоже на\s+/i.test(clean)) return clean;
  return `Похоже на ${clean}`;
}

export const AiMarkedBadge: React.FC<{
  label?: string;
  className?: string;
}> = ({ label = 'Помечено ИИ', className = '' }) => (
  <span
    className={`inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-badge border border-ochre/55 bg-ochre/10 px-2 py-0.5 font-mono text-[10px] font-semibold leading-none text-ochre ${className}`}
  >
    <Sparkles size={10} strokeWidth={2.1} className="shrink-0" />
    <span>{label}</span>
  </span>
);

export const AiDisclaimerNote: React.FC<{
  className?: string;
  compact?: boolean;
}> = ({ className = '', compact = false }) => (
  <div
    role="note"
    className={`flex items-start gap-2 rounded-instrument border border-ochre/40 bg-ochre/10 ${
      compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
    } leading-snug text-ink-secondary ${className}`}
  >
    <AlertTriangle
      size={compact ? 13 : 14}
      strokeWidth={1.9}
      className="mt-0.5 shrink-0 text-ochre"
    />
    <span className="min-w-0 break-words">{AI_DISCLAIMER_TEXT}</span>
  </div>
);
