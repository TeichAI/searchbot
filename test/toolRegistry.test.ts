import { describe, expect, it } from 'vitest';
import { createTool, createToolRegistry, resolveToolRegistry } from '../src/core/index.js';

const alpha = createTool({
  name: 'alpha',
  description: 'alpha tool',
  parameters: { type: 'object', properties: {} },
  async execute() {
    return { ok: true };
  }
});

const beta = createTool({
  name: 'beta',
  description: 'beta tool',
  parameters: { type: 'object', properties: {} },
  async execute() {
    return { ok: true };
  }
});

describe('tool registry', () => {
  it('adds, disables, filters, and builds tools', () => {
    const registry = createToolRegistry().add(alpha).add(beta).disable('alpha').build();
    expect(Object.keys(registry)).toEqual(['beta']);
  });

  it('replaces tools', () => {
    const replacement = createTool({
      name: 'alpha',
      description: 'replacement',
      parameters: { type: 'object', properties: {} },
      async execute() {
        return { replacement: true };
      }
    });

    const registry = createToolRegistry().add(alpha).replace(replacement).build();
    expect(registry.alpha.definition.function.description).toBe('replacement');
  });

  it('resolves structured toolset options with defaults disabled', () => {
    const registry = resolveToolRegistry(
      { includeDefaults: false, add: [beta] },
      { defaultTools: { alpha }, includeDefaults: true }
    );
    expect(Object.keys(registry)).toEqual(['beta']);
  });
});
