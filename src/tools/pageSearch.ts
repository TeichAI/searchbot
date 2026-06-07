import * as cheerio from 'cheerio';
import { z } from 'zod';
import type { ToolImplementation } from './types.js';
import { fetchWithTimeout, SEARCHBOT_USER_AGENT } from '../utils/fetch.js';
import { normalizeWhitespace, truncate, uniqueNonEmpty } from '../utils/html.js';
import { withCache } from '../utils/cache.js';
import { inferSourceType, type SourceType } from '../utils/source.js';

const PageSearchInputSchema = z.object({
  url: z.string().url(),
  query: z.string().min(1).optional(),
  maxChars: z.number().int().min(500).max(12_000).optional().default(4_000),
  maxChunks: z.number().int().min(1).max(10).optional().default(5),
  includeFullContent: z.boolean().optional().default(false)
});

export type PageSearchInput = z.input<typeof PageSearchInputSchema>;

export type PageSearchChunk = {
  text: string;
  score: number;
};

export type PageSearchMetadata = {
  title?: string;
  description?: string;
  sourceType: SourceType;
  contentLength: number;
  extractedAt: string;
};

export type PageSearchResponse = {
  sourceId?: string;
  url: string;
  summary: string;
  relevantChunks: PageSearchChunk[];
  metadata: PageSearchMetadata;
  /** Compact answer-facing content kept for backwards compatibility. Prefer summary/relevantChunks. */
  content: string;
  /** Backwards-compatible alias for relevantChunks. */
  chunks?: PageSearchChunk[];
  title?: string;
  description?: string;
  error?: {
    message: string;
    code?: string;
  };
};

function assertHttpUrl(rawUrl: string): URL {
  const url = new URL(rawUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol: ${url.protocol}`);
  }
  return url;
}

function tokenize(text: string): string[] {
  return normalizeWhitespace(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((token) => token.length > 2);
}

export function splitIntoChunks(text: string): string[] {
  const paragraphs = text
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z0-9])/g)
    .map(normalizeWhitespace)
    .filter((part) => part.length >= 40);

  if (paragraphs.length > 0) return paragraphs;
  return text.match(/.{1,800}(?:\s|$)/g)?.map(normalizeWhitespace).filter(Boolean) ?? [];
}

export function rankChunks(text: string, query: string, maxChunks = 5): PageSearchChunk[] {
  const terms = new Set(tokenize(query));
  if (terms.size === 0) return [];

  return splitIntoChunks(text)
    .map((chunk) => {
      const tokens = tokenize(chunk);
      const uniqueTokens = new Set(tokens);
      let overlap = 0;
      for (const term of terms) {
        if (uniqueTokens.has(term)) overlap += 1;
      }

      const density = tokens.length > 0 ? overlap / Math.sqrt(tokens.length) : 0;
      const exactBonus = chunk.toLowerCase().includes(query.toLowerCase()) ? 2 : 0;
      return {
        text: truncate(chunk, 1_200),
        score: Number((overlap + density + exactBonus).toFixed(4))
      };
    })
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxChunks);
}

export type ExtractedPageText = {
  title?: string;
  description?: string;
  headings: string[];
  text: string;
};

export function extractReadableText(html: string): ExtractedPageText {
  const $ = cheerio.load(html);

  $('script, style, noscript, svg, nav, footer, header, form, iframe, canvas').remove();

  const title = normalizeWhitespace($('title').first().text() || $('h1').first().text());
  const description = normalizeWhitespace(
    $('meta[name="description"]').attr('content') ?? $('meta[property="og:description"]').attr('content') ?? ''
  );
  const headings = uniqueNonEmpty(
    $('h1, h2, h3')
      .map((_, element) => $(element).text())
      .get()
  );

  const readableParts = uniqueNonEmpty(
    $('body')
      .find('h1, h2, h3, h4, p, li, blockquote, pre, td, th')
      .map((_, element) => $(element).text())
      .get()
  );
  const bodyText = readableParts.length > 0 ? readableParts.join('\n\n') : normalizeWhitespace($('body').text());
  const sections = [
    title ? `Title: ${title}` : '',
    description ? `Description: ${description}` : '',
    headings.length > 0 ? `Headings: ${headings.join(' | ')}` : '',
    bodyText
  ].filter(Boolean);

  return {
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    headings,
    text: sections.join('\n\n')
  };
}

function summarizeText(text: string, maxChars: number): string {
  return truncate(text, Math.min(maxChars, 1_200));
}

function makePageResponse(input: {
  url: string;
  title?: string;
  description?: string;
  text: string;
  query?: string;
  maxChars: number;
  maxChunks: number;
  includeFullContent: boolean;
}): PageSearchResponse {
  const relevantChunks = input.query ? rankChunks(input.text, input.query, input.maxChunks) : [];
  const summary = summarizeText(input.text, input.maxChars);
  const compactContent =
    relevantChunks.length > 0 ? relevantChunks.map((chunk) => chunk.text).join('\n\n') : summary;
  const content = truncate(input.includeFullContent ? input.text : compactContent, input.maxChars);
  const metadata: PageSearchMetadata = {
    ...(input.title ? { title: input.title } : {}),
    ...(input.description ? { description: input.description } : {}),
    sourceType: inferSourceType(input.url, { title: input.title }),
    contentLength: input.text.length,
    extractedAt: new Date().toISOString()
  };

  return {
    sourceId: 'S1',
    url: input.url,
    ...(input.title ? { title: input.title } : {}),
    ...(input.description ? { description: input.description } : {}),
    summary,
    relevantChunks,
    metadata,
    content,
    ...(relevantChunks.length > 0 ? { chunks: relevantChunks } : {})
  };
}

export function extractPageContent(
  html: string,
  url: string,
  query?: string,
  maxChars = 4_000,
  maxChunks = 5,
  includeFullContent = false
): PageSearchResponse {
  const extracted = extractReadableText(html);
  return makePageResponse({
    url,
    title: extracted.title,
    description: extracted.description,
    text: extracted.text,
    query,
    maxChars,
    maxChunks,
    includeFullContent
  });
}

async function fetchPage(input: z.infer<typeof PageSearchInputSchema>, timeoutMs: number): Promise<PageSearchResponse> {
  try {
    const url = assertHttpUrl(input.url);
    const response = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': SEARCHBOT_USER_AGENT,
          Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5'
        }
      },
      timeoutMs
    );

    if (!response.ok) {
      return {
        sourceId: 'S1',
        url: input.url,
        summary: '',
        relevantChunks: [],
        metadata: {
          sourceType: inferSourceType(input.url),
          contentLength: 0,
          extractedAt: new Date().toISOString()
        },
        content: '',
        error: {
          message: `Page returned HTTP ${response.status}`,
          code: 'HTTP_ERROR'
        }
      };
    }

    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';

    if (contentType.includes('text/plain')) {
      const text = await response.text();
      return makePageResponse({
        url: input.url,
        text,
        query: input.query,
        maxChars: input.maxChars,
        maxChunks: input.maxChunks,
        includeFullContent: input.includeFullContent
      });
    }

    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return {
        sourceId: 'S1',
        url: input.url,
        summary: '',
        relevantChunks: [],
        metadata: {
          sourceType: inferSourceType(input.url),
          contentLength: 0,
          extractedAt: new Date().toISOString()
        },
        content: '',
        error: {
          message: `Unsupported content type: ${contentType}`,
          code: 'UNSUPPORTED_CONTENT_TYPE'
        }
      };
    }

    const html = await response.text();
    return extractPageContent(html, input.url, input.query, input.maxChars, input.maxChunks, input.includeFullContent);
  } catch (error) {
    return {
      sourceId: 'S1',
      url: input.url,
      summary: '',
      relevantChunks: [],
      metadata: {
        sourceType: inferSourceType(input.url),
        contentLength: 0,
        extractedAt: new Date().toISOString()
      },
      content: '',
      error: {
        message: error instanceof Error ? error.message : String(error),
        code: 'PAGE_SEARCH_FAILED'
      }
    };
  }
}

export async function pageSearch(input: PageSearchInput, context = { timeoutMs: 20_000 }): Promise<PageSearchResponse> {
  const parsed = PageSearchInputSchema.parse(input);
  const cacheInput = {
    url: parsed.url,
    query: parsed.query,
    maxChars: parsed.maxChars,
    maxChunks: parsed.maxChunks,
    includeFullContent: parsed.includeFullContent
  };

  return withCache(
    { namespace: 'pageSearch', input: cacheInput, ttlMs: 7 * 24 * 60 * 60 * 1000 },
    () => fetchPage(parsed, context.timeoutMs),
    (value) => !value.error
  );
}

export const pageSearchTool: ToolImplementation<PageSearchInput, PageSearchResponse> = {
  definition: {
    type: 'function',
    function: {
      name: 'pageSearch',
      description:
        'Fetch a URL and return compact extracted page evidence: summary, query-relevant chunks, and metadata. Use includeFullContent only when necessary.',
      parameters: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            format: 'uri',
            description: 'The HTTP or HTTPS URL to inspect.'
          },
          query: {
            type: 'string',
            description: 'Optional query used to rank page chunks for relevance.'
          },
          maxChars: {
            type: 'integer',
            minimum: 500,
            maximum: 12000,
            default: 4000,
            description: 'Maximum characters of compact content to return.'
          },
          maxChunks: {
            type: 'integer',
            minimum: 1,
            maximum: 10,
            default: 5,
            description: 'Maximum number of relevant chunks to return.'
          },
          includeFullContent: {
            type: 'boolean',
            default: false,
            description: 'Return truncated full extracted page text instead of compact evidence. Usually leave false.'
          }
        },
        required: ['url'],
        additionalProperties: false
      }
    }
  },
  execute: pageSearch
};
