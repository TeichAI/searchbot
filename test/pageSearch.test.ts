import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractPageContent, rankChunks } from '../src/tools/pageSearch.js';

describe('pageSearch extraction', () => {
  it('extracts readable HTML content and removes noisy regions', () => {
    const html = readFileSync(join(process.cwd(), 'test/fixtures/page.html'), 'utf8');
    const result = extractPageContent(html, 'https://example.com/research');

    expect(result.title).toBe('Example Research Page');
    expect(result.description).toBe('A useful page for testing extraction.');
    expect(result.summary).toContain('Research Findings');
    expect(result.content).toContain('Research Findings');
    expect(result.content).toContain('OpenRouter model calls');
    expect(result.metadata).toMatchObject({ title: 'Example Research Page', sourceType: 'unknown' });
    expect(result.content).not.toContain('Navigation should not appear');
    expect(result.content).not.toContain('Footer should not appear');
    expect(result.content).not.toContain('window.noisy');
  });

  it('returns compact relevant chunks when a query is provided', () => {
    const html = readFileSync(join(process.cwd(), 'test/fixtures/page.html'), 'utf8');
    const result = extractPageContent(html, 'https://example.com/research', 'OpenRouter tools', 2000, 3);

    expect(result.relevantChunks.length).toBeGreaterThan(0);
    expect(result.content).toContain('OpenRouter model calls');
  });

  it('ranks chunks by query keyword overlap', () => {
    const chunks = rankChunks(
      'Gardens and weather are unrelated. OpenRouter tools inspect search results and cite sources.',
      'OpenRouter search tools'
    );

    expect(chunks[0]?.text).toContain('OpenRouter');
    expect(chunks[0]?.score).toBeGreaterThan(0);
  });
});
