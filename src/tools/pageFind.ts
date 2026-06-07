import { z } from 'zod';
import type { ToolImplementation } from './types.js';
import { fetchWithTimeout, SEARCHBOT_USER_AGENT } from '../utils/fetch.js';
import { normalizeWhitespace, truncate } from '../utils/html.js';
import { withCache } from '../utils/cache.js';
import { inferSourceType, type SourceType } from '../utils/source.js';
import { extractReadableText, splitIntoChunks } from './pageSearch.js';

const PageFindInputSchema = z.object({
  url: z.string().url(),
  terms: z.array(z.string().min(1)).min(1).max(10),
  maxMatches: z.number().int().min(1).max(20).optional().default(8)
});

export type PageFindInput = z.input<typeof PageFindInputSchema>;

export type PageFindMatch = {
  term: string;
  text: string;
};

export type PageFindResponse = {
  sourceId?: string;
  url: string;
  title?: string;
  sourceType: SourceType;
  matches: PageFindMatch[];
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

function findMatches(text: string, terms: string[], maxMatches: number): PageFindMatch[] {
  const chunks = splitIntoChunks(text);
  const matches: PageFindMatch[] = [];
  const normalizedTerms = terms.map((term) => normalizeWhitespace(term)).filter(Boolean);

  for (const term of normalizedTerms) {
    const needle = term.toLowerCase();
    for (const chunk of chunks) {
      if (matches.length >= maxMatches) return matches;
      if (!chunk.toLowerCase().includes(needle)) continue;
      const text = truncate(chunk, 1_200);
      if (matches.some((match) => match.term === term && match.text === text)) continue;
      matches.push({ term, text });
    }
  }

  return matches;
}

async function fetchAndFind(input: z.infer<typeof PageFindInputSchema>, timeoutMs: number): Promise<PageFindResponse> {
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
        sourceType: inferSourceType(input.url),
        matches: [],
        error: {
          message: `Page returned HTTP ${response.status}`,
          code: 'HTTP_ERROR'
        }
      };
    }

    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    let title: string | undefined;
    let text: string;

    if (contentType.includes('text/plain')) {
      text = await response.text();
    } else if (!contentType || contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
      const extracted = extractReadableText(await response.text());
      title = extracted.title;
      text = extracted.text;
    } else {
      return {
        sourceId: 'S1',
        url: input.url,
        sourceType: inferSourceType(input.url),
        matches: [],
        error: {
          message: `Unsupported content type: ${contentType}`,
          code: 'UNSUPPORTED_CONTENT_TYPE'
        }
      };
    }

    return {
      sourceId: 'S1',
      url: input.url,
      ...(title ? { title } : {}),
      sourceType: inferSourceType(input.url, { title }),
      matches: findMatches(text, input.terms, input.maxMatches)
    };
  } catch (error) {
    return {
      sourceId: 'S1',
      url: input.url,
      sourceType: inferSourceType(input.url),
      matches: [],
      error: {
        message: error instanceof Error ? error.message : String(error),
        code: 'PAGE_FIND_FAILED'
      }
    };
  }
}

export async function pageFind(input: PageFindInput, context = { timeoutMs: 20_000 }): Promise<PageFindResponse> {
  const parsed = PageFindInputSchema.parse(input);
  return withCache(
    { namespace: 'pageFind', input: parsed, ttlMs: 7 * 24 * 60 * 60 * 1000 },
    () => fetchAndFind(parsed, context.timeoutMs),
    (value) => !value.error
  );
}

export const pageFindTool: ToolImplementation<PageFindInput, PageFindResponse> = {
  definition: {
    type: 'function',
    function: {
      name: 'pageFind',
      description: 'Fetch a URL and return paragraphs/chunks containing exact verification terms. Use for checking a specific claim on a page.',
      parameters: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            format: 'uri',
            description: 'The HTTP or HTTPS URL to inspect.'
          },
          terms: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
            maxItems: 10,
            description: 'Exact words or phrases to find on the page.'
          },
          maxMatches: {
            type: 'integer',
            minimum: 1,
            maximum: 20,
            default: 8,
            description: 'Maximum matching chunks to return.'
          }
        },
        required: ['url', 'terms'],
        additionalProperties: false
      }
    }
  },
  execute: pageFind
};
