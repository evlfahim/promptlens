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

export class DashboardPortError extends Error {
  constructor(public readonly port: number, public readonly host: string) {
    super(`Port ${port} is already in use on ${host}. Stop the other process or pass --port <free-port>.`);
    this.name = 'DashboardPortError';
  }
}

export function startDashboard(opts: DashboardServerOptions): Promise<{ server: Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = createDashboardServer(opts);
    const port = opts.port ?? 4173;
    const host = opts.host ?? '127.0.0.1';
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        reject(new DashboardPortError(port, host));
      } else {
        reject(err);
      }
    });
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({ server, port: actualPort });
    });
  });
}
