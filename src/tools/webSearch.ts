import * as cheerio from 'cheerio';
import { z } from 'zod';
import type { ToolImplementation } from './types.js';
import { fetchWithTimeout } from '../utils/fetch.js';
import { normalizeWhitespace } from '../utils/html.js';
import { withCache } from '../utils/cache.js';
import { inferSourceType, stableSourceId, type SourceType } from '../utils/source.js';

const WebSearchInputSchema = z.object({
  query: z.string().min(1),
  site: z.string().min(1).optional(),
  maxResults: z.number().int().min(1).max(10).optional().default(5)
});

export type WebSearchInput = z.input<typeof WebSearchInputSchema>;

export type WebSearchResult = {
  sourceId: string;
  rank: number;
  title: string;
  url: string;
  snippet?: string;
  displayUrl?: string;
  sourceType?: SourceType;
};

export type WebSearchResponse = {
  query: string;
  searchQuery: string;
  site?: string;
  results: WebSearchResult[];
  error?: {
    message: string;
    code?: string;
  };
};

function buildSearchQuery(query: string, site?: string): string {
  return site ? `site:${site} ${query}` : query;
}

export function normalizeDuckDuckGoUrl(href: string): string {
  if (!href) return href;

  try {
    const url = new URL(href, 'https://duckduckgo.com');
    const wrapped = url.searchParams.get('uddg');
    if (wrapped) return wrapped;
    if (url.hostname.endsWith('duckduckgo.com') && url.pathname === '/l/') {
      return href;
    }
    return url.toString();
  } catch {
    return href;
  }
}

export function parseDuckDuckGoHtml(html: string, query: string, maxResults = 5, site?: string): WebSearchResponse {
  const $ = cheerio.load(html);
  const results: WebSearchResult[] = [];
  const searchQuery = buildSearchQuery(query, site);

  $('.result').each((_, element) => {
    if (results.length >= maxResults) return false;

    const row = $(element);
    const anchor = row.find('.result__a').first();
    const title = normalizeWhitespace(anchor.text());
    const href = anchor.attr('href') ?? '';
    const url = normalizeDuckDuckGoUrl(href);
    const snippet = normalizeWhitespace(row.find('.result__snippet').first().text());
    const displayUrl = normalizeWhitespace(row.find('.result__url').first().text());

    if (!title || !url) return;

    const rank = results.length + 1;
    results.push({
      sourceId: stableSourceId(results.length),
      rank,
      title,
      url,
      ...(snippet ? { snippet } : {}),
      ...(displayUrl ? { displayUrl } : {}),
      sourceType: inferSourceType(url, { title, query })
    });
  });

  return { query, searchQuery, ...(site ? { site } : {}), results };
}

export async function webSearch(input: WebSearchInput, context = { timeoutMs: 20_000 }): Promise<WebSearchResponse> {
  const parsed = WebSearchInputSchema.parse(input);
  const cacheInput = { query: parsed.query, site: parsed.site, maxResults: parsed.maxResults };

  // Keep timeout out of the cache key; cached results should depend on query shape, not network settings.
  return withCache(
    { namespace: 'webSearch', input: cacheInput, ttlMs: 24 * 60 * 60 * 1000 },
    async () => {
      const searchQuery = buildSearchQuery(parsed.query, parsed.site);
      const searchUrl = new URL('https://html.duckduckgo.com/html/');
      searchUrl.searchParams.set('q', searchQuery);

      try {
        const response = await fetchWithTimeout(
          searchUrl,
          {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
              Accept: 'text/html,application/xhtml+xml',
              'Accept-Language': 'en-US,en;q=0.9'
            }
          },
          context.timeoutMs
        );

        if (!response.ok) {
          return {
            query: parsed.query,
            searchQuery,
            ...(parsed.site ? { site: parsed.site } : {}),
            results: [],
            error: {
              message: `DuckDuckGo returned HTTP ${response.status}`,
              code: 'HTTP_ERROR'
            }
          };
        }

        const html = await response.text();
        const parsedHtml = parseDuckDuckGoHtml(html, parsed.query, parsed.maxResults, parsed.site);

        if (response.status === 202 && parsedHtml.results.length === 0) {
          return {
            ...parsedHtml,
            error: {
              message: 'DuckDuckGo returned a challenge page instead of search results.',
              code: 'DUCKDUCKGO_CHALLENGE'
            }
          };
        }

        return parsedHtml;
      } catch (error) {
        return {
          query: parsed.query,
          searchQuery,
          ...(parsed.site ? { site: parsed.site } : {}),
          results: [],
          error: {
            message: error instanceof Error ? error.message : String(error),
            code: 'WEB_SEARCH_FAILED'
          }
        };
      }
    },
    (value) => !value.error
  );
}

export const webSearchTool: ToolImplementation<WebSearchInput, WebSearchResponse> = {
  definition: {
    type: 'function',
    function: {
      name: 'webSearch',
      description: 'Search the web with DuckDuckGo HTML and return ranked, source-typed results with source IDs. Supports optional site-scoped search.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The web search query.'
          },
          site: {
            type: 'string',
            description: 'Optional domain to restrict the search to, e.g. deepmind.google. The tool will issue a site: query.'
          },
          maxResults: {
            type: 'integer',
            minimum: 1,
            maximum: 10,
            default: 5,
            description: 'Maximum number of results to return.'
          }
        },
        required: ['query'],
        additionalProperties: false
      }
    }
  },
  execute: webSearch
};
