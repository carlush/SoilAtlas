import React, { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { AlertCircle, Check, X } from 'lucide-react';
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
import { InstrumentsPage, type InstrumentTab } from '@/pages/InstrumentsPage';
import { JournalPage } from '@/pages/JournalPage';
import { PassportPage } from '@/pages/PassportPage';
import { HELP_GLOSSARY, type HelpTopicId } from '@/data/helpGlossary';
import {
  notifyAppToast,
  subscribeAppToasts,
  type AppToastPayload,
} from '@/services/appNotifications';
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
  useRegisterBackLayer,
} from '@/services/backNavigation';
import { registerGlossaryOpener } from '@/services/glossaryNav';
import { isNativePlatform } from '@/services/supabaseClient';
import { triggerBackgroundSupabaseSync } from '@/services/supabaseSync';
import {
  completeYandexOAuthFromUrl,
  consumeWebYandexCallbackIfPresent,
  isYandexOAuthCallbackUrl,
} from '@/services/yandexAuth';
import { formatDetailedError } from '@/utils/errorFormat';
import type { ExperienceLevel, NavTab, SoilSample } from '@/types/soil';

function readInitialTermFromUrl(): HelpTopicId | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('term');
  return raw && raw in HELP_GLOSSARY ? (raw as HelpTopicId) : null;
}

export const App: React.FC = () => {
  const [focusedGlossaryTopic, setFocusedGlossaryTopic] =
    useState<HelpTopicId | null>(() => readInitialTermFromUrl());
  const [activeTab, setActiveTab] = useState<NavTab>('journal');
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
  const [aiOpen, setAiOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState<boolean>(() =>
    Boolean(readInitialTermFromUrl()),
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] =
    useState<SettingsSection>('profile');
  const [createPlotSignal, setCreatePlotSignal] = useState(0);
  const [toast, setToast] = useState<AppToastPayload | null>(null);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [aiChatDraft, setAiChatDraft] = useState<AiChatDraft | null>(null);

  const { theme, setTheme, toggleTheme } = useTheme();
  const {
    ready,
    plots,
    activePlot,
    samples,
    cropRotations,
    settings,
    activeUser,
    activeUserId,
    setActivePlotId,
    createPlot,
    resetDemo,
  } = useSoilStore();

  useEffect(() => {
    const handleOnline = () => {
      triggerBackgroundSupabaseSync();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const showToast = useCallback(
    (message: string, tone: AppToastPayload['tone'] = 'ok') => {
      notifyAppToast(tone, message);
    },
    [],
  );

  useEffect(() => {
    let hideTimer: number | undefined;
    const unsubscribe = subscribeAppToasts((nextToast) => {
      setToast(nextToast);
      if (hideTimer !== undefined) {
        window.clearTimeout(hideTimer);
      }
      const ttlMs = nextToast.tone === 'err' ? 12000 : nextToast.tone === 'warn' ? 7000 : 3000;
      hideTimer = window.setTimeout(() => {
        setToast((prev) => (prev?.id === nextToast.id ? null : prev));
      }, ttlMs);
    });
    return () => {
      if (hideTimer !== undefined) {
        window.clearTimeout(hideTimer);
      }
      unsubscribe();
    };
  }, []);

  // Yandex ID OAuth deep-link (Capacitor Android) and Web redirect (?code=...)
  useEffect(() => {
    let mounted = true;
    const handleYandexCallbackUrl = async (url: string) => {
      if (!isYandexOAuthCallbackUrl(url)) return;
      notifyAppToast('ok', 'Завершаем вход через Яндекс ID...');
      try {
        await completeYandexOAuthFromUrl(url);
        if (!mounted) return;
        resetTabHistory('journal');
        setActiveTab('journal');
        setSettingsOpen(false);
        notifyAppToast('ok', 'Вход через Яндекс ID выполнен.');
      } catch (err) {
        notifyAppToast(
          'err',
          `Ошибка входа через Яндекс ID: ${formatDetailedError(err)}`,
        );
      }
    };

    if (!isNativePlatform()) {
      consumeWebYandexCallbackIfPresent()
        .then((profile) => {
          if (profile && mounted) {
            setSettingsOpen(false);
            notifyAppToast('ok', `Выполнен вход через Яндекс ID (${profile.email}).`);
          }
        })
        .catch((err) => {
          notifyAppToast(
            'err',
            `Ошибка входа через Яндекс ID: ${formatDetailedError(err)}`,
          );
        });
      return () => {
        mounted = false;
      };
    }

    CapApp.getLaunchUrl()
      .then((res) => {
        if (res?.url) {
          void handleYandexCallbackUrl(res.url);
        }
      })
      .catch(() => undefined);

    const listenerPromise = CapApp.addListener('appUrlOpen', (event) => {
      if (event.url) {
        void handleYandexCallbackUrl(event.url);
      }
    });

    return () => {
      mounted = false;
      void listenerPromise.then((handle) => handle.remove()).catch(() => undefined);
    };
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

  useRegisterBackLayer(aiOpen, () => setAiOpen(false), 'ai-assistant-screen');

  const navigateToTab = useCallback((tab: NavTab) => {
    setAiOpen(false);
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
      setFocusedGlossaryTopic(topicId ?? null);
      setGlossaryOpen(true);
    });
    return () => registerGlossaryOpener(null);
  }, []);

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
    setAiOpen(false);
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
    setAiOpen(false);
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
      setAiOpen(true);
    },
    [activePlot],
  );

  const handleOpenAiForPlot = useCallback(
    (plotId?: string) => {
      setAiChatDraft({
        attachPlotIds: plotId ? [plotId] : activePlot ? [activePlot.id] : [],
      });
      setAiOpen(true);
    },
    [activePlot],
  );

  const handleOpenSettings = useCallback((section: SettingsSection = 'profile') => {
    setSettingsInitialSection(section);
    setSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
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
          setAiOpen(false);
          setEditingSample(null);
          setCaptureInputMode(action.mode);
          navigateToTab('capture');
          break;
        case 'ai':
          setAiOpen(true);
          break;
        case 'settings':
          handleOpenSettings('profile');
          break;
        case 'create_plot':
          setCreatePlotSignal((n) => n + 1);
          break;
        case 'glossary':
          setFocusedGlossaryTopic(null);
          setGlossaryOpen(true);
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

  const showToastOverlay = toast && (
    <div
      role={toast.tone === 'err' ? 'alert' : 'status'}
      aria-live={toast.tone === 'err' ? 'assertive' : 'polite'}
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[85] flex justify-center px-4 lg:bottom-8 no-print"
    >
      <div
        className={`pointer-events-auto flex max-w-lg items-start gap-2.5 rounded-instrument border px-4 py-2.5 text-xs shadow-lg ${
          toast.tone === 'err'
            ? 'border-status-danger/60 bg-card text-status-danger'
            : toast.tone === 'warn'
              ? 'border-status-warn/60 bg-card text-status-warn'
              : 'border-pine/50 bg-card text-ink-primary'
        }`}
      >
        {toast.tone === 'err' || toast.tone === 'warn' ? (
          <AlertCircle size={15} strokeWidth={2} className="mt-0.5 shrink-0" />
        ) : (
          <Check size={15} strokeWidth={2} className="mt-0.5 shrink-0 text-pine" />
        )}
        <span className="min-w-0 flex-1 whitespace-pre-line break-words font-medium leading-snug">
          {toast.message}
        </span>
        <button
          type="button"
          onClick={() => setToast(null)}
          aria-label="Закрыть уведомление"
          className="shrink-0 text-ink-muted hover:text-ink-primary"
        >
          <X size={14} strokeWidth={2} />
        </button>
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
        aiOpen={aiOpen}
        onSelectTab={navigateToTab}
        onOpenAi={() => setAiOpen(true)}
        plots={plots}
        activePlot={activePlot}
        onSelectPlot={setActivePlotId}
        onCreatePlot={async (input) => {
          await createPlot(input);
        }}
        sampleCount={samples.length}
        activeUser={activeUser}
        settings={settings}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onStartTour={handleStartTour}
        onOpenQuickSearch={() => setQuickSearchOpen(true)}
        onOpenGlossary={() => {
          setFocusedGlossaryTopic(null);
          setGlossaryOpen(true);
        }}
        onOpenSettings={() => handleOpenSettings('profile')}
        createPlotSignal={createPlotSignal}
      >
        {aiOpen ? (
          <AiAssistantPage
            plots={plots}
            activePlot={activePlot}
            settings={settings}
            activeUser={activeUser}
            experienceLevel={experienceLevel}
            initialDraft={aiChatDraft}
            onClearDraft={handleClearAiDraft}
            onBack={() => setAiOpen(false)}
            onOpenSampleInJournal={(s) => {
              setAiOpen(false);
              handleInspectSampleInJournal(s);
            }}
            onOpenSettings={() => handleOpenSettings('ai')}
          />
        ) : (
          <>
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
                onOpenGlossary={() => {
                  setFocusedGlossaryTopic(null);
                  setGlossaryOpen(true);
                }}
              />
            )}
            {activeTab === 'passport' && (
              <PassportPage
                plot={activePlot}
                samples={samples}
                rotations={cropRotations}
                settings={settings}
                activeUser={activeUser}
                experienceLevel={experienceLevel}
                onChangeExperienceLevel={handleChangeExperienceLevel}
                onLogout={handleLogout}
                onOpenAiAssistant={handleOpenAiForPlot}
                onOpenSettings={() => handleOpenSettings('profile')}
                onSelectPlot={setActivePlotId}
              />
            )}
          </>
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
        hidden={
          aiOpen ||
          showOnboarding ||
          tourActive ||
          quickSearchOpen ||
          glossaryOpen ||
          settingsOpen ||
          Boolean(updateInfo) ||
          settings.showMascotButton === false
        }
        onOpenAi={() => setAiOpen(true)}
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
        onClose={handleCloseSettings}
      />

      <GlossaryModal
        open={glossaryOpen}
        focusedTopicId={focusedGlossaryTopic}
        onClearFocusedTopic={() => setFocusedGlossaryTopic(null)}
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
