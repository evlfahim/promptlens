import type { PromptLensStore } from './store';
import type { PromptRecord, ResponseRecord, PromptStatus } from './types';

export interface ReplayRunInput {
  prompt: string;
  systemPrompt?: string;
  model: string;
  provider: string;
}

export interface ReplayRunOutput {
  output: string;
  latencyMs: number;
  status: PromptStatus;
  error?: string;
}

export type ReplayRunner = (input: ReplayRunInput) => Promise<ReplayRunOutput>;

export interface ReplayOptions {
  /** model to replay against; defaults to the original model */
  model?: string;
  /** provider to replay against; defaults to the original provider */
  provider?: string;
  /** runner that actually executes the prompt (mock or real provider); defaults to a deterministic mock */
  run?: ReplayRunner;
}

/** Deterministic mock runner used when no `run` is provided. */
export const mockReplayRunner: ReplayRunner = async ({ prompt, model }) => ({
  output: `[mock:${model}] ${prompt}`,
  latencyMs: 0,
  status: 'success',
});

export interface ReplayComparison {
  latencyDeltaMs: number | null;
  statusChanged: boolean;
  outputChanged: boolean;
  sameModel: boolean;
}

export interface ReplayResult {
  prompt: PromptRecord;
  originalResponse?: ResponseRecord;
  replayResponse: ResponseRecord;
  comparison: ReplayComparison;
}

/**
 * Re-run a saved prompt (same or different model/provider) and store the
 * replay response alongside the original for comparison.
 */
export async function replayPrompt(
  store: PromptLensStore,
  promptId: string,
  opts: ReplayOptions,
): Promise<ReplayResult> {
  const prompt = store.getPrompt(promptId);
  if (!prompt) throw new Error(`Prompt not found: ${promptId}`);
  const model = opts.model ?? prompt.model;
  const provider = opts.provider ?? prompt.provider;

  const run = await (opts.run ?? mockReplayRunner)({ prompt: prompt.prompt, systemPrompt: prompt.systemPrompt, model, provider });

  const responses = store.listResponses(promptId);
  const originalResponse = responses[responses.length - 1];

  const replayResponse = store.insertResponse({
    id: crypto.randomUUID(),
    promptId: prompt.id,
    createdAt: new Date().toISOString(),
    provider,
    model,
    output: run.output,
    latencyMs: run.latencyMs,
    status: run.status,
    error: run.error,
    replayOfId: originalResponse?.id ?? prompt.id,
  });

  const comparison: ReplayComparison = {
    latencyDeltaMs: originalResponse ? run.latencyMs - originalResponse.latencyMs : null,
    statusChanged: originalResponse ? run.status !== originalResponse.status : true,
    outputChanged: originalResponse ? run.output !== originalResponse.output : true,
    sameModel: model === prompt.model,
  };

  return { prompt, originalResponse, replayResponse, comparison };
}
