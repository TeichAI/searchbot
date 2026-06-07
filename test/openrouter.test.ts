import { afterEach, describe, expect, it, vi } from 'vitest';
import { OpenRouterClient } from '../src/providers/openrouter.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('OpenRouterClient', () => {
  it('sends SearchBot attribution headers', async () => {
    let capturedInit: RequestInit | undefined;
    globalThis.fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      capturedInit = init;
      return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' } }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }) as unknown as typeof fetch;

    const client = new OpenRouterClient({ apiKey: 'test-key', timeoutMs: 1_000 });
    const response = await client.complete({
      model: 'test-model',
      messages: [{ role: 'user', content: 'hello' }]
    });

    expect(response.content).toBe('ok');
    expect(capturedInit?.headers).toMatchObject({
      Authorization: 'Bearer test-key',
      'HTTP-Referer': 'https://github.com/TeichAI/SearchBot',
      'X-Title': 'SearchBot by Tei'
    });
  });
});
