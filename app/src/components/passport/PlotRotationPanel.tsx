import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Plus,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import {
  AiDisclaimerNote,
  AiMarkedBadge,
} from '@/components/brand/AiMark';
import { StatusBadge } from '@/components/brand/StatusBadge';
import { HelpTip } from '@/components/help/HelpTip';
import { FieldError } from '@/components/ui/FieldError';
import { soilDb } from '@/db/soilDb';
import {
  CROP_ROTATION_LIST,
  evaluateRotationCompatibility,
  recommendNextSeasonCrops,
  resolveCropByKeyOrName,
  sortRotationEntriesDesc,
  type CropRotationCategory,
} from '@/science/cropRotationDb';
import { notifyAppToast } from '@/services/appNotifications';
import {
  deleteRotationInSupabase,
  triggerBackgroundSupabaseSync,
} from '@/services/supabaseSync';
import { formatDetailedError } from '@/utils/errorFormat';
import {
  sanitizeNumericDraft,
  validateNumberField,
} from '@/utils/numericInput';
import {
  CROP_SEASON_LABELS,
  canEditPlot,
  type CropRotationEntry,
  type CropSeason,
  type Plot,
  type SoilSample,
} from '@/types/soil';

interface PlotRotationPanelProps {
  plot: Plot;
  samples: SoilSample[];
  rotations: CropRotationEntry[];
  activeUserId?: string;
  onOpenAiAssistant?: () => void;
}

const CROP_CATEGORIES: CropRotationCategory[] = [
  'Овощи',
  'Бобовые',
  'Зерновые',
  'Технические и бахчевые',
  'Сидераты',
];

export const PlotRotationPanel: React.FC<PlotRotationPanelProps> = ({
  plot,
  samples,
  rotations,
  activeUserId,
  onOpenAiAssistant,
}) => {
  const canEdit = canEditPlot(plot);
  const currentYear = new Date().getFullYear();

  const sortedRotations = useMemo(
    () => sortRotationEntriesDesc(rotations),
    [rotations],
  );

  const availableZones = useMemo(() => {
    const zones = new Set<string>();
    sortedRotations.forEach((r) => {
      const z = r.zoneLabel?.trim();
      if (z) zones.add(z);
    });
    return Array.from(zones);
  }, [sortedRotations]);

  const latestSample = samples[samples.length - 1] ?? samples[0] ?? null;

  const [addFormOpen, setAddFormOpen] = useState(false);
  const [yearStr, setYearStr] = useState(String(currentYear));
  const [season, setSeason] = useState<CropSeason>('full');
  const [zoneLabel, setZoneLabel] = useState('');
  const [selectedCropKey, setSelectedCropKey] = useState('potato');
  const [yieldNotes, setYieldNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [plannerZone, setPlannerZone] = useState('');
  const [plannedCropKey, setPlannedCropKey] = useState('tomato');
  const [recTab, setRecTab] = useState<'food' | 'green'>('food');

  const planningTargetYear = useMemo(() => {
    const maxHistoryYear = sortedRotations[0]?.year ?? currentYear;
    return Math.max(currentYear, maxHistoryYear + 1);
  }, [sortedRotations, currentYear]);

  const plannedCheck = useMemo(
    () =>
      evaluateRotationCompatibility(
        plannedCropKey,
        sortedRotations,
        planningTargetYear,
        plannerZone,
        latestSample,
      ),
    [plannedCropKey, sortedRotations, planningTargetYear, plannerZone, latestSample],
  );

  const draftCheck = useMemo(() => {
    const parsedYear = Number.parseInt(yearStr, 10);
    const yr = Number.isFinite(parsedYear) ? parsedYear : currentYear;
    return evaluateRotationCompatibility(
      selectedCropKey,
      sortedRotations,
      yr,
      zoneLabel,
      latestSample,
    );
  }, [selectedCropKey, sortedRotations, yearStr, currentYear, zoneLabel, latestSample]);

  const recommendations = useMemo(
    () =>
      recommendNextSeasonCrops(
        sortedRotations,
        planningTargetYear,
        latestSample,
        plannerZone,
        6,
      ),
    [sortedRotations, planningTargetYear, latestSample, plannerZone],
  );

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;
    setFormError(null);

    const yearValidation = validateNumberField(yearStr, {
      label: 'Год посадки',
      min: 1960,
      max: 2100,
      integer: true,
      required: true,
    });
    if (yearValidation.error || yearValidation.value === null) {
      setFormError(yearValidation.error ?? 'Укажите корректный год посадки (1960–2100).');
      return;
    }

    const cropSpec = resolveCropByKeyOrName(selectedCropKey);
    if (!cropSpec) {
      setFormError('Выберите культуру из агрономического справочника.');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const entry: CropRotationEntry = {
        id: `rot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        plotId: plot.id,
        userId: plot.userId || activeUserId,
        year: Math.round(yearValidation.value),
        season,
        zoneLabel: zoneLabel.trim() || undefined,
        cropKey: cropSpec.key,
        cropName: cropSpec.name,
        yieldNotes: yieldNotes.trim() || undefined,
        updatedAt: now,
        syncStatus: 'local',
      };
      await soilDb.cropRotations.put(entry);
      await soilDb.plots.update(plot.id, { updatedAt: now });
      triggerBackgroundSupabaseSync();
      setYieldNotes('');
      setAddFormOpen(false);
      notifyAppToast('ok', `Добавлена запись: ${cropSpec.name} (${entry.year} г.).`);
    } catch (err) {
      setFormError(formatDetailedError(err, 'Не удалось сохранить запись севооборота.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (entry: CropRotationEntry) => {
    if (!canEdit) return;
    try {
      await soilDb.cropRotations.delete(entry.id);
      await deleteRotationInSupabase(entry.id).catch((err) => {
        notifyAppToast('err', `Удаление записи в облаке: ${formatDetailedError(err)}`);
      });
      notifyAppToast('ok', `Запись «${entry.cropName} (${entry.year} г.)» удалена.`);
    } catch (err) {
      notifyAppToast('err', `Не удалось удалить запись: ${formatDetailedError(err)}`);
    }
  };

  const handlePickRecommendedCrop = (cropKey: string) => {
    setPlannedCropKey(cropKey);
    if (canEdit) {
      setSelectedCropKey(cropKey);
      setYearStr(String(planningTargetYear));
    }
  };

  return (
    <section
      id="plot-rotation-section"
      className="atlas-surface min-w-0 p-4 sm:p-6 print:hidden"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="specimen-line text-pine">
              СЕВООБОРОТ И ПЛАНИРОВАНИЕ ПОСАДОК
            </span>
            <HelpTip topic="crop_rotation" />
            <HelpTip topic="predecessor" inlineText="Предшественники" />
          </div>
          <h2 className="mt-1 text-lg font-bold text-ink-primary sm:text-xl">
            Что росло и что посадить дальше
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Учёт культур по годам и грядкам, проверка несовместимостей (например, томат после
            картофеля) и подбор лучших культур с учётом pH и гумуса участка.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {onOpenAiAssistant && (
            <button
              type="button"
              onClick={onOpenAiAssistant}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3 text-xs font-medium text-ink-primary hover:border-pine"
            >
              <Bot size={14} strokeWidth={1.9} className="text-pine" />
              <span>План у ИИ</span>
            </button>
          )}
          {canEdit ? (
            <button
              type="button"
              onClick={() => setAddFormOpen((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument bg-pine px-3.5 text-xs font-semibold text-ink-onPine"
            >
              {addFormOpen ? <X size={14} /> : <Plus size={14} strokeWidth={2.1} />}
              <span>{addFormOpen ? 'Скрыть форму' : 'Добавить посадку'}</span>
            </button>
          ) : (
            <StatusBadge label="Только просмотр" tone="neutral" />
          )}
        </div>
      </div>

      {/* Add History Form */}
      {addFormOpen && canEdit && (
        <form
          noValidate
          onSubmit={handleAddEntry}
          className="mt-4 rounded-instrument border border-pine/45 bg-recessed p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-pine">
              НОВАЯ ЗАПИСЬ В ЖУРНАЛ «ЧТО РОСЛО»
            </div>
            <span className="font-mono text-[10px] text-ink-muted">
              Участок: {plot.name}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0">
              <label
                htmlFor="rotation-year-input"
                className="block font-mono text-[10px] uppercase text-ink-muted"
              >
                Год
              </label>
              <input
                id="rotation-year-input"
                type="text"
                inputMode="numeric"
                value={yearStr}
                onChange={(e) => {
                  const next = sanitizeNumericDraft(e.target.value, { decimal: false });
                  if (next !== null) setYearStr(next);
                  setFormError(null);
                }}
                placeholder={String(currentYear)}
                className="tabular-mono mt-1 min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 text-xs font-semibold text-ink-primary focus:border-pine focus:outline-none"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="rotation-season-select"
                className="block font-mono text-[10px] uppercase text-ink-muted"
              >
                Сезон
              </label>
              <select
                id="rotation-season-select"
                value={season}
                onChange={(e) => setSeason(e.target.value as CropSeason)}
                className="mt-1 min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 text-xs font-medium text-ink-primary focus:border-pine focus:outline-none"
              >
                {Object.entries(CROP_SEASON_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="rotation-crop-select"
                className="block font-mono text-[10px] uppercase text-ink-muted"
              >
                Культура / сидерат
              </label>
              <select
                id="rotation-crop-select"
                value={selectedCropKey}
                onChange={(e) => {
                  setSelectedCropKey(e.target.value);
                  setFormError(null);
                }}
                className="mt-1 min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 text-xs font-medium text-ink-primary focus:border-pine focus:outline-none"
              >
                {CROP_CATEGORIES.map((cat) => (
                  <optgroup key={cat} label={cat}>
                    {CROP_ROTATION_LIST.filter((c) => c.category === cat).map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.name} ({c.family})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="rotation-zone-input"
                className="block font-mono text-[10px] uppercase text-ink-muted"
              >
                Грядка / зона (опц.)
              </label>
              <input
                id="rotation-zone-input"
                type="text"
                value={zoneLabel}
                onChange={(e) => setZoneLabel(e.target.value)}
                placeholder="Напр.: Грядка 1"
                className="mt-1 min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 text-xs text-ink-primary focus:border-pine focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3">
            <label
              htmlFor="rotation-notes-input"
              className="block font-mono text-[10px] uppercase text-ink-muted"
            >
              Заметки по урожаю и фону (опционально)
            </label>
            <input
              id="rotation-notes-input"
              type="text"
              value={yieldNotes}
              onChange={(e) => setYieldNotes(e.target.value)}
              placeholder="Напр.: хороший урожай, вносили перегной или фитофтора"
              className="mt-1 min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 text-xs text-ink-primary focus:border-pine focus:outline-none"
            />
          </div>

          {draftCheck && draftCheck.status === 'forbidden' && (
            <div className="mt-3 flex items-start gap-2 rounded-instrument border border-status-danger/60 bg-status-danger/10 p-3 text-xs text-status-danger">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="font-bold">Предупреждение для этого года: {draftCheck.headline}</div>
                <div className="mt-0.5 text-[11px]">{draftCheck.reasons[0]}</div>
              </div>
            </div>
          )}

          {formError && (
            <div className="mt-2">
              <FieldError message={formError} />
            </div>
          )}

          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddFormOpen(false)}
              className="inline-flex min-h-[38px] items-center rounded-instrument border border-hairline bg-card px-3.5 text-xs font-medium text-ink-secondary"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine disabled:opacity-60"
            >
              <Plus size={14} />
              <span>{saving ? 'Сохранение...' : 'Сохранить запись'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Two-Column Core Layout: History Log + Next-Season Planner & Recommendations */}
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Log "Что росло" */}
        <div className="atlas-recessed flex min-w-0 flex-col p-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
              ЖУРНАЛ «ЧТО РОСЛО» ({sortedRotations.length})
            </span>
            {availableZones.length > 0 && (
              <span className="font-mono text-[10px] text-pine">
                Зон: {availableZones.length}
              </span>
            )}
          </div>

          {sortedRotations.length === 0 ? (
            <div className="mt-3 rounded-instrument border border-dashed border-hairline bg-card p-4 text-center">
              <Sprout size={20} strokeWidth={1.6} className="mx-auto text-pine" />
              <div className="mt-2 text-xs font-semibold text-ink-primary">
                История посадок пока пуста
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                {canEdit
                  ? 'Добавьте, что росло здесь в прошлом или текущем году — система проверит совместимость и подберёт идеального преемника.'
                  : 'Владелец или редактор ещё не добавили записи севооборота для этого участка.'}
              </p>
            </div>
          ) : (
            <div className="mt-3 max-h-[360px] space-y-2 overflow-y-auto pr-0.5">
              {sortedRotations.map((entry) => {
                const spec = resolveCropByKeyOrName(entry.cropKey, entry.cropName);
                return (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-2 rounded-instrument border border-hairline bg-card p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="tabular-mono rounded-[4px] bg-recessed px-2 py-0.5 font-mono text-[11px] font-bold text-pine">
                          {entry.year}
                        </span>
                        <span className="text-xs font-bold text-ink-primary">
                          {entry.cropName}
                        </span>
                        {spec?.isGreenManure && (
                          <StatusBadge label="Сидерат" tone="ok" />
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-ink-muted">
                        <span>{CROP_SEASON_LABELS[entry.season]}</span>
                        {spec && <span>· {spec.family}</span>}
                        {entry.zoneLabel && (
                          <span className="font-semibold text-ink-secondary">
                            · {entry.zoneLabel}
                          </span>
                        )}
                      </div>
                      {entry.yieldNotes && (
                        <p className="mt-1 text-[11px] leading-snug text-ink-secondary">
                          {entry.yieldNotes}
                        </p>
                      )}
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry)}
                        aria-label={`Удалить запись ${entry.cropName} за ${entry.year} год`}
                        className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-[5px] border border-hairline text-ink-muted transition-colors hover:border-status-danger hover:text-status-danger"
                      >
                        <Trash2 size={13} strokeWidth={1.85} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Compatibility Check + Next Season Auto Recommendations */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          {/* Interactive Plan Check */}
          <div className="atlas-recessed p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                <span>ПРОВЕРКА ПОСАДКИ НА {planningTargetYear} ГОД</span>
                <HelpTip topic="soil_fatigue" />
              </div>
              {latestSample && (
                <span className="font-mono text-[10px] text-pine">
                  Учёт пробы: pH {latestSample.ph.toFixed(1)} · Гумус{' '}
                  {latestSample.humusPct.toFixed(1)}%
                </span>
              )}
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="plan-crop-select"
                  className="block font-mono text-[10px] text-ink-muted"
                >
                  Планируемая культура
                </label>
                <select
                  id="plan-crop-select"
                  value={plannedCropKey}
                  onChange={(e) => setPlannedCropKey(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 text-xs font-semibold text-ink-primary focus:border-pine focus:outline-none"
                >
                  {CROP_CATEGORIES.map((cat) => (
                    <optgroup key={cat} label={cat}>
                      {CROP_ROTATION_LIST.filter((c) => c.category === cat).map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.name} (возврат {c.returnIntervalYears} г.)
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="plan-zone-select"
                  className="block font-mono text-[10px] text-ink-muted"
                >
                  Грядка / зона (фильтр)
                </label>
                <select
                  id="plan-zone-select"
                  value={plannerZone}
                  onChange={(e) => setPlannerZone(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-instrument border border-hairline bg-card px-3 text-xs font-medium text-ink-primary focus:border-pine focus:outline-none"
                >
                  <option value="">Весь участок целиком</option>
                  {availableZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {plannedCheck && (
              <div
                className={`mt-3 rounded-instrument border p-3.5 text-xs ${
                  plannedCheck.status === 'forbidden'
                    ? 'border-status-danger bg-status-danger/10 text-status-danger'
                    : plannedCheck.status === 'warn'
                      ? 'border-status-warn bg-status-warn/10 text-ink-primary'
                      : 'border-pine/50 bg-card text-ink-primary'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    {plannedCheck.status === 'ok' ? (
                      <CheckCircle2
                        size={16}
                        strokeWidth={2}
                        className="mt-0.5 shrink-0 text-pine"
                      />
                    ) : (
                      <AlertTriangle
                        size={16}
                        strokeWidth={2}
                        className={`mt-0.5 shrink-0 ${
                          plannedCheck.status === 'forbidden'
                            ? 'text-status-danger'
                            : 'text-status-warn'
                        }`}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold">{plannedCheck.headline}</span>
                        <AiMarkedBadge />
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] opacity-85">
                        Семейство: {plannedCheck.crop.family} · Оптимум pH:{' '}
                        {plannedCheck.crop.optimalPh[0].toFixed(1)}–
                        {plannedCheck.crop.optimalPh[1].toFixed(1)} · Возврат:{' '}
                        {plannedCheck.crop.returnIntervalYears} г.
                      </div>
                    </div>
                  </div>
                  <span className="tabular-mono shrink-0 rounded-[4px] border border-current px-2 py-0.5 font-mono text-[10px] font-bold">
                    {plannedCheck.score}/100
                  </span>
                </div>

                <ul className="mt-2 space-y-1 text-[11px] leading-relaxed">
                  {plannedCheck.reasons.map((reason) => (
                    <li key={reason} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-current" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Automatic Best Next-Season Crops */}
          <div className="atlas-recessed p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
                  АВТОПОДБОР НА {planningTargetYear} ГОД
                </span>
                <HelpTip topic="green_manure" inlineText="Сидерация" />
                <AiMarkedBadge />
              </div>

              <div className="flex gap-1 rounded-[5px] border border-hairline bg-card p-0.5">
                <button
                  type="button"
                  onClick={() => setRecTab('food')}
                  className={`rounded-[4px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    recTab === 'food'
                      ? 'bg-pine text-ink-onPine'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Основные ({recommendations.foodCrops.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecTab('green')}
                  className={`rounded-[4px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    recTab === 'green'
                      ? 'bg-pine text-ink-onPine'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Сидераты ({recommendations.greenManures.length})
                </button>
              </div>
            </div>

            <AiDisclaimerNote compact className="mt-3" />

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(recTab === 'food'
                ? recommendations.foodCrops
                : recommendations.greenManures
              ).map((rec) => (
                <button
                  key={rec.crop.key}
                  type="button"
                  onClick={() => handlePickRecommendedCrop(rec.crop.key)}
                  className={`flex min-w-0 flex-col rounded-instrument border p-3 text-left transition-colors ${
                    plannedCropKey === rec.crop.key
                      ? 'border-pine bg-card'
                      : 'border-hairline bg-card hover:border-pine/60'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-ink-primary">
                      {rec.crop.name}
                    </span>
                    <span
                      className={`tabular-mono shrink-0 rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        rec.status === 'ok'
                          ? 'bg-pine/15 text-pine'
                          : 'bg-status-warn/15 text-status-warn'
                      }`}
                    >
                      {rec.score}/100
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-ink-muted">
                    {rec.crop.family} · pH {rec.crop.optimalPh[0].toFixed(1)}–
                    {rec.crop.optimalPh[1].toFixed(1)}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-ink-secondary">
                    {rec.reasons[0] ?? rec.crop.benefitNote}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
