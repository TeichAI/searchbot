import { createOpenRouterClient } from '../providers/openrouter.js';
import { defaultTools } from '../tools/index.js';
import { resolveToolRegistry, type ToolsetOptions } from '../core/toolRegistry.js';
import { runToolLoop } from './toolLoop.js';
import type {
  ModelClient,
  ResolvedSearchBotConfig,
  SearchBotAskOptions,
  SearchBotAskResult,
  SearchBotConfig
} from './types.js';

export type SearchBot = {
  ask(question: string, options?: SearchBotAskOptions): Promise<SearchBotAskResult>;
};

export type CreateSearchBotOptions = SearchBotConfig & {
  client?: ModelClient;
  tools?: ToolsetOptions;
};

function resolveConfig(config: SearchBotConfig): ResolvedSearchBotConfig {
  return {
    openRouterApiKey: config.openRouterApiKey,
    model: config.model ?? process.env.SEARCHBOT_MODEL ?? 'openai/gpt-oss-20b',
    maxToolSteps: config.maxToolSteps ?? Number(process.env.SEARCHBOT_MAX_TOOL_STEPS ?? 8),
    timeoutMs: config.timeoutMs ?? Number(process.env.SEARCHBOT_TIMEOUT_MS ?? 20_000),
    debug: config.debug ?? false,
    systemPrompt: config.systemPrompt
  };
}

export function createSearchBot(options: CreateSearchBotOptions): SearchBot {
  const config = resolveConfig(options);
  const apiKey = config.openRouterApiKey;
  if (!options.client && !apiKey) {
    throw new Error('Missing openRouterApiKey. Provide openRouterApiKey or a custom client.');
  }
  const client = options.client ?? createOpenRouterClient({ apiKey: apiKey!, timeoutMs: config.timeoutMs });
  const tools = resolveToolRegistry(options.tools, { defaultTools, includeDefaults: true });

  return {
    ask(question: string, askOptions: SearchBotAskOptions = {}): Promise<SearchBotAskResult> {
      return runToolLoop({
        question,
        model: askOptions.model ?? config.model,
        maxToolSteps: askOptions.maxToolSteps ?? config.maxToolSteps,
        timeoutMs: config.timeoutMs,
        debug: askOptions.debug ?? config.debug,
        systemPrompt: config.systemPrompt,
        client,
        tools
      });
    }
  };
}
