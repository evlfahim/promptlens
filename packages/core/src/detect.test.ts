import { describe, it, expect, beforeEach } from 'vitest';
import { PromptLensStore } from './store';
import { capturePrompt } from './capture';
import { classifyPrompt, detectIssues, findSlowPrompts, findFailedPrompts, applyDetection, DEFAULT_THRESHOLDS } from './detect';

describe('failure/slow detection', () => {
  let store: PromptLensStore;
  beforeEach(() => { store = new PromptLensStore(':memory:'); });

  it('classifies failed and slow prompts', () => {
    const failed = { id: 'a', createdAt: '', provider: 'p', model: 'm', prompt: 'x', status: 'failed' as const, error: 'boom', tags: [] };
    const slow = { id: 'b', createdAt: '', provider: 'p', model: 'm', prompt: 'x', status: 'success' as const, latencyMs: 6000, tags: [] };
    const critical = { id: 'c', createdAt: '', provider: 'p', model: 'm', prompt: 'x', status: 'success' as const, latencyMs: 20000, tags: [] };
    const ok = { id: 'd', createdAt: '', provider: 'p', model: 'm', prompt: 'x', status: 'success' as const, latencyMs: 100, tags: [] };
    expect(classifyPrompt(failed).map(i => i.kind)).toContain('failed');
    expect(classifyPrompt(slow).map(i => i.kind)).toContain('slow');
    expect(classifyPrompt(critical).map(i => i.kind)).toContain('critical-slow');
    expect(classifyPrompt(ok)).toHaveLength(0);
  });

  it('detects issues across the store and finds slow/failed prompts', () => {
    capturePrompt(store, { provider: 'p', model: 'm', prompt: 'fast', latencyMs: 100, output: 'ok' });
    capturePrompt(store, { provider: 'p', model: 'm', prompt: 'slow', latencyMs: 8000, output: 'ok' });
    capturePrompt(store, { provider: 'p', model: 'm', prompt: 'bad', latencyMs: 10, error: 'timeout' });
    const issues = detectIssues(store);
    expect(issues.filter(i => i.kind === 'slow')).toHaveLength(1);
    expect(issues.filter(i => i.kind === 'failed')).toHaveLength(1);
    expect(findSlowPrompts(store)).toHaveLength(1);
    expect(findFailedPrompts(store)).toHaveLength(1);
  });

  it('respects custom thresholds', () => {
    capturePrompt(store, { provider: 'p', model: 'm', prompt: 'x', latencyMs: 2000, output: 'ok' });
    expect(findSlowPrompts(store, { slowMs: 1000 })).toHaveLength(1);
    expect(findSlowPrompts(store, { slowMs: 5000 })).toHaveLength(0);
  });

  it('applyDetection updates status and severity', () => {
    capturePrompt(store, { provider: 'p', model: 'm', prompt: 'slow', latencyMs: 6000, output: 'ok' });
    capturePrompt(store, { provider: 'p', model: 'm', prompt: 'bad', latencyMs: 5, error: 'x' });
    const n = applyDetection(store);
    expect(n).toBeGreaterThan(0);
    const prompts = store.listPrompts();
    const slow = prompts.find(p => p.prompt === 'slow')!;
    const bad = prompts.find(p => p.prompt === 'bad')!;
    expect(slow.status).toBe('slow');
    expect(slow.severity).toBe('medium');
    expect(bad.status).toBe('failed');
    expect(bad.severity).toBe('high');
  });

  it('default thresholds are exported', () => {
    expect(DEFAULT_THRESHOLDS.slowMs).toBeGreaterThan(0);
  });
});
