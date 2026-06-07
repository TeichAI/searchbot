# SearchBot NPM Package + Extensible Harness Implementation Plan

## 1. Goal

Make SearchBot a clean, publishable TypeScript NPM package under `@teichai/searchbot` that can be installed and used in three ways:

1. **CLI app**: install/download and run `searchbot` commands.
2. **Base harness**: import a generic tool-calling harness and provide your own model client, prompt, and tools.
3. **SearchBot preset**: import the ready-made OpenRouter + search-tools agent and optionally add, replace, or disable tools.

This plan uses `OG_PLAN.md` only as historical context. Do not edit `OG_PLAN.md`.

---

## 2. Current State Summary

The project already has:

- TypeScript ESM package structure.
- `dist` build output via `tsc`.
- CLI entry at `src/cli.ts`.
- Public exports in `src/index.ts`.
- OpenRouter provider abstraction.
- Search-focused tools:
  - `webSearch`
  - `pageSearch`
  - `pageFind`
- Tool loop with traces, evidence collection, and citation validation.

Main gaps:

- Public API is still SearchBot-specific, not clearly separated into reusable harness vs preset.
- Tool registration is possible by passing a full registry, but adding/disabling defaults is not ergonomic.
- CLI cannot load custom tools or disable default tools from user config.
- Package metadata needs to move from unscoped `searchbot` to the scoped NPM package name `@teichai/searchbot`.
- Package metadata needs stronger `exports`, `files`, and documentation packaging.
- Documentation needs to be split into a full `docs/` tree.

---

## 3. Design Principles

1. **Stable public API**: exported types and factory functions should be intentional and documented.
2. **Composable harness**: users can build agents on top of the generic loop without depending on search tools.
3. **Preset convenience**: `createSearchBot()` remains the easy default.
4. **Tool extensibility**: users can add tools, replace tools, disable default tools, or run with no defaults.
5. **CLI configurability**: installed CLI can load a local config file for tools and defaults.
6. **TypeScript-first**: ship `.d.ts` files and typed helpers.
7. **ESM-native**: keep package as ESM while documenting supported import patterns.
8. **Documentation-first packaging**: docs are part of the package and easy to navigate.

---

## 4. Target Package Shape

### 4.1 Package exports

Update `package.json` to expose clear entry points:

```json
{
  "name": "@teichai/searchbot",
  "version": "0.1.0",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "bin": {
    "searchbot": "dist/cli.js"
  },
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./core": {
      "types": "./dist/core/index.d.ts",
      "import": "./dist/core/index.js"
    },
    "./tools": {
      "types": "./dist/tools/index.d.ts",
      "import": "./dist/tools/index.js"
    },
    "./providers/openrouter": {
      "types": "./dist/providers/openrouter.d.ts",
      "import": "./dist/providers/openrouter.js"
    },
    "./config": {
      "types": "./dist/config/index.d.ts",
      "import": "./dist/config/index.js"
    },
    "./package.json": "./package.json"
  },
  "files": [
    "dist",
    "docs",
    "README.md",
    "PLAN.md",
    "LICENSE"
  ],
  "sideEffects": false
}
```

Notes:

- Publish to NPM as `@teichai/searchbot`.
- Keep `searchbot` as the CLI binary.
- Use subpath exports so users can import only the parts they need.
- Include `docs/` in published files.
- Before publishing, validate NPM accepts the requested scope casing. If the registry requires lowercase scope names, reserve and publish as `@teichai/searchbot` while keeping `TeichAI` as the project/organization branding.

---

## 5. Proposed Source Structure

```txt
src/
  index.ts                    # Main public exports and SearchBot preset
  cli.ts                      # CLI entry
  core/
    index.ts                  # Generic harness exports
    harness.ts                # createHarness / runToolLoop wrapper
    types.ts                  # Generic harness types
    toolRegistry.ts           # Registry builder and helpers
  config/
    index.ts                  # defineSearchBotConfig + config types
    loadConfig.ts             # CLI config loading
  agent/
    searchbot.ts              # SearchBot preset factory
    prompts.ts
    evidence.ts
    toolLoop.ts               # Can stay initially, then migrate core pieces
    types.ts
  providers/
    types.ts
    openrouter.ts
  tools/
    index.ts
    types.ts
    webSearch.ts
    pageSearch.ts
    pageFind.ts
  utils/
    cache.ts
    citations.ts
    fetch.ts
    html.ts
    json.ts
    logger.ts
    source.ts
```

Migration approach:

- Do not rewrite everything at once.
- First add `core/` wrappers around existing `agent/toolLoop.ts` behavior.
- Then progressively move generic types and registry utilities into `core/`.
- Keep existing imports working through re-exports.

---

## 6. Public API Plan

### 6.1 Main preset API

Keep the primary import simple:

```ts
import { createSearchBot } from '@teichai/searchbot';

const bot = createSearchBot({
  openRouterApiKey: process.env.OPENROUTER_API_KEY!,
  model: 'openai/gpt-oss-20b'
});

const result = await bot.ask('What changed in TypeScript recently?');
console.log(result.finalAnswer);
```

### 6.2 Generic harness API

Add a reusable base harness:

```ts
import { createHarness, createToolRegistry } from '@teichai/searchbot/core';

const harness = createHarness({
  client: myModelClient,
  model: 'my-model',
  systemPrompt: 'You are a helpful tool-using assistant.',
  tools: createToolRegistry().add(myTool),
  maxToolSteps: 8,
  timeoutMs: 20_000
});

const result = await harness.run('Use tools if needed.');
```

Target type shape:

```ts
type Harness = {
  run(input: string, options?: HarnessRunOptions): Promise<HarnessRunResult>;
};

type CreateHarnessOptions = {
  client: ModelClient;
  model: string;
  systemPrompt?: string;
  tools?: ToolRegistry | ToolRegistryBuilder;
  maxToolSteps?: number;
  timeoutMs?: number;
  debug?: boolean;
};
```

### 6.3 Tool creation API

Add a helper for creating tools with stable metadata:

```ts
import { createTool } from '@teichai/searchbot/core';

export const weatherTool = createTool({
  name: 'weather',
  description: 'Get current weather for a city.',
  parameters: {
    type: 'object',
    properties: {
      city: { type: 'string' }
    },
    required: ['city']
  },
  async execute(input, context) {
    return { city: input.city, temperature: '72F' };
  }
});
```

Optional later enhancement:

- Add Zod-backed input validation with a `createZodTool()` helper.
- Keep JSON Schema support as the base format because model providers expect JSON Schema.

---

## 7. Tool Registry Plan

### 7.1 Add registry builder

Create `src/core/toolRegistry.ts` with helpers:

```ts
const registry = createToolRegistry(defaultTools)
  .add(weatherTool)
  .disable('pageFind')
  .replace(customWebSearchTool)
  .build();
```

Target API:

```ts
type ToolRegistryBuilder = {
  add(tool: ToolImplementation): ToolRegistryBuilder;
  addMany(tools: ToolImplementation[] | ToolRegistry): ToolRegistryBuilder;
  disable(name: string): ToolRegistryBuilder;
  disableMany(names: string[]): ToolRegistryBuilder;
  replace(tool: ToolImplementation): ToolRegistryBuilder;
  only(names: string[]): ToolRegistryBuilder;
  has(name: string): boolean;
  list(): string[];
  build(): ToolRegistry;
};
```

### 7.2 Toolset options for `createSearchBot()`

Add ergonomic options while keeping old `tools?: ToolRegistry` compatibility.

```ts
createSearchBot({
  openRouterApiKey,
  tools: {
    includeDefaults: true,
    add: [weatherTool],
    disable: ['pageFind']
  }
});
```

Target type:

```ts
type ToolsetOptions =
  | ToolRegistry
  | {
      includeDefaults?: boolean;
      add?: ToolImplementation[] | ToolRegistry;
      disable?: string[];
      only?: string[];
      replace?: ToolImplementation[] | ToolRegistry;
    };
```

Behavior:

- `includeDefaults` defaults to `true` for `createSearchBot()`.
- `includeDefaults` defaults to `false` for `createHarness()` unless tools are explicitly passed.
- `disable` removes named tools after defaults/additions are applied.
- `only` filters final registry to named tools.
- `replace` overwrites existing tools with the same name.
- Tool names must be unique and must match the function name inside each tool definition.

### 7.3 Disable default tools examples

```ts
const bot = createSearchBot({
  openRouterApiKey,
  tools: {
    includeDefaults: true,
    disable: ['webSearch', 'pageFind']
  }
});
```

Use no default tools:

```ts
const bot = createSearchBot({
  openRouterApiKey,
  tools: {
    includeDefaults: false,
    add: [myPrivateSearchTool]
  }
});
```

---

## 8. CLI Configuration Plan

### 8.1 Config file support

Add support for local config files so an installed CLI can use project-specific tools.

Default lookup order:

```txt
searchbot.config.mjs
searchbot.config.js
searchbot.config.cjs
.config/searchbot.config.mjs
.config/searchbot.config.js
.config/searchbot.config.cjs
```

Also support:

```bash
searchbot ask "question" --config ./my-searchbot.config.mjs
```

Initial implementation should support JavaScript config files. TypeScript config can be documented as a future enhancement unless a runtime loader dependency is added.

### 8.2 Config helper

Add `src/config/index.ts`:

```ts
import { defineSearchBotConfig } from '@teichai/searchbot/config';

export default defineSearchBotConfig({
  model: 'openai/gpt-oss-20b',
  maxToolSteps: 8,
  tools: {
    includeDefaults: true,
    disable: ['pageFind'],
    add: [weatherTool]
  }
});
```

Target config type:

```ts
type SearchBotUserConfig = {
  openRouterApiKey?: string;
  model?: string;
  maxToolSteps?: number;
  timeoutMs?: number;
  debug?: boolean;
  tools?: ToolsetOptions;
  systemPrompt?: string;
};
```

### 8.3 CLI options that affect tools

Add CLI flags:

```bash
searchbot ask "question" --no-default-tools
searchbot ask "question" --disable-tool pageFind --disable-tool webSearch
searchbot ask "question" --only-tool webSearch
searchbot tools list
```

Commands:

```txt
searchbot tools list          List active tools after config/flags are applied
searchbot tools defaults      List built-in default tools
searchbot tools inspect NAME  Print a tool's JSON schema and description
```

Tool resolution order:

1. Built-in defaults, unless disabled by config or `--no-default-tools`.
2. Config-file additions/replacements.
3. CLI `--disable-tool` / `--only-tool` filters.
4. Final registry validation.

---

## 9. Provider and Harness Extensibility

Keep `ModelClient` as the minimal provider interface:

```ts
type ModelClient = {
  complete(input: {
    model: string;
    messages: SearchBotMessage[];
    tools?: ToolDefinition[];
    tool_choice?: 'auto' | 'none';
  }): Promise<SearchBotMessage>;
};
```

Plan:

- Re-export `ModelClient` from `@teichai/searchbot/core`.
- Document how to implement a custom provider.
- Keep OpenRouter as the built-in provider.
- Add an adapter example in docs for a mock provider used in tests.

Future enhancements:

- Streaming provider interface.
- Provider-specific metadata on traces.
- Multiple built-in providers.

---

## 10. Trace and Result API

Keep traces stable and document them.

Current trace shape is good:

```ts
type SearchBotTrace = {
  input: string;
  model: string;
  startedAt: string;
  completedAt?: string;
  messages: SearchBotMessage[];
  evidence: EvidenceSource[];
  citationValidation?: CitationValidation;
  finalAnswer?: string;
  error?: string;
};
```

Plan:

- Export generic `HarnessTrace` aliases if needed.
- Keep `SearchBotTrace` backward-compatible.
- Document JSON trace output and `--save-trace`.
- Ensure custom tool results are preserved in messages.

---

## 11. Documentation Plan

Create a structured `docs/` directory.

```txt
docs/
  README.md
  getting-started/
    installation.md
    quickstart-cli.md
    quickstart-library.md
    environment.md
  package/
    publishing.md
    exports.md
    versioning.md
  cli/
    overview.md
    ask.md
    direct-tools.md
    config-file.md
    traces.md
  library/
    overview.md
    create-searchbot.md
    create-harness.md
    traces-and-results.md
  tools/
    overview.md
    built-in-tools.md
    custom-tools.md
    tool-registry.md
    disabling-tools.md
  providers/
    overview.md
    openrouter.md
    custom-provider.md
  examples/
    basic-cli.md
    basic-library.md
    custom-tool.md
    custom-provider.md
    no-default-tools.md
  reference/
    types.md
    config.md
    errors.md
```

### 11.1 `docs/README.md`

Purpose:

- Documentation index.
- Explain the three usage modes:
  - CLI
  - SearchBot preset
  - base harness

### 11.2 Getting started docs

Files:

- `docs/getting-started/installation.md`
- `docs/getting-started/quickstart-cli.md`
- `docs/getting-started/quickstart-library.md`
- `docs/getting-started/environment.md`

Include:

- `npm install @teichai/searchbot`
- `npx @teichai/searchbot ...`
- local binary usage through `npx searchbot ...` or `npm exec searchbot -- ...` after installation
- global install option
- local project usage
- OpenRouter API key setup

### 11.3 CLI docs

Files:

- `docs/cli/overview.md`
- `docs/cli/ask.md`
- `docs/cli/direct-tools.md`
- `docs/cli/config-file.md`
- `docs/cli/traces.md`

Include:

- command reference
- examples
- config loading
- custom tool usage through config
- disable/default tool flags
- JSON traces

### 11.4 Library docs

Files:

- `docs/library/overview.md`
- `docs/library/create-searchbot.md`
- `docs/library/create-harness.md`
- `docs/library/traces-and-results.md`

Include:

- import examples
- public API explanation
- TypeScript examples
- harness vs preset comparison

### 11.5 Tool docs

Files:

- `docs/tools/overview.md`
- `docs/tools/built-in-tools.md`
- `docs/tools/custom-tools.md`
- `docs/tools/tool-registry.md`
- `docs/tools/disabling-tools.md`

Include:

- tool anatomy
- JSON Schema parameters
- tool context
- adding tools
- replacing tools
- disabling defaults
- `createToolRegistry()` examples

### 11.6 Provider docs

Files:

- `docs/providers/overview.md`
- `docs/providers/openrouter.md`
- `docs/providers/custom-provider.md`

Include:

- `ModelClient` interface
- OpenRouter configuration
- required attribution headers
- custom model client example

### 11.7 Reference docs

Files:

- `docs/reference/types.md`
- `docs/reference/config.md`
- `docs/reference/errors.md`

Include:

- exported types
- config file schema
- common errors and fixes

---

## 12. README Plan

Keep root `README.md` concise and link to `docs/`.

Root README should include:

1. What SearchBot is.
2. Install command.
3. CLI quickstart.
4. Library quickstart.
5. Custom tool teaser.
6. Links to docs.

Do not duplicate the full docs in the README.

---

## 13. Implementation Milestones

### Milestone 1: NPM package identity, exports, and public API cleanup

- Set `package.json` `name` to `@teichai/searchbot`.
- Add `exports` map to `package.json`.
- Ensure `files` includes `docs`.
- Add `src/core/index.ts`.
- Re-export existing stable types from `@teichai/searchbot/core`.
- Keep existing `@teichai/searchbot` root imports working.
- Build and verify declarations.

Acceptance:

- `npm run build` succeeds.
- `import { createSearchBot } from '@teichai/searchbot'` works from a packed install.
- `import { ModelClient } from '@teichai/searchbot/core'` has types.

### Milestone 2: Tool registry builder

- Implement `createToolRegistry()`.
- Implement `createTool()` helper.
- Add registry validation:
  - name is present
  - definition function name matches registry key
  - duplicate names are handled predictably
- Add tests for add, replace, disable, only, and build.

Acceptance:

- Users can build a registry programmatically.
- Disabling default tools is covered by tests.

### Milestone 3: Toolset options for `createSearchBot()` and `createHarness()`

- Add `ToolsetOptions` type.
- Add resolver function, likely `resolveToolRegistry()`.
- Update `createSearchBot()` to accept either legacy `ToolRegistry` or new toolset config.
- Add generic `createHarness()` API.
- Keep backward compatibility for existing code passing `tools: defaultTools`.

Acceptance:

- `createSearchBot({ tools: { disable: ['pageFind'] } })` works.
- `createSearchBot({ tools: { includeDefaults: false, add: [myTool] } })` works.
- `createHarness({ client, tools })` works without search-specific setup.

### Milestone 4: CLI config loading

- Add `defineSearchBotConfig()`.
- Add `loadSearchBotConfig()`.
- Add `--config` support.
- Add `--no-default-tools`, `--disable-tool`, and `--only-tool` flags for `ask`.
- Add `searchbot tools list/defaults/inspect` commands.

Acceptance:

- CLI can load custom tools from `searchbot.config.mjs`.
- CLI can disable built-in tools without code changes.
- `searchbot tools list` reflects config and flags.

### Milestone 5: Documentation tree

- Create `docs/` structure.
- Write focused markdown files listed in this plan.
- Add examples for:
  - CLI use
  - library use
  - custom tool
  - disabled default tools
  - custom provider
- Update README to link to docs.

Acceptance:

- A new user can install, run CLI, import the library, add a tool, and disable defaults by following docs.

### Milestone 6: Packaging verification

- Add a package smoke test using `npm pack`.
- Test a temporary project that installs the generated tarball.
- Verify:
  - CLI binary runs.
  - root import works.
  - subpath imports work.
  - type declarations resolve.
  - docs are included in packed files.

Acceptance:

- `npm pack --dry-run` shows expected files only.
- Temporary install can run `node -e "import('@teichai/searchbot').then(console.log)"`.

### Milestone 7: Final polish

- Add changelog or release notes.
- Add `.env.example` checks if missing.
- Add docs for versioning and compatibility.
- Review exported type names for consistency.
- Ensure no internal-only utilities are accidentally documented as stable.

---

## 14. Testing Plan

Add or update tests for:

1. **Package API**
   - root exports exist
   - subpath exports build correctly
   - declaration files emit

2. **Tool registry**
   - add tool
   - add many tools
   - replace existing tool
   - disable existing tool
   - disable unknown tool behavior
   - only selected tools
   - duplicate handling

3. **SearchBot tool resolution**
   - defaults included by default
   - defaults disabled
   - custom tools added
   - custom tools replacing defaults

4. **Harness**
   - generic harness runs with mock provider
   - harness can run with no tools
   - harness can run with only custom tools

5. **CLI config**
   - config discovery
   - explicit `--config`
   - tool flags
   - `tools list`

6. **Packaging smoke test**
   - `npm pack --dry-run`
   - optional temporary install script

---

## 15. Compatibility Plan

Use `@teichai/searchbot` as the canonical NPM package import path:

```ts
import { createSearchBot } from '@teichai/searchbot';
import { webSearch, pageSearch, pageFind } from '@teichai/searchbot';
```

Add these new subpath imports:

```ts
import { createHarness, createTool, createToolRegistry } from '@teichai/searchbot/core';
import { webSearchTool, defaultTools } from '@teichai/searchbot/tools';
import { createOpenRouterClient } from '@teichai/searchbot/providers/openrouter';
import { defineSearchBotConfig } from '@teichai/searchbot/config';
```

Avoid breaking changes unless the package version is bumped appropriately.

---

## 16. Example End State

### 16.1 Add a custom tool in library code

```ts
import { createSearchBot, createTool } from '@teichai/searchbot';

const echoTool = createTool({
  name: 'echo',
  description: 'Echo text back to the model.',
  parameters: {
    type: 'object',
    properties: {
      text: { type: 'string' }
    },
    required: ['text']
  },
  async execute(input) {
    return { text: input.text };
  }
});

const bot = createSearchBot({
  openRouterApiKey: process.env.OPENROUTER_API_KEY!,
  tools: {
    includeDefaults: true,
    add: [echoTool],
    disable: ['pageFind']
  }
});
```

### 16.2 Use only the base harness

```ts
import { createHarness, createToolRegistry } from '@teichai/searchbot/core';

const harness = createHarness({
  client: myClient,
  model: 'my-model',
  systemPrompt: 'You are a concise assistant.',
  tools: createToolRegistry().add(myTool),
  maxToolSteps: 4,
  timeoutMs: 10_000
});

const result = await harness.run('Do the task.');
```

### 16.3 Configure the CLI

```js
// searchbot.config.mjs
import { defineSearchBotConfig, createTool } from '@teichai/searchbot';

const echoTool = createTool({
  name: 'echo',
  description: 'Echo text back.',
  parameters: {
    type: 'object',
    properties: { text: { type: 'string' } },
    required: ['text']
  },
  async execute(input) {
    return { text: input.text };
  }
});

export default defineSearchBotConfig({
  tools: {
    includeDefaults: true,
    add: [echoTool],
    disable: ['pageFind']
  }
});
```

Run:

```bash
searchbot ask "Use the echo tool" --config ./searchbot.config.mjs
searchbot tools list --config ./searchbot.config.mjs
```

---

## 17. Acceptance Criteria

The package upgrade is complete when:

1. The package can be installed and used as a CLI.
2. The package can be imported as a library with stable root and subpath exports.
3. Users can create a generic harness without SearchBot defaults.
4. Users can create the SearchBot preset with default tools.
5. Users can add custom tools.
6. Users can disable built-in tools.
7. Users can replace built-in tools.
8. CLI can load a config file with custom tools.
9. CLI can disable or limit active tools.
10. Docs exist under `docs/` in separate folders by topic.
11. README links to the docs and stays concise.
12. Tests cover registry behavior, harness behavior, config loading, and packaging basics.
13. `npm run build`, `npm run typecheck`, and `npm test` pass.
14. `npm pack --dry-run` includes `dist`, `docs`, README, PLAN, and package metadata.

---

## 18. Suggested Implementation Order

1. Add docs skeleton and this plan.
2. Add `exports` map and package metadata cleanup.
3. Add `core/` public API re-exports.
4. Implement `createTool()` and `createToolRegistry()`.
5. Add `ToolsetOptions` and registry resolver.
6. Update `createSearchBot()`.
7. Add generic `createHarness()`.
8. Add CLI config loading.
9. Add CLI tool-management flags and commands.
10. Write docs content.
11. Add tests.
12. Run package smoke tests.
