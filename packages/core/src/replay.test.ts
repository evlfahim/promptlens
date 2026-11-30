import { describe, it, expect } from 'vitest';
import { PromptLensStore } from './store';
import { capturePrompt } from './capture';
import { replayPrompt } from './replay';

function setup() {
  const store = new PromptLensStore(':memory:');
  const { prompt, response } = capturePrompt(store, {
    provider: 'mock', model: 'gpt-x', prompt: 'hello', status: 'success', latencyMs: 100, output: 'orig-output',
  });
  return { store, prompt, response };
}

describe('replayPrompt', () => {
  it('replays against the same model and stores a comparison', async () => {
    const { store, prompt } = setup();
    const result = await replayPrompt(store, prompt.id, {
      run: async () => ({ output: 'new-output', latencyMs: 150, status: 'success' }),
    });
    expect(result.replayResponse.model).toBe('gpt-x');
    expect(result.replayResponse.replayOfId).toBe(result.originalResponse?.id);
    expect(result.comparison.sameModel).toBe(true);
    expect(result.comparison.latencyDeltaMs).toBe(50);
    expect(result.comparison.outputChanged).toBe(true);
    expect(result.comparison.statusChanged).toBe(false);
    expect(store.listResponses(prompt.id)).toHaveLength(2);
    store.close();
  });

  it('replays against a different model', async () => {
    const { store, prompt } = setup();
    const result = await replayPrompt(store, prompt.id, {
      model: 'gpt-y',
      run: async () => ({ output: 'y-output', latencyMs: 80, status: 'success' }),
    });
    expect(result.replayResponse.model).toBe('gpt-y');
    expect(result.comparison.sameModel).toBe(false);
    expect(result.comparison.latencyDeltaMs).toBe(-20);
    store.close();
  });

  it('records failure status from the runner', async () => {
    const { store, prompt } = setup();
    const result = await replayPrompt(store, prompt.id, {
      run: async () => ({ output: '', latencyMs: 10, status: 'failed', error: 'boom' }),
    });
    expect(result.replayResponse.status).toBe('failed');
    expect(result.replayResponse.error).toBe('boom');
    expect(result.comparison.statusChanged).toBe(true);
    store.close();
  });

  it('throws for unknown prompt', async () => {
    const store = new PromptLensStore(':memory:');
    await expect(replayPrompt(store, 'nope', { run: async () => ({ output: '', latencyMs: 1, status: 'success' }) })).rejects.toThrow('not found');
    store.close();
  });
});

describe('replayPrompt default runner', () => {
  it('uses a mock runner when run is omitted', async () => {
    const { store, prompt } = setup();
    const result = await replayPrompt(store, prompt.id, {});
    expect(result.replayResponse.output).toContain('[mock:');
    expect(result.replayResponse.status).toBe('success');
    store.close();
  });
});
