export type InlineCitation = {
  token: string;
  url: string;
  start: number;
  end: number;
};

// Exact citation token format emitted by SearchBot final answers:
// [cite:https://example.com/source]
export const INLINE_CITATION_REGEX = /\[cite:(https?:\/\/[^\]\s]+)\]/g;

export function parseInlineCitations(text: string): InlineCitation[] {
  const citations: InlineCitation[] = [];
  for (const match of text.matchAll(INLINE_CITATION_REGEX)) {
    citations.push({
      token: match[0],
      url: match[1],
      start: match.index ?? 0,
      end: (match.index ?? 0) + match[0].length
    });
  }
  return citations;
}

export function stripInlineCitations(text: string): string {
  return text.replace(INLINE_CITATION_REGEX, '').replace(/\s+([.,;:!?])/g, '$1').replace(/[ \t]{2,}/g, ' ').trim();
}
