import { describe, expect, it } from 'vitest';
import { parseInlineCitations, stripInlineCitations } from '../src/utils/citations.js';

describe('inline citations', () => {
  it('parses SearchBot citation tokens', () => {
    const text = 'Google DeepMind is an AI lab. [cite:https://deepmind.google/about/] It builds models. [cite:https://deepmind.google/]';
    const citations = parseInlineCitations(text);

    expect(citations).toEqual([
      expect.objectContaining({ token: '[cite:https://deepmind.google/about/]', url: 'https://deepmind.google/about/' }),
      expect.objectContaining({ token: '[cite:https://deepmind.google/]', url: 'https://deepmind.google/' })
    ]);
  });

  it('strips citation tokens for plain UI text', () => {
    const text = 'Google DeepMind is an AI lab. [cite:https://deepmind.google/about/]';
    expect(stripInlineCitations(text)).toBe('Google DeepMind is an AI lab.');
  });
});
