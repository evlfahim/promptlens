import { createServer, type Server } from 'node:http';
import { PromptLensStore, searchPrompts } from '@promptlens/core';
import { buildDashboardData, renderDashboardHtml, computeStats } from './dashboard';

export interface DashboardServerOptions {
  dbPath: string;
  port?: number;
  host?: string;
}

export function createDashboardServer(opts: DashboardServerOptions): Server {
  const store = new PromptLensStore(opts.dbPath);
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/api/stats') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(computeStats(store), null, 2));
      return;
    }
    if (url.pathname === '/api/snippets') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(store.listSnippets(), null, 2));
      return;
    }
    if (url.pathname === '/api/prompts') {
      const tag = url.searchParams.get('tag') ?? undefined;
      const category = url.searchParams.get('category') ?? undefined;
      const result = searchPrompts(store, { tags: tag ? [tag] : undefined, category, sort: 'newest', limit: 100 });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(result, null, 2));
      return;
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const tag = url.searchParams.get('tag') ?? undefined;
      const category = url.searchParams.get('category') ?? undefined;
      const data = buildDashboardData(store);
      if (tag || category) {
        const filtered = searchPrompts(store, { tags: tag ? [tag] : undefined, category, sort: 'newest', limit: 50 });
        data.recent = filtered.prompts;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(renderDashboardHtml(data));
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  });
  server.on('close', () => store.close());
  return server;
}

export function startDashboard(opts: DashboardServerOptions): Promise<{ server: Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = createDashboardServer(opts);
    server.on('error', reject);
    server.listen(opts.port ?? 4173, opts.host ?? '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : (opts.port ?? 4173);
      resolve({ server, port });
    });
  });
}
