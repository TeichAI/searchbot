import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { initHarnessProject } from '../src/cli/init.js';

describe('initHarnessProject', () => {
  it('creates a new harness project', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'searchbot-init-'));
    const result = await initHarnessProject(dir, { name: 'My Harness' });

    expect(result.packageName).toBe('my-harness');
    expect(result.files).toContain('src/index.ts');

    const packageJson = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
    };
    expect(packageJson.dependencies['@teichai/searchbot']).toBe('^0.1.4');
    expect(packageJson.dependencies['@TeichAI/searchbot']).toBeUndefined();

    const source = await readFile(join(dir, 'src/index.ts'), 'utf8');
    expect(source).toContain("from '@teichai/searchbot'");
    expect(source).not.toContain('@TeichAI/searchbot');
    expect(source).toContain('createHarness');
    expect(source).toContain('createTool');
  });
});
