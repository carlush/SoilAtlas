// Supabase Edge Function: yandex-auth
// Exchanges Yandex OAuth authorization code for a Yandex profile email and
// issues a Supabase verification token via Admin API (generateLink -> hashed_token).

import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

interface YandexAuthRequestBody {
  action?: 'config' | 'exchange';
  code?: string;
  redirect_uri?: string;
}

interface YandexTokenResponse {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

interface YandexUserInfo {
  id?: string;
  login?: string;
  display_name?: string;
  real_name?: string;
  first_name?: string;
  last_name?: string;
  default_email?: string;
  emails?: string[];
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

  const yandexClientId = Deno.env.get('YANDEX_CLIENT_ID')?.trim() ?? '';

  if (req.method === 'GET') {
    if (!yandexClientId) {
      return jsonResponse(
        { error: 'YANDEX_CLIENT_ID is not configured in Supabase Secrets' },
        500,
      );
    }
    return jsonResponse({ clientId: yandexClientId });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      { error: `Method ${req.method} not allowed. Expected POST or GET.` },
      405,
    );
  }

  let body: YandexAuthRequestBody;
  try {
    body = (await req.json()) as YandexAuthRequestBody;
  } catch (err) {
    return jsonResponse(
      {
        error: `Invalid JSON body: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      400,
    );
  }

  if (body.action === 'config') {
    if (!yandexClientId) {
      return jsonResponse(
        { error: 'YANDEX_CLIENT_ID is not configured in Supabase Secrets' },
        500,
      );
    }
    return jsonResponse({ clientId: yandexClientId });
  }

  const yandexClientSecret = Deno.env.get('YANDEX_CLIENT_SECRET')?.trim() ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';

  if (!yandexClientId) {
    return jsonResponse(
      { error: 'YANDEX_CLIENT_ID is not configured in Supabase Secrets' },
      500,
    );
  }
  if (!yandexClientSecret) {
    return jsonResponse(
      { error: 'YANDEX_CLIENT_SECRET is not configured in Supabase Secrets' },
      500,
    );
  }
  if (!supabaseUrl) {
    return jsonResponse(
      { error: 'SUPABASE_URL is not configured in Edge Function environment' },
      500,
    );
  }
  if (!serviceRoleKey) {
    return jsonResponse(
      { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured in Edge Function environment' },
      500,
    );
  }

  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const redirectUri =
    typeof body.redirect_uri === 'string' ? body.redirect_uri.trim() : '';

  if (!code) {
    return jsonResponse(
      { error: 'Authorization code is required for Yandex OAuth exchange.' },
      400,
    );
  }

  const formParams = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: yandexClientId,
    client_secret: yandexClientSecret,
  });
  if (redirectUri) {
    formParams.set('redirect_uri', redirectUri);
  }

  let tokenRes: Response;
  try {
    tokenRes = await fetch('https://oauth.yandex.ru/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formParams.toString(),
    });
  } catch (err) {
    return jsonResponse(
      {
        error: `Failed to reach https://oauth.yandex.ru/token: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      502,
    );
  }

  const tokenRaw = await tokenRes.text();
  let tokenJson: YandexTokenResponse = {};
  try {
    tokenJson = JSON.parse(tokenRaw) as YandexTokenResponse;
  } catch {
    // keep empty
  }

  if (!tokenRes.ok || !tokenJson.access_token) {
    const reason =
      tokenJson.error_description ||
      tokenJson.error ||
      tokenRaw ||
      tokenRes.statusText ||
      'Yandex token exchange failed';
    return jsonResponse(
      { error: `Yandex OAuth token error: ${reason}` },
      tokenRes.ok ? 400 : tokenRes.status,
    );
  }

  let infoRes: Response;
  try {
    infoRes = await fetch('https://login.yandex.ru/info?format=json', {
      method: 'GET',
      headers: {
        Authorization: `OAuth ${tokenJson.access_token}`,
      },
    });
  } catch (err) {
    return jsonResponse(
      {
        error: `Failed to reach https://login.yandex.ru/info: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      502,
    );
  }

  const infoRaw = await infoRes.text();
  if (!infoRes.ok) {
    return jsonResponse(
      {
        error: `Yandex profile request failed: ${
          infoRaw || infoRes.statusText
        }`,
      },
      infoRes.status,
    );
  }

  let info: YandexUserInfo;
  try {
    info = JSON.parse(infoRaw) as YandexUserInfo;
  } catch (err) {
    return jsonResponse(
      {
        error: `Invalid JSON from Yandex info endpoint: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      502,
    );
  }

  const email = (
    info.default_email ||
    (Array.isArray(info.emails) ? info.emails[0] : '') ||
    ''
  )
    .trim()
    .toLowerCase();

  if (!email) {
    return jsonResponse(
      {
        error:
          'Yandex ID did not provide an email address (enable login:email scope in oauth.yandex.ru app settings).',
      },
      400,
    );
  }

  const fullName =
    info.display_name ||
    info.real_name ||
    [info.first_name, info.last_name].filter(Boolean).join(' ') ||
    info.login ||
    email.split('@')[0];

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Ensure user record exists cleanly with confirmed email & metadata
  const { error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      auth_provider: 'yandex',
      yandex_id: String(info.id ?? ''),
    },
  });

  if (createErr) {
    const lowerMsg = createErr.message.toLowerCase();
    const alreadyExists =
      lowerMsg.includes('already') ||
      lowerMsg.includes('exists') ||
      createErr.code === 'email_exists';
    if (!alreadyExists) {
      return jsonResponse(
        {
          error: `Supabase Admin createUser error: ${createErr.message}`,
        },
        createErr.status || 500,
      );
    }
  }

  const { data: linkData, error: linkErr } =
    await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });

  if (linkErr || !linkData?.properties?.hashed_token) {
    return jsonResponse(
      {
        error: `Supabase Admin generateLink error: ${
          linkErr?.message || 'missing hashed_token'
        }`,
      },
      linkErr?.status || 500,
    );
  }

  return jsonResponse({
    hashed_token: linkData.properties.hashed_token,
    email,
    full_name: fullName,
    yandex_id: String(info.id ?? ''),
  });
});
