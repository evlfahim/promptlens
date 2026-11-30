import { PromptLensStore, capturePrompt, proxyRequest, exportLibraryJson, importLibraryJson, replayPrompt, searchPrompts, detectIssues, applyDetection, DEFAULT_THRESHOLDS, exportSnippetsJson, importSnippetsJson } from '@promptlens/core';
import type { PromptStatus } from '@promptlens/core';
import { readFileSync, writeFileSync } from 'node:fs';
import { startDashboard, DashboardPortError } from './server';
import { parseArgs } from 'node:util';

const VALID_STATUSES: PromptStatus[] = ['success', 'failed', 'slow', 'pending'];
const VALID_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;

class CliError extends Error {}

function parseLatency(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new CliError(`Invalid --latency "${raw}": must be a non-negative number (milliseconds)`);
  return n;
}

function parseStatus(raw: string | undefined): PromptStatus | undefined {
  if (raw === undefined) return undefined;
  if (!VALID_STATUSES.includes(raw as PromptStatus)) throw new CliError(`Invalid --status "${raw}": must be one of ${VALID_STATUSES.join(', ')}`);
  return raw as PromptStatus;
}

function parseSeverity(raw: string | undefined): 'low' | 'medium' | 'high' | 'critical' | undefined {
  if (raw === undefined) return undefined;
  if (!VALID_SEVERITIES.includes(raw as any)) throw new CliError(`Invalid --severity "${raw}": must be one of ${VALID_SEVERITIES.join(', ')}`);
  return raw as any;
}

function parseId(raw: string | undefined, flag: string): string {
  if (!raw) throw new CliError(`Missing required ${flag}`);
  return raw;
}

export async function runCli(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      db: { type: 'string', default: 'promptlens.db' },
      provider: { type: 'string', default: 'cli' },
      model: { type: 'string', default: 'unknown' },
      prompt: { type: 'string' },
      target: { type: 'string' },
      path: { type: 'string' },
      out: { type: 'string' },
      body: { type: 'string' },
      latency: { type: 'string' },
      port: { type: 'string' },
      status: { type: 'string' },
      error: { type: 'string' },
      id: { type: 'string' },
      tag: { type: 'string' },
      tags: { type: 'string' },
      query: { type: 'string' },
      category: { type: 'string' },
      severity: { type: 'string' },
      providerFilter: { type: 'string' },
      modelFilter: { type: 'string' },
      minLatency: { type: 'string' },
      maxLatency: { type: 'string' },
      limit: { type: 'string' },
      slowMs: { type: 'string' },
      criticalMs: { type: 'string' },
      apply: { type: 'boolean', default: false },
      sort: { type: 'string' },
      name: { type: 'string' },
      systemPrompt: { type: 'string' },
      note: { type: 'string' },
    },
    allowPositionals: true,
  });
  const cmd = positionals[0];
  const store = new PromptLensStore(values.db);
  try {
    if (cmd === 'capture') {
      if (!values.prompt) throw new CliError('capture requires --prompt');
      const { prompt, response } = capturePrompt(store, {
        provider: values.provider,
        model: values.model,
        prompt: values.prompt,
        latencyMs: parseLatency(values.latency),
        status: parseStatus(values.status),
        error: values.error,
        output: values.body,
      });
      console.log(JSON.stringify({ promptId: prompt.id, status: prompt.status, responseId: response?.id }, null, 2));
      return 0;
    }
    if (cmd === 'proxy') {
      if (!values.target) throw new CliError('proxy requires --target');
      const result = await proxyRequest(store, values.target, {
        method: 'POST',
        path: values.path ?? '/v1/chat/completions',
        headers: { 'content-type': 'application/json' },
        body: values.body ?? JSON.stringify({ model: values.model, prompt: values.prompt ?? '' }),
      });
      console.log(JSON.stringify(result, null, 2));
      return result.status >= 400 || result.status === 0 ? 1 : 0;
    }
    if (cmd === 'dashboard') {
      const port = values.port ? Number(values.port) : 4173;
      if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new CliError(`Invalid --port "${values.port}"`);
      let server, actualPort;
      try {
        ({ server, port: actualPort } = await startDashboard({ dbPath: values.db, port }));
      } catch (err) {
        if (err instanceof DashboardPortError) throw new CliError(err.message);
        throw err;
      }
      console.log(`PromptLens dashboard running at http://127.0.0.1:${actualPort}`);
      await new Promise<void>(resolve => {
        const shutdown = () => { server.close(); resolve(); };
        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
      });
      return 0;
    }
    if (cmd === 'export') {
      const json = exportLibraryJson(store);
      if (values.out) writeFileSync(values.out, json); else console.log(json);
      return 0;
    }
    if (cmd === 'import') {
      const file = values.path;
      if (!file || file === '/v1/chat/completions') throw new CliError('import requires --path <file>');
      const res = importLibraryJson(store, readFileSync(file, 'utf8'));
      console.log(JSON.stringify(res, null, 2));
      return 0;
    }
    if (cmd === 'list') {
      console.log(JSON.stringify(store.listPrompts(), null, 2));
      return 0;
    }
    if (cmd === 'replay') {
      const id = parseId(values.id, '--id');
      const result = await replayPrompt(store, id, { model: values.model !== 'unknown' ? values.model : undefined });
      console.log(JSON.stringify({
        promptId: result.prompt.id,
        replayResponseId: result.replayResponse.id,
        model: result.replayResponse.model,
        status: result.replayResponse.status,
        latencyMs: result.replayResponse.latencyMs,
        comparison: result.comparison,
      }, null, 2));
      return 0;
    }
    if (cmd === 'tag') {
      const id = parseId(values.id, '--id');
      const prompt = store.getPrompt(id);
      if (!prompt) throw new CliError(`Prompt not found: ${id}`);
      if (values.tag) store.tagPrompt(id, values.tag);
      if (values.tags) for (const t of values.tags.split(',').map(s => s.trim()).filter(Boolean)) store.tagPrompt(id, t);
      if (values.category) store.setCategory(id, values.category);
      const sev = parseSeverity(values.severity);
      if (sev) store.setSeverity(id, sev);
      console.log(JSON.stringify(store.getPrompt(id), null, 2));
      return 0;
    }
    if (cmd === 'search') {
      const filter: any = {};
      if (values.query) filter.query = values.query;
      if (values.tags) filter.tags = values.tags.split(',').map(s => s.trim()).filter(Boolean);
      if (values.category) filter.category = values.category;
      if (values.status) filter.status = parseStatus(values.status);
      if (values.severity) filter.severity = parseSeverity(values.severity);
      if (values.providerFilter) filter.provider = values.providerFilter;
      if (values.modelFilter) filter.model = values.modelFilter;
      if (values.minLatency) filter.minLatencyMs = parseLatency(values.minLatency);
      if (values.maxLatency) filter.maxLatencyMs = parseLatency(values.maxLatency);
      if (values.sort) {
        if (!['newest', 'oldest', 'latency-desc', 'latency-asc'].includes(values.sort)) throw new CliError(`Invalid --sort "${values.sort}"`);
        filter.sort = values.sort;
      }
      if (values.limit) {
        const n = Number(values.limit);
        if (!Number.isInteger(n) || n <= 0) throw new CliError(`Invalid --limit "${values.limit}"`);
        filter.limit = n;
      }
      const res = searchPrompts(store, filter);
      console.log(JSON.stringify(res, null, 2));
      return 0;
    }
    if (cmd === 'detect') {
      const thresholds: any = { ...DEFAULT_THRESHOLDS };
      if (values.slowMs) {
        const n = Number(values.slowMs);
        if (!Number.isFinite(n) || n < 0) throw new CliError(`Invalid --slowMs "${values.slowMs}"`);
        thresholds.slowMs = n;
      }
      if (values.criticalMs) {
        const n = Number(values.criticalMs);
        if (!Number.isFinite(n) || n < 0) throw new CliError(`Invalid --criticalMs "${values.criticalMs}"`);
        thresholds.criticalMs = n;
      }
      if (values.apply) {
        const updated = applyDetection(store, thresholds);
        console.log(JSON.stringify({ applied: updated }, null, 2));
        return 0;
      }
      const issues = detectIssues(store, thresholds);
      console.log(JSON.stringify(issues, null, 2));
      return 0;
    }
    if (cmd === 'snippet') {
      const sub = positionals[1];
      if (sub === 'save') {
        const name = parseId(values.name, '--name');
        const prompt = values.prompt;
        if (!prompt) throw new CliError('snippet save requires --prompt');
        const sn = store.createSnippet({ name, prompt, systemPrompt: values.systemPrompt, model: values.model !== 'unknown' ? values.model : undefined, note: values.note });
        console.log(JSON.stringify(sn, null, 2));
        return 0;
      }
      if (sub === 'list') {
        console.log(JSON.stringify(store.listSnippets(), null, 2));
        return 0;
      }
      if (sub === 'get') {
        const id = parseId(values.id, '--id');
        const sn = store.getSnippet(id);
        if (!sn) throw new CliError(`Snippet not found: ${id}`);
        console.log(JSON.stringify({ snippet: sn, versions: store.listSnippetVersions(sn.id) }, null, 2));
        return 0;
      }
      if (sub === 'update') {
        const id = parseId(values.id, '--id');
        const sn = store.updateSnippet(id, { prompt: values.prompt, systemPrompt: values.systemPrompt, model: values.model !== 'unknown' ? values.model : undefined, note: values.note });
        console.log(JSON.stringify(sn, null, 2));
        return 0;
      }
      if (sub === 'delete') {
        const id = parseId(values.id, '--id');
        if (!store.deleteSnippet(id)) throw new CliError(`Snippet not found: ${id}`);
        console.log(JSON.stringify({ deleted: id }, null, 2));
        return 0;
      }
      if (sub === 'export') {
        console.log(exportSnippetsJson(store));
        return 0;
      }
      if (sub === 'import') {
        const file = values.path;
        if (!file) throw new CliError('snippet import requires --path <file>');
        const res = importSnippetsJson(store, readFileSync(file, 'utf8'));
        console.log(JSON.stringify(res, null, 2));
        return 0;
      }
      throw new CliError(`Unknown snippet subcommand: ${sub ?? '(none)'}. Use save|list|get|update|delete|export|import`);
    }
    console.error('Usage: promptlens <capture|proxy|list|replay|tag|search|detect|snippet|dashboard|export|import> [options]');
    return 2;
  } catch (err: any) {
    if (err instanceof CliError) { console.error(`Error: ${err.message}`); return 2; }
    console.error(`Error: ${err?.message ?? err}`);
    return 1;
  } finally {
    store.close();
  }
}

// Run when executed directly
const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  runCli(process.argv.slice(2)).then(code => process.exit(code)).catch(err => { console.error(err); process.exit(1); });
}
