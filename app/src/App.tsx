import React, { useCallback, useEffect, useState } from 'react';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import { GuidedTourOverlay } from '@/components/help/GuidedTourOverlay';
import { OnboardingWizard } from '@/components/help/OnboardingWizard';
import { AppShell } from '@/components/layout/AppShell';
import { useSoilStore } from '@/hooks/useSoilStore';
import { useTheme } from '@/hooks/useTheme';
import { AtlasPage } from '@/pages/AtlasPage';
import { CaptureSamplePage } from '@/pages/CaptureSamplePage';
import { InstrumentsPage } from '@/pages/InstrumentsPage';
import { JournalPage } from '@/pages/JournalPage';
import { PassportPage, type PassportChatDraft } from '@/pages/PassportPage';
import {
  isUserOnboarded,
  logoutUser,
  markUserOnboarded,
  updateUserExperienceLevel,
} from '@/services/authStore';
import type { ExperienceLevel, NavTab, SoilSample } from '@/types/soil';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('journal');
  const [editingSample, setEditingSample] = useState<SoilSample | null>(null);
  const [inspectSampleId, setInspectSampleId] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [passportChatDraft, setPassportChatDraft] =
    useState<PassportChatDraft | null>(null);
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
    activeUser,
    activeUserId,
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

  useEffect(() => {
    if (!ready || !activeUser || !settings) return;
    if (!isUserOnboarded(activeUser.id, settings.onboardedUsers)) {
      setShowOnboarding(true);
    }
  }, [ready, activeUser, settings]);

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

  const handleChangeExperienceLevel = async (level: ExperienceLevel) => {
    if (!activeUser) return;
    await updateUserExperienceLevel(activeUser, level);
  };

  const handleLogout = async () => {
    setShowOnboarding(false);
    setTourActive(false);
    await logoutUser();
  };

  const handleCloseOnboarding = async () => {
    if (activeUser) {
      await markUserOnboarded(activeUser.id);
    }
    setShowOnboarding(false);
  };

  const handleStartTour = async () => {
    if (activeUser) {
      await markUserOnboarded(activeUser.id);
    }
    setShowOnboarding(false);
    setActiveTab('journal');
    setTourActive(true);
  };

  const handleAskAiWithPhoto = useCallback(
    (photoDataUrl: string, suggestedPrompt: string) => {
      setPassportChatDraft({
        photoDataUrl,
        prompt: suggestedPrompt,
        tab: 'ai',
      });
      setEditingSample(null);
      setActiveTab('passport');
    },
    [],
  );

  const handleClearChatDraft = useCallback(() => {
    setPassportChatDraft(null);
  }, []);

  if (!ready || settings === undefined || activeUser === undefined) {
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

  if (activeUser === null) {
    return (
      <AuthScreen
        serverUrl={settings.serverUrl}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={() => {
          setActiveTab('journal');
        }}
      />
    );
  }

  const experienceLevel: ExperienceLevel = activeUser.experienceLevel;

  return (
    <>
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
        activeUser={activeUser}
        settings={settings}
        onChangeExperienceLevel={handleChangeExperienceLevel}
        onLogout={handleLogout}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onStartTour={handleStartTour}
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
            experienceLevel={experienceLevel}
            activeUserId={activeUserId}
            editingSample={editingSample}
            onClearEditing={() => setEditingSample(null)}
            onAskAiWithPhoto={handleAskAiWithPhoto}
            onNavigate={handleSelectTab}
          />
        )}
        {activeTab === 'instruments' && (
          <InstrumentsPage
            plot={activePlot}
            samples={samples}
            experienceLevel={experienceLevel}
          />
        )}
        {activeTab === 'passport' && (
          <PassportPage
            plot={activePlot}
            samples={samples}
            settings={settings}
            activeUser={activeUser}
            experienceLevel={experienceLevel}
            onChangeExperienceLevel={handleChangeExperienceLevel}
            onLogout={handleLogout}
            onResetDemo={resetDemo}
            initialChatDraft={passportChatDraft}
            onClearChatDraft={handleClearChatDraft}
          />
        )}
      </AppShell>

      {showOnboarding && (
        <OnboardingWizard
          experienceLevel={experienceLevel}
          onChangeExperienceLevel={handleChangeExperienceLevel}
          settings={settings}
          onStartTour={handleStartTour}
          onClose={handleCloseOnboarding}
        />
      )}

      <GuidedTourOverlay
        active={tourActive}
        onEnsureTab={handleSelectTab}
        onClose={() => setTourActive(false)}
      />
    </>
  );
};

export default App;
