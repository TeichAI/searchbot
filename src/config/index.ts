import type { SearchBotConfig } from '../agent/types.js';
import type { ToolsetOptions } from '../core/toolRegistry.js';

export type SearchBotUserConfig = Omit<SearchBotConfig, 'tools'> & {
  tools?: ToolsetOptions;
};

export function defineSearchBotConfig(config: SearchBotUserConfig): SearchBotUserConfig {
  return config;
}

export { loadSearchBotConfig } from './loadConfig.js';
export type { LoadedSearchBotConfig } from './loadConfig.js';
