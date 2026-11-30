import { describe, it, expect, beforeEach } from 'vitest';
import { PromptLensStore } from './store';
import { capturePrompt } from './capture';
import { searchPrompts, tagCloud, categoryCloud } from './search';

describe('tagging and search/filter', () => {
  let store: PromptLensStore;
  beforeEach(() => {
    store = new PromptLensStore(':memory:');
    const a = capturePrompt(store, { provider: 'openai', model: 'gpt-4o', prompt: 'summarize this', latencyMs: 100, output: 'ok' });
    store.tagPrompt(a.prompt.id, 'summary');
    store.tagPrompt(a.prompt.id, 'urgent');
    store.setCategory(a.prompt.id, 'docs');
    const b = capturePrompt(store, { provider: 'openai', model: 'gpt-4o', prompt: 'translate to French', latencyMs: 9000, output: 'ok' });
    store.tagPrompt(b.prompt.id, 'translation');
    store.setCategory(b.prompt.id, 'i18n');
    const c = capturePrompt(store, { provider: 'anthropic', model: 'claude-3', prompt: 'summarize this again', latencyMs: 200, error: 'boom' });
    store.tagPrompt(c.prompt.id, 'summary');
    store.setSeverity(c.prompt.id, 'high');
  });

  it('assigns and removes tags', () => {
    const prompts = store.listPrompts();
    const a = prompts.find(p => p.prompt === 'summarize this')!;
    expect(a.tags.sort()).toEqual(['summary', 'urgent']);
    store.removeTag(a.id, 'urgent');
    expect(store.getPrompt(a.id)!.tags).toEqual(['summary']);
  });

  it('filters by tag (all and any)', () => {
    expect(searchPrompts(store, { tags: ['summary', 'urgent'] }).total).toBe(1);
    expect(searchPrompts(store, { anyTags: ['urgent', 'translation'] }).total).toBe(2);
  });

  it('filters by free-text query', () => {
    expect(searchPrompts(store, { query: 'summarize' }).total).toBe(2);
    expect(searchPrompts(store, { query: 'french' }).total).toBe(1);
  });

  it('filters by category, status, severity, latency', () => {
    expect(searchPrompts(store, { category: 'docs' }).total).toBe(1);
    expect(searchPrompts(store, { status: 'failed' }).total).toBe(1);
    expect(searchPrompts(store, { severity: 'high' }).total).toBe(1);
    expect(searchPrompts(store, { minLatencyMs: 5000 }).total).toBe(1);
    expect(searchPrompts(store, { maxLatencyMs: 500 }).total).toBe(2);
  });

  it('sorts by latency and paginates', () => {
    const sorted = searchPrompts(store, { sort: 'latency-desc' });
    expect(sorted.prompts[0].latencyMs).toBe(9000);
    const page = searchPrompts(store, { sort: 'oldest', limit: 1, offset: 1 });
    expect(page.total).toBe(3);
    expect(page.prompts).toHaveLength(1);
  });

  it('builds tag and category clouds', () => {
    const cloud = tagCloud(store);
    expect(cloud.find(t => t.name === 'summary')?.count).toBe(2);
    const cats = categoryCloud(store);
    expect(cats.find(c => c.name === 'docs')?.count).toBe(1);
  });
});
