export type SourceType = 'official' | 'docs' | 'news' | 'wiki' | 'blog' | 'unknown';

const NEWS_HOST_HINTS = [
  'reuters.com',
  'apnews.com',
  'bbc.',
  'nytimes.com',
  'washingtonpost.com',
  'theguardian.com',
  'bloomberg.com',
  'wsj.com',
  'cnn.com',
  'npr.org',
  'theverge.com',
  'techcrunch.com'
];

export function tokenizeForSource(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 2 && !['what', 'who', 'how', 'why', 'when', 'where', 'the', 'and', 'for'].includes(token));
}

export function inferSourceType(url: string, options: { title?: string; query?: string } = {}): SourceType {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'unknown';
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const path = parsed.pathname.toLowerCase();
  const title = options.title?.toLowerCase() ?? '';
  const haystack = `${host} ${path} ${title}`;

  if (host === 'wikipedia.org' || host.endsWith('.wikipedia.org')) return 'wiki';
  if (host.startsWith('docs.') || host.startsWith('developer.') || /(^|\/)docs?(\/|$)/.test(path)) return 'docs';
  if (host.startsWith('blog.') || /(^|\/)blogs?(\/|$)/.test(path) || title.includes('blog')) return 'blog';
  if (NEWS_HOST_HINTS.some((hint) => host.includes(hint))) return 'news';

  const queryTokens = tokenizeForSource(options.query ?? '');
  if (queryTokens.length > 0) {
    const hostTokens = new Set(tokenizeForSource(host.replace(/\.(com|org|net|ai|io|dev|gov|edu|co|uk)$/i, '')));
    const titleTokens = new Set(tokenizeForSource(title));
    const matches = queryTokens.filter((token) => hostTokens.has(token) || titleTokens.has(token));
    if (matches.length > 0 && !['medium.com', 'github.com', 'youtube.com', 'linkedin.com', 'x.com', 'twitter.com'].includes(host)) {
      return 'official';
    }
  }

  if (haystack.includes('official site') || haystack.includes('official website')) return 'official';
  return 'unknown';
}

export function stableSourceId(index: number): string {
  return `S${index + 1}`;
}
