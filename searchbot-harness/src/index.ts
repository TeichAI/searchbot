import { config as loadEnv } from 'dotenv';
import { createHarness, createOpenRouterClient, createTool } from '@teichai/searchbot';

loadEnv();

const echoTool = createTool<{ text: string }, { echoed: string }>({
  name: 'echo',
  description: 'Echo text back. Useful for testing that tool calls work.',
  parameters: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'Text to echo.' }
    },
    required: ['text'],
    additionalProperties: false
  },
  async execute(input) {
    return { echoed: input.text };
  }
});

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  throw new Error('Missing OPENROUTER_API_KEY. Copy .env.example to .env and set your key.');
}

const client = createOpenRouterClient({
  apiKey,
  timeoutMs: Number(process.env.SEARCHBOT_TIMEOUT_MS ?? 20_000)
});

const harness = createHarness({
  client,
  model: process.env.SEARCHBOT_MODEL ?? 'openai/gpt-oss-20b',
  systemPrompt: 'You are a custom tool-using harness. Use the echo tool when it helps, then answer clearly.',
  tools: { echo: echoTool },
  maxToolSteps: 4,
  timeoutMs: Number(process.env.SEARCHBOT_TIMEOUT_MS ?? 20_000)
});

const input = process.argv.slice(2).join(' ') || 'Introduce yourself and call the echo tool with a short test message.';
const result = await harness.run(input, { debug: process.env.DEBUG === '1' });

console.log(result.finalAnswer);
