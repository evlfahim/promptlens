import { describe, it, expect } from 'vitest';
import { PromptLensStore } from './store';
import { exportLibrary, importLibrary, exportLibraryJson, importLibraryJson } from './export';

function seed(store: PromptLensStore) {
  store.insertPrompt({ id: 'p1', createdAt: '2026-01-01T00:00:00Z', provider: 'openai', model: 'gpt-4', prompt: 'hello', status: 'success', latencyMs: 100 });
  store.tagPrompt('p1', 'bug');
  store.tagPrompt('p1', 'urgent');
  store.insertResponse({ id: 'r1', promptId: 'p1', createdAt: '2026-01-01T00:00:01Z', provider: 'openai', model: 'gpt-4', output: 'hi', latencyMs: 100, status: 'success' });
  store.insertPrompt({ id: 'p2', createdAt: '2026-01-02T00:00:00Z', provider: 'openai', model: 'gpt-4', prompt: 'slow', status: 'slow', latencyMs: 9000 });
}

describe('export/import', () => {
  it('round-trips a library into a fresh store', () => {
    const src = new PromptLensStore(':memory:');
    seed(src);
    const json = exportLibraryJson(src);
    const dst = new PromptLensStore(':memory:');
    const res = importLibraryJson(dst, json);
    expect(res.prompts).toBe(2);
    expect(res.responses).toBe(1);
    const p1 = dst.getPrompt('p1');
    expect(p1?.prompt).toBe('hello');
    expect(p1?.tags.sort()).toEqual(['bug', 'urgent']);
    expect(dst.listResponses('p1')).toHaveLength(1);
    expect(dst.listResponses('p1')[0].output).toBe('hi');
    src.close(); dst.close();
  });

  it('is idempotent on re-import', () => {
    const src = new PromptLensStore(':memory:');
    seed(src);
    const dst = new PromptLensStore(':memory:');
    const json = exportLibraryJson(src);
    importLibraryJson(dst, json);
    const res = importLibraryJson(dst, json);
    expect(res.prompts).toBe(0);
    expect(res.responses).toBe(0);
    expect(dst.listPrompts()).toHaveLength(2);
    src.close(); dst.close();
  });

  it('rejects invalid export data', () => {
    const dst = new PromptLensStore(':memory:');
    expect(() => importLibrary(dst, { version: 2, exportedAt: '', prompts: [], responses: [], tags: [] } as any)).toThrow();
    dst.close();
  });
});
