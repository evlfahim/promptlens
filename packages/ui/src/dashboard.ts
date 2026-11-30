import type { PromptLensStore } from '@promptlens/core';
import { searchPrompts, tagCloud, categoryCloud, findFailedPrompts, findSlowPrompts, detectIssues } from '@promptlens/core';
import type { PromptRecord, SnippetRecord } from '@promptlens/core';

export interface DashboardStats {
  total: number;
  success: number;
  failed: number;
  slow: number;
  pending: number;
  avgLatencyMs: number | null;
  maxLatencyMs: number | null;
  tagCount: number;
  categoryCount: number;
  replayCount: number;
}

export function computeStats(store: PromptLensStore): DashboardStats {
  const prompts = store.listPrompts();
  const responses = store.listResponses();
  const latencies = prompts.map(p => p.latencyMs).filter((n): n is number => n !== undefined);
  const replays = responses.filter(r => r.replayOfId).length;
  return {
    total: prompts.length,
    success: prompts.filter(p => p.status === 'success').length,
    failed: prompts.filter(p => p.status === 'failed').length,
    slow: prompts.filter(p => p.status === 'slow').length,
    pending: prompts.filter(p => p.status === 'pending').length,
    avgLatencyMs: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
    maxLatencyMs: latencies.length ? Math.max(...latencies) : null,
    tagCount: tagCloud(store).length,
    categoryCount: categoryCloud(store).length,
    replayCount: replays,
  };
}

export interface DashboardData {
  stats: DashboardStats;
  topFailures: PromptRecord[];
  slowPrompts: PromptRecord[];
  tags: { name: string; count: number }[];
  categories: { name: string; count: number }[];
  recent: PromptRecord[];
  snippets: SnippetRecord[];
}

export function buildDashboardData(store: PromptLensStore, opts: { limit?: number } = {}): DashboardData {
  const limit = opts.limit ?? 10;
  return {
    stats: computeStats(store),
    topFailures: findFailedPrompts(store).slice(0, limit),
    slowPrompts: findSlowPrompts(store).slice(0, limit),
    tags: tagCloud(store),
    categories: categoryCloud(store),
    recent: searchPrompts(store, { sort: 'newest', limit }).prompts,
    snippets: store.listSnippets().slice(0, limit),
  };
}

export function renderDashboardHtml(data: DashboardData): string {
  const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
  const fmtMs = (n?: number) => (n === undefined ? '—' : `${n}ms`);
  const statusBadge = (s: string) => `<span class="badge badge-${esc(s)}">${esc(s)}</span>`;
  const row = (p: PromptRecord) => `<tr>
    <td>${esc(p.createdAt.slice(0, 19).replace('T', ' '))}</td>
    <td class="prompt-cell" title="${esc(p.prompt)}">${esc(p.prompt.slice(0, 120))}${p.prompt.length > 120 ? '…' : ''}</td>
    <td>${esc(p.model)}</td>
    <td>${fmtMs(p.latencyMs)}</td>
    <td>${statusBadge(p.status)}</td>
    <td>${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join(' ')}</td>
  </tr>`;
  const s = data.stats;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PromptLens Dashboard</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; background: #0f1115; color: #e6e8ee; }
  header { padding: 20px 28px; border-bottom: 1px solid #23262f; display: flex; align-items: baseline; gap: 12px; }
  header h1 { font-size: 20px; margin: 0; }
  header span { color: #8b90a0; font-size: 13px; }
  main { padding: 24px 28px; max-width: 1200px; margin: 0 auto; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; margin-bottom: 24px; }
  .card { background: #171a21; border: 1px solid #23262f; border-radius: 10px; padding: 14px; }
  .card .num { font-size: 26px; font-weight: 700; }
  .card .label { color: #8b90a0; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; margin-top: 4px; }
  h2 { font-size: 15px; text-transform: uppercase; letter-spacing: .06em; color: #a9aebf; margin: 28px 0 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #23262f; vertical-align: top; }
  th { color: #8b90a0; font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; }
  tr:hover td { background: #14171e; }
  .prompt-cell { max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .badge-success { background: #14301f; color: #4ade80; }
  .badge-failed { background: #3a1a1a; color: #f87171; }
  .badge-slow { background: #3a2c12; color: #fbbf24; }
  .badge-pending { background: #23262f; color: #a9aebf; }
  .tag { display: inline-block; background: #1d2433; color: #93c5fd; border: 1px solid #2b3a55; border-radius: 6px; padding: 1px 7px; font-size: 11px; margin: 1px 2px 1px 0; }
  .cloud { display: flex; flex-wrap: wrap; gap: 8px; }
  .cloud a { background: #1d2433; color: #93c5fd; text-decoration: none; border: 1px solid #2b3a55; border-radius: 8px; padding: 4px 10px; font-size: 12px; }
  .cloud a:hover { background: #26314a; }
  .cloud .count { color: #8b90a0; margin-left: 6px; }
  .empty { color: #6b7080; font-style: italic; padding: 12px 0; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  @media (max-width: 900px) { .grid2 { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<header><h1>PromptLens</h1><span>local-first prompt inspector</span></header>
<main>
  <div class="cards">
    <div class="card"><div class="num">${s.total}</div><div class="label">Prompts</div></div>
    <div class="card"><div class="num">${s.success}</div><div class="label">Success</div></div>
    <div class="card"><div class="num">${s.failed}</div><div class="label">Failed</div></div>
    <div class="card"><div class="num">${s.slow}</div><div class="label">Slow</div></div>
    <div class="card"><div class="num">${s.avgLatencyMs === null ? '—' : s.avgLatencyMs + 'ms'}</div><div class="label">Avg latency</div></div>
    <div class="card"><div class="num">${s.maxLatencyMs === null ? '—' : s.maxLatencyMs + 'ms'}</div><div class="label">Max latency</div></div>
    <div class="card"><div class="num">${s.replayCount}</div><div class="label">Replays</div></div>
    <div class="card"><div class="num">${s.tagCount}</div><div class="label">Tags</div></div>
  </div>

  <h2>Tags</h2>
  <div class="cloud">${data.tags.length ? data.tags.map(t => `<a href="/?tag=${encodeURIComponent(t.name)}">${esc(t.name)}<span class="count">${t.count}</span></a>`).join('') : '<span class="empty">No tags yet</span>'}</div>

  <h2>Categories</h2>
  <div class="cloud">${data.categories.length ? data.categories.map(c => `<a href="/?category=${encodeURIComponent(c.name)}">${esc(c.name)}<span class="count">${c.count}</span></a>`).join('') : '<span class="empty">No categories yet</span>'}</div>

  <div class="grid2">
    <div>
      <h2>Top failures</h2>
      ${data.topFailures.length ? `<table><thead><tr><th>When</th><th>Prompt</th><th>Status</th></tr></thead><tbody>${data.topFailures.map(p => `<tr><td>${esc(p.createdAt.slice(0, 19).replace('T', ' '))}</td><td class="prompt-cell" title="${esc(p.prompt)}">${esc(p.prompt.slice(0, 100))}</td><td>${statusBadge(p.status)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No failures</div>'}
    </div>
    <div>
      <h2>Slow prompts</h2>
      ${data.slowPrompts.length ? `<table><thead><tr><th>When</th><th>Prompt</th><th>Latency</th></tr></thead><tbody>${data.slowPrompts.map(p => `<tr><td>${esc(p.createdAt.slice(0, 19).replace('T', ' '))}</td><td class="prompt-cell" title="${esc(p.prompt)}">${esc(p.prompt.slice(0, 100))}</td><td>${fmtMs(p.latencyMs)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No slow prompts</div>'}
    </div>
  </div>

  <h2>Snippet library</h2>
  ${data.snippets.length ? `<table><thead><tr><th>Name</th><th>Prompt</th><th>Model</th><th>Version</th><th>Updated</th></tr></thead><tbody>${data.snippets.map(sn => `<tr><td><strong>${esc(sn.name)}</strong></td><td class="prompt-cell" title="${esc(sn.prompt)}">${esc(sn.prompt.slice(0, 100))}</td><td>${esc(sn.model ?? '—')}</td><td>v${sn.version}</td><td>${esc(sn.updatedAt.slice(0, 19).replace('T', ' '))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No snippets yet. Use: promptlens snippet save --name "..." --prompt "..."</div>'}

  <h2>Recent prompts</h2>
  ${data.recent.length ? `<table><thead><tr><th>When</th><th>Prompt</th><th>Model</th><th>Latency</th><th>Status</th><th>Tags</th></tr></thead><tbody>${data.recent.map(row).join('')}</tbody></table>` : '<div class="empty">No prompts captured yet. Use the CLI: promptlens capture --prompt "..."</div>'}
</main>
</body>
</html>`;
}
