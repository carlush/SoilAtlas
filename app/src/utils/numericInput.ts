export interface NumericSanitizeOptions {
  decimal?: boolean;
  allowNegative?: boolean;
}

/**
 * Sanitizes intermediate text input for decimal/integer numeric fields.
 * Converts commas to dots and permits empty "" or partial inputs like ".", "-", "12."
 * without silently substituting defaults while typing.
 */
export function sanitizeNumericDraft(
  raw: string,
  options: NumericSanitizeOptions = {},
): string | null {
  const { decimal = true, allowNegative = false } = options;
  const normalized = raw.replace(/,/g, '.').trimStart();
  let pattern: RegExp;
  if (decimal) {
    pattern = allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;
  } else {
    pattern = allowNegative ? /^-?\d*$/ : /^\d*$/;
  }
  if (!pattern.test(normalized)) {
    return null;
  }
  return normalized;
}

/**
 * Parses a numeric draft into a finite number, returning null for empty or partial drafts.
 */
export function parseFiniteNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(/,/g, '.');
  if (!trimmed || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export interface RangeValidationOptions {
  label: string;
  min: number;
  max: number;
  unit?: string;
  required?: boolean;
  strictMaxExclusive?: boolean;
  integer?: boolean;
}

export interface RangeValidationResult {
  value: number | null;
  error?: string;
}

/**
 * Validates a numeric draft against explicit min/max bounds and numeric format rules,
 * returning descriptive Russian error guidance on failure.
 */
export function validateNumberField(
  raw: string,
  opts: RangeValidationOptions,
): RangeValidationResult {
  const trimmed = raw.trim().replace(/,/g, '.');
  const unitSuffix = opts.unit ? ` ${opts.unit}` : '';

  if (!trimmed) {
    if (opts.required !== false) {
      return {
        value: null,
        error: `Обязательное поле «${opts.label}»: укажите число от ${opts.min} до ${opts.max}${unitSuffix}.`,
      };
    }
    return { value: null };
  }

  const parsed = parseFiniteNumber(trimmed);
  if (parsed === null) {
    return {
      value: null,
      error: 'Некорректный формат числа — используйте цифры и точку.',
    };
  }

  if (opts.integer && !Number.isInteger(parsed)) {
    return {
      value: null,
      error: `Ожидается целое число от ${opts.min} до ${opts.max}${unitSuffix} (без дробной части).`,
    };
  }

  const tooLow = parsed < opts.min;
  const tooHigh = opts.strictMaxExclusive
    ? parsed >= opts.max
    : parsed > opts.max;

  if (tooLow || tooHigh) {
    const comparatorText = opts.strictMaxExclusive
      ? `от ${opts.min} и строго меньше ${opts.max}${unitSuffix}`
      : `от ${opts.min} до ${opts.max}${unitSuffix}`;
    return {
      value: null,
      error: `Значение ${trimmed} выходит за допустимый предел: укажите ${comparatorText}.`,
    };
  }

  return { value: parsed };
}

/**
 * Smoothly scrolls to and focuses the first invalid field element inside a form.
 */
export function scrollToFirstFieldError(
  fieldOrder: readonly string[],
  errors: Record<string, string | undefined>,
  fieldRefs: Record<string, HTMLElement | null>,
): void {
  const firstKey = fieldOrder.find((k) => Boolean(errors[k]));
  if (!firstKey) return;
  const el = fieldRefs[firstKey];
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (typeof el.focus === 'function') {
    window.setTimeout(() => {
      try {
        el.focus({ preventScroll: true });
      } catch {
        // Ignore if element is non-focusable container
      }
    }, 220);
  }
}

export class SoilCalculationError extends Error {
  readonly field: string;
  readonly formula: string;

  constructor(field: string, formula: string, message: string) {
    super(message);
    this.name = 'SoilCalculationError';
    this.field = field;
    this.formula = formula;
  }
}
