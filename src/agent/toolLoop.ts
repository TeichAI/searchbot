import type {
  ModelClient,
  SearchBotAskResult,
  SearchBotMessage,
  SearchBotTrace
} from './types.js';
import { SEARCHBOT_SYSTEM_PROMPT } from './prompts.js';
import type { ToolRegistry } from '../tools/types.js';
import { toolDefinitions } from '../tools/index.js';
import { debugLog } from '../utils/logger.js';
import { errorToObject, safeJsonParse, toJsonContent } from '../utils/json.js';
import {
  collectEvidenceAndEnrich,
  createEvidenceState,
  formatAllowedUrlsForPrompt,
  validateInlineCitations
} from './evidence.js';

export type RunToolLoopInput = {
  question: string;
  model: string;
  maxToolSteps: number;
  timeoutMs: number;
  debug?: boolean;
  systemPrompt?: string;
  client: ModelClient;
  tools: ToolRegistry;
};

type ToolExecutionResult = {
  message: SearchBotMessage;
  result: unknown;
};

function assistantHasToolCalls(message: SearchBotMessage): boolean {
  return Boolean(message.tool_calls && message.tool_calls.length > 0);
}

async function executeToolCall(
  toolCall: NonNullable<SearchBotMessage['tool_calls']>[number],
  tools: ToolRegistry,
  timeoutMs: number,
  debug?: boolean
): Promise<ToolExecutionResult> {
  const name = toolCall.function.name;
  const tool = tools[name];

  if (!tool) {
    const result = {
      error: {
        message: `Unknown tool: ${name}`,
        code: 'UNKNOWN_TOOL'
      }
    };
    return {
      result,
      message: {
        role: 'tool',
        tool_call_id: toolCall.id,
        name,
        content: toJsonContent(result)
      }
    };
  }

  try {
    const rawArgs = toolCall.function.arguments?.trim() ? toolCall.function.arguments : '{}';
    const args = safeJsonParse(rawArgs);
    debugLog(debug, `tool call ${name}`, args);
    const result = await tool.execute(args, { timeoutMs, debug });
    debugLog(debug, `tool result ${name}`, result);

    return {
      result,
      message: {
        role: 'tool',
        tool_call_id: toolCall.id,
        name,
        content: toJsonContent(result)
      }
    };
  } catch (error) {
    const result = errorToObject(error, 'TOOL_EXECUTION_FAILED');
    debugLog(debug, `tool error ${name}`, result);
    return {
      result,
      message: {
        role: 'tool',
        tool_call_id: toolCall.id,
        name,
        content: toJsonContent(result)
      }
    };
  }
}

async function validateAndMaybeRepairFinalAnswer(input: {
  answer: string;
  messages: SearchBotMessage[];
  trace: SearchBotTrace;
  client: ModelClient;
  model: string;
}): Promise<string> {
  const validation = validateInlineCitations(input.answer, input.trace.evidence);
  input.trace.citationValidation = validation;

  if (validation.invalidUrls.length === 0) return input.answer;

  const repairPrompt = `Your answer cited URLs that were not found in tool results. Rewrite the answer using only these allowed URLs. Keep the same inline citation format [cite:URL]. Do not add a footer or source list.

Invalid cited URLs:
${validation.invalidUrls.map((url) => `- ${url}`).join('\n')}

Allowed URLs:
${formatAllowedUrlsForPrompt(input.trace.evidence) || '(none)'}

Original answer:
${input.answer}`;

  input.messages.push({ role: 'user', content: repairPrompt });
  const repairedAssistant = await input.client.complete({
    model: input.model,
    messages: input.messages,
    tool_choice: 'none'
  });
  input.messages.push(repairedAssistant);

  const repairedAnswer = repairedAssistant.content ?? input.answer;
  const repairedValidation = validateInlineCitations(repairedAnswer, input.trace.evidence);
  input.trace.citationValidation = { ...repairedValidation, repaired: true };
  return repairedAnswer;
}

export async function runToolLoop(input: RunToolLoopInput): Promise<SearchBotAskResult> {
  const startedAt = new Date().toISOString();
  const messages: SearchBotMessage[] = [
    { role: 'system', content: input.systemPrompt ?? SEARCHBOT_SYSTEM_PROMPT },
    { role: 'user', content: input.question }
  ];
  const evidenceState = createEvidenceState();

  const trace: SearchBotTrace = {
    input: input.question,
    model: input.model,
    startedAt,
    messages,
    evidence: evidenceState.sources
  };

  try {
    let toolStep = 0;

    while (toolStep < input.maxToolSteps) {
      const assistant = await input.client.complete({
        model: input.model,
        messages,
        tools: toolDefinitions(input.tools),
        tool_choice: 'auto'
      });

      messages.push(assistant);

      if (!assistantHasToolCalls(assistant)) {
        const finalAnswer = await validateAndMaybeRepairFinalAnswer({
          answer: assistant.content ?? '',
          messages,
          trace,
          client: input.client,
          model: input.model
        });
        trace.finalAnswer = finalAnswer;
        trace.completedAt = new Date().toISOString();
        return { finalAnswer, trace };
      }

      toolStep += 1;
      const toolCalls = assistant.tool_calls ?? [];
      const toolExecutions = await Promise.all(
        toolCalls.map((toolCall) => executeToolCall(toolCall, input.tools, input.timeoutMs, input.debug))
      );

      const enrichedToolMessages = toolExecutions.map((execution) => {
        const toolName = execution.message.name ?? '';
        const enrichedResult = collectEvidenceAndEnrich(toolName, execution.result, evidenceState);
        return {
          ...execution.message,
          content: toJsonContent(enrichedResult)
        };
      });
      messages.push(...enrichedToolMessages);
    }

    messages.push({
      role: 'user',
      content:
        'You have reached the maximum number of tool steps. Produce the best final answer possible using the collected evidence. Cite URLs from the tool results using inline [cite:URL] tokens only. Do not add a footer source list.'
    });

    const finalAssistant = await input.client.complete({
      model: input.model,
      messages
    });
    messages.push(finalAssistant);

    const finalAnswer = await validateAndMaybeRepairFinalAnswer({
      answer: finalAssistant.content ?? '',
      messages,
      trace,
      client: input.client,
      model: input.model
    });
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
