import { debugLog } from '../utils/logger.js';
import { errorToObject, safeJsonParse, toJsonContent } from '../utils/json.js';
import { resolveToolRegistry } from './toolRegistry.js';
import type { CreateHarnessOptions, Harness, HarnessRunOptions, HarnessRunResult, HarnessTrace, SearchBotMessage } from './types.js';
import type { ToolRegistry } from '../tools/types.js';

const DEFAULT_HARNESS_SYSTEM_PROMPT = 'You are a helpful assistant. Use available tools when they are useful, then provide a concise final answer.';

function toolDefinitions(registry: ToolRegistry) {
  return Object.values(registry).map((tool) => tool.definition);
}

function assistantHasToolCalls(message: SearchBotMessage): boolean {
  return Boolean(message.tool_calls && message.tool_calls.length > 0);
}

async function executeToolCall(
  toolCall: NonNullable<SearchBotMessage['tool_calls']>[number],
  tools: ToolRegistry,
  timeoutMs: number,
  debug?: boolean
): Promise<SearchBotMessage> {
  const name = toolCall.function.name;
  const tool = tools[name];

  if (!tool) {
    const result = { error: { message: `Unknown tool: ${name}`, code: 'UNKNOWN_TOOL' } };
    return { role: 'tool', tool_call_id: toolCall.id, name, content: toJsonContent(result) };
  }

  try {
    const rawArgs = toolCall.function.arguments?.trim() ? toolCall.function.arguments : '{}';
    const args = safeJsonParse(rawArgs);
    debugLog(debug, `tool call ${name}`, args);
    const result = await tool.execute(args, { timeoutMs, debug });
    debugLog(debug, `tool result ${name}`, result);
    return { role: 'tool', tool_call_id: toolCall.id, name, content: toJsonContent(result) };
  } catch (error) {
    const result = errorToObject(error, 'TOOL_EXECUTION_FAILED');
    debugLog(debug, `tool error ${name}`, result);
    return { role: 'tool', tool_call_id: toolCall.id, name, content: toJsonContent(result) };
  }
}

export function createHarness(options: CreateHarnessOptions): Harness {
  const tools = resolveToolRegistry(options.tools);
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxToolSteps = options.maxToolSteps ?? 8;
  const systemPrompt = options.systemPrompt ?? DEFAULT_HARNESS_SYSTEM_PROMPT;

  return {
    async run(input: string, runOptions: HarnessRunOptions = {}): Promise<HarnessRunResult> {
      const model = runOptions.model ?? options.model;
      const messages: SearchBotMessage[] = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: input }
      ];
      const trace: HarnessTrace = {
        input,
        model,
        startedAt: new Date().toISOString(),
        messages
      };
      const activeTools = toolDefinitions(tools);

      try {
        let toolStep = 0;

        while (toolStep < (runOptions.maxToolSteps ?? maxToolSteps)) {
          const assistant = await options.client.complete({
            model,
            messages,
            ...(activeTools.length > 0 ? { tools: activeTools, tool_choice: 'auto' as const } : {})
          });
          messages.push(assistant);

          if (!assistantHasToolCalls(assistant)) {
            const finalAnswer = assistant.content ?? '';
            trace.finalAnswer = finalAnswer;
            trace.completedAt = new Date().toISOString();
            return { finalAnswer, trace };
          }

          toolStep += 1;
          const toolCalls = assistant.tool_calls ?? [];
          const toolMessages = await Promise.all(
            toolCalls.map((toolCall) => executeToolCall(toolCall, tools, timeoutMs, runOptions.debug ?? options.debug))
          );
          messages.push(...toolMessages);
        }

        messages.push({
          role: 'user',
          content: 'You have reached the maximum number of tool steps. Produce the best final answer possible using the information gathered so far.'
        });

        const finalAssistant = await options.client.complete({ model, messages });
        messages.push(finalAssistant);
        const finalAnswer = finalAssistant.content ?? '';
        trace.finalAnswer = finalAnswer;
        trace.completedAt = new Date().toISOString();
        return { finalAnswer, trace };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        trace.error = message;
        trace.completedAt = new Date().toISOString();
        throw Object.assign(new Error(message), { trace });
      }
    }
  };
}
