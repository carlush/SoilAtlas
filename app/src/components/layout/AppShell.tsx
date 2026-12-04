import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ScreenHintBanner } from '@/components/help/ScreenHintBanner';
import { DesktopSidebar } from './DesktopSidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { TopHeader } from './TopHeader';
import type {
  AppSettings,
  ExperienceLevel,
  NavLayout,
  NavTab,
  Plot,
  ThemeMode,
  UserProfile,
} from '@/types/soil';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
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
  theme: ThemeMode;
  onToggleTheme: () => void;
  isOnline: boolean;
  sampleCount: number;
  activeUser: UserProfile;
  settings: AppSettings | undefined;
  onChangeExperienceLevel: (level: ExperienceLevel) => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenOnboarding: () => void;
  onStartTour: () => void;
  onOpenMascotHint?: () => void;
  onOpenQuickSearch?: () => void;
  onOpenGlossary?: () => void;
  onOpenSettings: () => void;
  createPlotSignal?: number;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  plots,
  activePlot,
  onSelectPlot,
  onCreatePlot,
  theme,
  onToggleTheme,
  isOnline,
  sampleCount,
  activeUser,
  settings,
  onChangeExperienceLevel,
  onLogout,
  onOpenOnboarding,
  onStartTour,
  onOpenMascotHint,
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

  const mainBottomPaddingClass =
    navLayout === 'bottom'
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
        onSelectTab={onSelectTab}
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
          theme={theme}
          onToggleTheme={onToggleTheme}
          isOnline={isOnline}
          sampleCount={sampleCount}
          activeUser={activeUser}
          settings={settings}
          onChangeExperienceLevel={onChangeExperienceLevel}
          onLogout={onLogout}
          onOpenOnboarding={onOpenOnboarding}
          onStartTour={onStartTour}
          onOpenMascotHint={onOpenMascotHint}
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
          <ScreenHintBanner
            tab={activeTab}
            experienceLevel={activeUser.experienceLevel}
            settings={settings}
          />
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        navLayout={navLayout}
      />
    </div>
  );
};
