export { createSearchBot } from './agent/searchbot.js';
export { createHarness } from './core/harness.js';
export {
  createTool,
  createToolRegistry,
  resolveToolRegistry,
  isToolRegistry,
  isToolRegistryBuilder
} from './core/toolRegistry.js';
export { defineSearchBotConfig, loadSearchBotConfig } from './config/index.js';
export type { SearchBot, CreateSearchBotOptions } from './agent/searchbot.js';
export type {
  CreateHarnessOptions,
  Harness,
  HarnessRunOptions,
  HarnessRunResult,
  HarnessTrace
} from './core/types.js';
export type {
  CreateToolInput,
  ResolveToolRegistryOptions,
  ToolRegistryBuilder,
  ToolsetOptions
} from './core/toolRegistry.js';
export type { SearchBotUserConfig, LoadedSearchBotConfig } from './config/index.js';
export type {
  SearchBotConfig,
  SearchBotTrace,
  SearchBotAskOptions,
  SearchBotAskResult,
  SearchBotMessage,
  EvidenceSource,
  CitationValidation,
  ModelClient
} from './agent/types.js';
export { createOpenRouterClient, OpenRouterClient } from './providers/openrouter.js';
export { parseInlineCitations, stripInlineCitations, INLINE_CITATION_REGEX } from './utils/citations.js';
export type { InlineCitation } from './utils/citations.js';
export { inferSourceType } from './utils/source.js';
export type { SourceType } from './utils/source.js';
export { webSearch, pageSearch, pageFind, defaultTools } from './tools/index.js';
export type {
  WebSearchInput,
  WebSearchResponse,
  WebSearchResult,
  PageSearchInput,
  PageSearchResponse,
  PageSearchChunk,
  PageSearchMetadata,
  PageFindInput,
  PageFindResponse,
  PageFindMatch,
  ToolCall,
  ToolDefinition,
  ToolImplementation,
  ToolRegistry,
  ToolContext
} from './tools/index.js';
