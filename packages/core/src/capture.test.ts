import { describe, expect, it } from 'vitest';
import { PromptLensStore } from './store';
import { capturePrompt, proxyRequest } from './capture';

describe('capturePrompt', () => {
  it('records a prompt with latency and response', () => {
    const store = new PromptLensStore(':memory:');
    const { prompt, response } = capturePrompt(store, {
      provider: 'openai', model: 'gpt-4o', prompt: 'hello', latencyMs: 120, output: 'hi',
    });
    expect(prompt.status).toBe('success');
    expect(prompt.latencyMs).toBe(120);
    expect(response?.output).toBe('hi');
    expect(store.listPrompts()).toHaveLength(1);
    store.close();
  });

  it('marks failed prompts when error is present', () => {
    const store = new PromptLensStore(':memory:');
    const { prompt } = capturePrompt(store, {
      provider: 'openai', model: 'gpt-4o', prompt: 'boom', error: 'timeout',
    });
    expect(prompt.status).toBe('failed');
    expect(prompt.error).toBe('timeout');
    store.close();
  });
});

describe('proxyRequest', () => {
  it('forwards to a mock provider and records the exchange', async () => {
    const store = new PromptLensStore(':memory:');
    const fetchImpl = async (_url: string, init: any) => ({
      status: 200,
      headers: { 'content-type': 'application/json' },
      text: async () => JSON.stringify({ choices: [{ message: { content: 'ok' } }] }),
    });
    const result = await proxyRequest(store, 'http://provider.local', {
      method: 'POST',
      path: '/v1/chat/completions',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o', messages: [{ role: 'user', content: 'ping' }] }),
    }, fetchImpl);
    expect(result.status).toBe(200);
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    const prompts = store.listPrompts();
    expect(prompts).toHaveLength(1);
    expect(prompts[0].prompt).toBe('ping');
    expect(prompts[0].model).toBe('gpt-4o');
    expect(prompts[0].status).toBe('success');
    store.close();
  });

  it('records failures when the provider errors', async () => {
    const store = new PromptLensStore(':memory:');
    const fetchImpl = async () => { throw new Error('connection refused'); };
    const result = await proxyRequest(store, 'http://provider.local', {
      method: 'POST', path: '/v1/chat/completions', body: JSON.stringify({ prompt: 'x' }),
    }, fetchImpl as any);
    expect(result.status).toBe(0);
    const prompts = store.listPrompts();
    expect(prompts[0].status).toBe('failed');
    expect(prompts[0].error).toContain('connection refused');
    store.close();
  });

  it('records HTTP 4xx/5xx as failed', async () => {
    const store = new PromptLensStore(':memory:');
    const fetchImpl = async () => ({ status: 500, headers: {}, text: async () => 'oops' });
    const result = await proxyRequest(store, 'http://provider.local', {
      method: 'POST', path: '/v1/chat/completions', body: JSON.stringify({ prompt: 'x' }),
    }, fetchImpl as any);
    expect(result.status).toBe(500);
    expect(store.listPrompts()[0].status).toBe('failed');
    store.close();
  });
});
