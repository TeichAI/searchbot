export type JsonObject = Record<string, unknown>;

export type ToolCall = {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
};

export type ToolDefinition = {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: JsonObject;
  };
};

export type ToolContext = {
  timeoutMs: number;
  debug?: boolean;
};

export type ToolImplementation<TInput = unknown, TResult = unknown> = {
  definition: ToolDefinition;
  execute(input: TInput, context: ToolContext): Promise<TResult>;
};

export type ToolRegistry = Record<string, ToolImplementation>;

export type ToolErrorResult = {
  error: {
    message: string;
    code?: string;
  };
};
