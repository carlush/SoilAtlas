import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, Search, X } from 'lucide-react';
import { ClassificationSourcesCard } from '@/components/help/ClassificationSourcesCard';
import { HelpTip } from '@/components/help/HelpTip';
import { FieldError } from '@/components/ui/FieldError';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_LIST,
  getHorizonTopicId,
  type GlossaryCategory,
} from '@/data/helpGlossary';
import { KACHINSKY_CLASSES } from '@/science/kachinskyTable';
import {
  sanitizeNumericDraft,
  validateNumberField,
} from '@/utils/numericInput';
import type { HorizonCode } from '@/types/soil';

const CROP_PH_OPTIMA = [
  { crop: 'Люцерна, эспарцет', range: '6.5–7.8' },
  { crop: 'Свёкла сахарная и столовая', range: '6.3–7.5' },
  { crop: 'Капуста белокочанная', range: '6.2–7.2' },
  { crop: 'Озимая пшеница', range: '6.0–7.3' },
  { crop: 'Ячмень яровой', range: '6.0–7.5' },
  { crop: 'Горох, фасоль, соя', range: '6.0–7.0' },
  { crop: 'Огурец, лук, чеснок', range: '6.2–7.0' },
  { crop: 'Кукуруза', range: '5.8–7.2' },
  { crop: 'Клевер луговой', range: '5.8–6.8' },
  { crop: 'Яблоня, груша, вишня', range: '5.8–6.8' },
  { crop: 'Томат, перец', range: '5.8–6.6' },
  { crop: 'Морковь', range: '5.6–6.8' },
  { crop: 'Рожь озимая, овёс', range: '5.3–6.5' },
  { crop: 'Картофель', range: '5.2–6.2' },
  { crop: 'Земляника садовая', range: '5.3–6.2' },
  { crop: 'Люпин, голубика', range: '4.5–5.5' },
];

const HORIZON_ATLAS = [
  {
    code: 'A0',
    name: 'Подстилка / дернина',
    color: '#4E4436',
    desc: 'Опад листьев, хвои или плотная корневая дернина на поверхности (0–6 см).',
  },
  {
    code: 'A1',
    name: 'Гумусово-аккумулятивный',
    color: '#2C2722',
    desc: 'Тёмноокрашенный плодородный слой накопления гумуса и корней растений.',
  },
  {
    code: 'A2',
    name: 'Подзолистый / элювиальный',
    color: '#9A9284',
    desc: 'Осветлённый белёсый горизонт выноса солей и илистых частиц (присыпка SiO₂).',
  },
  {
    code: 'B',
    name: 'Иллювиальный (вмывания)',
    color: '#735338',
    desc: 'Более плотный ореховатый или призматический слой накопления глины и Fe/Al.',
  },
  {
    code: 'C',
    name: 'Материнская порода',
    color: '#B1966C',
    desc: 'Незатронутый или слабо затронутый почвообразованием субстрат (лёссовидный суглинок).',
  },
  {
    code: 'G',
    name: 'Глеевый горизонт',
    color: '#5B6765',
    desc: 'Сизовато-зелёные или ржавые пятна при длительном переувлажнении без кислорода.',
  },
];

const NPK_DEFICIENCY = [
  {
    element: 'N',
    title: 'Дефицит азота',
    symptom:
      'Равномерное пожелтение (хлороз) начинается со старых нижних листьев, угнетённый рост и мелкая листовая пластинка.',
    leafColor: '#EAB308',
    tipColor: '#FDE047',
  },
  {
    element: 'P',
    title: 'Дефицит фосфора',
    symptom:
      'Листья приобретают тёмно-зелёный, сизоватый или фиолетово-пурпурный оттенок вдоль жилок и краёв; задержка цветения.',
    leafColor: '#3F6212',
    tipColor: '#9333EA',
  },
  {
    element: 'K',
    title: 'Дефицит калия',
    symptom:
      'Краевой ожог: по кромке нижних листьев появляется бурая сухая кайма и пятнистость, стебель слабый и полегает.',
    leafColor: '#16A34A',
    tipColor: '#B45309',
  },
];

interface FieldHandbookPanelProps {
  onOpenGlossary?: () => void;
}

export const FieldHandbookPanel: React.FC<FieldHandbookPanelProps> = ({
  onOpenGlossary,
}) => {
  const [sotkiStr, setSotkiStr] = useState<string>('10');
  const [doseTHaStr, setDoseTHaStr] = useState<string>('3');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [termQuery, setTermQuery] = useState('');
  const [termCategory, setTermCategory] = useState<'Все' | GlossaryCategory>('Все');
  const [expandedTermId, setExpandedTermId] = useState<string | null>(null);
  const [showAllTermsInline, setShowAllTermsInline] = useState(false);

  const filteredTerms = useMemo(() => {
    const q = termQuery.trim().toLowerCase();
    return GLOSSARY_LIST.filter((entry) => {
      if (termCategory !== 'Все' && entry.category !== termCategory) return false;
      if (!q) return true;
      const hay = [
        entry.term,
        entry.plainName,
        entry.text,
        entry.proDefinition,
        entry.practicalMeaning ?? '',
        ...(entry.synonyms ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [termQuery, termCategory]);

  const visibleInlineTerms = useMemo(() => {
    if (showAllTermsInline || termQuery.trim() || termCategory !== 'Все') {
      return filteredTerms;
    }
    return filteredTerms.slice(0, 6);
  }, [filteredTerms, showAllTermsInline, termQuery, termCategory]);

  const sotkiValidation = validateNumberField(sotkiStr, {
    label: 'Площадь (сотки)',
    min: 0.01,
    max: 100000,
    unit: 'сот.',
  });
  const doseValidation = validateNumberField(doseTHaStr, {
    label: 'Норма (т/га)',
    min: 0.01,
    max: 100,
    unit: 'т/га',
  });

  const sotkiNum = sotkiValidation.value;
  const doseNum = doseValidation.value;

  const ha = sotkiNum !== null ? Number((sotkiNum / 100).toFixed(4)) : null;
  const sqMeters = sotkiNum !== null ? Math.round(sotkiNum * 100) : null;
  const kgPerSotka = doseNum !== null ? Number((doseNum * 10).toFixed(2)) : null;
  const gPerSqM = doseNum !== null ? Number((doseNum * 100).toFixed(1)) : null;

  return (
    <div className="space-y-5">
      {/* Interactive Searchable Glossary inside Instruments -> Handbook */}
      <section className="atlas-surface min-w-0 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="specimen-line text-pine">
              СПРАВОЧНИК ТЕРМИНОВ · {GLOSSARY_LIST.length} СТАТЕЙ
            </div>
            <h2 className="mt-0.5 text-base font-bold text-ink-primary sm:text-lg">
              Почвоведение, агрохимия, мелиорация и севооборот
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Краткое объяснение простыми словами и точное научное определение (Профи) для каждого термина.
            </p>
          </div>
          {onOpenGlossary && (
            <button
              type="button"
              onClick={onOpenGlossary}
              className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-3.5 text-xs font-semibold text-ink-primary transition-colors hover:border-pine"
            >
              <BookOpen size={14} strokeWidth={1.85} className="shrink-0 text-pine" />
              <span>Открыть на весь экран</span>
            </button>
          )}
        </div>

        {/* Fast Search + Category Filters */}
        <div className="mt-3 space-y-2.5">
          <div className="relative">
            <Search
              size={15}
              strokeWidth={1.8}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              value={termQuery}
              onChange={(e) => setTermQuery(e.target.value)}
              placeholder="Найти термин: ЕКО, pH KCl, сидерация, аллелопатия, ППВ, USLE..."
              aria-label="Поиск терминов в справочнике"
              className="min-h-[42px] w-full rounded-instrument border border-hairline bg-recessed pl-9 pr-9 text-xs text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none"
            />
            {termQuery && (
              <button
                type="button"
                onClick={() => setTermQuery('')}
                aria-label="Очистить поиск терминов"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[4px] text-ink-muted hover:text-ink-primary"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['Все', ...GLOSSARY_CATEGORIES] as const).map((cat) => {
              const active = termCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTermCategory(cat)}
                  className={`min-h-[30px] rounded-[5px] border px-2.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-pine bg-pine text-ink-onPine'
                      : 'border-hairline bg-recessed text-ink-secondary hover:border-pine/50'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            <span className="ml-auto font-mono text-[10px] text-ink-muted">
              Найдено: {filteredTerms.length}
            </span>
          </div>
        </div>

        {/* Terms Grid */}
        {visibleInlineTerms.length === 0 ? (
          <div className="mt-3 rounded-instrument border border-hairline bg-recessed p-4 text-center text-xs text-ink-secondary">
            По запросу «{termQuery}» термины не найдены. Попробуйте «ЕКО», «гумус», «фосфорит» или сбросьте фильтр категории.
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {visibleInlineTerms.map((entry) => {
              const isOpen = expandedTermId === entry.id;
              return (
                <article
                  key={entry.id}
                  className={`flex min-w-0 flex-col rounded-instrument border p-3.5 transition-colors ${
                    isOpen ? 'border-pine bg-recessed' : 'border-hairline bg-recessed/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedTermId(isOpen ? null : entry.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-pine">
                          {entry.category}
                        </span>
                        <span className="text-xs font-bold text-ink-primary">
                          {entry.term}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-ink-muted">
                        {entry.plainName}
                      </div>
                    </div>
                    <ChevronDown
                      size={15}
                      className={`mt-0.5 shrink-0 text-ink-muted transition-transform ${
                        isOpen ? 'rotate-180 text-pine' : ''
                      }`}
                    />
                  </button>

                  <p className="mt-2 text-xs leading-relaxed text-ink-primary">
                    {entry.text}
                  </p>

                  {isOpen && (
                    <div className="mt-2.5 space-y-2 border-t border-hairline pt-2.5 text-[11px] leading-relaxed">
                      <div className="rounded-[5px] border border-hairline bg-card p-2.5 text-ink-secondary">
                        <strong className="font-mono text-[10px] uppercase text-pine">
                          Научно (Профи):
                        </strong>{' '}
                        {entry.proDefinition}
                      </div>
                      {entry.practicalMeaning && (
                        <div className="rounded-[5px] border border-hairline bg-paper p-2.5 text-ink-secondary">
                          <strong className="text-ink-primary">Что означает на практике:</strong>{' '}
                          {entry.practicalMeaning}
                        </div>
                      )}
                      {entry.fieldTip && (
                        <div className="rounded-[5px] border border-hairline bg-card p-2.5 text-ink-secondary">
                          <strong className="text-pine">В поле:</strong> {entry.fieldTip}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {!termQuery.trim() && termCategory === 'Все' && filteredTerms.length > 6 && (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllTermsInline((prev) => !prev)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-instrument border border-hairline bg-recessed px-4 text-xs font-semibold text-pine hover:border-pine"
            >
              <span>
                {showAllTermsInline
                  ? 'Свернуть список'
                  : `Показать все термины (${filteredTerms.length})`}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Quick Field Unit Converter */}
      <section className="atlas-surface min-w-0 p-4 sm:p-5">
        <div className="flex items-center gap-1.5">
          <div className="specimen-line">ПОЛЕВОЙ КОНВЕРТЕР ЕДИНИЦ</div>
          <HelpTip topic="sotka_calc" />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="atlas-recessed min-w-0 p-4">
            <div className="font-mono text-[10px] uppercase text-ink-muted">
              ПЛОЩАДЬ: СОТКИ ↔ ГА ↔ М²
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="min-w-0">
                <label className="block font-mono text-[10px] text-ink-muted">
                  Сотки
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={sotkiStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                    if (next === null) return;
                    setSotkiStr(next);
                    setErrors((prev) => {
                      if (!prev.sotki) return prev;
                      const copy = { ...prev };
                      delete copy.sotki;
                      return copy;
                    });
                  }}
                  onBlur={() => {
                    const normalized = sotkiStr.trim().replace(/,/g, '.');
                    if (!normalized) {
                      setSotkiStr('10');
                      setErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.sotki;
                        return copy;
                      });
                      return;
                    }
                    const check = validateNumberField(normalized, {
                      label: 'Площадь (сотки)',
                      min: 0.01,
                      max: 100000,
                      unit: 'сот.',
                    });
                    if (check.error) {
                      setErrors((prev) => ({ ...prev, sotki: check.error! }));
                    } else if (check.value !== null) {
                      setSotkiStr(String(check.value));
                    }
                  }}
                  className={`tabular-mono mt-1 min-h-[40px] w-full min-w-0 rounded-instrument border bg-card px-2.5 text-sm font-bold text-ink-primary focus:outline-none ${
                    errors.sotki
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={errors.sotki} />
              </div>
              <div className="min-w-0">
                <div className="font-mono text-[10px] text-ink-muted">Гектары</div>
                <div className="tabular-mono mt-1 flex min-h-[40px] items-center rounded-instrument border border-hairline bg-paper px-2.5 text-sm font-semibold text-pine">
                  {ha !== null ? `${ha} га` : '—'}
                </div>
              </div>
              <div className="min-w-0">
                <div className="font-mono text-[10px] text-ink-muted">Метры²</div>
                <div className="tabular-mono mt-1 flex min-h-[40px] items-center rounded-instrument border border-hairline bg-paper px-2.5 text-sm font-semibold text-ink-primary">
                  {sqMeters !== null ? `${sqMeters} м²` : '—'}
                </div>
              </div>
            </div>
          </div>

          <div className="atlas-recessed min-w-0 p-4">
            <div className="font-mono text-[10px] uppercase text-ink-muted">
              НОРМА ВНЕСЕНИЯ: Т/ГА ↔ КГ/СОТКА ↔ Г/М²
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="min-w-0">
                <label className="block font-mono text-[10px] text-ink-muted">
                  т / га
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={doseTHaStr}
                  onChange={(e) => {
                    const next = sanitizeNumericDraft(e.target.value, { decimal: true });
                    if (next === null) return;
                    setDoseTHaStr(next);
                    setErrors((prev) => {
                      if (!prev.doseTHa) return prev;
                      const copy = { ...prev };
                      delete copy.doseTHa;
                      return copy;
                    });
                  }}
                  onBlur={() => {
                    const normalized = doseTHaStr.trim().replace(/,/g, '.');
                    if (!normalized) {
                      setDoseTHaStr('3');
                      setErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.doseTHa;
                        return copy;
                      });
                      return;
                    }
                    const check = validateNumberField(normalized, {
                      label: 'Норма (т/га)',
                      min: 0.01,
                      max: 100,
                      unit: 'т/га',
                    });
                    if (check.error) {
                      setErrors((prev) => ({ ...prev, doseTHa: check.error! }));
                    } else if (check.value !== null) {
                      setDoseTHaStr(String(check.value));
                    }
                  }}
                  className={`tabular-mono mt-1 min-h-[40px] w-full min-w-0 rounded-instrument border bg-card px-2.5 text-sm font-bold text-ink-primary focus:outline-none ${
                    errors.doseTHa
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-hairline focus:border-pine'
                  }`}
                />
                <FieldError message={errors.doseTHa} />
              </div>
              <div className="min-w-0">
                <div className="font-mono text-[10px] text-ink-muted">кг / сотку</div>
                <div className="tabular-mono mt-1 flex min-h-[40px] items-center rounded-instrument border border-hairline bg-paper px-2.5 text-sm font-semibold text-pine">
                  {kgPerSotka !== null ? `${kgPerSotka} кг` : '—'}
                </div>
              </div>
              <div className="min-w-0">
                <div className="font-mono text-[10px] text-ink-muted">г / м²</div>
                <div className="tabular-mono mt-1 flex min-h-[40px] items-center rounded-instrument border border-hairline bg-paper px-2.5 text-sm font-semibold text-ink-primary">
                  {gPerSqM !== null ? `${gPerSqM} г` : '—'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Kachinsky Granulometry Reference Table */}
      <section className="atlas-surface overflow-hidden">
        <div className="border-b border-hairline px-5 py-3">
          <div className="specimen-line">КЛАССИФИКАЦИЯ Н. А. КАЧИНСКОГО</div>
          <h3 className="mt-0.5 text-base font-bold text-ink-primary">
            Полевая диагностика гранулометрического состава
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-hairline bg-recessed font-mono text-[10px] uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-2.5">Класс</th>
                <th className="px-3 py-2.5">
                  <HelpTip topic="physical_clay" inlineText="Глина < 0.01 мм" />
                </th>
                <th className="px-3 py-2.5">
                  <HelpTip topic="kachinsky" inlineText="Шнур 3 мм" />
                </th>
                <th className="px-3 py-2.5">Кольцо 3 см</th>
                <th className="px-3 py-2.5 text-right">
                  <HelpTip topic="k_factor" inlineText="K (USLE)" />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {KACHINSKY_CLASSES.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5 font-semibold text-ink-primary">
                    {row.label}
                  </td>
                  <td className="tabular-mono px-3 py-2.5 text-ink-secondary">
                    {row.physicalClayPct}
                  </td>
                  <td className="px-3 py-2.5 text-ink-secondary">{row.cordBehavior}</td>
                  <td className="px-3 py-2.5 text-ink-secondary">{row.ringBehavior}</td>
                  <td className="tabular-mono px-3 py-2.5 text-right font-semibold text-pine">
                    {row.baseKFactor.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Horizons Atlas + NPK Deficiency */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="atlas-surface p-5">
          <div className="flex items-center gap-1.5">
            <div className="specimen-line">АТЛАС ПОЧВЕННЫХ ГОРИЗОНТОВ</div>
            <HelpTip topic="horizons" />
          </div>
          <div className="mt-3 space-y-2.5">
            {HORIZON_ATLAS.map((h) => (
              <div
                key={h.code}
                className="flex items-start gap-3 rounded-instrument border border-hairline bg-recessed p-3"
              >
                <span
                  style={{ backgroundColor: h.color }}
                  className="flex h-8 w-10 shrink-0 items-center justify-center rounded-[4px] border border-black/20 font-mono text-xs font-bold text-white"
                >
                  {h.code}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                    <span>{h.name}</span>
                    <HelpTip topic={getHorizonTopicId(h.code as HorizonCode)} />
                  </div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                    {h.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="atlas-surface min-w-0 p-4 sm:p-5">
          <div className="flex items-center gap-1.5">
            <div className="specimen-line">ВИЗУАЛЬНЫЙ ОПРЕДЕЛИТЕЛЬ ДЕФИЦИТА NPK</div>
            <HelpTip topic="npk" />
          </div>
          <div className="mt-3 space-y-3">
            {NPK_DEFICIENCY.map((item) => (
              <div
                key={item.element}
                className="flex items-start gap-3 rounded-instrument border border-hairline bg-recessed p-3"
              >
                <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0" aria-hidden="true">
                  <path
                    d="M22 6 C33 11, 35 28, 22 38 C9 28, 11 11, 22 6 Z"
                    fill={item.leafColor}
                    stroke={item.tipColor}
                    strokeWidth="2.5"
                  />
                  <line x1="22" y1="8" x2="22" y2="38" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" />
                </svg>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="shrink-0 font-mono text-xs font-bold text-pine">
                      {item.element}
                    </span>
                    <span className="text-xs font-bold text-ink-primary">
                      {item.title}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                    {item.symptom}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Optimal pH for 16 Crops */}
      <section className="atlas-surface min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">
          <span>ОПТИМАЛЬНЫЙ ДИАПАЗОН</span>
          <HelpTip topic="ph_kcl" inlineText="pH (KCl)" />
          <span>ДЛЯ КУЛЬТУР</span>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {CROP_PH_OPTIMA.map((item) => (
            <div
              key={item.crop}
              className="flex min-w-0 items-center justify-between gap-2 rounded-instrument border border-hairline bg-recessed px-3 py-2 text-xs"
            >
              <span className="min-w-0 truncate font-medium text-ink-primary">
                {item.crop}
              </span>
              <span className="tabular-mono shrink-0 font-mono font-bold text-pine">
                {item.range}
              </span>
            </div>
          ))}
        </div>
      </section>
      {/* Classification & Methodology Sources */}
      <ClassificationSourcesCard />
    </div>
  );
};
