import type { ToolCall, ToolDefinition } from '../tools/types.js';

export type SearchBotRole = 'system' | 'user' | 'assistant' | 'tool';

export type SearchBotMessage = {
  role: SearchBotRole;
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
};

export type SearchBotConfig = {
  openRouterApiKey?: string;
  model?: string;
  maxToolSteps?: number;
  timeoutMs?: number;
  debug?: boolean;
  systemPrompt?: string;
};

export type ResolvedSearchBotConfig = Required<Omit<SearchBotConfig, 'openRouterApiKey' | 'systemPrompt'>> & {
  openRouterApiKey?: string;
  systemPrompt?: string;
};

export type EvidenceSource = {
  id: string;
  url: string;
  title?: string;
  snippet?: string;
  contentExcerpt?: string;
  fromTool: 'webSearch' | 'pageSearch' | 'pageFind';
};

export type CitationValidation = {
  allowedUrls: string[];
  citedUrls: string[];
  invalidUrls: string[];
  repaired: boolean;
};

export type SearchBotTrace = {
  input: string;
  model: string;
  startedAt: string;
  completedAt?: string;
  messages: SearchBotMessage[];
  evidence: EvidenceSource[];
  citationValidation?: CitationValidation;
  finalAnswer?: string;
  error?: string;
};

export type SearchBotAskOptions = {
  model?: string;
  maxToolSteps?: number;
  debug?: boolean;
};

export type SearchBotAskResult = {
  finalAnswer: string;
  trace: SearchBotTrace;
};

export type ModelClient = {
  complete(input: {
    model: string;
    messages: SearchBotMessage[];
    tools?: ToolDefinition[];
    tool_choice?: 'auto' | 'none';
  }): Promise<SearchBotMessage>;
};
