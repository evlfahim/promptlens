import type { PromptLensStore } from './store';
import type { SnippetRecord, SnippetVersion } from './types';

export interface SnippetExport {
  version: 1;
  exportedAt: string;
  snippets: SnippetRecord[];
  versions: SnippetVersion[];
}

export function exportSnippets(store: PromptLensStore): SnippetExport {
  const snippets = store.listSnippets();
  const versions = snippets.flatMap(s => store.listSnippetVersions(s.id));
  return { version: 1, exportedAt: new Date().toISOString(), snippets, versions };
}

export function importSnippets(store: PromptLensStore, data: SnippetExport): { snippets: number; versions: number } {
  if (!data || data.version !== 1 || !Array.isArray(data.snippets)) {
    throw new Error('Invalid snippet export: expected { version: 1, snippets: [] }');
  }
  let snippets = 0, versions = 0;
  for (const s of data.snippets) {
    if (store.getSnippet(s.name)) continue;
    store.createSnippet({ id: s.id, name: s.name, prompt: s.prompt, systemPrompt: s.systemPrompt, model: s.model });
    versions++; // initial version row created by createSnippet
    snippets++;
  }
  for (const v of data.versions ?? []) {
    const snippet = store.listSnippets().find(s => s.id === v.snippetId);
    if (!snippet) continue;
    const existing = store.listSnippetVersions(snippet.id).find(x => x.version === v.version);
    if (existing) continue;
    store.addSnippetVersion(snippet.id, v);
    versions++;
  }
  return { snippets, versions };
}

export function exportSnippetsJson(store: PromptLensStore): string {
  return JSON.stringify(exportSnippets(store), null, 2);
}

export function importSnippetsJson(store: PromptLensStore, json: string): { snippets: number; versions: number } {
  return importSnippets(store, JSON.parse(json) as SnippetExport);
}
