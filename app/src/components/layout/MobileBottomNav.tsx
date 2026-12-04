import React from 'react';
import {
  BookOpen,
  ClipboardList,
  Compass,
  FileSpreadsheet,
  Map as MapIcon,
  Plus,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { NavLayout, NavTab } from '@/types/soil';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  navLayout?: NavLayout;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  navLayout = 'auto',
}) => {
  if (navLayout === 'sidebar') {
    return null;
  }

  const renderTabButton = (id: NavTab, label: string, Icon: LucideIcon) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        data-tour={`nav-${id}`}
        onClick={() => onSelectTab(id)}
        className={`relative flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-instrument px-0.5 py-1.5 transition-colors ${
          active ? 'text-ink-primary' : 'text-ink-muted hover:text-ink-primary'
        }`}
        aria-current={active ? 'page' : undefined}
        aria-label={label}
      >
        <Icon size={17} strokeWidth={active ? 2 : 1.6} className="shrink-0 sm:h-[19px] sm:w-[19px]" />
        <span className="w-full truncate text-center text-[9px] font-medium leading-none tracking-[-0.02em] sm:text-[10px] sm:tracking-normal">
          {label}
        </span>
        {active && (
          <span
            className="mt-0.5 h-1 w-1 rounded-full bg-pine"
            aria-hidden="true"
          />
        )}
      </button>
    );
  };

  return (
    <nav
      aria-label="Мобильная навигация"
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-card no-print ${
        navLayout === 'bottom' ? '' : 'lg:hidden'
      }`}
      style={{
        paddingBottom: 'calc(0.35rem + var(--safe-bottom))',
        paddingLeft: 'calc(0.25rem + var(--safe-left))',
        paddingRight: 'calc(0.25rem + var(--safe-right))',
      }}
    >
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-0.5 pt-1.5">
        {renderTabButton('atlas', 'Карта', MapIcon)}
        {renderTabButton('journal', 'Дневник', ClipboardList)}
        {renderTabButton('instruments', 'Приборы', Compass)}

        <button
          type="button"
          data-tour="nav-capture"
          onClick={() => onSelectTab('capture')}
          className="flex h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-sheet bg-pine px-2 text-ink-onPine transition-transform active:scale-95 sm:h-[44px] sm:min-w-[54px] sm:px-3.5"
          aria-current={activeTab === 'capture' ? 'page' : undefined}
          aria-label="Добавить пробу"
        >
          <Plus size={20} strokeWidth={2.25} className="shrink-0" />
        </button>

        {renderTabButton('ai', 'ИИ', Sparkles)}
        {renderTabButton('glossary', 'Словарь', BookOpen)}
        {renderTabButton('passport', 'Паспорт', FileSpreadsheet)}
      </div>
    </nav>
  );
};
