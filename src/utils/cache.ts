import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const CACHE_VERSION = 2;

export type CacheOptions = {
  namespace: string;
  input: unknown;
  ttlMs?: number;
};

function cacheEnabled(): boolean {
  return process.env.SEARCHBOT_CACHE !== '0' && process.env.SEARCHBOT_CACHE !== 'false';
}

function cacheDir(): string {
  return process.env.SEARCHBOT_CACHE_DIR ?? join(process.cwd(), '.cache', 'searchbot');
}

function cachePath(options: CacheOptions): string {
  const key = createHash('sha256')
    .update(JSON.stringify({ v: CACHE_VERSION, namespace: options.namespace, input: options.input }))
    .digest('hex');
  return join(cacheDir(), `${options.namespace}-${key}.json`);
}

export async function readCache<T>(options: CacheOptions): Promise<T | undefined> {
  if (!cacheEnabled()) return undefined;

  try {
    const raw = await readFile(cachePath(options), 'utf8');
    const parsed = JSON.parse(raw) as { createdAt: number; value: T };
    if (options.ttlMs && Date.now() - parsed.createdAt > options.ttlMs) return undefined;
    return parsed.value;
  } catch {
    return undefined;
  }
}

export async function writeCache<T>(options: CacheOptions, value: T): Promise<void> {
  if (!cacheEnabled()) return;

  try {
    await mkdir(cacheDir(), { recursive: true });
    await writeFile(cachePath(options), JSON.stringify({ createdAt: Date.now(), value }, null, 2));
  } catch {
    // Cache should never make a tool fail.
  }
}

export async function withCache<T>(options: CacheOptions, load: () => Promise<T>, shouldCache: (value: T) => boolean = () => true): Promise<T> {
  const cached = await readCache<T>(options);
  if (cached !== undefined) return cached;

  const value = await load();
  if (shouldCache(value)) await writeCache(options, value);
  return value;
}
