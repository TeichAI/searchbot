import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadSearchBotConfig } from '../src/config/index.js';

describe('SearchBot config loading', () => {
  it('loads an explicit config file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'searchbot-config-'));
    const configPath = join(dir, 'custom.config.mjs');
    await writeFile(
      configPath,
      `export default { model: 'test-model', tools: { includeDefaults: true, disable: ['pageFind'] } };`
    );

    const loaded = await loadSearchBotConfig(configPath, dir);
    expect(loaded.path).toBe(configPath);
    expect(loaded.config.model).toBe('test-model');
    expect(loaded.config.tools).toMatchObject({ disable: ['pageFind'] });
  });

  it('discovers searchbot.config.mjs in cwd', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'searchbot-config-'));
    const configPath = join(dir, 'searchbot.config.mjs');
    await writeFile(configPath, `export const config = { maxToolSteps: 2 };`);

    const loaded = await loadSearchBotConfig(undefined, dir);
    expect(loaded.path).toBe(configPath);
    expect(loaded.config.maxToolSteps).toBe(2);
  });
});
