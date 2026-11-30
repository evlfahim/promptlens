import { describe, expect, it } from 'vitest';
import { PromptLensStore } from './store';

describe('PromptLensStore migrations', () => {
  it('applies migrations and records them', () => {
    const store = new PromptLensStore(':memory:');
    const migrations = store.getMigrations();
    expect(migrations.length).toBeGreaterThan(0);
    expect(migrations[0].version).toBe(1);
    store.close();
  });

  it('is idempotent across reopen', () => {
    const store = new PromptLensStore(':memory:');
    store.migrate();
    expect(store.getMigrations().length).toBe(2);
    store.close();
  });

  it('round-trips a prompt with tags and a response', () => {
    const store = new PromptLensStore(':memory:');
    store.insertPrompt({
      id: 'p1', createdAt: new Date().toISOString(), provider: 'openai', model: 'gpt-4o',
      prompt: 'hello', status: 'success', latencyMs: 120,
    });
    store.tagPrompt('p1', 'slow');
    store.tagPrompt('p1', 'bug');
    store.insertResponse({
      id: 'r1', promptId: 'p1', createdAt: new Date().toISOString(), provider: 'openai',
      model: 'gpt-4o', output: 'hi', latencyMs: 120, status: 'success',
    });
    const p = store.getPrompt('p1');
    expect(p?.tags.sort()).toEqual(['bug', 'slow']);
    expect(store.listResponses('p1')).toHaveLength(1);
    expect(store.listTags().map(t => t.name).sort()).toEqual(['bug', 'slow']);
    store.close();
  });
});
