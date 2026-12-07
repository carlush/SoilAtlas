interface PostgrestErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  status?: number;
}

interface HttpStatusError extends Error {
  status?: number;
  code?: string;
  details?: string;
}

/**
 * Attaches HTTP/error metadata so UI can render diagnostic `[code/status: details]` strings.
 */
export function createDetailedError(
  message: string,
  meta?: { status?: number; code?: string; details?: string },
): HttpStatusError {
  const err = new Error(message) as HttpStatusError;
  if (meta?.status !== undefined) err.status = meta.status;
  if (meta?.code) err.code = meta.code;
  if (meta?.details) err.details = meta.details;
  return err;
}

/**
 * Formats any caught error (HTTP status, Supabase PostgREST code, Network Error, Edge Function payload)
 * into a concrete, readable diagnostic string without hiding technical root causes.
 */
export function formatDetailedError(
  err: unknown,
  fallback = 'Неизвестная ошибка',
): string {
  if (err === null || err === undefined) return fallback;
  if (typeof err === 'string') {
    return err.trim() || fallback;
  }

  if (err instanceof Error) {
    const meta = err as HttpStatusError;
    const msg = err.message?.trim() || fallback;
    const lower = msg.toLowerCase();

    if (
      lower === 'failed to fetch' ||
      lower.includes('networkerror') ||
      lower.includes('network request failed') ||
      lower.includes('load failed')
    ) {
      return `[Network Error: ${msg}]`;
    }
    if (err.name === 'AbortError' || lower.includes('aborted')) {
      return `[Timeout / Aborted: ${msg}]`;
    }
    if (meta.status !== undefined && !msg.startsWith('[')) {
      return `[${meta.status}: ${msg}${meta.details ? ` · ${meta.details}` : ''}]`;
    }
    if (meta.code && !msg.startsWith('[')) {
      return `[${meta.code}: ${msg}${meta.details ? ` · ${meta.details}` : ''}]`;
    }
    return msg;
  }

  if (typeof err === 'object') {
    const obj = err as PostgrestErrorLike;
    const msg = typeof obj.message === 'string' ? obj.message.trim() : '';
    const code = typeof obj.code === 'string' ? obj.code.trim() : '';
    const details = typeof obj.details === 'string' ? obj.details.trim() : '';
    const status = typeof obj.status === 'number' ? obj.status : undefined;

    if (code && msg) {
      return `[Supabase ${code}: ${msg}${details ? ` (${details})` : ''}]`;
    }
    if (status !== undefined && msg) {
      return `[${status}: ${msg}]`;
    }
    if (msg) return msg;
    try {
      return JSON.stringify(obj);
    } catch {
      return fallback;
    }
  }

  return String(err);
}

/**
 * Extracts exact HTTP status and body/JSON error from `supabase.functions.invoke(...)` errors.
 */
export async function extractEdgeFunctionError(
  error: unknown,
  functionName: string,
): Promise<Error> {
  if (!error || typeof error !== 'object') {
    return createDetailedError(
      `[Edge Function ${functionName}: ${formatDetailedError(error)}]`,
    );
  }

  const anyErr = error as {
    name?: string;
    message?: string;
    context?: Response | unknown;
  };

  if (
    anyErr.context &&
    typeof anyErr.context === 'object' &&
    'status' in anyErr.context &&
    typeof (anyErr.context as Response).text === 'function'
  ) {
    const resp = anyErr.context as Response;
    const status = resp.status;
    let bodyText = '';
    try {
      bodyText = (await resp.clone().text()).trim();
    } catch {
      bodyText = '';
    }

    let parsedDetail = bodyText;
    if (bodyText.startsWith('{')) {
      try {
        const parsed = JSON.parse(bodyText) as {
          error?: unknown;
          message?: unknown;
          msg?: unknown;
          details?: unknown;
        };
        const primary =
          parsed.error ?? parsed.message ?? parsed.msg ?? bodyText;
        const extra = parsed.details ? ` (${String(parsed.details)})` : '';
        parsedDetail = `${String(primary)}${extra}`;
      } catch {
        parsedDetail = bodyText;
      }
    }

    const reason = parsedDetail || anyErr.message || resp.statusText || 'Unknown error';
    return createDetailedError(`[${status}: ${reason}]`, {
      status,
      details: parsedDetail,
    });
  }

  if (anyErr.name === 'FunctionsFetchError') {
    return createDetailedError(
      `[Network Error (${functionName}): ${anyErr.message || 'Failed to fetch'}]`,
    );
  }
  if (anyErr.name === 'FunctionsRelayError') {
    return createDetailedError(
      `[Supabase Relay Error (${functionName}): ${anyErr.message || 'Relay failure'}]`,
    );
  }

  return createDetailedError(formatDetailedError(error));
}
