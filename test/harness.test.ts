import { describe, expect, it } from 'vitest';
import { createHarness, createTool } from '../src/core/index.js';
import type { ModelClient, SearchBotMessage } from '../src/agent/types.js';

const echoTool = createTool({
  name: 'echo',
  description: 'echo text',
  parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  async execute(input: { text: string }) {
    return { text: input.text };
  }
});

describe('createHarness', () => {
  it('runs a generic tool loop', async () => {
    const responses: SearchBotMessage[] = [
      {
        role: 'assistant',
        content: null,
        tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'echo', arguments: '{"text":"hello"}' } }]
      },
      { role: 'assistant', content: 'hello' }
    ];
    const client: ModelClient = {
      async complete() {
        return responses.shift()!;
      }
    };

    const harness = createHarness({ client, model: 'test-model', tools: { echo: echoTool } });
    const result = await harness.run('say hello');

    expect(result.finalAnswer).toBe('hello');
    expect(result.trace.messages.some((message) => message.role === 'tool')).toBe(true);
  });
});
