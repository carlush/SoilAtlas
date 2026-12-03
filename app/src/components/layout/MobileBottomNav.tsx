import React from 'react';
import {
  BookOpen,
  Compass,
  FileSpreadsheet,
  Map as MapIcon,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import type { NavTab } from '@/types/soil';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const renderTabButton = (id: NavTab, label: string, Icon: LucideIcon) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        data-tour={`nav-${id}`}
        onClick={() => onSelectTab(id)}
        className={`relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-1 rounded-instrument px-1 py-1.5 transition-colors ${
          active ? 'text-ink-primary' : 'text-ink-muted hover:text-ink-primary'
        }`}
        aria-current={active ? 'page' : undefined}
        aria-label={label}
      >
        <Icon size={20} strokeWidth={active ? 2 : 1.6} />
        <span className="text-[10px] font-medium leading-none">{label}</span>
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-card lg:hidden no-print"
      style={{
        paddingBottom: 'calc(0.35rem + var(--safe-bottom))',
        paddingLeft: 'calc(0.5rem + var(--safe-left))',
        paddingRight: 'calc(0.5rem + var(--safe-right))',
      }}
    >
      <div className="mx-auto flex max-w-lg items-center justify-between gap-1 pt-1.5">
        {renderTabButton('atlas', 'Карта', MapIcon)}
        {renderTabButton('journal', 'Дневник', BookOpen)}

        <button
          type="button"
          data-tour="nav-capture"
          onClick={() => onSelectTab('capture')}
          className="flex h-[46px] min-w-[60px] items-center justify-center rounded-sheet bg-pine px-4 text-ink-onPine transition-transform active:scale-95"
          aria-current={activeTab === 'capture' ? 'page' : undefined}
          aria-label="Добавить пробу"
        >
          <Plus size={22} strokeWidth={2.25} />
        </button>

        {renderTabButton('instruments', 'Приборы', Compass)}
        {renderTabButton('passport', 'Паспорт', FileSpreadsheet)}
      </div>
    </nav>
  );
};
