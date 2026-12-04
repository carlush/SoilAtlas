import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { AtlasEmblem } from '@/components/brand/AtlasEmblem';
import { GlossaryModal } from '@/components/help/GlossaryModal';
import { GuidedTourOverlay } from '@/components/help/GuidedTourOverlay';
import { MascotAssistant } from '@/components/help/MascotAssistant';
import { OnboardingWizard } from '@/components/help/OnboardingWizard';
import { AppShell } from '@/components/layout/AppShell';
import {
  QuickSearchModal,
  type QuickSearchAction,
} from '@/components/search/QuickSearchModal';
import {
  SettingsModal,
  type SettingsSection,
} from '@/components/settings/SettingsModal';
import { ForceUpdateModal } from '@/components/system/ForceUpdateModal';
import { useSoilStore } from '@/hooks/useSoilStore';
import { useTheme } from '@/hooks/useTheme';
import { AiAssistantPage, type AiChatDraft } from '@/pages/AiAssistantPage';
import { AtlasPage } from '@/pages/AtlasPage';
import {
  CaptureSamplePage,
  type CaptureCoordsDraft,
  type CaptureInputMode,
} from '@/pages/CaptureSamplePage';
import { GlossaryPage } from '@/pages/GlossaryPage';
import { InstrumentsPage, type InstrumentTab } from '@/pages/InstrumentsPage';
import { JournalPage } from '@/pages/JournalPage';
import { PassportPage } from '@/pages/PassportPage';
import { HELP_GLOSSARY, type HelpTopicId } from '@/data/helpGlossary';
import {
  checkForAndroidAppUpdate,
  type AppUpdateInfo,
} from '@/services/appUpdater';
import {
  isUserOnboarded,
  logoutUser,
  markUserOnboarded,
  updateUserExperienceLevel,
} from '@/services/authStore';
import {
  installSystemBackHandler,
  recordTabTransition,
  resetTabHistory,
} from '@/services/backNavigation';
import { registerGlossaryOpener } from '@/services/glossaryNav';
import { isNativePlatform } from '@/services/supabaseClient';
import { triggerBackgroundSupabaseSync } from '@/services/supabaseSync';
import type { ExperienceLevel, NavTab, SoilSample } from '@/types/soil';

function readInitialTermFromUrl(): HelpTopicId | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('term');
  return raw && raw in HELP_GLOSSARY ? (raw as HelpTopicId) : null;
}

export const App: React.FC = () => {
  const [focusedGlossaryTopic, setFocusedGlossaryTopic] =
    useState<HelpTopicId | null>(() => readInitialTermFromUrl());
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    readInitialTermFromUrl() ? 'glossary' : 'journal',
  );
  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;

  const [editingSample, setEditingSample] = useState<SoilSample | null>(null);
  const [captureCoordsDraft, setCaptureCoordsDraft] =
    useState<CaptureCoordsDraft | null>(null);
  const [captureInputMode, setCaptureInputMode] =
    useState<CaptureInputMode>('manual');
  const [requestedInstrumentTab, setRequestedInstrumentTab] =
    useState<InstrumentTab | null>(null);
  const [inspectSampleId, setInspectSampleId] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [mascotHintOpen, setMascotHintOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] =
    useState<SettingsSection>('profile');
  const [createPlotSignal, setCreatePlotSignal] = useState(0);
  const [exitToast, setExitToast] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [aiChatDraft, setAiChatDraft] = useState<AiChatDraft | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const { theme, setTheme, toggleTheme } = useTheme();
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
    const handleOnline = () => {
      setIsOnline(true);
      triggerBackgroundSupabaseSync();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setExitToast(message);
    window.setTimeout(() => {
      setExitToast((prev) => (prev === message ? null : prev));
    }, 2200);
  }, []);

  useEffect(() => {
    let active = true;
    checkForAndroidAppUpdate()
      .then((info) => {
        if (active && info) {
          setUpdateInfo(info);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const uninstall = installSystemBackHandler({
      getActiveTab: () => activeTabRef.current,
      setActiveTabFromBack: (tab) => {
        if (tab !== 'capture') {
          setEditingSample(null);
          setCaptureCoordsDraft(null);
        }
        setActiveTab(tab);
      },
      onShowExitToast: (message) => {
        showToast(message);
      },
    });

    return () => {
      uninstall();
    };
  }, [showToast]);

  useEffect(() => {
    if (!ready || !activeUser || !settings) return;
    if (!isUserOnboarded(activeUser.id, settings.onboardedUsers)) {
      setShowOnboarding(true);
    }
  }, [ready, activeUser, settings]);

  const navigateToTab = useCallback((tab: NavTab) => {
    if (tab !== 'capture') {
      setEditingSample(null);
      setCaptureCoordsDraft(null);
      setCaptureInputMode('manual');
    }
    recordTabTransition(tab);
    setActiveTab(tab);
  }, []);

  useEffect(() => {
    registerGlossaryOpener((topicId) => {
      setFocusedGlossaryTopic(topicId);
      navigateToTab('glossary');
    });
    return () => registerGlossaryOpener(null);
  }, [navigateToTab]);

  const handleEditSample = useCallback(
    (sample: SoilSample) => {
      setCaptureCoordsDraft(null);
      setCaptureInputMode('manual');
      setEditingSample(sample);
      navigateToTab('capture');
    },
    [navigateToTab],
  );

  const handleCreateSampleAtCoords = useCallback(
    (coords: CaptureCoordsDraft) => {
      setEditingSample(null);
      setCaptureInputMode('manual');
      setCaptureCoordsDraft(coords);
      navigateToTab('capture');
    },
    [navigateToTab],
  );

  const handleInspectSampleInJournal = useCallback(
    (sample: SoilSample) => {
      setInspectSampleId(sample.id);
      navigateToTab('journal');
    },
    [navigateToTab],
  );

  const handleChangeExperienceLevel = async (level: ExperienceLevel) => {
    if (!activeUser) return;
    await updateUserExperienceLevel(activeUser, level);
  };

  const handleLogout = async () => {
    setShowOnboarding(false);
    setTourActive(false);
    setMascotHintOpen(false);
    setQuickSearchOpen(false);
    setGlossaryOpen(false);
    setSettingsOpen(false);
    setCaptureCoordsDraft(null);
    setCaptureInputMode('manual');
    resetTabHistory('journal');
    setActiveTab('journal');
    await logoutUser();
  };

  const handleCloseOnboarding = async () => {
    if (activeUser) {
      await markUserOnboarded(activeUser.id);
    }
    setShowOnboarding(false);
  };

  const handleStartTour = useCallback(async () => {
    if (activeUser) {
      await markUserOnboarded(activeUser.id);
    }
    setShowOnboarding(false);
    navigateToTab('journal');
    setTourActive(true);
  }, [activeUser, navigateToTab]);

  const handleAskAiWithPhoto = useCallback(
    (photoDataUrl: string, suggestedPrompt: string) => {
      setAiChatDraft({
        photoDataUrl,
        prompt: suggestedPrompt,
        attachPlotIds: activePlot ? [activePlot.id] : [],
      });
      navigateToTab('ai');
    },
    [activePlot, navigateToTab],
  );

  const handleOpenAiForPlot = useCallback(
    (plotId?: string) => {
      setAiChatDraft({
        attachPlotIds: plotId ? [plotId] : activePlot ? [activePlot.id] : [],
      });
      navigateToTab('ai');
    },
    [activePlot, navigateToTab],
  );

  const handleOpenSettings = useCallback((section: SettingsSection = 'profile') => {
    setSettingsInitialSection(section);
    setSettingsOpen(true);
  }, []);

  const handleClearAiDraft = useCallback(() => {
    setAiChatDraft(null);
  }, []);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!activeUser || updateInfo) return;
        setQuickSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [activeUser, updateInfo]);

  const handleQuickSearchAction = useCallback(
    (action: QuickSearchAction) => {
      switch (action.type) {
        case 'tab':
          navigateToTab(action.tab);
          break;
        case 'instrument':
          setRequestedInstrumentTab(action.subTab);
          navigateToTab('instruments');
          break;
        case 'capture':
          setEditingSample(null);
          setCaptureInputMode(action.mode);
          navigateToTab('capture');
          break;
        case 'settings':
          handleOpenSettings('profile');
          break;
        case 'create_plot':
          setCreatePlotSignal((n) => n + 1);
          break;
        case 'glossary':
          navigateToTab('glossary');
          break;
        case 'tour':
          void handleStartTour();
          break;
        case 'select_plot':
          void setActivePlotId(action.plotId);
          navigateToTab('journal');
          break;
        case 'inspect_sample':
          if (action.sample.plotId && action.sample.plotId !== activePlot?.id) {
            void setActivePlotId(action.sample.plotId);
          }
          handleInspectSampleInJournal(action.sample);
          break;
      }
    },
    [
      navigateToTab,
      handleStartTour,
      setActivePlotId,
      activePlot?.id,
      handleInspectSampleInJournal,
    ],
  );

  const showToastOverlay = exitToast && (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex justify-center px-4 lg:bottom-8 no-print"
    >
      <div className="rounded-instrument border border-hairline bg-card px-4 py-2 text-xs font-semibold text-ink-primary">
        {exitToast}
      </div>
    </div>
  );

  if (
    !ready ||
    settings === undefined ||
    activeUser === undefined ||
    (!isNativePlatform() && activeUser === null)
  ) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-paper p-6 text-ink-primary">
        <AtlasEmblem size={44} />
        <div className="mt-3 text-xl font-bold">Почвовед</div>
        <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
          ИНИЦИАЛИЗАЦИЯ ПОЛЕВОЙ БАЗЫ INDEXEDDB...
        </div>
        {showToastOverlay}
      </div>
    );
  }

  if (activeUser === null && isNativePlatform()) {
    return (
      <>
        <AuthScreen
          serverUrl={settings.serverUrl}
          theme={theme}
          onToggleTheme={toggleTheme}
          onAuthenticated={() => {
            resetTabHistory('journal');
            setActiveTab('journal');
          }}
        />
        {showToastOverlay}
      </>
    );
  }

  // Fallback guard for TypeScript strictness
  if (!activeUser) return null;

  const experienceLevel: ExperienceLevel = activeUser.experienceLevel;

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={navigateToTab}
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
        onOpenMascotHint={() => setMascotHintOpen(true)}
        onOpenQuickSearch={() => setQuickSearchOpen(true)}
        onOpenGlossary={() => navigateToTab('glossary')}
        onOpenSettings={() => handleOpenSettings('profile')}
        createPlotSignal={createPlotSignal}
      >
        {activeTab === 'atlas' && (
          <AtlasPage
            plot={activePlot}
            samples={samples}
            theme={theme}
            onEditSample={handleEditSample}
            onInspectSampleInJournal={handleInspectSampleInJournal}
            onCreateSampleAtCoords={handleCreateSampleAtCoords}
          />
        )}
        {activeTab === 'journal' && (
          <JournalPage
            plot={activePlot}
            samples={samples}
            experienceLevel={experienceLevel}
            initialSampleId={inspectSampleId}
            onClearInitialSampleId={() => setInspectSampleId(null)}
            onEditSample={handleEditSample}
            onLoadDemo={resetDemo}
            onNavigate={navigateToTab}
          />
        )}
        {activeTab === 'capture' && (
          <CaptureSamplePage
            key={editingSample?.id ?? (captureCoordsDraft ? `draft-${captureCoordsDraft.latitude}-${captureCoordsDraft.longitude}` : 'new-sample')}
            plot={activePlot}
            samples={samples}
            settings={settings}
            experienceLevel={experienceLevel}
            activeUserId={activeUserId}
            editingSample={editingSample}
            initialCoordsDraft={captureCoordsDraft}
            initialInputMode={captureInputMode}
            onClearCoordsDraft={() => setCaptureCoordsDraft(null)}
            onClearEditing={() => setEditingSample(null)}
            onAskAiWithPhoto={handleAskAiWithPhoto}
            onNavigate={navigateToTab}
          />
        )}
        {activeTab === 'instruments' && (
          <InstrumentsPage
            plot={activePlot}
            samples={samples}
            experienceLevel={experienceLevel}
            defaultAreaUnit={settings.defaultAreaUnit}
            requestedSubTab={requestedInstrumentTab}
            onClearRequestedSubTab={() => setRequestedInstrumentTab(null)}
            onOpenGlossary={() => navigateToTab('glossary')}
          />
        )}
        {activeTab === 'ai' && (
          <AiAssistantPage
            plots={plots}
            activePlot={activePlot}
            settings={settings}
            activeUser={activeUser}
            experienceLevel={experienceLevel}
            initialDraft={aiChatDraft}
            onClearDraft={handleClearAiDraft}
            onOpenSampleInJournal={handleInspectSampleInJournal}
            onOpenSettings={() => handleOpenSettings('ai')}
          />
        )}
        {activeTab === 'glossary' && (
          <GlossaryPage
            focusedTopicId={focusedGlossaryTopic}
            onClearFocusedTopic={() => setFocusedGlossaryTopic(null)}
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
            onOpenAiAssistant={handleOpenAiForPlot}
            onOpenSettings={() => handleOpenSettings('profile')}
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
        sampleCount={samples.length}
        onEnsureTab={navigateToTab}
        onClose={() => setTourActive(false)}
      />

      <MascotAssistant
        open={mascotHintOpen}
        hiddenTrigger={
          showOnboarding ||
          tourActive ||
          quickSearchOpen ||
          glossaryOpen ||
          settingsOpen ||
          Boolean(updateInfo) ||
          activeTab === 'ai' ||
          settings.showMascotButton === false
        }
        activeTab={activeTab}
        experienceLevel={experienceLevel}
        sampleCount={samples.length}
        activePlot={activePlot}
        onOpen={() => setMascotHintOpen(true)}
        onClose={() => setMascotHintOpen(false)}
        onStartTour={handleStartTour}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onNavigate={navigateToTab}
      />

      <SettingsModal
        open={settingsOpen}
        initialSection={settingsInitialSection}
        activeUser={activeUser}
        settings={settings}
        theme={theme}
        onSetTheme={setTheme}
        onChangeExperienceLevel={handleChangeExperienceLevel}
        onLogout={handleLogout}
        onResetDemo={resetDemo}
        onFoundUpdate={(info) => {
          setSettingsOpen(false);
          setUpdateInfo(info);
        }}
        onClose={() => setSettingsOpen(false)}
      />

      <GlossaryModal
        open={glossaryOpen}
        onClose={() => setGlossaryOpen(false)}
      />

      <QuickSearchModal
        open={quickSearchOpen}
        plots={plots}
        activePlotId={activePlot?.id ?? ''}
        onClose={() => setQuickSearchOpen(false)}
        onExecute={handleQuickSearchAction}
      />

      <ForceUpdateModal
        updateInfo={updateInfo}
        onLockedBackPress={() =>
          showToast('Обновите приложение через кнопку «Скачать и обновить»')
        }
      />

      {showToastOverlay}
    </>
  );
};

export default App;
