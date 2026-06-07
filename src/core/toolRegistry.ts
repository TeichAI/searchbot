import type { JsonObject, ToolDefinition, ToolImplementation, ToolRegistry } from '../tools/types.js';

export type CreateToolInput<TInput = unknown, TResult = unknown> = {
  name: string;
  description: string;
  parameters: JsonObject;
  execute(input: TInput, context: Parameters<ToolImplementation<TInput, TResult>['execute']>[1]): Promise<TResult>;
};

export type ToolRegistryBuilder = {
  add(tool: ToolImplementation): ToolRegistryBuilder;
  addMany(tools: ToolImplementation[] | ToolRegistry): ToolRegistryBuilder;
  disable(name: string): ToolRegistryBuilder;
  disableMany(names: string[]): ToolRegistryBuilder;
  replace(tool: ToolImplementation): ToolRegistryBuilder;
  replaceMany(tools: ToolImplementation[] | ToolRegistry): ToolRegistryBuilder;
  only(names: string[]): ToolRegistryBuilder;
  has(name: string): boolean;
  list(): string[];
  build(): ToolRegistry;
};

export type ToolsetOptions =
  | ToolRegistry
  | ToolRegistryBuilder
  | {
      includeDefaults?: boolean;
      add?: ToolImplementation[] | ToolRegistry;
      disable?: string[];
      only?: string[];
      replace?: ToolImplementation[] | ToolRegistry;
    };

export type ResolveToolRegistryOptions = {
  defaultTools?: ToolRegistry;
  includeDefaults?: boolean;
};

function toolName(tool: ToolImplementation): string {
  return tool.definition.function.name;
}

function assertValidTool(tool: ToolImplementation): void {
  const name = tool.definition?.function?.name;
  if (!name) {
    throw new Error('Tool definition must include function.name');
  }
  if (tool.definition.type !== 'function') {
    throw new Error(`Tool ${name} definition.type must be "function"`);
  }
  if (typeof tool.execute !== 'function') {
    throw new Error(`Tool ${name} must include an execute function`);
  }
}

function entriesFromTools(tools: ToolImplementation[] | ToolRegistry): [string, ToolImplementation][] {
  if (Array.isArray(tools)) {
    return tools.map((tool) => {
      assertValidTool(tool);
      return [toolName(tool), tool];
    });
  }

  return Object.entries(tools).map(([name, tool]) => {
    assertValidTool(tool);
    if (toolName(tool) !== name) {
      throw new Error(`Tool registry key "${name}" must match definition function name "${toolName(tool)}"`);
    }
    return [name, tool];
  });
}

export function isToolRegistry(value: unknown): value is ToolRegistry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return true;
  return entries.every(([, candidate]) => {
    if (!candidate || typeof candidate !== 'object') return false;
    const maybeTool = candidate as Partial<ToolImplementation>;
    return Boolean(maybeTool.definition && typeof maybeTool.execute === 'function');
  });
}

export function isToolRegistryBuilder(value: unknown): value is ToolRegistryBuilder {
  return Boolean(value && typeof value === 'object' && typeof (value as Partial<ToolRegistryBuilder>).build === 'function');
}

function isStructuredToolsetOptions(value: unknown): value is Exclude<ToolsetOptions, ToolRegistry | ToolRegistryBuilder> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return ['includeDefaults', 'add', 'disable', 'only', 'replace'].some((key) => key in value);
}

class MutableToolRegistryBuilder implements ToolRegistryBuilder {
  private registry: ToolRegistry;

  constructor(initial?: ToolImplementation[] | ToolRegistry) {
    this.registry = {};
    if (initial) this.addMany(initial);
  }

  add(tool: ToolImplementation): ToolRegistryBuilder {
    assertValidTool(tool);
    const name = toolName(tool);
    if (this.registry[name]) {
      throw new Error(`Tool already exists: ${name}. Use replace() to overwrite it.`);
    }
    this.registry[name] = tool;
    return this;
  }

  addMany(tools: ToolImplementation[] | ToolRegistry): ToolRegistryBuilder {
    for (const [, tool] of entriesFromTools(tools)) {
      this.add(tool);
    }
    return this;
  }

  disable(name: string): ToolRegistryBuilder {
    delete this.registry[name];
    return this;
  }

  disableMany(names: string[]): ToolRegistryBuilder {
    for (const name of names) this.disable(name);
    return this;
  }

  replace(tool: ToolImplementation): ToolRegistryBuilder {
    assertValidTool(tool);
    this.registry[toolName(tool)] = tool;
    return this;
  }

  replaceMany(tools: ToolImplementation[] | ToolRegistry): ToolRegistryBuilder {
    for (const [, tool] of entriesFromTools(tools)) {
      this.replace(tool);
    }
    return this;
  }

  only(names: string[]): ToolRegistryBuilder {
    const allowed = new Set(names);
    for (const name of Object.keys(this.registry)) {
      if (!allowed.has(name)) delete this.registry[name];
    }
    return this;
  }

  has(name: string): boolean {
    return Boolean(this.registry[name]);
  }

  list(): string[] {
    return Object.keys(this.registry).sort();
  }

  build(): ToolRegistry {
    return { ...this.registry };
  }
}

export function createTool<TInput = unknown, TResult = unknown>(input: CreateToolInput<TInput, TResult>): ToolImplementation<TInput, TResult> {
  const definition: ToolDefinition = {
    type: 'function',
    function: {
      name: input.name,
      description: input.description,
      parameters: input.parameters
    }
  };

  return {
    definition,
    execute: input.execute
  };
}

export function createToolRegistry(initial?: ToolImplementation[] | ToolRegistry | ToolRegistryBuilder): ToolRegistryBuilder {
  if (isToolRegistryBuilder(initial)) return new MutableToolRegistryBuilder(initial.build());
  return new MutableToolRegistryBuilder(initial);
}

export function resolveToolRegistry(toolset?: ToolsetOptions, options: ResolveToolRegistryOptions = {}): ToolRegistry {
  if (isToolRegistryBuilder(toolset)) return toolset.build();
  if (isToolRegistry(toolset)) return createToolRegistry(toolset).build();

  const structured = isStructuredToolsetOptions(toolset) ? toolset : undefined;
  const includeDefaults = structured?.includeDefaults ?? options.includeDefaults ?? false;
  const builder = createToolRegistry(includeDefaults && options.defaultTools ? options.defaultTools : undefined);

  if (structured?.replace) builder.replaceMany(structured.replace);
  if (structured?.add) builder.addMany(structured.add);
  if (structured?.disable) builder.disableMany(structured.disable);
  if (structured?.only) builder.only(structured.only);

  return builder.build();
}
