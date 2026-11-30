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

describe('runCli validation and new commands', () => {
  function tmpDb() {
    const dir = mkdtempSync(join(tmpdir(), 'promptlens-'));
    return { dir, db: join(dir, 'test.db') };
  }

  it('rejects invalid latency with clean error', async () => {
    const { dir, db } = tmpDb();
    const code = await runCli(['--db', db, 'capture', '--prompt', 'hi', '--latency', 'abc']);
    expect(code).toBe(2);
    rmSync(dir, { recursive: true, force: true });
  });

  it('rejects invalid status with clean error', async () => {
    const { dir, db } = tmpDb();
    const code = await runCli(['--db', db, 'capture', '--prompt', 'hi', '--status', 'bogus']);
    expect(code).toBe(2);
    rmSync(dir, { recursive: true, force: true });
  });

  it('replays a prompt with mock runner', async () => {
    const { dir, db } = tmpDb();
    await runCli(['--db', db, 'capture', '--prompt', 'hello', '--model', 'gpt-4o', '--latency', '10']);
    const store = new PromptLensStore(db);
    const id = store.listPrompts()[0].id;
    store.close();
    const code = await runCli(['--db', db, 'replay', '--id', id]);
    expect(code).toBe(0);
    rmSync(dir, { recursive: true, force: true });
  });

  it('tags and searches prompts', async () => {
    const { dir, db } = tmpDb();
    await runCli(['--db', db, 'capture', '--prompt', 'hello world', '--model', 'gpt-4o']);
    const store = new PromptLensStore(db);
    const id = store.listPrompts()[0].id;
    store.close();
    expect(await runCli(['--db', db, 'tag', '--id', id, '--tag', 'bug'])).toBe(0);
    expect(await runCli(['--db', db, 'search', '--query', 'hello', '--tags', 'bug'])).toBe(0);
    rmSync(dir, { recursive: true, force: true });
  });

  it('detects issues and applies them', async () => {
    const { dir, db } = tmpDb();
    await runCli(['--db', db, 'capture', '--prompt', 'slow one', '--latency', '9000']);
    expect(await runCli(['--db', db, 'detect'])).toBe(0);
    expect(await runCli(['--db', db, 'detect', '--apply'])).toBe(0);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('runCli snippets', () => {
  it('saves, lists, gets and deletes snippets', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'promptlens-'));
    const db = join(dir, 'test.db');
    expect(await runCli(['--db', db, 'snippet', 'save', '--name', 'greet', '--prompt', 'hello'])).toBe(0);
    expect(await runCli(['--db', db, 'snippet', 'list'])).toBe(0);
    expect(await runCli(['--db', db, 'snippet', 'get', '--id', 'greet'])).toBe(0);
    expect(await runCli(['--db', db, 'snippet', 'update', '--id', 'greet', '--prompt', 'hi'])).toBe(0);
    expect(await runCli(['--db', db, 'snippet', 'delete', '--id', 'greet'])).toBe(0);
    rmSync(dir, { recursive: true, force: true });
  });
});
