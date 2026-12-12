import { Capacitor, CapacitorHttp, type HttpResponse } from '@capacitor/core';

const NULL_BODY_STATUSES = new Set([100, 101, 102, 103, 204, 205, 304]);

/**
 * Extracts a clean hostname string for diagnostic network error messages.
 */
function extractHostname(url: string): string {
  try {
    return new URL(url).hostname || 'unknown-host';
  } catch {
    const match = url.match(/^https?:\/\/([^/:?#]+)/i);
    return match?.[1] || 'unknown-host';
  }
}

/**
 * Normalizes HeadersInit (Headers, tuple array, or plain object) into a plain Record<string, string>.
 */
export function serializeHeaders(headers?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headers) return result;

  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }

  if (Array.isArray(headers)) {
    for (const entry of headers) {
      if (Array.isArray(entry) && entry.length >= 2) {
        result[String(entry[0])] = String(entry[1]);
      }
    }
    return result;
  }

  for (const [key, value] of Object.entries(headers)) {
    if (value !== undefined && value !== null) {
      result[key] = String(value);
    }
  }
  return result;
}

function findHeaderCaseInsensitive(
  headers: Record<string, string>,
  targetName: string
): string | undefined {
  const lower = targetName.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

async function resolveRequestArgs(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<{
  url: string;
  method: string;
  headers: Record<string, string>;
  data: unknown;
}> {
  if (typeof Request !== 'undefined' && input instanceof Request) {
    const mergedHeaders = {
      ...serializeHeaders(input.headers),
      ...serializeHeaders(init?.headers),
    };
    let rawBody: BodyInit | null | undefined = init?.body;
    if (rawBody === undefined && input.method !== 'GET' && input.method !== 'HEAD') {
      try {
        const cloned = input.clone();
        const text = await cloned.text();
        if (text) rawBody = text;
      } catch {
        // ignore if body cannot be cloned
      }
    }
    return {
      url: input.url,
      method: (init?.method || input.method || 'GET').toUpperCase(),
      headers: mergedHeaders,
      data: formatNativeBody(rawBody, mergedHeaders),
    };
  }

  const url = typeof input === 'string' ? input : input.toString();
  const headers = serializeHeaders(init?.headers);
  return {
    url,
    method: (init?.method || 'GET').toUpperCase(),
    headers,
    data: formatNativeBody(init?.body, headers),
  };
}

function formatNativeBody(
  body: BodyInit | null | undefined,
  headers: Record<string, string>
): unknown {
  if (body === undefined || body === null) return undefined;

  if (typeof body === 'string') {
    if (!findHeaderCaseInsensitive(headers, 'content-type')) {
      headers['Content-Type'] = 'text/plain;charset=UTF-8';
    }
    const contentType = findHeaderCaseInsensitive(headers, 'content-type') || '';
    if (contentType.toLowerCase().includes('application/json')) {
      try {
        const parsed = JSON.parse(body);
        if (parsed !== null && typeof parsed === 'object') {
          return parsed;
        }
      } catch {
        // pass raw string if not an object/array JSON literal
      }
    }
    return body;
  }

  if (body instanceof URLSearchParams) {
    if (!findHeaderCaseInsensitive(headers, 'content-type')) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
    }
    return body.toString();
  }

  return body;
}

function buildWebResponse(nativeRes: HttpResponse): Response {
  const status = typeof nativeRes.status === 'number' && nativeRes.status > 0 ? nativeRes.status : 200;
  const responseHeaders = new Headers();

  if (nativeRes.headers && typeof nativeRes.headers === 'object') {
    for (const [key, value] of Object.entries(nativeRes.headers)) {
      if (value === undefined || value === null) continue;
      try {
        responseHeaders.set(key, Array.isArray(value) ? value.join(', ') : String(value));
      } catch {
        // ignore malformed header names from native layer
      }
    }
  }

  if (NULL_BODY_STATUSES.has(status)) {
    return new Response(null, {
      status,
      headers: responseHeaders,
    });
  }

  let body: BodyInit | null = null;
  if (nativeRes.data !== undefined && nativeRes.data !== null) {
    body = typeof nativeRes.data === 'string' ? nativeRes.data : JSON.stringify(nativeRes.data);
  }

  return new Response(body, {
    status,
    headers: responseHeaders,
  });
}

/**
 * Fetch wrapper that uses window.fetch first and automatically falls back to
 * native CapacitorHttp on Android if WebView networking throws TypeError
 * (e.g. "Failed to fetch" after returning from Chrome Custom Tabs OAuth).
 */
export async function resilientFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  try {
    return await window.fetch(input, init);
  } catch (fetchErr) {
    const isNetworkTypeError = fetchErr instanceof TypeError;
    if (!Capacitor.isNativePlatform() || !isNetworkTypeError || init?.signal?.aborted) {
      throw fetchErr;
    }

    const args = await resolveRequestArgs(input, init);
    try {
      const nativeRes = await CapacitorHttp.request({
        url: args.url,
        method: args.method,
        headers: args.headers,
        data: args.data,
      });
      return buildWebResponse(nativeRes);
    } catch (nativeErr) {
      const hostname = extractHostname(args.url);
      const nativeMsg = nativeErr instanceof Error ? nativeErr.message : String(nativeErr);
      const fetchMsg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
      throw new Error(
        `Network request to ${hostname} failed (${nativeMsg}; WebView fetch: ${fetchMsg})`
      );
    }
  }
}
