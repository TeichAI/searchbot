import type { ModelClient, SearchBotMessage } from '../agent/types.js';
import type { ToolDefinition, ToolImplementation, ToolRegistry, ToolContext, ToolCall } from '../tools/types.js';
import type { ToolsetOptions } from './toolRegistry.js';

export type { ModelClient, SearchBotMessage };
export type { ToolDefinition, ToolImplementation, ToolRegistry, ToolContext, ToolCall, ToolsetOptions };

export type HarnessTrace = {
  input: string;
  model: string;
  startedAt: string;
  completedAt?: string;
  messages: SearchBotMessage[];
  finalAnswer?: string;
  error?: string;
};

export type HarnessRunOptions = {
  model?: string;
  maxToolSteps?: number;
  debug?: boolean;
};

export type HarnessRunResult = {
  finalAnswer: string;
  trace: HarnessTrace;
};

export type Harness = {
  run(input: string, options?: HarnessRunOptions): Promise<HarnessRunResult>;
};

export type CreateHarnessOptions = {
  client: ModelClient;
  model: string;
  systemPrompt?: string;
  tools?: ToolsetOptions;
  maxToolSteps?: number;
  timeoutMs?: number;
  debug?: boolean;
};
