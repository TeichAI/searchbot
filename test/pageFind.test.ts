import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageFind } from '../src/tools/pageFind.js';

const originalFetch = globalThis.fetch;
const originalCache = process.env.SEARCHBOT_CACHE;

afterEach(() => {
  globalThis.fetch = originalFetch;
  process.env.SEARCHBOT_CACHE = originalCache;
  vi.restoreAllMocks();
});

describe('pageFind', () => {
  it('returns chunks containing exact terms', async () => {
    process.env.SEARCHBOT_CACHE = '0';
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        '<html><head><title>Test Page</title></head><body><p>Google Brain and DeepMind joined to become Google DeepMind in April 2023.</p><p>Unrelated paragraph.</p></body></html>',
        { status: 200, headers: { 'content-type': 'text/html' } }
      );
    }) as unknown as typeof fetch;

    const result = await pageFind(
      { url: 'https://deepmind.google/example', terms: ['April 2023'] },
      { timeoutMs: 1_000 }
    );

    expect(result.title).toBe('Test Page');
    expect(result.matches).toEqual([
      {
        term: 'April 2023',
        text: 'Google Brain and DeepMind joined to become Google DeepMind in April 2023.'
      }
    ]);
  });
});
