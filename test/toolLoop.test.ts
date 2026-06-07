import { describe, expect, it } from 'vitest';
import type { ModelClient, SearchBotMessage } from '../src/agent/types.js';
import { runToolLoop } from '../src/agent/toolLoop.js';
import type { ToolRegistry } from '../src/tools/types.js';

function makeToolRegistry(): ToolRegistry {
  return {
    webSearch: {
      definition: {
        type: 'function',
        function: {
          name: 'webSearch',
          description: 'test web search',
          parameters: { type: 'object', properties: {}, additionalProperties: true }
        }
      },
      async execute(input: unknown) {
        return { input, results: [{ title: 'Example', url: 'https://example.com', snippet: 'Example snippet' }] };
      }
    }
  };
}

describe('tool loop', () => {
  it('executes a tool call, accumulates evidence, and returns a final answer', async () => {
    const responses: SearchBotMessage[] = [
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'call_1',
            type: 'function',
            function: { name: 'webSearch', arguments: '{"query":"example"}' }
          }
        ]
      },
      { role: 'assistant', content: 'Final answer with a valid citation. [cite:https://example.com]' }
    ];

    const client: ModelClient = {
      async complete() {
        const response = responses.shift();
        if (!response) throw new Error('no response');
        return response;
      }
    };

    const result = await runToolLoop({
      question: 'Find example',
      model: 'test-model',
      maxToolSteps: 3,
      timeoutMs: 1_000,
      client,
      tools: makeToolRegistry()
    });

    expect(result.finalAnswer).toContain('[cite:https://example.com]');
    expect(result.trace.messages.some((message) => message.role === 'tool')).toBe(true);
    expect(result.trace.evidence).toEqual([
      expect.objectContaining({ id: 'S1', url: 'https://example.com', fromTool: 'webSearch' })
    ]);
    const toolMessage = result.trace.messages.find((message) => message.role === 'tool');
    expect(toolMessage?.content).toContain('"sourceId": "S1"');
    expect(result.trace.citationValidation?.invalidUrls).toEqual([]);
  });

  it('repairs final answers with citations that are not in tool evidence', async () => {
    const responses: SearchBotMessage[] = [
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'call_1',
            type: 'function',
            function: { name: 'webSearch', arguments: '{"query":"example"}' }
          }
        ]
      },
      { role: 'assistant', content: 'Bad citation. [cite:https://not-in-tools.example]' },
      { role: 'assistant', content: 'Repaired citation. [cite:https://example.com]' }
    ];

    const client: ModelClient = {
      async complete() {
        const response = responses.shift();
        if (!response) throw new Error('no response');
        return response;
      }
    };

    const result = await runToolLoop({
      question: 'Find example',
      model: 'test-model',
      maxToolSteps: 3,
      timeoutMs: 1_000,
      client,
      tools: makeToolRegistry()
    });

    expect(result.finalAnswer).toBe('Repaired citation. [cite:https://example.com]');
    expect(result.trace.citationValidation).toMatchObject({ repaired: true, invalidUrls: [] });
    expect(result.trace.messages.at(-2)?.content).toContain('Invalid cited URLs');
  });

  it('returns structured errors for unknown tools', async () => {
    const responses: SearchBotMessage[] = [
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'call_1',
            type: 'function',
            function: { name: 'missingTool', arguments: '{}' }
          }
        ]
      },
      { role: 'assistant', content: 'I could not use that tool.' }
    ];

    const client: ModelClient = {
      async complete() {
        return responses.shift()!;
      }
    };

    const result = await runToolLoop({
      question: 'Use missing tool',
      model: 'test-model',
      maxToolSteps: 2,
      timeoutMs: 1_000,
      client,
      tools: makeToolRegistry()
    });

    const toolMessage = result.trace.messages.find((message) => message.role === 'tool');
    expect(toolMessage?.content).toContain('UNKNOWN_TOOL');
  });
});
