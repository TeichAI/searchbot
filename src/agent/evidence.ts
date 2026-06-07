import type { EvidenceSource, CitationValidation } from './types.js';
import { parseInlineCitations } from '../utils/citations.js';

export type EvidenceState = {
  sources: EvidenceSource[];
  byNormalizedUrl: Map<string, EvidenceSource>;
};

export function createEvidenceState(): EvidenceState {
  return { sources: [], byNormalizedUrl: new Map() };
}

export function normalizeEvidenceUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    if (parsed.pathname !== '/' && parsed.pathname.endsWith('/')) parsed.pathname = parsed.pathname.slice(0, -1);
    return parsed.toString();
  } catch {
    return url.trim();
  }
}

function nextSourceId(state: EvidenceState): string {
  return `S${state.sources.length + 1}`;
}

function upsertEvidence(
  state: EvidenceState,
  source: Omit<EvidenceSource, 'id'> & { id?: string }
): EvidenceSource | undefined {
  if (!source.url) return undefined;
  const normalized = normalizeEvidenceUrl(source.url);
  const existing = state.byNormalizedUrl.get(normalized);

  if (existing) {
    if (!existing.title && source.title) existing.title = source.title;
    if (!existing.snippet && source.snippet) existing.snippet = source.snippet;
    if (!existing.contentExcerpt && source.contentExcerpt) existing.contentExcerpt = source.contentExcerpt;
    return existing;
  }

  const evidence: EvidenceSource = {
    id: source.id ?? nextSourceId(state),
    url: source.url,
    ...(source.title ? { title: source.title } : {}),
    ...(source.snippet ? { snippet: source.snippet } : {}),
    ...(source.contentExcerpt ? { contentExcerpt: source.contentExcerpt } : {}),
    fromTool: source.fromTool
  };
  state.sources.push(evidence);
  state.byNormalizedUrl.set(normalized, evidence);
  return evidence;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

export function collectEvidenceAndEnrich(toolName: string, result: unknown, state: EvidenceState): unknown {
  if (!isRecord(result)) return result;

  if (toolName === 'webSearch' && Array.isArray(result.results)) {
    const enrichedResults = result.results.map((item) => {
      if (!isRecord(item)) return item;
      const url = asString(item.url);
      if (!url) return item;
      const evidence = upsertEvidence(state, {
        url,
        title: asString(item.title),
        snippet: asString(item.snippet),
        fromTool: 'webSearch'
      });
      return { ...item, sourceId: evidence?.id ?? item.sourceId };
    });
    return { ...result, results: enrichedResults };
  }

  if (toolName === 'pageSearch') {
    const url = asString(result.url);
    if (!url) return result;
    const evidence = upsertEvidence(state, {
      url,
      title: asString(result.title) ?? (isRecord(result.metadata) ? asString(result.metadata.title) : undefined),
      snippet: asString(result.description) ?? (isRecord(result.metadata) ? asString(result.metadata.description) : undefined),
      contentExcerpt: asString(result.summary) ?? asString(result.content),
      fromTool: 'pageSearch'
    });
    return { ...result, sourceId: evidence?.id ?? result.sourceId };
  }

  if (toolName === 'pageFind') {
    const url = asString(result.url);
    if (!url) return result;
    const matches = Array.isArray(result.matches) ? result.matches : [];
    const contentExcerpt = matches
      .map((match) => (isRecord(match) ? asString(match.text) : undefined))
      .filter((value): value is string => Boolean(value))
      .slice(0, 3)
      .join('\n\n');
    const evidence = upsertEvidence(state, {
      url,
      title: asString(result.title),
      contentExcerpt,
      fromTool: 'pageFind'
    });
    return { ...result, sourceId: evidence?.id ?? result.sourceId };
  }

  return result;
}

export function validateInlineCitations(answer: string, evidence: EvidenceSource[]): CitationValidation {
  const allowedUrls = evidence.map((source) => source.url);
  const allowedNormalized = new Set(allowedUrls.map(normalizeEvidenceUrl));
  const citedUrls = parseInlineCitations(answer).map((citation) => citation.url);
  const invalidUrls = citedUrls.filter((url) => !allowedNormalized.has(normalizeEvidenceUrl(url)));

  return {
    allowedUrls,
    citedUrls,
    invalidUrls,
    repaired: false
  };
}

export function formatAllowedUrlsForPrompt(evidence: EvidenceSource[]): string {
  return evidence
    .map((source) => `${source.id}: ${source.url}${source.title ? ` — ${source.title}` : ''}`)
    .join('\n');
}
