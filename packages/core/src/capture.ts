import type { PromptLensStore } from './store';
import type { PromptRecord, ResponseRecord, PromptStatus } from './types';

export interface CaptureInput {
  provider: string;
  model: string;
  prompt: string;
  systemPrompt?: string;
  status?: PromptStatus;
  latencyMs?: number;
  error?: string;
  output?: string;
  id?: string;
  createdAt?: string;
}

export interface CaptureResult {
  prompt: PromptRecord;
  response?: ResponseRecord;
}

/** Record a prompt (and optional response) into the store. */
export function capturePrompt(store: PromptLensStore, input: CaptureInput): CaptureResult {
  const id = input.id ?? crypto.randomUUID();
  const createdAt = input.createdAt ?? new Date().toISOString();
  const status: PromptStatus = input.status ?? (input.error ? 'failed' : 'success');
  const prompt = store.insertPrompt({
    id,
    createdAt,
    provider: input.provider,
    model: input.model,
    prompt: input.prompt,
    systemPrompt: input.systemPrompt,
    status,
    latencyMs: input.latencyMs,
    error: input.error,
  });
  let response: ResponseRecord | undefined;
  if (input.output !== undefined || input.latencyMs !== undefined) {
    response = store.insertResponse({
      id: crypto.randomUUID(),
      promptId: id,
      createdAt,
      provider: input.provider,
      model: input.model,
      output: input.output ?? '',
      latencyMs: input.latencyMs ?? 0,
      status,
      error: input.error,
    });
  }
  return { prompt, response };
}

export interface ProxyRequest {
  method: string;
  path: string; // e.g. '/v1/chat/completions'
  headers?: Record<string, string>;
  body?: string;
}

export interface ProxyResult {
  status: number;
  headers: Record<string, string>;
  body: string;
  promptId: string;
  latencyMs: number;
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; headers: Record<string, string>; text(): Promise<string> }>;

/**
 * Forward a request to a provider and record the prompt/response.
 * The provider is expected to return JSON with a `prompt`-ish body; we extract
 * the prompt text from the request body when possible, else use the path.
 */
export async function proxyRequest(
  store: PromptLensStore,
  targetUrl: string,
  req: ProxyRequest,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): Promise<ProxyResult> {
  const started = Date.now();
  const url = targetUrl.replace(/\/$/, '') + req.path;
  let status = 0;
  let body = '';
  let headers: Record<string, string> = {};
  let error: string | undefined;
  try {
    const res = await fetchImpl(url, {
      method: req.method,
      headers: req.headers ?? {},
      body: req.body,
    });
    status = res.status;
    body = await res.text();
    headers = res.headers ?? {};
    if (status >= 400) error = `Provider returned HTTP ${status}`;
  } catch (err) {
    status = 0;
    error = err instanceof Error ? err.message : String(err);
    body = '';
  }
  const latencyMs = Date.now() - started;

  // Extract prompt text from the request body (best effort).
  let promptText = req.path;
  let model = 'unknown';
  let provider = 'unknown';
  try {
    if (req.body) {
      const parsed = JSON.parse(req.body);
      if (typeof parsed?.prompt === 'string') promptText = parsed.prompt;
      else if (Array.isArray(parsed?.messages)) {
        const last = parsed.messages[parsed.messages.length - 1];
        if (last?.content) promptText = typeof last.content === 'string' ? last.content : JSON.stringify(last.content);
      } else if (typeof parsed?.input === 'string') promptText = parsed.input;
      if (parsed?.model) model = String(parsed.model);
      if (parsed?.provider) provider = String(parsed.provider);
    }
  } catch { /* keep defaults */ }

  const promptStatus: PromptStatus = error ? 'failed' : 'success';
  const { prompt } = capturePrompt(store, {
    provider,
    model,
    prompt: promptText,
    status: promptStatus,
    latencyMs,
    error,
    output: body,
  });

  return { status, headers, body, promptId: prompt.id, latencyMs };
}
