import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PromptLensStore, capturePrompt } from '@promptlens/core';
import { buildDashboardData, renderDashboardHtml, computeStats } from './dashboard';
import { createDashboardServer } from './server';
import type { Server } from 'node:http';

function seed(store: PromptLensStore) {
  const a = capturePrompt(store, { provider: 'openai', model: 'gpt-4o', prompt: 'summarize this', latencyMs: 1200, output: 'ok' });
  store.tagPrompt(a.prompt.id, 'summarize');
  store.setCategory(a.prompt.id, 'nlp');
  const b = capturePrompt(store, { provider: 'openai', model: 'gpt-4o', prompt: 'slow one', latencyMs: 9000, output: 'ok', status: 'slow' });
  store.tagPrompt(b.prompt.id, 'slow');
  const c = capturePrompt(store, { provider: 'anthropic', model: 'claude-3', prompt: 'broken', latencyMs: 300, error: 'rate limit', status: 'failed' });
  store.tagPrompt(c.prompt.id, 'errors');
  store.setCategory(c.prompt.id, 'nlp');
}

describe('dashboard', () => {
  let dir: string;
  let store: PromptLensStore;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'promptlens-dash-'));
    store = new PromptLensStore(join(dir, 'test.db'));
    seed(store);
  });
  afterEach(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('computes stats', () => {
    const s = computeStats(store);
    expect(s.total).toBe(3);
    expect(s.failed).toBe(1);
    expect(s.slow).toBe(1);
    expect(s.avgLatencyMs).not.toBeNull();
  });

  it('builds dashboard data with failures and slow prompts', () => {
    const d = buildDashboardData(store);
    expect(d.topFailures.length).toBe(1);
    expect(d.slowPrompts.length).toBeGreaterThanOrEqual(1);
    expect(d.tags.map(t => t.name)).toContain('summarize');
    expect(d.categories.map(c => c.name)).toContain('nlp');
  });

  it('renders HTML containing key sections', () => {
    const html = renderDashboardHtml(buildDashboardData(store));
    expect(html).toContain('PromptLens');
    expect(html).toContain('Top failures');
    expect(html).toContain('Slow prompts');
    expect(html).toContain('Recent prompts');
    expect(html).toContain('summarize');
  });

  it('serves the dashboard over HTTP', async () => {
    const server: Server = createDashboardServer({ dbPath: join(dir, 'test.db'), port: 0 });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const res = await fetch(`http://127.0.0.1:${port}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('PromptLens');
    const api = await fetch(`http://127.0.0.1:${port}/api/stats`);
    expect(api.status).toBe(200);
    const stats = await api.json() as any;
    expect(stats.total).toBe(3);
    await new Promise<void>(r => server.close(() => r()));
  });
});

describe('dashboard server port handling', () => {
  it('rejects with DashboardPortError when port is in use', async () => {
    const { createDashboardServer, startDashboard, DashboardPortError } = await import('./server');
    const dir = mkdtempSync(join(tmpdir(), 'promptlens-port-'));
    const store = new PromptLensStore(join(dir, 'test.db'));
    store.close();
    const first = createDashboardServer({ dbPath: join(dir, 'test.db') });
    await new Promise<void>((res, rej) => { first.on('error', rej); first.listen(0, '127.0.0.1', () => res()); });
    const addr = first.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    await expect(startDashboard({ dbPath: join(dir, 'test.db'), port })).rejects.toBeInstanceOf(DashboardPortError);
    await new Promise<void>(res => first.close(() => res()));
    rmSync(dir, { recursive: true, force: true });
  });
});
