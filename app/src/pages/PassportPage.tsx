import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  HelpCircle,
  ImagePlus,
  LogOut,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { ApiKeyGuideModal } from '@/components/help/ApiKeyGuideModal';
import { HelpTip } from '@/components/help/HelpTip';
import { SoilProfileCutaway } from '@/components/instruments/SoilProfileCutaway';
import { APP_VERSION } from '@/config/appVersion';
import { soilDb } from '@/db/soilDb';
import {
  generateOfflinePlotSummary,
  generateOfflineSampleReport,
} from '@/science/offlineAgroExpert';
import { askDigitalSoilScientist } from '@/services/agroChatAi';
import { exportAgrochemicalPassportExcel } from '@/services/excelExport';
import { isNativePlatform, isSupabaseConfigured } from '@/services/supabaseClient';
import {
  pushProfileSettingsToSupabase,
  syncWithSupabase,
  triggerBackgroundSupabaseSync,
} from '@/services/supabaseSync';
import {
  EXPERIENCE_LEVEL_META,
  GRANULOMETRY_LABELS,
  type AiReportRecord,
  type AppSettings,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
  type UserProfile,
} from '@/types/soil';

export type PassportSubTab = 'analytics' | 'ai' | 'settings';

export interface PassportChatDraft {
  photoDataUrl?: string;
  prompt?: string;
  tab?: PassportSubTab;
}

interface PassportPageProps {
  plot: Plot | null;
  samples: SoilSample[];
  settings: AppSettings | undefined;
  activeUser: UserProfile;
  experienceLevel: ExperienceLevel;
  onChangeExperienceLevel: (level: ExperienceLevel) => Promise<void>;
  onLogout: () => Promise<void>;
  onResetDemo: () => Promise<void>;
  initialChatDraft?: PassportChatDraft | null;
  onClearChatDraft?: () => void;
}

const LEVELS: ExperienceLevel[] = ['beginner', 'hobbyist', 'pro'];

const QUICK_QUESTIONS = [
  'Что делать с кислотностью на участке?',
  'Как остановить смыв на склоне?',
  'Какой севооборот и сидераты выбрать?',
];

async function resizeChatPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 800;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () =>
        resolve(typeof reader.result === 'string' ? reader.result : '');
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать изображение.'));
    reader.readAsDataURL(file);
  });
}

export const PassportPage: React.FC<PassportPageProps> = ({
  plot,
  samples,
  settings,
  activeUser,
  experienceLevel,
  onChangeExperienceLevel,
  onLogout,
  onResetDemo,
  initialChatDraft,
  onClearChatDraft,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatPhotoInputRef = useRef<HTMLInputElement>(null);
  const [subTab, setSubTab] = useState<PassportSubTab>('analytics');
  const [selectedSampleId, setSelectedSampleId] = useState<string>(
    samples[0]?.id ?? '',
  );
  const [notice, setNotice] = useState<string | null>(null);

  // AI Chat State
  const [question, setQuestion] = useState('');
  const [chatPhotoDataUrl, setChatPhotoDataUrl] = useState<string | undefined>(
    undefined,
  );
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    if (!initialChatDraft) return;
    if (initialChatDraft.tab) {
      setSubTab(initialChatDraft.tab);
    }
    if (initialChatDraft.prompt) {
      setQuestion(initialChatDraft.prompt);
    }
    if (initialChatDraft.photoDataUrl) {
      setChatPhotoDataUrl(initialChatDraft.photoDataUrl);
    }
    onClearChatDraft?.();
  }, [initialChatDraft, onClearChatDraft]);

  // Settings Local Draft
  const [aiProvider, setAiProvider] = useState<AppSettings['aiProvider']>(
    settings?.aiProvider ?? 'offline',
  );
  const [aiApiKey, setAiApiKey] = useState(settings?.aiApiKey ?? '');
  const [aiBaseUrl, setAiBaseUrl] = useState(
    settings?.aiBaseUrl ?? 'https://openrouter.ai/api/v1',
  );
  const [aiModel, setAiModel] = useState(settings?.aiModel ?? 'gemini-2.5-flash');
  const [guideOpen, setGuideOpen] = useState(false);
  const [researcherName, setResearcherName] = useState(
    settings?.researcherName ?? 'Исследователь',
  );
  const [institutionName, setInstitutionName] = useState(
    settings?.institutionName ?? 'Полевой участок',
  );
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setAiProvider(settings.aiProvider);
    setAiApiKey(settings.aiApiKey);
    setAiBaseUrl(settings.aiBaseUrl);
    setAiModel(settings.aiModel);
    setResearcherName(settings.researcherName);
    setInstitutionName(settings.institutionName);
  }, [settings]);

  const aiHistory = useLiveQuery(
    () => {
      const targetId = plot?.id ?? 'general';
      return soilDb.aiReports
        .where('plotId')
        .equals(targetId)
        .reverse()
        .sortBy('createdAt');
    },
    [plot?.id],
    [] as AiReportRecord[],
  );

  const selectedSample =
    samples.find((s) => s.id === selectedSampleId) ?? samples[0] ?? null;

  const avgBonitet =
    samples.length > 0
      ? Math.round(
          samples.reduce((sum, s) => sum + s.diagnosis.bonitetScore, 0) /
            samples.length,
        )
      : 0;

  const chartData = useMemo(
    () =>
      samples.map((s) => ({
        name: `№${String(s.sampleNumber).padStart(2, '0')}`,
        ph: s.ph,
        humus: s.humusPct,
        bonitet: s.diagnosis.bonitetScore,
        usle: s.usle.soilLossTPerHaYr,
      })),
    [samples],
  );

  const plotSummaryReport = useMemo(
    () => generateOfflinePlotSummary(plot, samples, experienceLevel),
    [plot, samples, experienceLevel],
  );

  const sampleOfflineReport = useMemo(
    () =>
      selectedSample
        ? generateOfflineSampleReport(selectedSample, experienceLevel)
        : null,
    [selectedSample, experienceLevel],
  );

  const handleExportExcel = () => {
    if (!plot) return;
    exportAgrochemicalPassportExcel(plot, samples, settings);
    setNotice('Выгружен 4-листовой файл Excel (.xlsx).');
  };

  const handlePrintPassport = () => {
    window.print();
  };

  const handleChatPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeChatPhoto(file);
      if (dataUrl) {
        setChatPhotoDataUrl(dataUrl);
      }
    } catch {
      setNotice('Не удалось загрузить фото для вопроса ИИ.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAskQuestion = async (promptText?: string) => {
    const attachedPhoto = chatPhotoDataUrl;
    const rawQ = (promptText ?? question).trim();
    const q =
      rawQ ||
      (attachedPhoto
        ? 'Проанализируй прикреплённое фото почвы и дай агрономические рекомендации.'
        : '');
    if (!q) return;
    setChatLoading(true);
    try {
      const reply = await askDigitalSoilScientist(
        q,
        plot,
        selectedSample,
        settings,
        experienceLevel,
        attachedPhoto,
      );
      await soilDb.aiReports.put({
        id: `ai-${Date.now()}`,
        plotId: plot?.id ?? 'general',
        userId: activeUser.id,
        sampleId: selectedSample?.id,
        engine: reply.engine,
        experienceLevel,
        prompt: q,
        response: reply.text,
        photoDataUrl: attachedPhoto,
        createdAt: new Date().toISOString(),
      });
      if (!promptText) setQuestion('');
      setChatPhotoDataUrl(undefined);
      triggerBackgroundSupabaseSync();
    } finally {
      setChatLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await soilDb.settings.update('default', {
      aiProvider,
      aiApiKey: aiApiKey.trim(),
      aiBaseUrl: aiBaseUrl.trim(),
      aiModel: aiModel.trim(),
      researcherName: researcherName.trim(),
      institutionName: institutionName.trim(),
    });
    await pushProfileSettingsToSupabase({
      aiProvider,
      aiModel: aiModel.trim(),
      researcherName: researcherName.trim(),
      institutionName: institutionName.trim(),
    }).catch(() => undefined);
    setNotice('Настройки сохранены в локальной базе.');
  };

  const handleCloudSync = async () => {
    setSyncing(true);
    try {
      const res = await syncWithSupabase();
      if (!res) {
        setNotice(
          'Облачная синхронизация доступна при входе в аккаунт Supabase на Android и подключении к интернету.',
        );
      } else {
        setNotice(
          `Синхронизировано с Supabase: отправлено проб ${res.pushedSamples}, получено участков ${res.pulledPlots}, проб ${res.pulledSamples}.`,
        );
      }
    } catch (err) {
      setNotice(
        err instanceof Error
          ? `${err.message}. Приложение продолжает работать автономно.`
          : 'Облако Supabase временно недоступно.',
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleExportJson = async () => {
    const [allPlots, allSamples] = await Promise.all([
      soilDb.plots.toArray(),
      soilDb.samples.toArray(),
    ]);
    const payload = {
      exportedAt: new Date().toISOString(),
      schema: 'soilatlas-archive-v1',
      plots: allPlots,
      samples: allSamples,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `soilatlas_archive_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice('Локальный JSON-архив выгружен.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { plots?: Plot[]; samples?: SoilSample[] };
      if (!Array.isArray(parsed.plots) || !Array.isArray(parsed.samples)) {
        setNotice('Неверный формат файла архива.');
        return;
      }
      await soilDb.transaction('rw', soilDb.plots, soilDb.samples, async () => {
        if (parsed.plots && parsed.plots.length > 0) {
          await soilDb.plots.bulkPut(parsed.plots);
        }
        if (parsed.samples && parsed.samples.length > 0) {
          await soilDb.samples.bulkPut(parsed.samples);
        }
      });
      setNotice(
        `Импортировано участков: ${parsed.plots.length}, проб: ${parsed.samples.length}.`,
      );
    } catch {
      setNotice('Ошибка чтения JSON-файла.');
    } finally {
      e.target.value = '';
    }
  };

  const handleResetDemo = async () => {
    await onResetDemo();
    setNotice('Эталонный полигон п. Самарский (5 проб) восстановлен.');
  };

  return (
    <div className="space-y-5">
      {/* Screen Header (Hidden on Print) */}
      <section className="atlas-surface p-5 sm:p-6 no-print">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="specimen-line">КАМЕРАЛЬНЫЙ РЕЖИМ И ЭКСПОРТ</div>
            <h1 className="mt-1 text-2xl font-bold text-ink-primary sm:text-3xl">
              {plot?.name ?? 'Агрохимический паспорт'}
            </h1>
            <p className="mt-1 text-xs text-ink-secondary">
              {settings?.researcherName ?? 'М. А. Морозов, Д. Н. Самсонова'} ·{' '}
              {settings?.institutionName ?? 'МОУ «Самарская СОШ»'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5">
              <StatusBadge
                label={`Бонитет ${avgBonitet}/100`}
                tone={avgBonitet >= 75 ? 'ok' : avgBonitet >= 60 ? 'warn' : 'danger'}
              />
              <HelpTip topic="bonitet" />
            </div>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!plot || samples.length === 0}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-instrument bg-pine px-3.5 text-xs font-semibold text-ink-onPine disabled:opacity-40"
            >
              <FileSpreadsheet size={15} strokeWidth={1.75} />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPassport}
              disabled={!plot || samples.length === 0}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-instrument border border-hairline bg-recessed px-3.5 text-xs font-semibold text-ink-primary hover:border-pine disabled:opacity-40"
            >
              <Printer size={15} strokeWidth={1.75} />
              <span>Печать / PDF</span>
            </button>
          </div>
        </div>

        {/* Profile & 1-Click Experience Level Strip */}
        <div className="mt-4 flex flex-col gap-3 rounded-instrument border border-hairline bg-recessed p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-instrument border border-hairline bg-card text-pine">
              <UserCheck size={16} strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-ink-primary">
                {activeUser.fullName}
              </div>
              <div className="truncate font-mono text-[10px] text-ink-muted">
                {activeUser.organization} ·{' '}
                {activeUser.mode === 'supabase'
                  ? `Облако Supabase (${activeUser.email})`
                  : activeUser.mode === 'server'
                    ? 'Сервер JWT'
                    : activeUser.mode === 'guest'
                      ? 'Гостевой режим'
                      : 'Локальный профиль'}
              </div>
              {activeUser.mode === 'supabase' && (
                <div className="mt-1">
                  <StatusBadge
                    label={
                      settings?.lastSyncError
                        ? 'Ошибка облака'
                        : settings?.lastSyncAt
                          ? 'Облако подключено'
                          : 'Ожидает синхр.'
                    }
                    tone={
                      settings?.lastSyncError
                        ? 'danger'
                        : settings?.lastSyncAt
                          ? 'ok'
                          : 'warn'
                    }
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-instrument border border-hairline bg-card p-0.5">
              {LEVELS.map((lvl) => {
                const active = experienceLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onChangeExperienceLevel(lvl)}
                    className={`min-h-[32px] rounded-[4px] px-2.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-pine text-ink-onPine'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {EXPERIENCE_LEVEL_META[lvl].label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-instrument border border-hairline bg-card px-3 text-[11px] font-medium text-ink-secondary transition-colors hover:border-terracotta hover:text-terracotta"
            >
              <LogOut size={13} strokeWidth={1.75} />
              <span>
                {isNativePlatform() ? 'Выйти' : 'Очистить данные'}
              </span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-hairline pt-3">
          {(
            [
              { id: 'analytics', label: 'Аналитика и Графики', icon: BarChart3 },
              { id: 'ai', label: 'Цифровой почвовед (ИИ)', icon: Sparkles },
              { id: 'settings', label: 'Настройки и Бэкап', icon: Settings },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-instrument border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-pine bg-pine text-ink-onPine'
                    : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <Icon size={14} strokeWidth={1.75} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="mt-3 rounded-instrument border border-hairline bg-recessed px-3.5 py-2 font-mono text-xs text-ink-primary">
            {notice}
          </div>
        )}
      </section>

      {/* SUBTAB 1: Recharts Analytics (Screen) */}
      {subTab === 'analytics' && (
        <div className="space-y-5 no-print">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="atlas-surface p-5">
              <div className="specimen-line">РАСПРЕДЕЛЕНИЕ pH И ГУМУСА (%) ПО ТОЧКАМ</div>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid stroke="var(--border-hairline)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: 'var(--ink-muted)', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={{ stroke: 'var(--border-hairline)' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: 'var(--ink-muted)', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-card)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontFamily: 'JetBrains Mono',
                      }}
                    />
                    <Bar dataKey="ph" name="pH (KCl)" fill="var(--accent-pine)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="humus" name="Гумус (%)" fill="var(--accent-ochre)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="atlas-surface p-5">
              <div className="flex items-center gap-1.5">
                <div className="specimen-line">БОНИТЕТ (0–100) И ЭРОЗИОННЫЙ СМЫВ USLE (Т/ГА)</div>
                <HelpTip topic="bonitet" />
                <HelpTip topic="usle" />
              </div>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid stroke="var(--border-hairline)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: 'var(--ink-muted)', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={{ stroke: 'var(--border-hairline)' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: 'var(--ink-muted)', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-card)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontFamily: 'JetBrains Mono',
                      }}
                    />
                    <Bar dataKey="bonitet" name="Бонитет" fill="var(--accent-pine)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="usle" name="Смыв USLE (т/га)" fill="var(--accent-terracotta)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Plot-wide Summary Report */}
          <div className="atlas-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
              <div>
                <div className="specimen-line">СВОДНОЕ ЗАКЛЮЧЕНИЕ ПО ПОЛИГОНУ</div>
                <h2 className="mt-1 text-lg font-bold text-ink-primary">
                  {plotSummaryReport.headline}
                </h2>
              </div>
              <StatusBadge label={plotSummaryReport.engineBadge} tone="neutral" />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="atlas-recessed p-4">
                <div className="font-mono text-[10px] uppercase text-ink-muted">
                  ВЫЯВЛЕННЫЕ РИСКИ
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-ink-primary">
                  {plotSummaryReport.riskBullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-terracotta" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="atlas-recessed p-4">
                <div className="font-mono text-[10px] uppercase text-ink-muted">
                  МЕРОПРИЯТИЯ И СЕВООБОРОТ
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-ink-primary">
                  {plotSummaryReport.agrotechnicBullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pine" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2.5 border-t border-hairline pt-2 text-xs text-ink-secondary">
                  {plotSummaryReport.rotationSuggestion}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: Digital Soil Scientist AI + Offline Expert */}
      {subTab === 'ai' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 no-print">
          <div className="space-y-4 lg:col-span-5">
            <div className="atlas-surface p-5">
              <div className="specimen-line">КОНТЕКСТ ПРОБЫ</div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {samples.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSampleId(s.id)}
                    className={`min-h-[36px] rounded-instrument border px-2.5 font-mono text-[11px] font-medium ${
                      selectedSample?.id === s.id
                        ? 'border-pine bg-pine text-ink-onPine'
                        : 'border-hairline bg-recessed text-ink-secondary'
                    }`}
                  >
                    №{String(s.sampleNumber).padStart(2, '0')} · {s.diagnosis.soilType.split(' ')[0]}
                  </button>
                ))}
              </div>

              {sampleOfflineReport && (
                <div className="mt-4 space-y-3 border-t border-hairline pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink-primary">
                      {sampleOfflineReport.headline}
                    </span>
                    <StatusBadge
                      label={sampleOfflineReport.engineBadge}
                      tone="neutral"
                    />
                  </div>
                  <div className="space-y-1.5 text-xs text-ink-secondary">
                    {sampleOfflineReport.riskBullets.map((r) => (
                      <p key={r}>• {r}</p>
                    ))}
                  </div>
                  <div className="space-y-1.5 rounded-instrument border border-hairline bg-recessed p-3 text-xs text-ink-primary">
                    {sampleOfflineReport.agrotechnicBullets.map((a) => (
                      <p key={a}>• {a}</p>
                    ))}
                    <p className="mt-2 border-t border-hairline pt-2 text-pine">
                      {sampleOfflineReport.rotationSuggestion}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="atlas-surface flex flex-col justify-between p-5 lg:col-span-7">
            <div>
              <div className="flex items-center justify-between border-b border-hairline pb-3">
                <div>
                  <div className="specimen-line">КОНСУЛЬТАНТ ПОЧВОВЕДА</div>
                  <h2 className="mt-0.5 text-lg font-bold text-ink-primary">
                    Диалог по выбранной пробе
                  </h2>
                </div>
                <StatusBadge
                  label={
                    settings?.aiProvider !== 'offline' && settings?.aiApiKey
                      ? settings.aiProvider.toUpperCase()
                      : 'Автономный алгоритм'
                  }
                  tone="ok"
                />
              </div>

              {/* Quick Question Chips */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAskQuestion(q)}
                    className="min-h-[34px] rounded-full border border-hairline bg-recessed px-3 text-xs text-ink-secondary hover:border-pine hover:text-ink-primary"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* Chat Thread */}
              <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
                {aiHistory.length === 0 ? (
                  <div className="atlas-recessed p-4 text-xs text-ink-secondary">
                    Задайте вопрос по мелиорации, кислотности, защите от смыва или
                    подбору культур — система ответит с учётом всех параметров пробы и
                    выбранного уровня («{EXPERIENCE_LEVEL_META[experienceLevel].label}»).
                  </div>
                ) : (
                  aiHistory.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-instrument border border-hairline bg-recessed p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-ink-muted">
                        <span>
                          ЗАПРОС ИССЛЕДОВАТЕЛЯ
                          {item.experienceLevel
                            ? ` · ${EXPERIENCE_LEVEL_META[item.experienceLevel].label.toUpperCase()}`
                            : ''}
                        </span>
                        <span>{item.engine === 'offline' ? 'OFFLINE EXPERT' : item.engine.toUpperCase()}</span>
                      </div>
                      {item.photoDataUrl && (
                        <img
                          src={item.photoDataUrl}
                          alt="Прикреплённое фото почвы"
                          className="mt-2 h-28 w-44 rounded-instrument border border-hairline object-cover"
                        />
                      )}
                      <p className="mt-1.5 text-xs font-semibold text-ink-primary">
                        {item.prompt}
                      </p>
                      <div className="mt-2 whitespace-pre-line border-t border-hairline pt-2 text-xs leading-relaxed text-ink-secondary">
                        {item.response}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-4 space-y-2.5 border-t border-hairline pt-3">
              {chatPhotoDataUrl && (
                <div className="flex items-center justify-between gap-3 rounded-instrument border border-pine/40 bg-recessed p-2">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={chatPhotoDataUrl}
                      alt="Фото для ИИ-почвоведа"
                      className="h-12 w-12 rounded-[4px] border border-hairline object-cover"
                    />
                    <div>
                      <div className="font-mono text-[10px] font-semibold uppercase text-pine">
                        ФОТО ПРИКРЕПЛЕНО К ЗАПРОСУ
                      </div>
                      <div className="text-[11px] text-ink-secondary">
                        ИИ изучит снимок вместе с данными пробы
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChatPhotoDataUrl(undefined)}
                    aria-label="Убрать фото"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-instrument border border-hairline bg-card text-ink-secondary hover:text-ink-primary"
                  >
                    <X size={14} strokeWidth={1.75} />
                  </button>
                </div>
              )}

              <input
                ref={chatPhotoInputRef}
                type="file"
                accept="image/*"
                onChange={handleChatPhotoUpload}
                className="hidden"
              />

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskQuestion();
                }}
                className="flex gap-2"
              >
                <button
                  type="button"
                  onClick={() => chatPhotoInputRef.current?.click()}
                  title="Прикрепить фото почвы"
                  aria-label="Прикрепить фото почвы"
                  className="inline-flex min-h-[44px] w-[44px] shrink-0 items-center justify-center rounded-instrument border border-hairline bg-recessed text-ink-secondary transition-colors hover:border-pine hover:text-pine"
                >
                  <ImagePlus size={17} strokeWidth={1.75} />
                </button>
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Спросить про дозы удобрений, сидераты или прикрепить фото..."
                  className="min-h-[44px] flex-1 rounded-instrument border border-hairline bg-recessed px-3 text-xs text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={chatLoading || (!question.trim() && !chatPhotoDataUrl)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine disabled:opacity-40"
                >
                  <Send size={14} strokeWidth={2} />
                  <span>{chatLoading ? '...' : 'Отправить'}</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: Settings, Sync & Backup */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 no-print">
          <form onSubmit={handleSaveSettings} className="atlas-surface space-y-4 p-5">
            <div className="border-b border-hairline pb-3">
              <div className="specimen-line">НАСТРОЙКИ ИИ И РЕКВИЗИТЫ</div>
              <h2 className="mt-1 text-lg font-bold text-ink-primary">
                Провайдер анализа и авторство
              </h2>
            </div>

            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-ink-muted">
                  РЕЖИМ ИИ-ПОЧВОВЕДА И СКАНЕРА
                </span>
                <button
                  type="button"
                  onClick={() => setGuideOpen(true)}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-pine/40 bg-recessed px-2.5 py-1 text-[11px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                >
                  <HelpCircle size={12} strokeWidth={1.75} />
                  <span>Где взять ключ? (Гайд)</span>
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
                      label: 'OpenAI API / РФ',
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
                    className={`min-h-[38px] rounded-instrument border px-2 text-xs font-semibold ${
                      aiProvider === p.id
                        ? 'border-pine bg-pine text-ink-onPine'
                        : 'border-hairline bg-recessed text-ink-secondary'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {aiProvider !== 'offline' && (
              <div className="space-y-3">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="font-mono text-[10px] uppercase text-ink-muted">
                      API-КЛЮЧ
                    </label>
                    <button
                      type="button"
                      onClick={() => setGuideOpen(true)}
                      className="font-mono text-[10px] font-semibold text-pine underline"
                    >
                      Инструкция без VPN
                    </button>
                  </div>
                  <input
                    type="password"
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    placeholder="Вставьте ключ API (хранится только локально)"
                    className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed px-3 font-mono text-xs text-ink-primary focus:border-pine focus:outline-none"
                  />
                </div>
                {aiProvider !== 'gemini' && (
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                      BASE URL (OPENAI-СОВМЕСТИМЫЙ)
                    </label>
                    <input
                      type="text"
                      value={aiBaseUrl}
                      onChange={(e) => setAiBaseUrl(e.target.value)}
                      className="min-h-[40px] w-full rounded-instrument border border-hairline bg-recessed px-3 font-mono text-xs text-ink-primary focus:border-pine focus:outline-none"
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
                    className="min-h-[40px] w-full rounded-instrument border border-hairline bg-recessed px-3 font-mono text-xs text-ink-primary focus:border-pine focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  ИССЛЕДОВАТЕЛИ
                </label>
                <input
                  type="text"
                  value={researcherName}
                  onChange={(e) => setResearcherName(e.target.value)}
                  className="min-h-[40px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-xs text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-muted">
                  УЧРЕЖДЕНИЕ
                </label>
                <input
                  type="text"
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  className="min-h-[40px] w-full rounded-instrument border border-hairline bg-recessed px-3 text-xs text-ink-primary focus:border-pine focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[44px] w-full rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
            >
              Сохранить настройки
            </button>
          </form>

          <div className="space-y-4">
            <section className="atlas-surface space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="specimen-line">ОБЛАЧНАЯ СИНХРОНИЗАЦИЯ SUPABASE</div>
                <span className="font-mono text-[10px] text-ink-muted">
                  v{APP_VERSION}
                </span>
              </div>
              {!isNativePlatform() ? (
                <div className="space-y-2.5">
                  <div className="rounded-instrument border border-hairline bg-recessed p-3.5 text-xs leading-relaxed text-ink-secondary">
                    <strong className="text-ink-primary">Веб-версия:</strong>{' '}
                    работает в быстром гостевом режиме без обязательной регистрации.
                    Облачная синхронизация аккаунтов через <strong className="text-ink-primary">Supabase</strong>{' '}
                    (вход по Email и паролю, изоляция баз по <code className="font-mono">user_id</code> и перенос
                    проб между телефонами) доступна в Android-приложении (<code className="font-mono">.apk</code>).
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-ink-muted">
                    <span>СТАТУС СБОРКИ SUPABASE</span>
                    <StatusBadge
                      label={
                        isSupabaseConfigured()
                          ? 'Ключи Supabase подключены'
                          : 'Ключи не заданы'
                      }
                      tone={isSupabaseConfigured() ? 'ok' : 'warn'}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge
                      label={
                        activeUser.mode !== 'supabase'
                          ? 'Локальный режим'
                          : settings?.lastSyncError
                            ? 'Ошибка синхронизации'
                            : settings?.lastSyncAt
                              ? 'Облако Supabase: подключено'
                              : 'Готово к синхронизации'
                      }
                      tone={
                        activeUser.mode !== 'supabase'
                          ? 'warn'
                          : settings?.lastSyncError
                            ? 'danger'
                            : 'ok'
                      }
                    />
                    {activeUser.mode === 'supabase' && (
                      <span className="font-mono text-[10px] text-ink-muted">
                        Синхронизировано проб:{' '}
                        {samples.filter((s) => s.syncStatus === 'synced').length} /{' '}
                        {samples.length}
                      </span>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {activeUser.mode === 'supabase'
                      ? `Аккаунт ${activeUser.email}: пробы сохраняются локально в поле без интернета и автоматически синхронизируются с таблицами profiles, sites, samples и ai_reports в Supabase.`
                      : isSupabaseConfigured()
                        ? 'Вы находитесь в локальном гостевом режиме. Войдите в аккаунт Supabase для облачной синхронизации.'
                        : 'Ключи Supabase не заданы в сборке APK. Приложение работает автономно в локальной базе.'}
                  </p>

                  {settings?.lastSyncError && (
                    <div className="rounded-instrument border border-status-danger/50 bg-recessed px-3 py-2 font-mono text-[11px] text-status-danger">
                      Ошибка Supabase: {settings.lastSyncError}
                    </div>
                  )}

                  {settings?.lastSyncAt && (
                    <div className="font-mono text-[10px] text-ink-muted">
                      ПОСЛЕДНЯЯ СИНХРОНИЗАЦИЯ:{' '}
                      {new Date(settings.lastSyncAt).toLocaleString('ru-RU')}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleCloudSync}
                    disabled={syncing || activeUser.mode !== 'supabase'}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine disabled:opacity-40"
                  >
                    <RefreshCw size={14} strokeWidth={2} className={syncing ? 'animate-spin' : ''} />
                    <span>{syncing ? 'Синхронизация...' : 'Синхронизировать с Supabase'}</span>
                  </button>
                </>
              )}
            </section>

            <section className="atlas-surface p-5">
              <div className="border-b border-hairline pb-3">
                <div className="specimen-line">РЕЗЕРВНАЯ КОПИЯ INDEXEDDB</div>
                <h2 className="mt-1 text-base font-bold text-ink-primary">
                  JSON-архив и демо-полигон
                </h2>
              </div>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
                >
                  <Download size={15} strokeWidth={1.75} />
                  <span>Экспорт JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-instrument border border-hairline bg-recessed px-4 text-xs font-medium text-ink-primary"
                >
                  <Upload size={15} strokeWidth={1.75} />
                  <span>Импорт JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportJson}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-instrument border border-hairline bg-paper px-4 text-xs font-medium text-ink-secondary hover:border-pine hover:text-pine"
                >
                  <RotateCcw size={15} strokeWidth={1.75} />
                  <span>Загрузить демо-примеры</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* PRINT-ONLY SCIENTIFIC AGROCHEMICAL PASSPORT (@media print) */}
      <section className="hidden print:block space-y-6 text-[#111211]">
        <div className="border-b-2 border-[#111211] pb-4">
          <div className="font-mono text-[10px] uppercase tracking-widest">
            АГРОХИМИЧЕСКИЙ ПАСПОРТ ПОЧВЕННОГО УЧАСТКА · SOILATLAS
          </div>
          <h1 className="mt-1 text-2xl font-bold">{plot?.name}</h1>
          <div className="mt-1 font-mono text-xs">
            Локация: {plot?.locationLabel} · Площадь: {plot?.areaHa.toFixed(1)} га ·
            Проб: {samples.length} · Средний бонитет: {avgBonitet}/100
          </div>
          <div className="mt-1 text-xs">
            Исполнители: {settings?.researcherName ?? 'М. А. Морозов, Д. Н. Самсонова'} ·{' '}
            {settings?.institutionName ?? 'МОУ «Самарская СОШ»'}
          </div>
        </div>

        <table className="w-full border-collapse border border-[#111211] text-left text-[11px]">
          <thead>
            <tr className="bg-[#EFEFED]">
              <th className="border border-[#111211] px-2 py-1.5">№</th>
              <th className="border border-[#111211] px-2 py-1.5">Тип почвы (Докучаев)</th>
              <th className="border border-[#111211] px-2 py-1.5">pH</th>
              <th className="border border-[#111211] px-2 py-1.5">Гумус</th>
              <th className="border border-[#111211] px-2 py-1.5">A₁</th>
              <th className="border border-[#111211] px-2 py-1.5">Мехсостав</th>
              <th className="border border-[#111211] px-2 py-1.5">USLE т/га</th>
              <th className="border border-[#111211] px-2 py-1.5">Бонитет</th>
            </tr>
          </thead>
          <tbody>
            {samples.map((s) => (
              <tr key={s.id}>
                <td className="border border-[#111211] px-2 py-1 font-mono">
                  {String(s.sampleNumber).padStart(2, '0')}
                </td>
                <td className="border border-[#111211] px-2 py-1 font-semibold">
                  {s.diagnosis.soilType}
                </td>
                <td className="border border-[#111211] px-2 py-1 font-mono">
                  {s.ph.toFixed(1)}
                </td>
                <td className="border border-[#111211] px-2 py-1 font-mono">
                  {s.humusPct.toFixed(1)}%
                </td>
                <td className="border border-[#111211] px-2 py-1 font-mono">
                  {s.a1ThicknessCm} см
                </td>
                <td className="border border-[#111211] px-2 py-1">
                  {GRANULOMETRY_LABELS[s.granulometry]}
                </td>
                <td className="border border-[#111211] px-2 py-1 font-mono">
                  {s.usle.soilLossTPerHaYr.toFixed(2)}
                </td>
                <td className="border border-[#111211] px-2 py-1 font-mono">
                  {s.diagnosis.bonitetScore}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* SVG Cutaways Grid for Print */}
        <div className="grid grid-cols-3 gap-4">
          {samples.slice(0, 3).map((s) => (
            <div key={s.id} className="border border-[#D4D4D0] p-2">
              <div className="mb-1 font-mono text-[10px] font-bold">
                Проба №{String(s.sampleNumber).padStart(2, '0')} · {s.diagnosis.soilType}
              </div>
              <SoilProfileCutaway horizons={s.horizons} />
            </div>
          ))}
        </div>

        <div className="border border-[#111211] p-3 text-xs">
          <div className="font-mono text-[10px] font-bold uppercase">
            РЕКОМЕНДАЦИИ СИСТЕМЫ «ЦИФРОВОЙ ПОЧВОВЕД»
          </div>
          <p className="mt-1 font-semibold">{plotSummaryReport.headline}</p>
          <ul className="mt-1 list-disc pl-4">
            {plotSummaryReport.riskBullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
            {plotSummaryReport.agrotechnicBullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <p className="mt-1.5">{plotSummaryReport.rotationSuggestion}</p>
        </div>

        <div className="flex justify-between pt-6 font-mono text-xs">
          <span>Дата формирования: {new Date().toLocaleDateString('ru-RU')}</span>
          <span>Подпись исследователя: ______________________</span>
        </div>
      </section>

      <ApiKeyGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onApplyPreset={(preset) => {
          setAiProvider(preset.provider);
          setAiModel(preset.model);
          if (preset.baseUrl) setAiBaseUrl(preset.baseUrl);
          if (preset.provider === 'offline') {
            setAiApiKey('');
          }
        }}
      />
    </div>
  );
};
