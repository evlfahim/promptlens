import type { PromptLensStore } from './store';
import type { PromptRecord, PromptStatus } from './types';

export interface PromptFilter {
  /** free-text search across prompt text, model, provider, error */
  query?: string;
  /** prompts must carry ALL of these tags */
  tags?: string[];
  /** prompts must carry ANY of these tags */
  anyTags?: string[];
  category?: string;
  status?: PromptStatus;
  severity?: PromptRecord['severity'];
  provider?: string;
  model?: string;
  minLatencyMs?: number;
  maxLatencyMs?: number;
  /** sort order, default newest first */
  sort?: 'newest' | 'oldest' | 'latency-desc' | 'latency-asc';
  limit?: number;
  offset?: number;
}

export interface SearchResult {
  prompts: PromptRecord[];
  total: number;
}

/** Search and filter prompts in the store. */
export function searchPrompts(store: PromptLensStore, filter: PromptFilter = {}): SearchResult {
  const q = filter.query?.trim().toLowerCase();
  let rows = store.listPrompts();
  if (q) {
    rows = rows.filter(p =>
      p.prompt.toLowerCase().includes(q) ||
      p.model.toLowerCase().includes(q) ||
      p.provider.toLowerCase().includes(q) ||
      (p.error ?? '').toLowerCase().includes(q) ||
      (p.systemPrompt ?? '').toLowerCase().includes(q)
    );
  }
  if (filter.tags?.length) rows = rows.filter(p => filter.tags!.every(t => p.tags.includes(t)));
  if (filter.anyTags?.length) rows = rows.filter(p => filter.anyTags!.some(t => p.tags.includes(t)));
  if (filter.category) rows = rows.filter(p => p.category === filter.category);
  if (filter.status) rows = rows.filter(p => p.status === filter.status);
  if (filter.severity) rows = rows.filter(p => p.severity === filter.severity);
  if (filter.provider) rows = rows.filter(p => p.provider === filter.provider);
  if (filter.model) rows = rows.filter(p => p.model === filter.model);
  if (filter.minLatencyMs !== undefined) rows = rows.filter(p => (p.latencyMs ?? 0) >= filter.minLatencyMs!);
  if (filter.maxLatencyMs !== undefined) rows = rows.filter(p => (p.latencyMs ?? Infinity) <= filter.maxLatencyMs!);

  const sort = filter.sort ?? 'newest';
  rows = [...rows].sort((a, b) => {
    if (sort === 'newest') return b.createdAt.localeCompare(a.createdAt);
    if (sort === 'oldest') return a.createdAt.localeCompare(b.createdAt);
    if (sort === 'latency-desc') return (b.latencyMs ?? -1) - (a.latencyMs ?? -1);
    if (sort === 'latency-asc') return (a.latencyMs ?? Infinity) - (b.latencyMs ?? Infinity);
    return 0;
  });

  const total = rows.length;
  const offset = filter.offset ?? 0;
  const limit = filter.limit ?? total;
  return { prompts: rows.slice(offset, offset + limit), total };
}

/** Distinct tag names across the library, with counts. */
export function tagCloud(store: PromptLensStore): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of store.listPrompts()) {
    for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Distinct categories with counts. */
export function categoryCloud(store: PromptLensStore): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of store.listPrompts()) {
    if (p.category) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}
