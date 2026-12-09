// fetch with a timeout and a readable result. Never throws on an HTTP status; it does throw on a
// network error or timeout (callers that expect a refusal at the connection level catch it).

export const DEFAULT_TIMEOUT_MS = 15_000;

export type HttpResult = {
  url: string;
  status: number;
  headers: Headers;
  text: string;
  /** Parsed JSON body, or undefined when the body is not JSON. */
  json: unknown;
};

export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
  return fetch(url, { redirect: 'manual', ...init, signal: AbortSignal.timeout(timeoutMs) });
}

export async function request(url: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<HttpResult> {
  const response = await fetchWithTimeout(url, init, timeoutMs);
  const text = await response.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { url, status: response.status, headers: response.headers, text, json };
}

/** A short description of a response for failure messages. */
export function describe(result: HttpResult): string {
  const body = result.text.length > 300 ? `${result.text.slice(0, 300)}…` : result.text;
  return `${result.url} -> HTTP ${result.status}: ${body || '(empty body)'}`;
}
