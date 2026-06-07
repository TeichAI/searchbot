#!/usr/bin/env node
import { Command } from 'commander';
import { config as loadEnv } from 'dotenv';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createSearchBot } from './agent/searchbot.js';
import { initHarnessProject } from './cli/init.js';
import { loadSearchBotConfig } from './config/index.js';
import { createToolRegistry, resolveToolRegistry } from './core/toolRegistry.js';
import { defaultTools, pageFind, pageSearch, webSearch } from './tools/index.js';
import type { ToolRegistry } from './tools/types.js';

loadEnv();

type ToolCliOptions = {
  config?: string;
  defaultTools?: boolean;
  disableTool?: string[];
  onlyTool?: string[];
};

function parsePositiveInt(value: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    throw new Error(`Expected a positive integer, got: ${value}`);
  }
  return parsed;
}

function collectOption(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

function getTimeoutMs(configTimeoutMs?: number): number {
  return configTimeoutMs ?? Number(process.env.SEARCHBOT_TIMEOUT_MS ?? 20_000);
}

function addToolConfigOptions(command: Command): Command {
  return command
    .option('--config <path>', 'Path to a SearchBot config file')
    .option('--no-default-tools', 'Disable all built-in default tools')
    .option('--disable-tool <name>', 'Disable a tool by name; repeatable', collectOption, [])
    .option('--only-tool <name>', 'Allow only this tool by name; repeatable', collectOption, []);
}

async function resolveCliTools(options: ToolCliOptions): Promise<{ registry: ToolRegistry; config: Awaited<ReturnType<typeof loadSearchBotConfig>>['config']; configPath?: string }> {
  const loaded = await loadSearchBotConfig(options.config);
  let registry = resolveToolRegistry(loaded.config.tools, { defaultTools, includeDefaults: true });
  const builder = createToolRegistry(registry);

  if (options.defaultTools === false) {
    builder.disableMany(Object.keys(defaultTools));
  }
  if (options.disableTool?.length) {
    builder.disableMany(options.disableTool);
  }
  if (options.onlyTool?.length) {
    builder.only(options.onlyTool);
  }

  registry = builder.build();
  return { registry, config: loaded.config, configPath: loaded.path };
}

const require = createRequire(import.meta.url);
const packageJson = require('../package.json') as { version: string };

const program = new Command();

program
  .name('searchbot')
  .description('A minimal search-agent harness using OpenRouter, DuckDuckGo web search, and page extraction.')
  .version(packageJson.version);

addToolConfigOptions(
  program
    .command('ask')
    .description('Ask SearchBot a question. The model may call search tools before answering.')
    .argument('<question...>', 'Question to ask')
    .option('-m, --model <model>', 'OpenRouter model name')
    .option('-s, --max-steps <number>', 'Maximum model tool-call rounds', parsePositiveInt)
    .option('--json', 'Print the full JSON trace')
    .option('--debug', 'Print tool calls and intermediate results to stderr')
    .option('--save-trace <path>', 'Save the full JSON trace to a file')
).action(
  async (
    questionParts: string[],
    options: {
      model?: string;
      maxSteps?: number;
      json?: boolean;
      debug?: boolean;
      saveTrace?: string;
    } & ToolCliOptions
  ) => {
    const { registry, config: userConfig } = await resolveCliTools(options);
    const openRouterApiKey = userConfig.openRouterApiKey ?? process.env.OPENROUTER_API_KEY;
    if (!openRouterApiKey) {
      throw new Error('Missing OPENROUTER_API_KEY. Copy .env.example to .env and set your key, or set openRouterApiKey in config.');
    }

    const model = options.model ?? userConfig.model ?? process.env.SEARCHBOT_MODEL ?? 'openai/gpt-oss-20b';
    const maxToolSteps = options.maxSteps ?? userConfig.maxToolSteps ?? Number(process.env.SEARCHBOT_MAX_TOOL_STEPS ?? 8);
    const debug = options.debug ?? userConfig.debug ?? false;

    const bot = createSearchBot({
      openRouterApiKey,
      model,
      maxToolSteps,
      timeoutMs: getTimeoutMs(userConfig.timeoutMs),
      debug,
      systemPrompt: userConfig.systemPrompt,
      tools: registry
    });

    const question = questionParts.join(' ');
    const result = await bot.ask(question, { model, maxToolSteps, debug });

    if (options.saveTrace) {
      await writeFile(options.saveTrace, JSON.stringify(result.trace, null, 2));
    }

    if (options.json) {
      printJson(result.trace);
    } else {
      console.log(result.finalAnswer);
    }
  }
);

program
  .command('init')
  .description('Create a new importable SearchBot harness project.')
  .argument('[directory]', 'Directory to create', 'searchbot-harness')
  .option('--name <name>', 'Package name for the generated project')
  .option('-f, --force', 'Overwrite generated files if the target directory is not empty')
  .action(async (directory: string, options: { name?: string; force?: boolean }) => {
    const result = await initHarnessProject(directory, options);
    console.log(`Created ${result.packageName} in ${result.targetDir}`);
    console.log('');
    console.log('Next steps:');
    console.log(`  cd ${directory}`);
    console.log('  npm install');
    console.log('  cp .env.example .env');
    console.log('  npm run dev -- "Introduce yourself"');
  });

program
  .command('web')
  .description('Run the webSearch tool directly.')
  .argument('<query...>', 'Search query')
  .option('--max-results <number>', 'Maximum number of results', parsePositiveInt, 5)
  .option('--site <domain>', 'Restrict search to a domain, e.g. deepmind.google')
  .action(async (queryParts: string[], options: { maxResults: number; site?: string }) => {
    const query = queryParts.join(' ');
    const result = await webSearch({ query, site: options.site, maxResults: options.maxResults }, { timeoutMs: getTimeoutMs() });
    printJson(result);
  });

program
  .command('page')
  .description('Run the pageSearch tool directly.')
  .argument('<url>', 'URL to inspect')
  .option('-q, --query <query>', 'Optional query for relevant page chunks')
  .option('--max-chars <number>', 'Maximum content characters', parsePositiveInt, 4_000)
  .option('--max-chunks <number>', 'Maximum relevant chunks', parsePositiveInt, 5)
  .option('--full', 'Return truncated full extracted content instead of compact evidence')
  .action(async (url: string, options: { query?: string; maxChars: number; maxChunks: number; full?: boolean }) => {
    const result = await pageSearch(
      { url, query: options.query, maxChars: options.maxChars, maxChunks: options.maxChunks, includeFullContent: options.full ?? false },
      { timeoutMs: getTimeoutMs() }
    );
    printJson(result);
  });

program
  .command('find')
  .description('Run the pageFind tool directly.')
  .argument('<url>', 'URL to inspect')
  .argument('<terms...>', 'Terms or phrases to find')
  .option('--max-matches <number>', 'Maximum matching chunks', parsePositiveInt, 8)
  .action(async (url: string, terms: string[], options: { maxMatches: number }) => {
    const result = await pageFind({ url, terms, maxMatches: options.maxMatches }, { timeoutMs: getTimeoutMs() });
    printJson(result);
  });

const toolsCommand = program.command('tools').description('Inspect SearchBot tool registries.');

addToolConfigOptions(toolsCommand.command('list').description('List active tools after config and flags are applied.')).action(async (options: ToolCliOptions) => {
  const { registry } = await resolveCliTools(options);
  for (const name of Object.keys(registry).sort()) console.log(name);
});

toolsCommand.command('defaults').description('List built-in default tools.').action(() => {
  for (const name of Object.keys(defaultTools).sort()) console.log(name);
});

addToolConfigOptions(toolsCommand.command('inspect').description('Print a tool definition as JSON.').argument('<name>', 'Tool name')).action(
  async (name: string, options: ToolCliOptions) => {
    const { registry } = await resolveCliTools(options);
    const tool = registry[name];
    if (!tool) throw new Error(`Unknown tool: ${name}`);
    printJson(tool.definition);
  }
);

if (process.argv.length <= 2) {
  program.help();
}

program.parseAsync(process.argv).catch((error: unknown) => {
  const anyError = error as Error & { trace?: unknown };
  if (anyError.trace) {
    console.error(JSON.stringify(anyError.trace, null, 2));
  }
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
