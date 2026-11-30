import { PromptLensStore, capturePrompt, proxyRequest, exportLibraryJson, importLibraryJson } from '@promptlens/core';
import { readFileSync, writeFileSync } from 'node:fs';
import { startDashboard } from './server';
import { parseArgs } from 'node:util';

function getStore(dbPath: string) {
  return new PromptLensStore(dbPath);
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
      path: { type: 'string', default: '/v1/chat/completions' },
      out: { type: 'string' },
      body: { type: 'string' },
      latency: { type: 'string' },
      port: { type: 'string' },
      status: { type: 'string' },
      error: { type: 'string' },
    },
    allowPositionals: true,
  });
  const cmd = positionals[0];
  const store = getStore(values.db);
  try {
    if (cmd === 'capture') {
      if (!values.prompt) { console.error('capture requires --prompt'); return 2; }
      const { prompt, response } = capturePrompt(store, {
        provider: values.provider,
        model: values.model,
        prompt: values.prompt,
        latencyMs: values.latency ? Number(values.latency) : undefined,
        status: values.status as any,
        error: values.error,
        output: values.body,
      });
      console.log(JSON.stringify({ promptId: prompt.id, status: prompt.status, responseId: response?.id }, null, 2));
      return 0;
    }
    if (cmd === 'proxy') {
      if (!values.target) { console.error('proxy requires --target'); return 2; }
      const result = await proxyRequest(store, values.target, {
        method: 'POST',
        path: values.path,
        headers: { 'content-type': 'application/json' },
        body: values.body ?? JSON.stringify({ model: values.model, prompt: values.prompt ?? '' }),
      });
      console.log(JSON.stringify(result, null, 2));
      return result.status >= 400 || result.status === 0 ? 1 : 0;
    }
    if (cmd === 'dashboard') {
      const port = values.port ? Number(values.port) : 4173;
      const { server, port: actualPort } = await startDashboard({ dbPath: values.db, port });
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
      if (!file || file === '/v1/chat/completions') { console.error('import requires --path <file>'); return 2; }
      const res = importLibraryJson(store, readFileSync(file, 'utf8'));
      console.log(JSON.stringify(res, null, 2));
      return 0;
    }
    if (cmd === 'list') {
      const prompts = store.listPrompts();
      console.log(JSON.stringify(prompts, null, 2));
      return 0;
    }
    console.error('Usage: promptlens <capture|proxy|list|dashboard|export|import> [options]');
    return 2;
  } finally {
    store.close();
  }
}

// Run when executed directly
const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  runCli(process.argv.slice(2)).then(code => process.exit(code)).catch(err => { console.error(err); process.exit(1); });
}
