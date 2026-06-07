import type { SearchBotMessage } from '../agent/types.js';
import type { ToolCall } from '../tools/types.js';
import { fetchWithTimeout } from '../utils/fetch.js';
import type { ChatCompletionInput, ProviderConfig } from './types.js';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export type OpenRouterChoice = {
  message: {
    role: 'assistant';
    content?: string | null;
    tool_calls?: ToolCall[];
    [key: string]: unknown;
  };
  finish_reason?: string;
};

export type OpenRouterResponse = {
  id?: string;
  choices?: OpenRouterChoice[];
  error?: {
    message?: string;
    code?: string | number;
  };
};

export class OpenRouterClient {
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(config: ProviderConfig) {
    this.apiKey = config.apiKey;
    this.timeoutMs = config.timeoutMs;
  }

  async complete(input: ChatCompletionInput): Promise<SearchBotMessage> {
    const body: Record<string, unknown> = {
      model: input.model,
      messages: input.messages.map((message) => ({
        role: message.role,
        content: message.content,
        ...(message.name ? { name: message.name } : {}),
        ...(message.tool_call_id ? { tool_call_id: message.tool_call_id } : {}),
        ...(message.tool_calls ? { tool_calls: message.tool_calls } : {})
      }))
    };

    if (input.tools && input.tools.length > 0) {
      body.tools = input.tools;
      body.tool_choice = input.tool_choice ?? 'auto';
    }

    const response = await fetchWithTimeout(
      OPENROUTER_URL,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://github.com/TeichAI/SearchBot',
          'X-Title': 'SearchBot by Tei'
        },
        body: JSON.stringify(body)
      },
      this.timeoutMs
    );

    const text = await response.text();
    let data: OpenRouterResponse;
    try {
      data = JSON.parse(text) as OpenRouterResponse;
    } catch {
      throw new Error(`OpenRouter returned non-JSON response: HTTP ${response.status} ${text.slice(0, 500)}`);
    }

    if (!response.ok) {
      const message = data.error?.message ?? `OpenRouter returned HTTP ${response.status}`;
      throw new Error(message);
    }

    const choice = data.choices?.[0];
    if (!choice?.message) {
      throw new Error('OpenRouter response did not include a message choice');
    }

    return {
      role: 'assistant',
      content: choice.message.content ?? null,
      ...(choice.message.tool_calls ? { tool_calls: choice.message.tool_calls } : {})
    };
  }
}

export function createOpenRouterClient(config: ProviderConfig): OpenRouterClient {
  return new OpenRouterClient(config);
}
