import type { ModelClient, SearchBotMessage } from '../agent/types.js';
import type { ToolDefinition } from '../tools/types.js';

export type ChatCompletionInput = {
  model: string;
  messages: SearchBotMessage[];
  tools?: ToolDefinition[];
  tool_choice?: 'auto' | 'none';
};

export type ProviderConfig = {
  apiKey: string;
  timeoutMs: number;
};

export type Provider = ModelClient;
