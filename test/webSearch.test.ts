import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeDuckDuckGoUrl, parseDuckDuckGoHtml } from '../src/tools/webSearch.js';

describe('webSearch parsing', () => {
  it('parses DuckDuckGo fixture results with model-friendly source metadata', () => {
    const html = readFileSync(join(process.cwd(), 'test/fixtures/duckduckgo.html'), 'utf8');
    const parsed = parseDuckDuckGoHtml(html, 'alpha beta', 10, 'example.com');

    expect(parsed.searchQuery).toBe('site:example.com alpha beta');
    expect(parsed.site).toBe('example.com');
    expect(parsed.results).toHaveLength(2);
    expect(parsed.results[0]).toMatchObject({
      sourceId: 'S1',
      rank: 1,
      title: 'Alpha Result',
      url: 'https://example.com/alpha',
      snippet: 'Alpha snippet text.',
      displayUrl: 'example.com/alpha',
      sourceType: 'official'
    });
    expect(parsed.results[1]?.rank).toBe(2);
    expect(parsed.results[1]?.sourceId).toBe('S2');
  });

  it('decodes DuckDuckGo redirect URLs', () => {
    expect(normalizeDuckDuckGoUrl('/l/?uddg=https%3A%2F%2Fexample.com%2Fdocs')).toBe('https://example.com/docs');
  });
});
