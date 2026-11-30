import type { PromptLensStore } from './store';
import type { PromptRecord, ResponseRecord, TagRecord } from './types';

export interface LibraryExport {
  version: 1;
  exportedAt: string;
  prompts: PromptRecord[];
  responses: ResponseRecord[];
  tags: TagRecord[];
}

export function exportLibrary(store: PromptLensStore): LibraryExport {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    prompts: store.listPrompts(),
    responses: store.listResponses(),
    tags: store.listTags(),
  };
}

export function importLibrary(store: PromptLensStore, data: LibraryExport): { prompts: number; responses: number; tags: number } {
  if (!data || data.version !== 1 || !Array.isArray(data.prompts) || !Array.isArray(data.responses)) {
    throw new Error('Invalid library export: expected { version: 1, prompts: [], responses: [] }');
  }
  let prompts = 0, responses = 0, tags = 0;
  for (const t of data.tags ?? []) {
    const existing = store.listTags().find(x => x.name === t.name);
    if (!existing) {
      store.addTag(t.name, t.kind);
      tags++;
    }
  }
  for (const p of data.prompts) {
    const existing = store.getPrompt(p.id);
    if (!existing) {
      const { tags: _t, ...rest } = p;
      store.insertPrompt(rest);
      prompts++;
    }
    for (const tag of p.tags ?? []) {
      store.tagPrompt(p.id, tag);
    }
  }
  for (const r of data.responses) {
    const existing = store.listResponses(r.promptId).find(x => x.id === r.id);
    if (!existing) {
      store.insertResponse(r);
      responses++;
    }
  }
  return { prompts, responses, tags };
}

export function exportLibraryJson(store: PromptLensStore): string {
  return JSON.stringify(exportLibrary(store), null, 2);
}

export function importLibraryJson(store: PromptLensStore, json: string): { prompts: number; responses: number; tags: number } {
  return importLibrary(store, JSON.parse(json) as LibraryExport);
}
