import { describe, expect, it } from 'vitest';
import { createSearchBot } from '../src/agent/searchbot.js';
import { createTool } from '../src/core/index.js';
import type { ModelClient } from '../src/agent/types.js';

const customTool = createTool({
  name: 'custom',
  description: 'custom tool',
  parameters: { type: 'object', properties: {} },
  async execute() {
    return { ok: true };
  }
});

describe('createSearchBot tool options', () => {
  it('can run with no default tools and a custom client', async () => {
    const seenToolNames: string[][] = [];
    const client: ModelClient = {
      async complete(input) {
        seenToolNames.push((input.tools ?? []).map((tool) => tool.function.name));
        return { role: 'assistant', content: 'done' };
      }
    };

    const bot = createSearchBot({
      client,
      model: 'test-model',
      tools: { includeDefaults: false, add: [customTool] }
    });

    const result = await bot.ask('test');
    expect(result.finalAnswer).toBe('done');
    expect(seenToolNames[0]).toEqual(['custom']);
  });

  it('can disable selected default tools', async () => {
    const seenToolNames: string[][] = [];
    const client: ModelClient = {
      async complete(input) {
        seenToolNames.push((input.tools ?? []).map((tool) => tool.function.name).sort());
        return { role: 'assistant', content: 'done' };
      }
    };

    const bot = createSearchBot({
      client,
      model: 'test-model',
      tools: { includeDefaults: true, disable: ['pageFind'] }
    });

    await bot.ask('test');
    expect(seenToolNames[0]).toEqual(['pageSearch', 'webSearch']);
  });
});
