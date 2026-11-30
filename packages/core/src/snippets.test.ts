import { describe, it, expect } from 'vitest';
import { PromptLensStore } from './store';
import { exportSnippets, importSnippets, exportSnippetsJson, importSnippetsJson } from './snippets';

describe('snippets', () => {
  it('creates, lists, updates and versions snippets', () => {
    const store = new PromptLensStore(':memory:');
    const sn = store.createSnippet({ name: 'greeting', prompt: 'hello', model: 'gpt-4o' });
    expect(sn.version).toBe(1);
    expect(store.listSnippets()).toHaveLength(1);
    const updated = store.updateSnippet('greeting', { prompt: 'hi there', note: 'tweak' });
    expect(updated.version).toBe(2);
    expect(updated.prompt).toBe('hi there');
    const versions = store.listSnippetVersions('greeting');
    expect(versions).toHaveLength(2);
    expect(versions[1].note).toBe('tweak');
    store.close();
  });

  it('rejects duplicate names', () => {
    const store = new PromptLensStore(':memory:');
    store.createSnippet({ name: 'a', prompt: 'x' });
    expect(() => store.createSnippet({ name: 'a', prompt: 'y' })).toThrow();
    store.close();
  });

  it('round-trips snippets via JSON', () => {
    const src = new PromptLensStore(':memory:');
    src.createSnippet({ name: 's1', prompt: 'p1', model: 'm' });
    src.updateSnippet('s1', { prompt: 'p2' });
    const json = exportSnippetsJson(src);
    const dst = new PromptLensStore(':memory:');
    const res = importSnippetsJson(dst, json);
    expect(res.snippets).toBe(1);
    const sn = dst.getSnippet('s1');
    expect(sn?.prompt).toBe('p2');
    expect(dst.listSnippetVersions('s1').length).toBeGreaterThanOrEqual(2);
    src.close(); dst.close();
  });

  it('deletes snippets', () => {
    const store = new PromptLensStore(':memory:');
    store.createSnippet({ name: 'd', prompt: 'x' });
    expect(store.deleteSnippet('d')).toBe(true);
    expect(store.getSnippet('d')).toBeUndefined();
    store.close();
  });
});
