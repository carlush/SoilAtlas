import React from 'react';
import { SoilMascot } from '@/components/brand/SoilMascot';

interface MascotAssistantProps {
  hidden?: boolean;
  onOpenAi: () => void;
}

/**
 * Floating bottom-right Почвовед launcher button that directly opens the AI-Soil-Scientist chat.
 */
export const MascotAssistant: React.FC<MascotAssistantProps> = ({
  hidden = false,
  onOpenAi,
}) => {
  if (hidden) {
    return null;
  }

  return (
    <button
      type="button"
      data-tour="mascot-floating-btn"
      onClick={onOpenAi}
      className="fixed bottom-[calc(4.9rem+var(--safe-bottom))] right-3 z-30 flex min-h-[46px] items-center gap-2 rounded-full border border-pine bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-primary transition-transform hover:border-pine active:scale-95 sm:px-3.5 lg:bottom-6 lg:right-6 no-print"
      aria-label="Открыть чат с ИИ-Почвоведом"
      title="ИИ-Почвовед — задать вопрос"
    >
      <SoilMascot mood="greet" size={30} />
      <span className="font-mono text-[10px] font-bold text-pine sm:hidden">ИИ</span>
      <span className="hidden sm:inline">Почвовед</span>
    </button>
  );
};
