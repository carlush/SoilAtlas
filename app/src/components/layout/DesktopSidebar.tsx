import React, { useEffect } from 'react';
import {
  ClipboardList,
  Compass,
  FileSpreadsheet,
  Map as MapIcon,
  Plus,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import { APP_VERSION } from '@/config/appVersion';
import { useRegisterBackLayer } from '@/services/backNavigation';
import type { NavLayout, NavTab, Plot } from '@/types/soil';

interface DesktopSidebarProps {
  activeTab: NavTab;
  aiOpen?: boolean;
  onSelectTab: (tab: NavTab) => void;
  onOpenAi?: () => void;
  activePlot: Plot | null;
  sampleCount: number;
  navLayout?: NavLayout;
  mobileDrawerOpen?: boolean;
  onCloseMobileDrawer?: () => void;
}

interface NavItemConfig {
  id: NavTab;
  label: string;
  subtitle: string;
  icon: LucideIcon;
  isPrimaryAction?: boolean;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'journal',
    label: 'Журнал полей',
    subtitle: 'Разрезы и пробы',
    icon: ClipboardList,
  },
  {
    id: 'atlas',
    label: 'Карта',
    subtitle: 'Координаты и слои',
    icon: MapIcon,
  },
  {
    id: 'capture',
    label: 'Новая проба',
    subtitle: 'Закладка разреза и фото',
    icon: Plus,
    isPrimaryAction: true,
  },
  {
    id: 'instruments',
    label: 'Приборы',
    subtitle: 'Уклономер, USLE, NPK',
    icon: Compass,
  },
  {
    id: 'passport',
    label: 'Паспорт',
    subtitle: 'Отчёты и экспорт',
    icon: FileSpreadsheet,
  },
];

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  activeTab,
  aiOpen = false,
  onSelectTab,
  onOpenAi,
  activePlot,
  sampleCount,
  navLayout = 'auto',
  mobileDrawerOpen = false,
  onCloseMobileDrawer,
}) => {
  const isDrawerOpen = Boolean(navLayout === 'sidebar' && mobileDrawerOpen);

  useRegisterBackLayer(
    isDrawerOpen,
    () => onCloseMobileDrawer?.(),
    'mobile-nav-drawer',
  );

  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobileDrawer?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDrawerOpen, onCloseMobileDrawer]);

  if (navLayout === 'bottom') {
    return null;
  }

  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobileDrawer?.();
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => (
    <>
      <div>
        <div className="border-b border-hairline px-5 py-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <AtlasEmblem size={34} />
              <div>
                <div className="flex items-center gap-2 text-lg font-bold leading-none text-ink-primary">
                  <span>Почвовед</span>
                  <span className="h-2 w-2 rounded-full bg-pine" aria-hidden="true" />
                </div>
                <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  SOILATLAS · FIELD OS
                </div>
              </div>
            </div>
            {isMobileDrawer && (
              <button
                type="button"
                onClick={onCloseMobileDrawer}
                aria-label="Закрыть меню навигации"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-instrument border border-hairline bg-recessed text-ink-secondary hover:text-ink-primary"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            )}
          </div>

          {activePlot && (
            <div className="mt-4 rounded-instrument border border-hairline bg-recessed px-3 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                АКТИВНЫЙ ПОЛИГОН
              </div>
              <div className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-ink-primary">
                {activePlot.name}
              </div>
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-ink-secondary">
                <span>{activePlot.areaHa.toFixed(1)} га</span>
                <span>{sampleCount} проб</span>
              </div>
            </div>
          )}
        </div>

        <nav className="space-y-1 p-3" aria-label="Основная навигация">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !aiOpen && activeTab === item.id;

            if (item.isPrimaryAction) {
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tour={`nav-${item.id}`}
                  onClick={() => handleSelect(item.id)}
                  className="my-2 flex min-h-[48px] w-full items-center gap-3 rounded-instrument bg-pine px-3.5 py-2.5 text-left text-ink-onPine transition-transform active:scale-[0.99]"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-instrument bg-black/15">
                    <Icon size={17} strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-tight">
                      {item.label}
                    </div>
                    <div className="truncate font-mono text-[10px] opacity-85">
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                data-tour={`nav-${item.id}`}
                onClick={() => handleSelect(item.id)}
                className={`relative flex min-h-[46px] w-full items-center gap-3 rounded-instrument border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-hairline bg-recessed text-ink-primary'
                    : 'border-transparent text-ink-secondary hover:bg-paper hover:text-ink-primary'
                }`}
              >
                {active && (
                  <span
                    className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r bg-pine"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  size={18}
                  strokeWidth={1.6}
                  className={active ? 'text-pine' : 'text-ink-muted'}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight">
                    {item.label}
                  </div>
                  <div className="truncate font-mono text-[10px] text-ink-muted">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}

          {onOpenAi && (
            <button
              type="button"
              data-tour="nav-ai"
              onClick={() => {
                onOpenAi();
                onCloseMobileDrawer?.();
              }}
              className={`relative flex min-h-[46px] w-full items-center gap-3 rounded-instrument border px-3 py-2 text-left transition-colors ${
                aiOpen
                  ? 'border-hairline bg-recessed text-ink-primary'
                  : 'border-transparent text-ink-secondary hover:bg-paper hover:text-ink-primary'
              }`}
            >
              {aiOpen && (
                <span
                  className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r bg-pine"
                  aria-hidden="true"
                />
              )}
              <Sparkles
                size={18}
                strokeWidth={1.6}
                className={aiOpen ? 'text-pine' : 'text-ink-muted'}
              />
              <div className="min-w-0">
                <div className="text-sm font-medium leading-tight">
                  ИИ-Почвовед
                </div>
                <div className="truncate font-mono text-[10px] text-ink-muted">
                  Чат, фото и сравнение проб
                </div>
              </div>
            </button>
          )}
        </nav>
      </div>

      <div className="border-t border-hairline px-5 py-4">
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
          <span>БАЗА МОНИТОРИНГА</span>
          <span>v{APP_VERSION}</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          МОУ «Самарская СОШ» · Куркинский МО, Тульская обл.
        </p>
      </div>
    </>
  );

  return (
    <>
      <aside className="hidden w-[272px] shrink-0 flex-col justify-between border-r border-hairline bg-card lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto no-print">
        {renderSidebarBody(false)}
      </aside>

      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Боковая навигация"
        >
          <div
            className="fixed inset-0 bg-black/55"
            onClick={onCloseMobileDrawer}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-[min(84vw,296px)] flex-col justify-between overflow-y-auto border-r border-hairline bg-card">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
};
