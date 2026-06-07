import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { SearchBotUserConfig } from './index.js';

const DEFAULT_CONFIG_FILES = [
  'searchbot.config.mjs',
  'searchbot.config.js',
  'searchbot.config.cjs',
  '.config/searchbot.config.mjs',
  '.config/searchbot.config.js',
  '.config/searchbot.config.cjs'
];

export type LoadedSearchBotConfig = {
  config: SearchBotUserConfig;
  path?: string;
};

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function findConfigPath(cwd: string): Promise<string | undefined> {
  for (const candidate of DEFAULT_CONFIG_FILES) {
    const fullPath = resolve(cwd, candidate);
    if (await fileExists(fullPath)) return fullPath;
  }
  return undefined;
}

export async function loadSearchBotConfig(configPath?: string, cwd = process.cwd()): Promise<LoadedSearchBotConfig> {
  const resolvedPath = configPath ? resolve(cwd, configPath) : await findConfigPath(cwd);
  if (!resolvedPath) return { config: {} };

  if (configPath && !(await fileExists(resolvedPath))) {
    throw new Error(`SearchBot config file not found: ${resolvedPath}`);
  }

  const module = (await import(pathToFileURL(resolvedPath).href)) as {
    default?: SearchBotUserConfig;
    config?: SearchBotUserConfig;
  };
  const config = module.default ?? module.config;

  if (!config || typeof config !== 'object') {
    throw new Error(`SearchBot config must export a config object: ${resolvedPath}`);
  }

  return { config, path: resolvedPath };
}
