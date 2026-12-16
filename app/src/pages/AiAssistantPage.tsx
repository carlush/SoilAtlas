import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BrainCircuit,
  Camera,
  Check,
  ChevronDown,
  FolderKanban,
  Layers,
  Paperclip,
  Send,
  Settings,
  Trash2,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  AiDisclaimerNote,
  AiMarkedBadge,
} from '@/components/brand/AiMark';
import { SoilMascot } from '@/components/brand/SoilMascot';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { HelpTip } from '@/components/help/HelpTip';
import { findMatchingGlossaryTerms } from '@/data/helpGlossary';
import { soilDb } from '@/db/soilDb';
import {
  buildAdaptiveQuickPrompts,
  type AdaptiveQuickPrompt,
} from '@/services/aiQuickPrompts';
import {
  askDigitalSoilScientist,
  type AgroChatHistoryMessage,
} from '@/services/agroChatAi';
import { useRegisterBackLayer } from '@/services/backNavigation';
import { triggerBackgroundSupabaseSync } from '@/services/supabaseSync';
import { formatDetailedError } from '@/utils/errorFormat';
import {
  AI_LEVEL_META,
  EXPERIENCE_LEVEL_META,
  resolveAiMode,
  type AiIntelligenceLevel,
  type AiReportRecord,
  type AppSettings,
  type CropRotationEntry,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
  type UserProfile,
} from '@/types/soil';

export interface AiChatDraft {
  photoDataUrl?: string;
  prompt?: string;
  attachPlotIds?: string[];
  attachSampleIds?: string[];
}

interface AiAssistantPageProps {
  plots: Plot[];
  activePlot: Plot | null;
  settings: AppSettings | undefined;
  activeUser: UserProfile;
  experienceLevel: ExperienceLevel;
  initialDraft?: AiChatDraft | null;
  onClearDraft?: () => void;
  onBack?: () => void;
  onOpenSampleInJournal: (sample: SoilSample) => void;
  onOpenSettings: () => void;
}

function resolveReportAiLevel(item: AiReportRecord): AiIntelligenceLevel {
  if (
    item.aiMode === 'light' ||
    item.aiMode === 'medium' ||
    item.aiMode === 'high'
  ) {
    return item.aiMode;
  }
  if (item.engine === 'offline') return 'light';
  if (item.thinkingMode === 'thinking') return 'high';
  return 'medium';
}

const AI_LEVEL_OPTIONS: Array<{
  id: AiIntelligenceLevel;
  label: string;
  caption: string;
}> = [
  {
    id: 'light',
    label: AI_LEVEL_META.light.label,
    caption: 'Локальный алгоритм · работает без интернета',
  },
  {
    id: 'medium',
    label: AI_LEVEL_META.medium.label,
    caption: 'Облачный анализ · быстрый ответ без задержек',
  },
  {
    id: 'high',
    label: AI_LEVEL_META.high.label,
    caption: 'Глубокий анализ · сложные расчёты и ход рассуждений',
  },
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

// Adaptive quick prompt generation moved to '@/services/aiQuickPrompts'

export const AiAssistantPage: React.FC<AiAssistantPageProps> = ({
  plots,
  activePlot,
  settings,
  activeUser,
  experienceLevel,
  initialDraft,
  onClearDraft,
  onBack,
  onOpenSampleInJournal,
  onOpenSettings,
}) => {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const [question, setQuestion] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [attachedPlotIds, setAttachedPlotIds] = useState<string[]>([]);
  const [attachedSampleIds, setAttachedSampleIds] = useState<string[]>([]);
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [aiMode, setAiMode] = useState<AiIntelligenceLevel>(() => resolveAiMode(settings));
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setAiMode(resolveAiMode(settings));
  }, [settings?.aiMode, settings?.aiProvider, settings?.aiModeManualOffline]);

  const handleSelectAiMode = async (nextMode: AiIntelligenceLevel) => {
    setAiMode(nextMode);
    try {
      await soilDb.settings.update('default', {
        aiMode: nextMode,
        aiProvider: nextMode === 'light' ? 'offline' : 'gemini',
        aiModeManualOffline: nextMode === 'light',
      });
      triggerBackgroundSupabaseSync();
    } catch (err) {
      console.warn(
        '[ИИ-Почвовед] Не удалось сохранить выбранный уровень:',
        formatDetailedError(err),
      );
    }
  };

  useRegisterBackLayer(
    attachModalOpen,
    () => setAttachModalOpen(false),
    'ai-attach-modal',
  );

  useEffect(() => {
    if (!attachModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAttachModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attachModalOpen]);

  useEffect(() => {
    if (!initialDraft) return;
    if (initialDraft.prompt) {
      setQuestion(initialDraft.prompt);
    }
    if (initialDraft.photoDataUrl) {
      setPhotoDataUrl(initialDraft.photoDataUrl);
    }
    if (initialDraft.attachPlotIds) {
      setAttachedPlotIds(initialDraft.attachPlotIds);
    }
    if (initialDraft.attachSampleIds) {
      setAttachedSampleIds(initialDraft.attachSampleIds);
    }
    onClearDraft?.();
  }, [initialDraft, onClearDraft]);

  const plotIdsKey = plots.map((p) => p.id).join(',');

  const allUserSamples = useLiveQuery(
    async () => {
      const rows = await soilDb.samples.orderBy('sampleNumber').toArray();
      const plotSet = new Set(plots.map((p) => p.id));
      return rows.filter(
        (s) =>
          (plotSet.size > 0 && plotSet.has(s.plotId)) ||
          s.userId === activeUser.id,
      );
    },
    [plotIdsKey, activeUser.id],
    [] as SoilSample[],
  );

  const aiHistory = useLiveQuery(
    async () => {
      const rows = await soilDb.aiReports.orderBy('createdAt').toArray();
      return rows.filter(
        (r) => !r.userId || r.userId === activeUser.id,
      );
    },
    [activeUser.id],
    [] as AiReportRecord[],
  );

  const allPlotRotations = useLiveQuery(
    async () => {
      const targetPlotIds = new Set<string>(
        attachedPlotIds.length > 0
          ? attachedPlotIds
          : activePlot
            ? [activePlot.id]
            : plots.map((p) => p.id),
      );
      if (targetPlotIds.size === 0) return [] as CropRotationEntry[];
      const rows = await soilDb.cropRotations.toArray();
      return rows.filter((r) => targetPlotIds.has(r.plotId));
    },
    [attachedPlotIds.join(','), activePlot?.id, plotIdsKey],
    [] as CropRotationEntry[],
  );

  const plotMap = useMemo(
    () => new Map(plots.map((p) => [p.id, p])),
    [plots],
  );
  const sampleMap = useMemo(
    () => new Map(allUserSamples.map((s) => [s.id, s])),
    [allUserSamples],
  );

  const attachedPlots = useMemo(
    () =>
      attachedPlotIds
        .map((id) => plotMap.get(id))
        .filter((p): p is Plot => Boolean(p)),
    [attachedPlotIds, plotMap],
  );

  const attachedSamples = useMemo(
    () =>
      attachedSampleIds
        .map((id) => sampleMap.get(id))
        .filter((s): s is SoilSample => Boolean(s)),
    [attachedSampleIds, sampleMap],
  );

  const quickPrompts = useMemo(
    () =>
      buildAdaptiveQuickPrompts({
        level: experienceLevel,
        attachedPlots,
        attachedSamples,
        availableSamples: allUserSamples,
        activePlot,
        hasPhoto: Boolean(photoDataUrl),
        history: aiHistory,
      }),
    [
      experienceLevel,
      attachedPlots,
      attachedSamples,
      allUserSamples,
      activePlot,
      photoDataUrl,
      aiHistory,
    ],
  );

  const groupedSamplesByPlot = useMemo(() => {
    const groups: Array<{ plotId: string; plotName: string; items: SoilSample[] }> = [];
    const grouped = new Map<string, SoilSample[]>();
    allUserSamples.forEach((s) => {
      const list = grouped.get(s.plotId) ?? [];
      list.push(s);
      grouped.set(s.plotId, list);
    });
    plots.forEach((p) => {
      const items = grouped.get(p.id) ?? [];
      if (items.length > 0) {
        groups.push({ plotId: p.id, plotName: p.name, items });
        grouped.delete(p.id);
      }
    });
    grouped.forEach((items, pid) => {
      groups.push({ plotId: pid, plotName: 'Другие пробы', items });
    });
    return groups;
  }, [allUserSamples, plots]);

  const handleTogglePlotAttachment = (plotId: string) => {
    setAttachedPlotIds((prev) =>
      prev.includes(plotId) ? prev.filter((id) => id !== plotId) : [...prev, plotId],
    );
  };

  const handleToggleSampleAttachment = (sampleId: string) => {
    setAttachedSampleIds((prev) =>
      prev.includes(sampleId)
        ? prev.filter((id) => id !== sampleId)
        : [...prev, sampleId],
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeChatPhoto(file);
      if (resized) {
        setPhotoDataUrl(resized);
      }
    } catch (err) {
      setNotice(
        `Не удалось обработать фотографию: ${formatDetailedError(err, 'Ошибка декодирования изображения')}`,
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSend = async (
    overridePrompt?: string,
    overridePlots?: Plot[],
    overrideSamples?: SoilSample[],
  ) => {
    const rawPrompt = (overridePrompt ?? question).trim();
    const attachedPhoto = photoDataUrl;
    const effectivePrompt =
      rawPrompt ||
      (attachedPhoto
        ? 'Проанализируй прикреплённое фото почвы и дай агрономические рекомендации.'
        : '');
    if (!effectivePrompt || loading) return;

    const effectivePlots = overridePlots ?? attachedPlots;
    const effectiveSamples = overrideSamples ?? attachedSamples;

    const summaryLabels: string[] = [
      ...effectivePlots.map((p) => `Участок: ${p.name}`),
      ...effectiveSamples.map(
        (s) =>
          `Проба №${String(s.sampleNumber).padStart(2, '0')} (pH ${s.ph.toFixed(1)}, гумус ${s.humusPct.toFixed(1)}%)`,
      ),
    ];

    const recentHistory: AgroChatHistoryMessage[] = [];
    aiHistory.slice(-6).forEach((entry) => {
      if (entry.prompt?.trim()) {
        recentHistory.push({ role: 'user', text: entry.prompt.trim() });
      }
      if (entry.response?.trim()) {
        recentHistory.push({ role: 'model', text: entry.response.trim() });
      }
    });

    setLoading(true);
    setNotice(null);
    try {
      const primaryPlot = effectivePlots[0] ?? null;
      const primarySample = effectiveSamples[0] ?? null;
      const reply = await askDigitalSoilScientist(
        effectivePrompt,
        primaryPlot,
        primarySample,
        settings,
        experienceLevel,
        attachedPhoto,
        {
          plots: effectivePlots,
          samples: effectiveSamples,
          rotations: allPlotRotations.filter(
            (r) =>
              effectivePlots.length === 0 ||
              effectivePlots.some((p) => p.id === r.plotId),
          ),
          history: recentHistory,
        },
        aiMode,
      );

      await soilDb.aiReports.put({
        id: `ai-${Date.now()}`,
        plotId: primaryPlot?.id ?? primarySample?.plotId ?? activePlot?.id ?? 'general',
        userId: activeUser.id,
        sampleId: primarySample?.id,
        attachedPlotIds: effectivePlots.map((p) => p.id),
        attachedSampleIds: effectiveSamples.map((s) => s.id),
        attachedSummaryLabels: summaryLabels,
        engine: reply.engine,
        aiMode: reply.aiMode,
        experienceLevel,
        thinkingMode: reply.thinkingMode,
        thoughts: reply.thoughts,
        prompt: effectivePrompt,
        response: reply.text,
        photoDataUrl: attachedPhoto,
        createdAt: new Date().toISOString(),
      });

      if (reply.fallbackNotice) {
        setNotice(reply.fallbackNotice);
      }

      if (!overridePrompt) setQuestion('');
      setPhotoDataUrl(undefined);
      triggerBackgroundSupabaseSync();
      window.setTimeout(() => {
        threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 60);
    } catch (err) {
      console.warn(
        '[ИИ-Почвовед] Ошибка выполнения запроса:',
        formatDetailedError(err),
      );
      setNotice('Что-то пошло не так с моделью — применён быстрый режим.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickPromptClick = async (chip: AdaptiveQuickPrompt) => {
    if (loading) return;
    let nextPlotIds = attachedPlotIds;
    let nextPlots = attachedPlots;
    if (chip.autoAttachPlotIds && chip.autoAttachPlotIds.length > 0) {
      nextPlotIds = Array.from(new Set([...attachedPlotIds, ...chip.autoAttachPlotIds]));
      nextPlots = nextPlotIds
        .map((id) => plotMap.get(id))
        .filter((p): p is Plot => Boolean(p));
      setAttachedPlotIds(nextPlotIds);
    }

    let nextSampleIds = attachedSampleIds;
    let nextSamples = attachedSamples;
    if (chip.autoAttachSampleIds && chip.autoAttachSampleIds.length > 0) {
      nextSampleIds = Array.from(new Set([...attachedSampleIds, ...chip.autoAttachSampleIds]));
      nextSamples = nextSampleIds
        .map((id) => sampleMap.get(id))
        .filter((s): s is SoilSample => Boolean(s));
      setAttachedSampleIds(nextSampleIds);
    }

    await handleSend(chip.prompt, nextPlots, nextSamples);
  };

  const handleClearHistory = async () => {
    try {
      const toDelete = aiHistory.map((item) => item.id);
      if (toDelete.length > 0) {
        await soilDb.aiReports.bulkDelete(toDelete);
      }
      setClearConfirmOpen(false);
      setNotice('История диалога с ИИ очищена.');
    } catch (err) {
      setNotice(
        `Не удалось очистить историю ИИ: ${formatDetailedError(err)}`,
      );
    }
  };

  const providerBadgeLabel = `ИИ-Почвовед · ${AI_LEVEL_META[aiMode].label}`;
  const isCloudAiSelected = AI_LEVEL_META[aiMode].isCloud;

  return (
    <div className="space-y-4">
      {/* Header Surface */}
      <section className="atlas-surface min-w-0 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Вернуться назад"
                className="mt-0.5 inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-2.5 text-xs font-semibold text-ink-primary transition-colors hover:border-pine"
              >
                <ArrowLeft size={15} strokeWidth={2} className="shrink-0 text-pine" />
                <span>Назад</span>
              </button>
            )}
            <SoilMascot mood={loading ? 'hint' : 'greet'} size={44} />
            <div className="min-w-0 flex-1">
              <div className="specimen-line">ПОЧВОВЕД · АГРОНОМИЧЕСКИЙ АССИСТЕНТ</div>
              <h1 className="mt-0.5 break-words text-xl font-bold text-ink-primary sm:text-2xl">
                ИИ-Почвовед
              </h1>
              <p className="mt-0.5 break-words text-xs text-ink-secondary">
                Анализ почв, подбор культур, удобрения и защита от эрозии · стиль: «
                {EXPERIENCE_LEVEL_META[experienceLevel].label}»
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={providerBadgeLabel}
              tone={isCloudAiSelected ? 'ok' : 'neutral'}
            />
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-medium text-ink-primary hover:border-pine/60"
            >
              <Settings size={13} strokeWidth={1.75} className="shrink-0 text-pine" />
              <span>Настроить ИИ</span>
            </button>

            {aiHistory.length > 0 && !clearConfirmOpen && (
              <button
                type="button"
                onClick={() => setClearConfirmOpen(true)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-medium text-ink-secondary hover:border-terracotta hover:text-terracotta"
              >
                <Trash2 size={13} strokeWidth={1.75} className="shrink-0" />
                <span>Очистить историю</span>
              </button>
            )}
          </div>
        </div>

        {clearConfirmOpen && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-instrument border border-terracotta/50 bg-recessed px-3.5 py-2.5 text-xs">
            <span className="min-w-0 flex-1 font-medium text-ink-primary">
              Удалить все сохранённые сообщения ({aiHistory.length}) без возможности восстановления?
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="min-h-[34px] shrink-0 rounded-instrument border border-hairline bg-card px-3 font-medium text-ink-secondary"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleClearHistory}
                className="min-h-[34px] shrink-0 rounded-instrument bg-terracotta px-3 font-semibold text-white"
              >
                Подтвердить очистку
              </button>
            </div>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-instrument border border-status-warn/45 bg-recessed px-3 py-2 font-mono text-xs text-ink-primary"
          >
            <AlertCircle size={14} strokeWidth={2} className="mt-0.5 shrink-0 text-status-warn" />
            <span className="min-w-0 break-words">{notice}</span>
          </div>
        )}
      </section>

      {/* Main Chat Container */}
      <section className="atlas-surface flex min-w-0 flex-col overflow-hidden p-4 sm:p-5">
        {/* Conversation History or Empty Welcome */}
        <div className="max-h-[54dvh] min-h-[240px] space-y-4 overflow-y-auto overflow-x-hidden pr-1">
          {aiHistory.length === 0 ? (
            <div className="atlas-recessed space-y-3 p-4 sm:p-5">
              <div className="flex items-center gap-2.5 text-sm font-bold text-ink-primary">
                <SoilMascot mood="greet" size={38} />
                <span>Привет! Я — Почвовед</span>
              </div>
              <p className="text-xs leading-relaxed text-ink-secondary">
                Помогу разобрать плодородие земли, подобрать культуры и рассчитать дозы удобрений.
                Прикрепите участок, 1 или несколько проб либо фото почвы: даже офлайн сравню{' '}
                <HelpTip topic="ph" inlineText="кислотность pH" />,{' '}
                <HelpTip topic="humus" inlineText="гумус" />,{' '}
                <HelpTip topic="usle" inlineText="риск смыва USLE" /> и посчитаю граммы{' '}
                <HelpTip topic="lime_dolomite" inlineText="доломитовой муки" /> и{' '}
                <HelpTip topic="npk" inlineText="NPK" /> на сотку и грядку 3×1 м.
              </p>

              {activePlot && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!attachedPlotIds.includes(activePlot.id)) {
                        setAttachedPlotIds((prev) => [...prev, activePlot.id]);
                      }
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-instrument border border-pine bg-card px-3 py-1.5 text-left text-xs font-medium text-pine hover:bg-pine hover:text-ink-onPine"
                  >
                    <FolderKanban size={14} strokeWidth={1.8} className="shrink-0" />
                    <span>Прикрепить участок «{activePlot.name}»</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            aiHistory.map((item) => {
              const linkedSampleIds =
                item.attachedSampleIds && item.attachedSampleIds.length > 0
                  ? item.attachedSampleIds
                  : item.sampleId
                    ? [item.sampleId]
                    : [];
              const linkedSamples = linkedSampleIds
                .map((id) => sampleMap.get(id))
                .filter((s): s is SoilSample => Boolean(s));

              const linkedPlotIds = item.attachedPlotIds ?? [];
              const linkedPlots = linkedPlotIds
                .map((id) => plotMap.get(id))
                .filter((p): p is Plot => Boolean(p));

              return (
                <article
                  key={item.id}
                  className="min-w-0 space-y-2.5 border-b border-hairline pb-4 last:border-b-0 last:pb-0"
                >
                  {/* User Bubble */}
                  <div className="ml-auto max-w-[94%] min-w-0 overflow-hidden rounded-sheet border border-pine/30 bg-recessed p-3.5 sm:max-w-[82%]">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-ink-muted">
                      <span>ВЫ</span>
                      <span className="shrink-0">
                        {new Date(item.createdAt).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {(linkedPlots.length > 0 || linkedSamples.length > 0) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {linkedPlots.map((p) => (
                          <span
                            key={`p-${p.id}`}
                            className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[4px] border border-hairline bg-card px-2 py-0.5 font-mono text-[10px] text-ink-secondary"
                          >
                            <FolderKanban size={10} className="shrink-0" />
                            <span className="min-w-0 truncate">{p.name}</span>
                          </span>
                        ))}
                        {linkedSamples.map((s) => (
                          <button
                            key={`s-${s.id}`}
                            type="button"
                            onClick={() => onOpenSampleInJournal(s)}
                            className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[4px] border border-pine/45 bg-card px-2 py-0.5 font-mono text-[10px] font-semibold text-pine hover:bg-pine hover:text-ink-onPine"
                            title="Открыть пробу в журнале"
                          >
                            <Layers size={10} className="shrink-0" />
                            <span className="min-w-0 truncate">
                              Проба №{String(s.sampleNumber).padStart(2, '0')} · pH{' '}
                              {s.ph.toFixed(1)}
                            </span>
                            <ArrowUpRight size={10} className="shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}

                    {item.photoDataUrl && (
                      <img
                        src={item.photoDataUrl}
                        alt="Прикреплённое фото почвы"
                        className="mt-2 h-24 w-32 max-w-full rounded-instrument border border-hairline object-cover"
                      />
                    )}

                    <p className="mt-2 break-words text-xs font-semibold text-ink-primary sm:text-sm">
                      {item.prompt}
                    </p>
                  </div>

                  {/* Assistant Bubble */}
                  <div className="mr-auto max-w-[96%] min-w-0 overflow-hidden rounded-sheet border border-hairline bg-card p-3.5 sm:max-w-[88%]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-pine">
                          <SoilMascot mood="hint" size={22} animate={false} />
                          <span className="truncate">
                            ИИ-Почвовед · {AI_LEVEL_META[resolveReportAiLevel(item)].label}
                          </span>
                        </span>
                        <AiMarkedBadge />
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                        {EXPERIENCE_LEVEL_META[item.experienceLevel ?? experienceLevel].label}
                      </span>
                    </div>

                    {item.thoughts && item.thoughts.trim().length > 0 && (
                      <div className="mt-2.5 rounded-instrument border border-hairline bg-recessed">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedThoughts((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }))
                          }
                          aria-expanded={Boolean(expandedThoughts[item.id])}
                          className="flex min-h-[34px] w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px] font-semibold text-ink-secondary transition-colors hover:text-ink-primary"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <BrainCircuit size={13} strokeWidth={1.85} className="shrink-0 text-pine" />
                            <span>
                              {expandedThoughts[item.id]
                                ? 'Скрыть ход рассуждений'
                                : 'Показать ход рассуждений'}
                            </span>
                          </span>
                          <ChevronDown
                            size={14}
                            strokeWidth={1.75}
                            className={`shrink-0 text-ink-muted transition-transform ${
                              expandedThoughts[item.id] ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {expandedThoughts[item.id] && (
                          <div className="border-t border-hairline px-3 py-2.5 whitespace-pre-line break-words text-[11px] leading-relaxed text-ink-secondary">
                            {item.thoughts}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 whitespace-pre-line break-words text-xs leading-relaxed text-ink-primary sm:text-[13px]">
                      {item.response}
                    </div>
                    <AiDisclaimerNote compact className="mt-2.5" />
                    {(() => {
                      const detectedTerms = findMatchingGlossaryTerms(
                        `${item.prompt}\n${item.response}`,
                        8,
                      );
                      if (detectedTerms.length === 0) return null;
                      return (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
                          <span className="shrink-0 font-mono text-[10px] uppercase text-ink-muted">
                            ТЕРМИНЫ:
                          </span>
                          {detectedTerms.map((term) => (
                            <HelpTip
                              key={term.id}
                              topic={term.id}
                              inlineText={term.term}
                            />
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </article>
              );
            })
          )}
          {loading && (
            <div className="mr-auto flex max-w-[90%] items-center gap-2.5 rounded-sheet border border-hairline bg-card px-3.5 py-2.5 text-xs text-ink-secondary">
              <SoilMascot mood="hint" size={24} />
              <span>
                {aiMode === 'high'
                  ? 'Думает...'
                  : aiMode === 'light'
                    ? 'Считает...'
                    : 'Анализирует...'}
              </span>
            </div>
          )}
          <div ref={threadEndRef} />
        </div>

        {/* Attached Context Chips Bar */}
        {(attachedPlots.length > 0 ||
          attachedSamples.length > 0 ||
          photoDataUrl) && (
          <div className="mt-4 flex min-w-0 flex-wrap items-center gap-1.5 border-t border-hairline pt-3">
            <span className="shrink-0 font-mono text-[10px] uppercase text-ink-muted">
              КОНТЕКСТ:
            </span>
            {attachedPlots.map((p) => (
              <span
                key={`chip-p-${p.id}`}
                className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-hairline bg-recessed px-2.5 py-1 text-[11px] font-medium text-ink-primary"
              >
                <FolderKanban size={11} className="shrink-0 text-pine" />
                <span className="min-w-0 truncate">{p.name}</span>
                <button
                  type="button"
                  onClick={() => handleTogglePlotAttachment(p.id)}
                  aria-label={`Убрать участок ${p.name}`}
                  className="shrink-0 text-ink-muted hover:text-terracotta"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            {attachedSamples.map((s) => (
              <span
                key={`chip-s-${s.id}`}
                className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-pine/45 bg-recessed px-2.5 py-1 font-mono text-[11px] font-medium text-ink-primary"
              >
                <Layers size={11} className="shrink-0 text-pine" />
                <span className="shrink-0">№{String(s.sampleNumber).padStart(2, '0')}</span>
                <button
                  type="button"
                  onClick={() => handleToggleSampleAttachment(s.id)}
                  aria-label={`Убрать пробу №${s.sampleNumber}`}
                  className="shrink-0 text-ink-muted hover:text-terracotta"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            {photoDataUrl && (
              <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-pine/45 bg-recessed px-2 py-0.5 text-[11px] text-ink-primary">
                <img
                  src={photoDataUrl}
                  alt="Миниатюра фото"
                  className="h-5 w-5 shrink-0 rounded-full object-cover"
                />
                <span className="truncate">Фото почвы</span>
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(undefined)}
                  aria-label="Удалить прикреплённое фото"
                  className="shrink-0 text-ink-muted hover:text-terracotta"
                >
                  <X size={12} />
                </button>
              </span>
            )}
          </div>
        )}

        {/* Dynamic Quick Prompt Chips */}
        <div className="mt-3 min-w-0 border-t border-hairline pt-3">
          <div className="mb-2 flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
            <span>
              {aiHistory.length > 0
                ? 'Уточняющие вопросы по диалогу'
                : 'Подсказки для старта'}
            </span>
            <span>{quickPrompts.length}</span>
          </div>
          <div className="flex min-w-0 flex-nowrap gap-1.5 overflow-x-auto pb-1.5 snap-x snap-mandatory sm:flex-wrap sm:overflow-visible sm:pb-0">
            {quickPrompts.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => void handleQuickPromptClick(chip)}
                disabled={loading}
                className="min-h-[34px] shrink-0 snap-start rounded-full border border-hairline bg-recessed px-3 py-1.5 text-left text-[11px] leading-snug whitespace-nowrap text-ink-secondary transition-colors hover:border-pine hover:text-ink-primary disabled:opacity-50 sm:max-w-full sm:shrink sm:whitespace-normal"
              >
                {chip.prompt}
              </button>
            ))}
          </div>
        </div>

        {/* AI Mode Switcher + Composer Form */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
          <div
            className="inline-flex rounded-instrument border border-hairline bg-recessed p-0.5"
            role="radiogroup"
            aria-label="Режим работы ИИ-Почвоведа"
          >
            {AI_LEVEL_OPTIONS.map((opt) => {
              const selected = aiMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => void handleSelectAiMode(opt.id)}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-[4px] px-2.5 text-[11px] font-semibold transition-colors ${
                    selected
                      ? 'bg-pine text-ink-onPine'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {opt.id === 'light' && (
                    <WifiOff size={12} strokeWidth={2} className="shrink-0" />
                  )}
                  {opt.id === 'medium' && (
                    <Zap size={12} strokeWidth={2} className="shrink-0" />
                  )}
                  {opt.id === 'high' && (
                    <BrainCircuit size={12} strokeWidth={2} className="shrink-0" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[10px] text-ink-muted">
            {AI_LEVEL_OPTIONS.find((o) => o.id === aiMode)?.caption}
          </span>
        </div>

        {/* Composer Form */}
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePhotoUpload}
          />
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Вопрос по участку, сравнению проб или удобрениям..."
            className="min-h-[44px] w-full min-w-0 rounded-instrument border border-hairline bg-recessed px-3 text-xs text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none sm:order-2 sm:flex-1 sm:text-sm"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 sm:contents">
            <button
              type="button"
              onClick={() => setAttachModalOpen(true)}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-semibold text-ink-primary hover:border-pine sm:order-1 sm:min-h-[44px]"
            >
              <Paperclip size={14} strokeWidth={1.8} className="shrink-0 text-pine" />
              <span>+ Прикрепить</span>
              {(attachedPlots.length > 0 ||
                attachedSamples.length > 0 ||
                Boolean(photoDataUrl)) && (
                <span className="shrink-0 rounded-full bg-pine px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-onPine">
                  {attachedPlots.length +
                    attachedSamples.length +
                    (photoDataUrl ? 1 : 0)}
                </span>
              )}
            </button>

          <button
            type="submit"
            disabled={loading || (!question.trim() && !photoDataUrl)}
            className="inline-flex min-h-[42px] shrink-0 scroll-mb-24 items-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine disabled:opacity-40 sm:order-3 sm:min-h-[44px]"
          >
              <Send size={14} strokeWidth={2} className="shrink-0" />
              <span>
                {loading
                  ? aiMode === 'high'
                    ? 'Думает...'
                    : aiMode === 'light'
                      ? 'Считает...'
                      : 'Анализ...'
                  : 'Отправить'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Attachment Selector Modal */}
      {attachModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[75] flex items-end justify-center bg-black/60 p-3 sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setAttachModalOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-attach-title"
          >
            <div className="flex max-h-[86dvh] w-full max-w-lg min-w-0 flex-col overflow-hidden rounded-sheet border border-hairline bg-card">
              <div className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="min-w-0 flex-1">
                  <div className="specimen-line">КОНТЕКСТ ДЛЯ ИИ-АНАЛИЗА</div>
                  <h2
                    id="ai-attach-title"
                    className="mt-1 break-words text-lg font-bold text-ink-primary"
                  >
                    Прикрепить данные к вопросу
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachModalOpen(false)}
                  aria-label="Закрыть окно выбора"
                  className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-instrument border border-hairline bg-recessed text-ink-secondary"
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
                {/* Photo Attachment */}
                <div>
                  <div className="mb-2 font-mono text-[10px] uppercase text-ink-muted">
                    ФОТОГРАФИЯ ПОЧВЫ (ДО 800 PX)
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-instrument border border-hairline bg-recessed px-3.5 text-xs font-medium text-ink-primary hover:border-pine"
                    >
                      <Camera size={14} className="text-pine" />
                      <span>
                        {photoDataUrl ? 'Заменить фото' : 'Выбрать фото с устройства'}
                      </span>
                    </button>
                    {photoDataUrl && (
                      <div className="flex items-center gap-2">
                        <img
                          src={photoDataUrl}
                          alt="Предпросмотр фото"
                          className="h-10 w-12 rounded-[4px] border border-hairline object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPhotoDataUrl(undefined)}
                          className="text-xs text-terracotta underline"
                        >
                          Убрать
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Plots Checklist */}
                <div>
                  <div className="mb-2 font-mono text-[10px] uppercase text-ink-muted">
                    УЧАСТКИ ({plots.length})
                  </div>
                  {plots.length === 0 ? (
                    <div className="atlas-recessed p-3 text-xs text-ink-muted">
                      Пока нет созданных участков.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {plots.map((p) => {
                        const checked = attachedPlotIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleTogglePlotAttachment(p.id)}
                            className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-instrument border px-3 py-2 text-left text-xs ${
                              checked
                                ? 'border-pine bg-recessed text-ink-primary'
                                : 'border-hairline bg-card text-ink-secondary hover:text-ink-primary'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-semibold">{p.name}</div>
                              <div className="truncate font-mono text-[10px] text-ink-muted">
                                {p.locationLabel} · {p.areaHa.toFixed(1)} га
                              </div>
                            </div>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border ${
                                checked
                                  ? 'border-pine bg-pine text-ink-onPine'
                                  : 'border-hairline bg-recessed'
                              }`}
                            >
                              {checked && <Check size={12} strokeWidth={2.5} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Samples Checklist Grouped by Plot */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-ink-muted">
                      ПРОБЫ И РАЗРЕЗЫ ({allUserSamples.length})
                    </span>
                    {attachedSampleIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAttachedSampleIds([])}
                        className="font-mono text-[10px] text-terracotta underline"
                      >
                        Сбросить ({attachedSampleIds.length})
                      </button>
                    )}
                  </div>
                  {groupedSamplesByPlot.length === 0 ? (
                    <div className="atlas-recessed p-3 text-xs text-ink-muted">
                      Добавьте хотя бы 1 пробу, чтобы прикрепить её к вопросу или
                      сравнить с другими точками.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {groupedSamplesByPlot.map((group) => (
                        <div key={group.plotId} className="space-y-1.5">
                          <div className="font-mono text-[10px] font-semibold text-ink-muted">
                            {group.plotName}
                          </div>
                          {group.items.map((s) => {
                            const checked = attachedSampleIds.includes(s.id);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => handleToggleSampleAttachment(s.id)}
                                className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-instrument border px-3 py-2 text-left text-xs ${
                                  checked
                                    ? 'border-pine bg-recessed text-ink-primary'
                                    : 'border-hairline bg-card text-ink-secondary hover:text-ink-primary'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-semibold">
                                    Проба №{String(s.sampleNumber).padStart(2, '0')} ·{' '}
                                    {s.diagnosis.soilType}
                                  </div>
                                  <div className="truncate font-mono text-[10px] text-ink-muted">
                                    pH {s.ph.toFixed(1)} · гумус {s.humusPct.toFixed(1)}% · бонитет{' '}
                                    {s.diagnosis.bonitetScore}/100
                                  </div>
                                </div>
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border ${
                                    checked
                                      ? 'border-pine bg-pine text-ink-onPine'
                                      : 'border-hairline bg-recessed'
                                  }`}
                                >
                                  {checked && <Check size={12} strokeWidth={2.5} />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div
                className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline bg-card px-4 py-3 sm:px-5"
                style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}
              >
                <button
                  type="button"
                  onClick={() => setAttachModalOpen(false)}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine"
                >
                  Готово (выбрано{' '}
                  {attachedPlots.length +
                    attachedSamples.length +
                    (photoDataUrl ? 1 : 0)}
                  )
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
