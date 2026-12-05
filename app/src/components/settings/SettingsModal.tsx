import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Cpu,
  Database,
  Download,
  HelpCircle,
  KeyRound,
  Layout,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { CloudAuthPanel } from '@/components/auth/CloudAuthPanel';
import { PasswordStrengthHint } from '@/components/auth/PasswordStrengthHint';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { ApiKeyGuideModal } from '@/components/help/ApiKeyGuideModal';
import { APP_VERSION } from '@/config/appVersion';
import { soilDb } from '@/db/soilDb';
import {
  checkForAppUpdateManual,
  type AppUpdateInfo,
} from '@/services/appUpdater';
import {
  changeAccountPassword,
  validatePasswordStrength,
} from '@/services/authStore';
import { useRegisterBackLayer } from '@/services/backNavigation';
import { isNativePlatform, isSupabaseConfigured } from '@/services/supabaseClient';
import {
  pushProfileSettingsToSupabase,
  syncWithSupabase,
} from '@/services/supabaseSync';
import {
  EXPERIENCE_LEVEL_META,
  type AiReportRecord,
  type AppSettings,
  type ExperienceLevel,
  type NavLayout,
  type Plot,
  type SoilSample,
  type ThemeMode,
  type UserProfile,
} from '@/types/soil';

export type SettingsSection = 'profile' | 'ui' | 'data' | 'ai';

interface SettingsModalProps {
  open: boolean;
  initialSection?: SettingsSection;
  activeUser: UserProfile;
  settings: AppSettings | undefined;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => Promise<void>;
  onChangeExperienceLevel: (level: ExperienceLevel) => Promise<void>;
  onLogout: () => Promise<void>;
  onResetDemo: () => Promise<void>;
  onFoundUpdate: (info: AppUpdateInfo) => void;
  onClose: () => void;
}

const LEVELS: ExperienceLevel[] = ['beginner', 'hobbyist', 'pro'];

const NAV_LAYOUT_OPTIONS: Array<{
  id: NavLayout;
  label: string;
  desc: string;
}> = [
  { id: 'auto', label: 'Авто', desc: 'На ПК сбоку, на телефоне снизу' },
  { id: 'bottom', label: 'Снизу', desc: 'Нижняя панель на всех экранах' },
  { id: 'sidebar', label: 'Сбоку', desc: 'Боковая панель (drawer на телефоне)' },
];

function validateImportedPlots(raw: unknown): Plot[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Plot[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const obj = item as Partial<Plot>;
    if (typeof obj.id !== 'string' || !obj.id.trim() || typeof obj.name !== 'string') {
      return null;
    }
    out.push({
      id: obj.id,
      userId: typeof obj.userId === 'string' ? obj.userId : undefined,
      name: obj.name.trim() || 'Участок',
      locationLabel: typeof obj.locationLabel === 'string' ? obj.locationLabel : '',
      areaHa: typeof obj.areaHa === 'number' && Number.isFinite(obj.areaHa) ? obj.areaHa : 1,
      regionKey: typeof obj.regionKey === 'string' ? obj.regionKey : 'r:120',
      description: typeof obj.description === 'string' ? obj.description : '',
      isDemo: Boolean(obj.isDemo),
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    });
  }
  return out;
}

function validateImportedSamples(raw: unknown): SoilSample[] | null {
  if (!Array.isArray(raw)) return null;
  const out: SoilSample[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const obj = item as Partial<SoilSample>;
    if (
      typeof obj.id !== 'string' ||
      !obj.id.trim() ||
      typeof obj.plotId !== 'string' ||
      typeof obj.ph !== 'number' ||
      typeof obj.humusPct !== 'number'
    ) {
      return null;
    }
    out.push(obj as SoilSample);
  }
  return out;
}

function validateImportedReports(raw: unknown): AiReportRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is AiReportRecord =>
      Boolean(
        item &&
          typeof item === 'object' &&
          typeof (item as AiReportRecord).id === 'string' &&
          typeof (item as AiReportRecord).prompt === 'string' &&
          typeof (item as AiReportRecord).response === 'string',
      ),
  );
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialSection = 'profile',
  activeUser,
  settings,
  theme,
  onSetTheme,
  onChangeExperienceLevel,
  onLogout,
  onResetDemo,
  onFoundUpdate,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Section 1: Profile & Cloud
  const [fullName, setFullName] = useState(activeUser.fullName);
  const [organization, setOrganization] = useState(activeUser.organization);
  const [syncing, setSyncing] = useState(false);
  const [cloudAuthOpen, setCloudAuthOpen] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  // Section 3: Data & Storage
  const [storageText, setStorageText] = useState<string>('Оценка...');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearingData, setClearingData] = useState(false);

  // Section 4: AI & Updates
  const [aiProvider, setAiProvider] = useState<AppSettings['aiProvider']>(
    settings?.aiProvider ?? 'offline',
  );
  const [aiApiKey, setAiApiKey] = useState(settings?.aiApiKey ?? '');
  const [aiBaseUrl, setAiBaseUrl] = useState(
    settings?.aiBaseUrl ?? 'https://openrouter.ai/api/v1',
  );
  const [aiModel, setAiModel] = useState(settings?.aiModel ?? 'gemini-2.5-flash');
  const [guideOpen, setGuideOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useRegisterBackLayer(open, onClose, 'settings-modal');

  const stats = useLiveQuery(
    async () => {
      if (!open) {
        return { plots: 0, samples: 0, photos: 0, reports: 0, approxBytes: 0 };
      }
      const [plots, samples, reports] = await Promise.all([
        soilDb.plots.toArray(),
        soilDb.samples.toArray(),
        soilDb.aiReports.toArray(),
      ]);
      const samplePhotos = samples.filter((s) => Boolean(s.photoDataUrl)).length;
      const reportPhotos = reports.filter((r) => Boolean(r.photoDataUrl)).length;
      const approxBytes = new Blob([
        JSON.stringify({ plots, samples, reports }),
      ]).size;

      return {
        plots: plots.length,
        samples: samples.length,
        photos: samplePhotos + reportPhotos,
        reports: reports.length,
        approxBytes,
      };
    },
    [open],
    { plots: 0, samples: 0, photos: 0, reports: 0, approxBytes: 0 },
  );

  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open || wasOpen) return;

    setSection(initialSection);
    setConfirmClear(false);
    setNotice(null);
    setCloudAuthOpen(false);
    setChangePwdOpen(false);
    setNewPwd('');
    setConfirmNewPwd('');
    setFullName(activeUser.fullName);
    setOrganization(activeUser.organization);
    if (settings) {
      setAiProvider(settings.aiProvider);
      setAiApiKey(settings.aiApiKey);
      setAiBaseUrl(settings.aiBaseUrl);
      setAiModel(settings.aiModel);
    }
  }, [open, initialSection, activeUser.fullName, activeUser.organization, settings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !guideOpen) {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, guideOpen]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const estimateStorage = async () => {
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        try {
          const est = await navigator.storage.estimate();
          if (!active) return;
          const usageMb = ((est.usage ?? 0) / (1024 * 1024)).toFixed(2);
          const quotaMb = est.quota
            ? Math.round(est.quota / (1024 * 1024))
            : null;
          setStorageText(
            quotaMb ? `${usageMb} МБ из ${quotaMb} МБ` : `${usageMb} МБ занято`,
          );
          return;
        } catch {
          // Fall back cleanly below
        }
      }
      if (active) {
        const kb = Math.max(1, Math.round(stats.approxBytes / 1024));
        setStorageText(`~${kb} КБ в локальной базе`);
      }
    };
    void estimateStorage();
    return () => {
      active = false;
    };
  }, [open, stats.approxBytes]);

  if (!open || typeof document === 'undefined') return null;

  const navLayout: NavLayout = settings?.navLayout ?? 'auto';
  const compactMode = Boolean(settings?.compactMode);
  const showHints = settings?.showHints ?? true;
  const showMascotButton = settings?.showMascotButton ?? true;
  const defaultAreaUnit: 'ha' | 'sotka' =
    settings?.defaultAreaUnit ??
    (activeUser.experienceLevel === 'pro' ? 'ha' : 'sotka');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim() || 'Исследователь';
    const cleanOrg = organization.trim() || 'Полевой участок';

    await soilDb.users.update(activeUser.id, {
      fullName: cleanName,
      organization: cleanOrg,
    });
    await soilDb.settings.update('default', {
      researcherName: cleanName,
      institutionName: cleanOrg,
    });
    if (activeUser.mode === 'supabase') {
      await pushProfileSettingsToSupabase({
        experienceLevel: activeUser.experienceLevel,
        researcherName: cleanName,
        institutionName: cleanOrg,
      }).catch(() => undefined);
    }
    setNotice({ tone: 'ok', text: 'Профиль сохранён и обновлён.' });
  };

  const handleCloudSync = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await syncWithSupabase();
      if (!res) {
        setNotice({
          tone: 'err',
          text: 'Облачная синхронизация доступна при входе в аккаунт Supabase на Android и подключении к сети.',
        });
      } else {
        setNotice({
          tone: 'ok',
          text: `Синхронизировано: отправлено проб ${res.pushedSamples}, получено участков ${res.pulledPlots}, проб ${res.pulledSamples}.`,
        });
      }
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Ошибка синхронизации с Supabase.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeUser.mode !== 'supabase') return;
    const strength = validatePasswordStrength(newPwd);
    if (!strength.valid) {
      setNotice({
        tone: 'err',
        text: strength.message ?? 'Пароль не соответствует требованиям.',
      });
      return;
    }
    if (newPwd !== confirmNewPwd) {
      setNotice({
        tone: 'err',
        text: 'Новый пароль и подтверждение не совпадают.',
      });
      return;
    }
    setChangingPwd(true);
    setNotice(null);
    try {
      await changeAccountPassword(newPwd);
      setNewPwd('');
      setConfirmNewPwd('');
      setChangePwdOpen(false);
      setNotice({
        tone: 'ok',
        text: 'Пароль облачного аккаунта успешно обновлён.',
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Не удалось изменить пароль.',
      });
    } finally {
      setChangingPwd(false);
    }
  };

  const handleExportArchive = async () => {
    const [allPlots, allSamples, allReports] = await Promise.all([
      soilDb.plots.toArray(),
      soilDb.samples.toArray(),
      soilDb.aiReports.toArray(),
    ]);
    const payload = {
      schema: 'soilatlas-archive-v2',
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      plots: allPlots,
      samples: allSamples,
      aiReports: allReports,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `soilatlas_archive_v${APP_VERSION}_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice({
      tone: 'ok',
      text: `Экспортировано: участков ${allPlots.length}, проб ${allSamples.length}, ИИ-отчётов ${allReports.length}.`,
    });
  };

  const handleImportArchive = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as {
        plots?: unknown;
        samples?: unknown;
        aiReports?: unknown;
      };
      const validPlots = validateImportedPlots(parsed.plots);
      const validSamples = validateImportedSamples(parsed.samples);
      if (!validPlots || !validSamples) {
        setNotice({
          tone: 'err',
          text: 'Неверная структура архива: ожидаются массивы plots[] и samples[] с обязательными полями.',
        });
        return;
      }
      const validReports = validateImportedReports(parsed.aiReports);

      await soilDb.transaction(
        'rw',
        [soilDb.plots, soilDb.samples, soilDb.aiReports, soilDb.settings],
        async () => {
          if (validPlots.length > 0) await soilDb.plots.bulkPut(validPlots);
          if (validSamples.length > 0) await soilDb.samples.bulkPut(validSamples);
          if (validReports.length > 0) await soilDb.aiReports.bulkPut(validReports);
          const cur = await soilDb.settings.get('default');
          if (!cur?.activePlotId && validPlots[0]) {
            await soilDb.settings.update('default', { activePlotId: validPlots[0].id });
          }
        },
      );
      setNotice({
        tone: 'ok',
        text: `Импорт завершён: участков ${validPlots.length}, проб ${validSamples.length}, ИИ-записей ${validReports.length}.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Не удалось разобрать JSON-файл архива.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleClearLocalData = async () => {
    setClearingData(true);
    try {
      await soilDb.transaction(
        'rw',
        [soilDb.plots, soilDb.samples, soilDb.aiReports, soilDb.settings],
        async () => {
          await soilDb.plots.clear();
          await soilDb.samples.clear();
          await soilDb.aiReports.clear();
          await soilDb.settings.update('default', { activePlotId: '' });
        },
      );
      try {
        window.localStorage.removeItem('soilatlas_plot_coords_v1');
      } catch {
        // ignore
      }
      setConfirmClear(false);
      setNotice({
        tone: 'ok',
        text: 'Локальные участки, пробы и история ИИ полностью очищены.',
      });
    } finally {
      setClearingData(false);
    }
  };

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await soilDb.settings.update('default', {
      aiProvider,
      aiApiKey: aiApiKey.trim(),
      aiBaseUrl: aiBaseUrl.trim(),
      aiModel: aiModel.trim(),
    });
    if (activeUser.mode === 'supabase') {
      await pushProfileSettingsToSupabase({
        aiProvider,
        aiModel: aiModel.trim(),
      }).catch(() => undefined);
    }
    setNotice({ tone: 'ok', text: 'Настройки ИИ сохранены.' });
  };

  const handleManualUpdateCheck = async () => {
    setCheckingUpdate(true);
    setNotice(null);
    try {
      const result = await checkForAppUpdateManual();
      if (result.status === 'update-available') {
        onClose();
        onFoundUpdate(result.info);
      } else if (result.status === 'up-to-date') {
        setNotice({
          tone: 'ok',
          text: `Установлена последняя версия v${result.currentVersion} (релиз на GitHub: v${result.latestVersion}).`,
        });
      } else {
        setNotice({ tone: 'err', text: result.message });
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-sheet border border-hairline bg-card">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-hairline px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="specimen-line flex items-center gap-1.5 text-pine">
              <Settings size={12} strokeWidth={1.85} className="shrink-0" />
              <span className="truncate">ПАРАМЕТРЫ · SOILATLAS v{APP_VERSION}</span>
            </div>
            <h2
              id="settings-modal-title"
              className="mt-1 break-words text-xl font-bold text-ink-primary"
            >
              Настройки приложения
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-instrument border border-hairline text-ink-secondary hover:bg-recessed"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-hairline bg-recessed px-4 py-2.5">
          {(
            [
              { id: 'profile', label: 'Профиль и облако', icon: UserCheck },
              { id: 'ui', label: 'Интерфейс', icon: Layout },
              { id: 'data', label: 'Мои данные', icon: Database },
              { id: 'ai', label: 'ИИ и версия', icon: Cpu },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSection(tab.id);
                  setNotice(null);
                }}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-instrument border px-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-pine bg-pine text-ink-onPine'
                    : 'border-hairline bg-card text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <Icon size={13} strokeWidth={1.8} className="shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {notice && (
          <div
            className={`mx-4 mt-3 break-words rounded-instrument border px-3 py-2 font-mono text-xs sm:mx-5 ${
              notice.tone === 'err'
                ? 'border-status-danger/50 bg-recessed text-status-danger'
                : 'border-pine/50 bg-recessed text-pine'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Body */}
        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
          {/* 1. PROFILE & CLOUD */}
          {section === 'profile' && (
            <div className="space-y-4">
              <div className="atlas-recessed min-w-0 space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[10px] uppercase text-ink-muted">
                      ТЕКУЩАЯ УЧЁТНАЯ ЗАПИСЬ
                    </div>
                    <div className="mt-0.5 truncate text-sm font-bold text-ink-primary">
                      {activeUser.email}
                    </div>
                  </div>
                  <StatusBadge
                    label={
                      activeUser.mode === 'supabase'
                        ? settings?.lastSyncError
                          ? 'Облако: ошибка'
                          : 'Облако Supabase'
                        : activeUser.mode === 'guest'
                          ? 'Гостевой режим'
                          : 'Локально'
                    }
                    tone={
                      activeUser.mode === 'supabase'
                        ? settings?.lastSyncError
                          ? 'danger'
                          : 'ok'
                        : 'neutral'
                    }
                  />
                </div>
                <div className="font-mono text-[10px] text-ink-muted">
                  {settings?.lastSyncAt
                    ? `ПОСЛЕДНЯЯ СИНХРОНИЗАЦИЯ: ${new Date(settings.lastSyncAt).toLocaleString('ru-RU')}`
                    : isSupabaseConfigured()
                      ? 'Синхронизация ещё не запускалась в этой сессии'
                      : 'Ключи Supabase не заданы — автономный режим'}
                </div>
                {settings?.lastSyncError && (
                  <div className="font-mono text-[11px] text-status-danger">
                    {settings.lastSyncError}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {activeUser.mode !== 'supabase' && (
                    <button
                      type="button"
                      onClick={() => setCloudAuthOpen((prev) => !prev)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument bg-pine px-3.5 text-xs font-semibold text-ink-onPine"
                    >
                      <LogIn size={13} />
                      <span>
                        {cloudAuthOpen
                          ? 'Скрыть форму входа'
                          : 'Войти в облако (пароль / код)'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={syncing || activeUser.mode !== 'supabase'}
                    onClick={handleCloudSync}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument px-3.5 text-xs font-semibold disabled:opacity-45 ${
                      activeUser.mode === 'supabase'
                        ? 'bg-pine text-ink-onPine'
                        : 'border border-hairline bg-card text-ink-secondary'
                    }`}
                  >
                    <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
                    <span>{syncing ? 'Синхронизация...' : 'Синхронизировать сейчас'}</span>
                  </button>
                  {activeUser.mode === 'supabase' && (
                    <button
                      type="button"
                      onClick={() => setChangePwdOpen((prev) => !prev)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-3.5 text-xs font-semibold text-ink-primary hover:border-pine"
                    >
                      <KeyRound size={13} />
                      <span>{changePwdOpen ? 'Скрыть смену пароля' : 'Сменить пароль'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      setCloudAuthOpen(false);
                      setChangePwdOpen(false);
                      setNewPwd('');
                      setConfirmNewPwd('');
                      onClose();
                      await onLogout();
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-3.5 text-xs font-semibold text-ink-primary hover:border-terracotta hover:text-terracotta"
                  >
                    <LogOut size={13} />
                    <span>{isNativePlatform() ? 'Выйти из аккаунта' : 'Выйти / Сброс гостя'}</span>
                  </button>
                </div>
              </div>

              {activeUser.mode !== 'supabase' && cloudAuthOpen && (
                <div className="atlas-surface min-w-0 p-4">
                  <CloudAuthPanel
                    compactExperienceSelector
                    serverUrl={settings?.serverUrl ?? ''}
                    initialExperienceLevel={activeUser.experienceLevel}
                    onExperienceLevelChange={(lvl) => {
                      void onChangeExperienceLevel(lvl);
                    }}
                    onAuthenticated={() => {
                      setCloudAuthOpen(false);
                      setNotice({
                        tone: 'ok',
                        text: 'Выполнен вход в облачный аккаунт Supabase и запущена синхронизация.',
                      });
                    }}
                  />
                </div>
              )}

              {activeUser.mode === 'supabase' && changePwdOpen && (
                <form
                  onSubmit={handleChangePassword}
                  className="atlas-surface min-w-0 space-y-3 p-4"
                >
                  <div className="font-mono text-[10px] uppercase text-ink-muted">
                    СМЕНА ПАРОЛЯ ОБЛАЧНОГО АККАУНТА
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                      НОВЫЙ ПАРОЛЬ
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      placeholder="Минимум 8 символов, буква и цифра"
                      className="min-h-[40px] w-full rounded-instrument border border-hairline bg-paper px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
                    />
                    <div className="mt-2">
                      <PasswordStrengthHint password={newPwd} />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                      ПОДТВЕРДИТЕ НОВЫЙ ПАРОЛЬ
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={confirmNewPwd}
                      onChange={(e) => setConfirmNewPwd(e.target.value)}
                      placeholder="Повторите новый пароль"
                      className="min-h-[40px] w-full rounded-instrument border border-hairline bg-paper px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={changingPwd}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument bg-pine px-3.5 text-xs font-semibold text-ink-onPine disabled:opacity-50"
                    >
                      <KeyRound size={13} />
                      <span>{changingPwd ? 'Сохранение...' : 'Сохранить новый пароль'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setChangePwdOpen(false);
                        setNewPwd('');
                        setConfirmNewPwd('');
                      }}
                      className="inline-flex min-h-[38px] items-center rounded-instrument border border-hairline bg-card px-3 text-xs font-semibold text-ink-secondary hover:text-ink-primary"
                    >
                      Отмена
                    </button>
                  </div>
                </form>
              )}

              <form onSubmit={handleSaveProfile} className="atlas-surface space-y-3 p-4">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                    ФИО / ИМЯ ИССЛЕДОВАТЕЛЯ
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="min-h-[40px] w-full rounded-instrument border border-hairline bg-paper px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                    ОРГАНИЗАЦИЯ / УЧАСТОК
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="min-h-[40px] w-full rounded-instrument border border-hairline bg-paper px-3 text-sm text-ink-primary focus:border-pine focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    УРОВЕНЬ ОПЫТА
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {LEVELS.map((lvl) => {
                      const active = activeUser.experienceLevel === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => onChangeExperienceLevel(lvl)}
                          className={`min-h-[36px] rounded-instrument border px-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-pine bg-pine text-ink-onPine'
                              : 'border-hairline bg-paper text-ink-secondary hover:text-ink-primary'
                          }`}
                        >
                          {EXPERIENCE_LEVEL_META[lvl].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
                >
                  <Save size={14} />
                  <span>Сохранить профиль</span>
                </button>
              </form>
            </div>
          )}

          {/* 2. UI & CONVENIENCE */}
          {section === 'ui' && (
            <div className="space-y-4">
              <div className="atlas-surface space-y-2.5 p-4">
                <div className="font-mono text-[10px] uppercase text-ink-muted">
                  РАСПОЛОЖЕНИЕ МЕНЮ НАВИГАЦИИ
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {NAV_LAYOUT_OPTIONS.map((opt) => {
                    const active = navLayout === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          soilDb.settings.update('default', { navLayout: opt.id })
                        }
                        className={`rounded-instrument border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-pine bg-recessed'
                            : 'border-hairline bg-paper hover:border-pine/50'
                        }`}
                      >
                        <div className="text-xs font-bold text-ink-primary">
                          {opt.label}
                        </div>
                        <div className="mt-0.5 text-[11px] text-ink-muted">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="atlas-surface grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    ТЕМА ОФОРМЛЕНИЯ
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'light', label: 'Светлая' },
                        { id: 'dark', label: 'Тёмная' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSetTheme(t.id)}
                        className={`min-h-[36px] rounded-instrument border px-3 text-xs font-semibold ${
                          theme === t.id
                            ? 'border-pine bg-pine text-ink-onPine'
                            : 'border-hairline bg-paper text-ink-secondary'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-ink-muted">
                    ЕДИНИЦЫ ПЛОЩАДИ (NPK)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'sotka', label: 'Сотки (100 м²)' },
                        { id: 'ha', label: 'Гектары (га)' },
                      ] as const
                    ).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          soilDb.settings.update('default', { defaultAreaUnit: u.id })
                        }
                        className={`min-h-[36px] rounded-instrument border px-2 text-xs font-semibold ${
                          defaultAreaUnit === u.id
                            ? 'border-pine bg-pine text-ink-onPine'
                            : 'border-hairline bg-paper text-ink-secondary'
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="atlas-surface divide-y divide-hairline">
                <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-ink-primary">
                      Компактный режим карточек
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      Уменьшает вертикальные отступы в дневнике и на экранах
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={compactMode}
                    onChange={(e) =>
                      soilDb.settings.update('default', { compactMode: e.target.checked })
                    }
                    className="h-4 w-4 accent-pine"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-ink-primary">
                      Баннеры с подсказками на экранах
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      Справка сверху на вкладках с пояснением действий
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={showHints}
                    onChange={(e) =>
                      soilDb.settings.update('default', {
                        showHints: e.target.checked,
                        dismissedHints: e.target.checked ? [] : settings?.dismissedHints ?? [],
                      })
                    }
                    className="h-4 w-4 accent-pine"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-ink-primary">
                      Кнопка ИИ-Почвоведа на экранах
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      Быстрый вызов чата с Почвоведом в правом нижнем углу
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={showMascotButton}
                    onChange={(e) =>
                      soilDb.settings.update('default', {
                        showMascotButton: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-pine"
                  />
                </label>
              </div>
            </div>
          )}

          {/* 3. MY DATA & STATS */}
          {section === 'data' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="atlas-recessed p-3">
                  <div className="font-mono text-[10px] text-ink-muted">УЧАСТКОВ</div>
                  <div className="tabular-mono mt-1 text-xl font-bold text-ink-primary">
                    {stats.plots}
                  </div>
                </div>
                <div className="atlas-recessed p-3">
                  <div className="font-mono text-[10px] text-ink-muted">ПРОБ</div>
                  <div className="tabular-mono mt-1 text-xl font-bold text-pine">
                    {stats.samples}
                  </div>
                </div>
                <div className="atlas-recessed p-3">
                  <div className="font-mono text-[10px] text-ink-muted">ФОТО</div>
                  <div className="tabular-mono mt-1 text-xl font-bold text-ink-primary">
                    {stats.photos}
                  </div>
                </div>
                <div className="atlas-recessed p-3">
                  <div className="font-mono text-[10px] text-ink-muted">ИИ-ОТЧЁТОВ</div>
                  <div className="tabular-mono mt-1 text-xl font-bold text-ink-primary">
                    {stats.reports}
                  </div>
                </div>
              </div>

              <div className="atlas-surface p-4">
                <div className="font-mono text-[10px] uppercase text-ink-muted">
                  ЗАНЯТОЕ МЕСТО В ХРАНИЛИЩЕ INDEXEDDB
                </div>
                <div className="mt-1 font-mono text-sm font-bold text-ink-primary">
                  {storageText}
                </div>
              </div>

              <div className="atlas-surface space-y-3 p-4">
                <div className="font-mono text-[10px] uppercase text-ink-muted">
                  РЕЗЕРВНОЕ КОПИРОВАНИЕ И ВОССТАНОВЛЕНИЕ
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportArchive}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument bg-pine px-3.5 text-xs font-semibold text-ink-onPine"
                  >
                    <Download size={14} />
                    <span>Экспорт архива (JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3.5 text-xs font-semibold text-ink-primary"
                  >
                    <Upload size={14} />
                    <span>Импорт архива (JSON)</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportArchive}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await onResetDemo();
                      setNotice({
                        tone: 'ok',
                        text: 'Демо-полигон п. Самарский (5 проб) загружен в базу.',
                      });
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument border border-hairline bg-paper px-3.5 text-xs font-medium text-ink-secondary hover:border-pine hover:text-pine"
                  >
                    <RotateCcw size={14} />
                    <span>Загрузить демо-примеры</span>
                  </button>
                </div>
              </div>

              <div className="atlas-surface space-y-3 border-status-danger/35 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-status-danger">
                  <AlertTriangle size={15} />
                  <span>Опасная зона: очистка базы устройства</span>
                </div>
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument border border-status-danger/50 bg-recessed px-3.5 text-xs font-semibold text-status-danger hover:bg-status-danger hover:text-white"
                  >
                    <Trash2 size={14} />
                    <span>Очистить локальные данные</span>
                  </button>
                ) : (
                  <div className="space-y-2 rounded-instrument border border-status-danger/50 bg-recessed p-3">
                    <p className="text-xs text-ink-primary">
                      Удалить все локальные участки ({stats.plots}), пробы ({stats.samples})
                      и историю ИИ ({stats.reports}) с этого устройства?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={clearingData}
                        onClick={handleClearLocalData}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-instrument bg-status-danger px-3 text-xs font-semibold text-white"
                      >
                        <Trash2 size={13} />
                        <span>{clearingData ? 'Удаление...' : 'Да, удалить всё'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="inline-flex min-h-[36px] items-center rounded-instrument border border-hairline bg-card px-3 text-xs font-medium text-ink-secondary"
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. AI & APP UPDATES */}
          {section === 'ai' && (
            <div className="space-y-4">
              <form onSubmit={handleSaveAiSettings} className="atlas-surface space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase text-ink-muted">
                    ПРОВАЙДЕР ИИ-ПОЧВОВЕДА
                  </span>
                  <button
                    type="button"
                    onClick={() => setGuideOpen(true)}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-pine/45 bg-recessed px-2.5 py-1 text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                  >
                    <HelpCircle size={12} />
                    <span>Где взять ключ?</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {(
                    [
                      { id: 'offline', label: 'Офлайн', defModel: 'gemini-2.5-flash', defUrl: '' },
                      { id: 'gemini', label: 'Gemini', defModel: 'gemini-2.5-flash', defUrl: '' },
                      {
                        id: 'openrouter',
                        label: 'OpenRouter',
                        defModel: 'google/gemini-2.5-flash',
                        defUrl: 'https://openrouter.ai/api/v1',
                      },
                      {
                        id: 'custom',
                        label: 'OpenAI / РФ',
                        defModel: 'gpt-4o-mini',
                        defUrl: 'https://api.proxyapi.ru/openai/v1',
                      },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAiProvider(p.id);
                        setAiModel(p.defModel);
                        if (p.defUrl) setAiBaseUrl(p.defUrl);
                      }}
                      className={`min-h-[36px] rounded-instrument border px-2 text-xs font-semibold ${
                        aiProvider === p.id
                          ? 'border-pine bg-pine text-ink-onPine'
                          : 'border-hairline bg-paper text-ink-secondary'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {aiProvider !== 'offline' && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                        API-КЛЮЧ
                      </label>
                      <input
                        type="password"
                        value={aiApiKey}
                        onChange={(e) => setAiApiKey(e.target.value)}
                        placeholder="AIza..., sk-or-... или ключ ProxyAPI"
                        className="min-h-[40px] w-full rounded-instrument border border-hairline bg-paper px-3 font-mono text-xs text-ink-primary focus:border-pine focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {aiProvider === 'custom' && (
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                            BASE URL
                          </label>
                          <input
                            type="text"
                            value={aiBaseUrl}
                            onChange={(e) => setAiBaseUrl(e.target.value)}
                            className="min-h-[38px] w-full rounded-instrument border border-hairline bg-paper px-2.5 font-mono text-xs text-ink-primary focus:border-pine focus:outline-none"
                          />
                        </div>
                      )}
                      <div>
                        <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                          МОДЕЛЬ
                        </label>
                        <input
                          type="text"
                          value={aiModel}
                          onChange={(e) => setAiModel(e.target.value)}
                          className="min-h-[38px] w-full rounded-instrument border border-hairline bg-paper px-2.5 font-mono text-xs text-ink-primary focus:border-pine focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
                >
                  <Save size={14} />
                  <span>Сохранить настройки ИИ</span>
                </button>
              </form>

              <div className="atlas-surface flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[10px] uppercase text-ink-muted">
                    О ПРИЛОЖЕНИИ
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-ink-primary">
                    Почвовед (SoilAtlas) v{APP_VERSION}
                  </div>
                  <div className="break-words text-xs text-ink-muted">
                    МОУ «Самарская СОШ» · Local-First + Android APK
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={handleManualUpdateCheck}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-instrument border border-pine/50 bg-recessed px-3.5 text-xs font-semibold text-pine hover:bg-pine hover:text-ink-onPine disabled:opacity-50"
                >
                  <RefreshCw size={14} className={`shrink-0 ${checkingUpdate ? 'animate-spin' : ''}`} />
                  <span>
                    {checkingUpdate ? 'Проверка...' : 'Проверить обновления вручную'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ApiKeyGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onApplyPreset={(preset) => {
          setAiProvider(preset.provider);
          setAiModel(preset.model);
          if (preset.baseUrl) setAiBaseUrl(preset.baseUrl);
          if (preset.provider === 'offline') setAiApiKey('');
        }}
      />
    </div>,
    document.body,
  );
};
