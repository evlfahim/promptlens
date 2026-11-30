import { describe, expect, it } from 'vitest';
import { runCli } from './cli';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PromptLensStore } from '@promptlens/core';

describe('runCli', () => {
  it('captures a prompt via CLI', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'promptlens-'));
    const db = join(dir, 'test.db');
    const code = await runCli(['--db', db, 'capture', '--prompt', 'hello', '--model', 'gpt-4o', '--latency', '42']);
    expect(code).toBe(0);
    const store = new PromptLensStore(db);
    expect(store.listPrompts()).toHaveLength(1);
    expect(store.listPrompts()[0].latencyMs).toBe(42);
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
