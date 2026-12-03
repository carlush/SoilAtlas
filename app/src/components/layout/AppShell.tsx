import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { DesktopSidebar } from './DesktopSidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { TopHeader } from './TopHeader';
import type { NavTab, Plot, ThemeMode } from '@/types/soil';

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
  }) => Promise<void>;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isOnline: boolean;
  sampleCount: number;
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
  children,
}) => {
  return (
    <div className="relative flex min-h-dvh w-full bg-paper text-ink-primary">
      <DesktopSidebar
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        activePlot={activePlot}
        sampleCount={sampleCount}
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
        />

        <main
          className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-6 sm:py-6"
          style={{
            paddingBottom: 'calc(5.5rem + var(--safe-bottom))',
          }}
        >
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

      <MobileBottomNav activeTab={activeTab} onSelectTab={onSelectTab} />
    </div>
  );
};
