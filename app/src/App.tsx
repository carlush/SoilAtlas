import React, { useEffect, useState } from 'react';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import { AppShell } from '@/components/layout/AppShell';
import { useSoilStore } from '@/hooks/useSoilStore';
import { useTheme } from '@/hooks/useTheme';
import { AtlasPage } from '@/pages/AtlasPage';
import { CaptureSamplePage } from '@/pages/CaptureSamplePage';
import { InstrumentsPage } from '@/pages/InstrumentsPage';
import { JournalPage } from '@/pages/JournalPage';
import { PassportPage } from '@/pages/PassportPage';
import type { NavTab, SoilSample } from '@/types/soil';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('journal');
  const [editingSample, setEditingSample] = useState<SoilSample | null>(null);
  const [inspectSampleId, setInspectSampleId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const { theme, toggleTheme } = useTheme();
  const {
    ready,
    plots,
    activePlot,
    samples,
    settings,
    setActivePlotId,
    createPlot,
    resetDemo,
  } = useSoilStore();

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleSelectTab = (tab: NavTab) => {
    if (tab !== 'capture') {
      setEditingSample(null);
    }
    setActiveTab(tab);
  };

  const handleEditSample = (sample: SoilSample) => {
    setEditingSample(sample);
    setActiveTab('capture');
  };

  const handleInspectSampleInJournal = (sample: SoilSample) => {
    setInspectSampleId(sample.id);
    setActiveTab('journal');
  };

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-paper p-6 text-ink-primary">
        <AtlasEmblem size={44} />
        <div className="mt-3 text-xl font-bold">Почвовед</div>
        <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
          ИНИЦИАЛИЗАЦИЯ ПОЛЕВОЙ БАЗЫ INDEXEDDB...
        </div>
      </div>
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      plots={plots}
      activePlot={activePlot}
      onSelectPlot={setActivePlotId}
      onCreatePlot={async (input) => {
        await createPlot(input);
      }}
      theme={theme}
      onToggleTheme={toggleTheme}
      isOnline={isOnline}
      sampleCount={samples.length}
    >
      {activeTab === 'atlas' && (
        <AtlasPage
          plot={activePlot}
          samples={samples}
          theme={theme}
          onEditSample={handleEditSample}
          onInspectSampleInJournal={handleInspectSampleInJournal}
        />
      )}
      {activeTab === 'journal' && (
        <JournalPage
          plot={activePlot}
          samples={samples}
          initialSampleId={inspectSampleId}
          onClearInitialSampleId={() => setInspectSampleId(null)}
          onEditSample={handleEditSample}
          onNavigate={handleSelectTab}
        />
      )}
      {activeTab === 'capture' && (
        <CaptureSamplePage
          key={editingSample?.id ?? 'new-sample'}
          plot={activePlot}
          samples={samples}
          settings={settings}
          editingSample={editingSample}
          onClearEditing={() => setEditingSample(null)}
          onNavigate={handleSelectTab}
        />
      )}
      {activeTab === 'instruments' && (
        <InstrumentsPage plot={activePlot} samples={samples} />
      )}
      {activeTab === 'passport' && (
        <PassportPage
          plot={activePlot}
          samples={samples}
          settings={settings}
          onResetDemo={resetDemo}
        />
      )}
    </AppShell>
  );
};

export default App;
