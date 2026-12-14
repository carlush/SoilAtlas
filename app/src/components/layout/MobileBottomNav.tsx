import React from 'react';
import {
  ClipboardList,
  Compass,
  FileSpreadsheet,
  Map as MapIcon,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import type { NavLayout, NavTab } from '@/types/soil';

interface MobileBottomNavProps {
  activeTab: NavTab;
  aiOpen?: boolean;
  onSelectTab: (tab: NavTab) => void;
  navLayout?: NavLayout;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  aiOpen = false,
  onSelectTab,
  navLayout = 'auto',
}) => {
  if (navLayout === 'sidebar' || aiOpen) {
    return null;
  }

  const renderTabButton = (id: NavTab, label: string, Icon: LucideIcon) => {
    const active = !aiOpen && activeTab === id;
    return (
      <button
        key={id}
        type="button"
        data-tour={`nav-${id}`}
        onClick={() => onSelectTab(id)}
        className={`relative flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-instrument px-1 py-1.5 transition-colors ${
          active ? 'text-ink-primary' : 'text-ink-muted hover:text-ink-primary'
        }`}
        aria-current={active ? 'page' : undefined}
        aria-label={label}
      >
        <Icon size={19} strokeWidth={active ? 2.1 : 1.65} className="shrink-0" />
        <span className="w-full truncate text-center text-[10px] font-medium leading-none sm:text-[11px]">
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
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-1 pt-1.5">
        {renderTabButton('atlas', 'Карта', MapIcon)}
        {renderTabButton('journal', 'Дневник', ClipboardList)}

        <button
          type="button"
          data-tour="nav-capture"
          onClick={() => onSelectTab('capture')}
          className="flex min-h-[48px] min-w-[54px] shrink-0 items-center justify-center rounded-sheet bg-pine px-3 text-ink-onPine transition-transform active:scale-95 sm:min-w-[64px] sm:px-4"
          aria-current={!aiOpen && activeTab === 'capture' ? 'page' : undefined}
          aria-label="Добавить пробу"
          title="Добавить пробу"
        >
          <Plus size={22} strokeWidth={2.3} className="shrink-0" />
        </button>

        {renderTabButton('instruments', 'Приборы', Compass)}
        {renderTabButton('passport', 'Паспорт', FileSpreadsheet)}
      </div>
    </nav>
  );
};
