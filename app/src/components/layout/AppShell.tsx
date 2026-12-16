import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { APP_VERSION } from '@/config/appVersion';
import { ScreenHintBanner } from '@/components/help/ScreenHintBanner';
import { DesktopSidebar } from './DesktopSidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { TopHeader } from './TopHeader';
import type {
  AppSettings,
  NavLayout,
  NavTab,
  Plot,
  UserProfile,
} from '@/types/soil';

interface AppShellProps {
  activeTab: NavTab;
  aiOpen?: boolean;
  onSelectTab: (tab: NavTab) => void;
  onOpenAi?: () => void;
  plots: Plot[];
  activePlot: Plot | null;
  onSelectPlot: (plotId: string) => void;
  onCreatePlot: (input: {
    name: string;
    locationLabel: string;
    areaHa: number;
    regionKey: string;
    description: string;
    centerLat?: number;
    centerLon?: number;
  }) => Promise<void>;
  sampleCount: number;
  activeUser: UserProfile;
  settings: AppSettings | undefined;
  onOpenOnboarding: () => void;
  onStartTour: () => void;
  onOpenQuickSearch?: () => void;
  onOpenGlossary?: () => void;
  onOpenSettings: () => void;
  createPlotSignal?: number;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  aiOpen = false,
  onSelectTab,
  onOpenAi,
  plots,
  activePlot,
  onSelectPlot,
  onCreatePlot,
  sampleCount,
  activeUser,
  settings,
  onOpenOnboarding,
  onStartTour,
  onOpenQuickSearch,
  onOpenGlossary,
  onOpenSettings,
  createPlotSignal,
  children,
}) => {
  const navLayout: NavLayout = settings?.navLayout ?? 'auto';
  const compactMode = settings?.compactMode ?? false;
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    if (navLayout !== 'sidebar') {
      setMobileDrawerOpen(false);
    }
  }, [navLayout]);

  const mainBottomPaddingClass = aiOpen
    ? 'pb-8'
    : navLayout === 'bottom'
      ? 'pb-[calc(6.25rem+var(--safe-bottom))]'
      : navLayout === 'sidebar'
        ? 'pb-[calc(4.5rem+var(--safe-bottom))] lg:pb-20'
        : 'pb-[calc(6.25rem+var(--safe-bottom))] lg:pb-20';

  return (
    <div
      data-compact={compactMode ? 'true' : 'false'}
      className="relative flex min-h-dvh w-full overflow-x-clip bg-paper text-ink-primary"
    >
      <DesktopSidebar
        activeTab={activeTab}
        aiOpen={aiOpen}
        onSelectTab={onSelectTab}
        onOpenAi={onOpenAi}
        activePlot={activePlot}
        sampleCount={sampleCount}
        navLayout={navLayout}
        mobileDrawerOpen={mobileDrawerOpen}
        onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader
          plots={plots}
          activePlot={activePlot}
          onSelectPlot={onSelectPlot}
          onCreatePlot={onCreatePlot}
          settings={settings}
          onOpenOnboarding={onOpenOnboarding}
          onStartTour={onStartTour}
          onOpenQuickSearch={onOpenQuickSearch}
          onOpenGlossary={onOpenGlossary}
          onOpenSettings={onOpenSettings}
          navLayout={navLayout}
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          createPlotSignal={createPlotSignal}
        />

        <main
          className={`mx-auto w-full min-w-0 max-w-6xl flex-1 overflow-x-hidden px-3 py-4 sm:px-6 sm:py-6 ${mainBottomPaddingClass}`}
        >
          {!aiOpen && (
            <ScreenHintBanner
              tab={activeTab}
              experienceLevel={activeUser.experienceLevel}
              settings={settings}
            />
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={aiOpen ? 'ai-assistant' : activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </AnimatePresence>

          {!aiOpen && (
            <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-4 font-mono text-[11px] text-ink-muted no-print">
              <span>SoilAtlas · Полевой атлас плодородия почв</span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="underline decoration-dotted hover:text-ink-primary"
              >
                v{APP_VERSION} · Настройки и справка
              </button>
            </footer>
          )}
        </main>
      </div>

      <MobileBottomNav
        activeTab={activeTab}
        aiOpen={aiOpen}
        onSelectTab={onSelectTab}
        navLayout={navLayout}
      />
    </div>
  );
};
