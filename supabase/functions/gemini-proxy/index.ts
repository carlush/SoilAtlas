// Supabase Edge Function: gemini-proxy
// Proxies soil science chat & photo vision requests to Google Gemini 4 Hydrogen
// without bundling any Gemini API key in the Android APK or web client.

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const GEMINI_MODEL = 'gemini-4-hydrogen';

interface ProxyRequestBody {
  prompt?: string;
  systemPrompt?: string;
  photoBase64?: string;
  mimeType?: string;
  responseMimeType?: string;
  thinkingMode?: 'fast' | 'thinking';
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
  inline_data?: {
    mime_type: string;
    data: string;
  };
}

interface GeminiCandidate {
  finishReason?: string;
  content?: {
    parts?: GeminiPart[];
  };
}

interface GeminiResponsePayload {
  candidates?: GeminiCandidate[];
  promptFeedback?: {
    blockReason?: string;
    blockReasonMessage?: string;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function stripDataUrlPrefix(raw: string): { base64: string; detectedMime?: string } {
  const trimmed = raw.trim();
  const commaIdx = trimmed.indexOf(',');
  if (trimmed.startsWith('data:') && commaIdx !== -1) {
    const header = trimmed.slice(0, commaIdx);
    const mimeMatch = /data:([^;]+);base64/i.exec(header);
    return {
      base64: trimmed.slice(commaIdx + 1),
      detectedMime: mimeMatch?.[1],
    };
  }
  return { base64: trimmed };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      { error: `Method ${req.method} not allowed. Expected POST.` },
      405,
    );
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!apiKey) {
    return jsonResponse(
      { error: 'GEMINI_API_KEY is not configured in Supabase Secrets' },
      500,
    );
  }

  let body: ProxyRequestBody;
  try {
    body = (await req.json()) as ProxyRequestBody;
  } catch (err) {
    return jsonResponse(
      {
        error: `Invalid JSON request body: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      400,
    );
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const systemPrompt =
    typeof body.systemPrompt === 'string' ? body.systemPrompt.trim() : '';

  if (!prompt && !body.photoBase64) {
    return jsonResponse(
      { error: 'Either prompt or photoBase64 is required.' },
      400,
    );
  }

  const parts: GeminiPart[] = [];
  if (prompt) {
    parts.push({ text: prompt });
  }
  if (typeof body.photoBase64 === 'string' && body.photoBase64.trim()) {
    const { base64, detectedMime } = stripDataUrlPrefix(body.photoBase64);
    parts.push({
      inline_data: {
        mime_type:
          (typeof body.mimeType === 'string' && body.mimeType.trim()) ||
          detectedMime ||
          'image/jpeg',
        data: base64,
      },
    });
  }

  const thinkingMode = body.thinkingMode === 'thinking' ? 'thinking' : 'fast';

  // Gemini 4 Hydrogen uses discrete thinkingLevel ("low" | "medium" | "high" | "xhigh")
  // rather than numeric thinkingBudget, with includeThoughts enabled in thinking mode.
  const thinkingConfig =
    thinkingMode === 'thinking'
      ? { thinkingLevel: 'high', includeThoughts: true }
      : { thinkingLevel: 'low', includeThoughts: false };

  const generationConfig: Record<string, unknown> = {
    thinkingConfig,
  };

  if (
    typeof body.responseMimeType === 'string' &&
    body.responseMimeType.trim()
  ) {
    generationConfig.responseMimeType = body.responseMimeType.trim();
  }

  const geminiPayload: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig,
  };

  if (systemPrompt) {
    geminiPayload.systemInstruction = {
      parts: [{ text: systemPrompt }],
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
    apiKey,
  )}`;

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(geminiPayload),
    });
  } catch (err) {
    return jsonResponse(
      {
        error: `Upstream request to Google Gemini failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      502,
    );
  }

  const rawText = await upstreamRes.text();

  if (!upstreamRes.ok) {
    let errorMessage = rawText || upstreamRes.statusText || 'Gemini API error';
    try {
      const parsedErr = JSON.parse(rawText) as GeminiResponsePayload;
      if (parsedErr.error?.message) {
        errorMessage = `${parsedErr.error.status ? `${parsedErr.error.status}: ` : ''}${parsedErr.error.message}`;
      }
    } catch {
      // Keep rawText as errorMessage
    }
    return jsonResponse(
      { error: errorMessage, status: upstreamRes.status, model: GEMINI_MODEL },
      upstreamRes.status,
    );
  }

  let data: GeminiResponsePayload;
  try {
    data = JSON.parse(rawText) as GeminiResponsePayload;
  } catch (err) {
    return jsonResponse(
      {
        error: `Invalid JSON returned by Gemini API: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      502,
    );
  }

  const candidate = data.candidates?.[0];
  const responseParts = candidate?.content?.parts ?? [];

  const thoughtChunks: string[] = [];
  const answerChunks: string[] = [];

  for (const part of responseParts) {
    if (typeof part.text !== 'string' || !part.text) continue;
    if (part.thought === true) {
      thoughtChunks.push(part.text);
    } else {
      answerChunks.push(part.text);
    }
  }

  const text = answerChunks.join('\n').trim();
  const thoughts = thoughtChunks.join('\n\n').trim();

  if (!text) {
    const blockReason = data.promptFeedback?.blockReason;
    const finishReason = candidate?.finishReason;
    const diagnostic =
      blockReason || finishReason
        ? `Empty Gemini response (blockReason=${blockReason ?? 'none'}, finishReason=${finishReason ?? 'none'})`
        : 'Gemini returned an empty response with no candidate text parts.';
    return jsonResponse({ error: diagnostic, model: GEMINI_MODEL }, 502);
  }

  return jsonResponse({
    text,
    thoughts,
    model: GEMINI_MODEL,
    thinkingMode,
  });
});
