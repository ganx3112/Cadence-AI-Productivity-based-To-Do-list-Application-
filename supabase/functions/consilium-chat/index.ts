// Supabase Edge Function: consilium-chat
// Proxies Consilium & Gemini AI requests securely using server-side GEMINI_API_KEY secret.

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
] as const;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function buildModelCandidates(requestedModel?: unknown): string[] {
  const cleaned =
    typeof requestedModel === 'string'
      ? requestedModel.trim().replace(/^models\//i, '')
      : '';
  const list: string[] = [];
  if (cleaned) list.push(cleaned);
  for (const m of GEMINI_MODELS) {
    if (!list.includes(m)) list.push(m);
  }
  return list;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: `Method ${req.method} not allowed. Use POST.` }, 405);
  }

  const apiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'GEMINI_API_KEY is not configured in Supabase Edge Function secrets.',
      },
      500
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const contents = payload.contents;
  if (!Array.isArray(contents) || contents.length === 0) {
    return jsonResponse(
      { error: 'Request payload must include a non-empty contents array.' },
      400
    );
  }

  const geminiBody: Record<string, unknown> = {
    contents,
  };
  if (payload.systemInstruction !== undefined) {
    geminiBody.systemInstruction = payload.systemInstruction;
  }
  if (payload.generationConfig !== undefined) {
    geminiBody.generationConfig = payload.generationConfig;
  }

  const models = buildModelCandidates(payload.model);
  let lastStatus = 502;
  let lastError = 'All Gemini models failed to respond.';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(geminiBody),
      });

      if (upstream.ok) {
        const data = (await upstream.json()) as Record<string, unknown>;
        return jsonResponse({ ...data, modelUsed: model }, 200);
      }

      const errText = await upstream.text().catch(() => '');
      lastStatus = upstream.status;
      lastError =
        upstream.status === 429
          ? 'Gemini rate limit reached (HTTP 429). Please try again shortly.'
          : `Gemini (${model}) HTTP ${upstream.status}: ${errText.slice(0, 240)}`;
    } catch (err) {
      lastStatus = 502;
      lastError =
        err instanceof Error
          ? `Upstream error on ${model}: ${err.message}`
          : `Upstream network error on ${model}`;
    }
  }

  return jsonResponse({ error: lastError }, lastStatus);
});
