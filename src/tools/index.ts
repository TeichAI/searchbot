import type { ToolRegistry } from './types.js';
import { webSearchTool } from './webSearch.js';
import { pageSearchTool } from './pageSearch.js';
import { pageFindTool } from './pageFind.js';

export const defaultTools: ToolRegistry = {
  webSearch: webSearchTool,
  pageSearch: pageSearchTool,
  pageFind: pageFindTool
};

export function toolDefinitions(registry: ToolRegistry) {
  return Object.values(registry).map((tool) => tool.definition);
}

export { webSearch, webSearchTool, parseDuckDuckGoHtml, normalizeDuckDuckGoUrl } from './webSearch.js';
export type { WebSearchInput, WebSearchResponse, WebSearchResult } from './webSearch.js';
export { pageSearch, pageSearchTool, extractPageContent, extractReadableText, rankChunks, splitIntoChunks } from './pageSearch.js';
export type { PageSearchInput, PageSearchResponse, PageSearchChunk, PageSearchMetadata } from './pageSearch.js';
export { pageFind, pageFindTool } from './pageFind.js';
export type { PageFindInput, PageFindResponse, PageFindMatch } from './pageFind.js';
export type { ToolCall, ToolDefinition, ToolImplementation, ToolRegistry, ToolContext } from './types.js';
