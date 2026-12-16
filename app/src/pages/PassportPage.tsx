import React, { useMemo, useState } from 'react';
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
  FileSpreadsheet,
  LogOut,
  Printer,
  Settings,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  AiDisclaimerNote,
  AiMarkedBadge,
  formatSoilTypeDisplay,
  isAutoDiagnosis,
} from '@/components/brand/AiMark';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { APP_VERSION } from '@/config/appVersion';
import { HelpTip } from '@/components/help/HelpTip';
import { PlotRotationPanel } from '@/components/passport/PlotRotationPanel';
import { PlotSharingPanel } from '@/components/passport/PlotSharingPanel';
import { SoilProfileCutaway } from '@/components/instruments/SoilProfileCutaway';
import { findMatchingGlossaryTerms } from '@/data/helpGlossary';
import { formatA1Caption } from '@/science/horizonUtils';
import { generateOfflinePlotSummary } from '@/science/offlineAgroExpert';
import { exportAgrochemicalPassportExcel } from '@/services/excelExport';
import { isNativePlatform } from '@/services/supabaseClient';
import {
  EXPERIENCE_LEVEL_META,
  GRANULOMETRY_LABELS,
  PLOT_ROLE_META,
  type AppSettings,
  type CropRotationEntry,
  type ExperienceLevel,
  type Plot,
  type SoilSample,
  type UserProfile,
} from '@/types/soil';

interface PassportPageProps {
  plot: Plot | null;
  samples: SoilSample[];
  rotations?: CropRotationEntry[];
  settings: AppSettings | undefined;
  activeUser: UserProfile;
  experienceLevel: ExperienceLevel;
  onChangeExperienceLevel: (level: ExperienceLevel) => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenAiAssistant: (plotId?: string) => void;
  onOpenSettings: () => void;
  onSelectPlot?: (plotId: string) => void;
}

const LEVELS: ExperienceLevel[] = ['beginner', 'hobbyist', 'pro'];

export const PassportPage: React.FC<PassportPageProps> = ({
  plot,
  samples,
  rotations = [],
  settings,
  activeUser,
  experienceLevel,
  onChangeExperienceLevel,
  onLogout,
  onOpenAiAssistant,
  onOpenSettings,
  onSelectPlot,
}) => {
  const [notice, setNotice] = useState<string | null>(null);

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

  const handleExportExcel = () => {
    if (!plot) return;
    exportAgrochemicalPassportExcel(plot, samples, settings);
    setNotice('Выгружен 4-листовой файл Excel (.xlsx).');
  };

  const handlePrintPassport = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Screen Header (Hidden on Print) */}
      <section className="atlas-surface p-5 sm:p-6 no-print">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="specimen-line">КАМЕРАЛЬНЫЙ РЕЖИМ И ЭКСПОРТ</span>
              {plot?.sharedRole && (
                <StatusBadge
                  label={`Общий · ${PLOT_ROLE_META[plot.sharedRole].label}`}
                  tone={plot.sharedRole === 'editor' ? 'ok' : 'warn'}
                />
              )}
            </div>
            <h1 className="mt-1 break-words text-2xl font-bold text-ink-primary sm:text-3xl">
              {plot?.name ?? 'Агрохимический паспорт'}
            </h1>
            <p className="mt-1 break-words text-xs text-ink-secondary">
              {settings?.researcherName ?? 'М. А. Морозов, Д. Н. Самсонова'} ·{' '}
              {settings?.institutionName ?? 'МОУ «Самарская СОШ»'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex shrink-0 items-center gap-1.5">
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
              className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-instrument bg-pine px-3.5 text-xs font-semibold text-ink-onPine disabled:opacity-40"
            >
              <FileSpreadsheet size={15} strokeWidth={1.75} className="shrink-0" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPassport}
              disabled={!plot || samples.length === 0}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-instrument border border-hairline bg-recessed px-3.5 text-xs font-semibold text-ink-primary hover:border-pine disabled:opacity-40"
            >
              <Printer size={15} strokeWidth={1.75} className="shrink-0" />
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
                  ? `Облачный аккаунт (${activeUser.email})`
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
            <div className="flex max-w-full items-center overflow-x-auto rounded-instrument border border-hairline bg-card p-0.5">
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

        {/* Quick Navigation to AI Assistant & Settings */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-hairline pt-3">
          <button
            type="button"
            onClick={() => onOpenAiAssistant(plot?.id)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-instrument bg-pine px-3.5 text-xs font-semibold text-ink-onPine"
          >
            <Sparkles size={14} strokeWidth={1.75} />
            <span>Обсудить участок с ИИ-помощником</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-instrument border border-hairline bg-recessed px-3.5 text-xs font-semibold text-ink-primary hover:border-pine"
          >
            <Settings size={14} strokeWidth={1.75} className="text-pine" />
            <span>Открыть настройки →</span>
          </button>
        </div>

        {notice && (
          <div className="mt-3 rounded-instrument border border-hairline bg-recessed px-3.5 py-2 font-mono text-xs text-ink-primary">
            {notice}
          </div>
        )}
      </section>

      {/* Recharts Analytics & Plot Summary (Screen) */}
      <div className="space-y-5 no-print">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="atlas-surface min-w-0 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                <span>РАСПРЕДЕЛЕНИЕ</span>
                <HelpTip topic="ph_kcl" inlineText="pH (KCl)" />
                <span>И</span>
                <HelpTip topic="humus" inlineText="ГУМУСА (%)" />
                <span>ПО ТОЧКАМ</span>
              </div>
              <div className="mt-4 h-64 w-full min-w-0">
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

            <div className="atlas-surface min-w-0 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                <HelpTip topic="bonitet" inlineText="БОНИТЕТ (0–100)" />
                <span>И</span>
                <HelpTip topic="water_erosion" inlineText="ЭРОЗИОННЫЙ СМЫВ" />
                <HelpTip topic="usle" inlineText="USLE (Т/ГА)" />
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
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="specimen-line">СВОДНОЕ ЗАКЛЮЧЕНИЕ ПО ПОЛИГОНУ</div>
                  <AiMarkedBadge />
                </div>
                <h2 className="mt-1 text-lg font-bold text-ink-primary">
                  {plotSummaryReport.headline}
                </h2>
              </div>
              <StatusBadge label={plotSummaryReport.engineBadge} tone="neutral" />
            </div>
            <AiDisclaimerNote compact className="mt-3" />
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

            {(() => {
              const summaryTerms = findMatchingGlossaryTerms(
                [
                  plotSummaryReport.headline,
                  ...plotSummaryReport.riskBullets,
                  ...plotSummaryReport.agrotechnicBullets,
                  plotSummaryReport.rotationSuggestion,
                ].join('\n'),
                6,
              );
              if (summaryTerms.length === 0) return null;
              return (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-hairline pt-3">
                  <span className="shrink-0 font-mono text-[10px] uppercase text-ink-muted">
                    ПОЯСНЕНИЯ ТЕРМИНОВ:
                  </span>
                  {summaryTerms.map((term) => (
                    <HelpTip key={term.id} topic={term.id} inlineText={term.term} />
                  ))}
                </div>
              );
            })()}
          </div>
        </div>

      {plot && (
        <PlotRotationPanel
          plot={plot}
          samples={samples}
          rotations={rotations}
          activeUserId={activeUser.id}
          onOpenAiAssistant={() => onOpenAiAssistant(plot.id)}
        />
      )}

      {plot && (
        <PlotSharingPanel
          plot={plot}
          activeUser={activeUser}
          onSelectPlot={onSelectPlot}
          onOpenSettings={onOpenSettings}
        />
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
                  {formatSoilTypeDisplay(s.diagnosis)}
                  {isAutoDiagnosis(s.diagnosis) && (
                    <span className="ml-1 font-mono text-[9px] font-normal">
                      [Помечено ИИ]
                    </span>
                  )}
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
                Проба №{String(s.sampleNumber).padStart(2, '0')} ·{' '}
                {formatSoilTypeDisplay(s.diagnosis)}
                {isAutoDiagnosis(s.diagnosis) ? ' [Помечено ИИ]' : ''}
              </div>
              <SoilProfileCutaway horizons={s.horizons} />
              <div className="mt-1 text-[10px] text-[#111211]">
                {formatA1Caption(s.horizons, s.a1ThicknessCm).text}
              </div>
            </div>
          ))}
        </div>

        <div className="border border-[#111211] p-3 text-xs">
          <div className="font-mono text-[10px] font-bold uppercase">
            РЕКОМЕНДАЦИИ СИСТЕМЫ «ПОЧВОВЕД» [ПОМЕЧЕНО ИИ]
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
          <p className="mt-1.5 text-[10px]">
            Сделано ИИ — возможны неточности, сверяйте данные вручную.
          </p>
        </div>

        <div className="flex justify-between pt-6 font-mono text-xs">
          <span>
            SoilAtlas v{APP_VERSION} · Дата: {new Date().toLocaleDateString('ru-RU')}
          </span>
          <span>Подпись исследователя: ______________________</span>
        </div>
      </section>
    </div>
  );
};
