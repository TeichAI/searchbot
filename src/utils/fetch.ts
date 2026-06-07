export const SEARCHBOT_USER_AGENT = 'SearchBot/0.1 (+https://github.com/TeichAI/SearchBot)';

export async function fetchWithTimeout(
  url: string | URL,
  init: RequestInit = {},
  timeoutMs = 20_000
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: init.signal ?? controller.signal
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function mergeHeaders(headers: HeadersInit | undefined, extra: Record<string, string>): HeadersInit {
  return {
    ...(headers && !Array.isArray(headers) && !(headers instanceof Headers) ? headers : {}),
    ...extra
  };
}
