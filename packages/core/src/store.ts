import Database from 'better-sqlite3';
import { MIGRATIONS } from './schema';
import type { PromptRecord, ResponseRecord, TagRecord, SnippetRecord, SnippetVersion } from './types';

export class PromptLensStore {
  private db: Database.Database;

  constructor(path = ':memory:') {
    this.db = new Database(path);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.migrate();
  }

  migrate(): void {
    this.db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)`);
    const applied = new Set(
      (this.db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map(r => r.version)
    );
    const insert = this.db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)');
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;
      const tx = this.db.transaction(() => {
        this.db.exec(m.up);
        insert.run(m.version, m.name, new Date().toISOString());
      });
      tx();
    }
  }

  getMigrations(): { version: number; name: string }[] {
    return this.db.prepare('SELECT version, name FROM schema_migrations ORDER BY version').all() as { version: number; name: string }[];
  }

  close(): void {
    this.db.close();
  }

  // --- prompts ---
  insertPrompt(p: Omit<PromptRecord, 'tags'>): PromptRecord {
    this.db.prepare(`INSERT INTO prompts (id, created_at, provider, model, prompt, system_prompt, status, latency_ms, error, category, severity)
      VALUES (@id, @createdAt, @provider, @model, @prompt, @systemPrompt, @status, @latencyMs, @error, @category, @severity)`)
      .run({
        id: p.id, createdAt: p.createdAt, provider: p.provider, model: p.model, prompt: p.prompt,
        systemPrompt: p.systemPrompt ?? null, status: p.status, latencyMs: p.latencyMs ?? null,
        error: p.error ?? null, category: p.category ?? null, severity: p.severity ?? null,
      });
    return { ...p, tags: [] };
  }

  getPrompt(id: string): PromptRecord | undefined {
    const row = this.db.prepare('SELECT * FROM prompts WHERE id = ?').get(id) as any;
    if (!row) return undefined;
    const tags = (this.db.prepare('SELECT t.name FROM tags t JOIN prompt_tags pt ON pt.tag_id = t.id WHERE pt.prompt_id = ?').all(id) as { name: string }[]).map(r => r.name);
    return this.mapPrompt(row, tags);
  }

  listPrompts(): PromptRecord[] {
    const rows = this.db.prepare('SELECT * FROM prompts ORDER BY created_at DESC').all() as any[];
    return rows.map(r => {
      const tags = (this.db.prepare('SELECT t.name FROM tags t JOIN prompt_tags pt ON pt.tag_id = t.id WHERE pt.prompt_id = ?').all(r.id) as { name: string }[]).map(x => x.name);
      return this.mapPrompt(r, tags);
    });
  }

  private mapPrompt(row: any, tags: string[]): PromptRecord {
    return {
      id: row.id, createdAt: row.created_at, provider: row.provider, model: row.model,
      prompt: row.prompt, systemPrompt: row.system_prompt ?? undefined, status: row.status,
      latencyMs: row.latency_ms ?? undefined, error: row.error ?? undefined,
      category: row.category ?? undefined, severity: row.severity ?? undefined, tags,
    };
  }

  // --- responses ---
  insertResponse(r: ResponseRecord): ResponseRecord {
    this.db.prepare(`INSERT INTO responses (id, prompt_id, created_at, provider, model, output, latency_ms, status, error, replay_of_id)
      VALUES (@id, @promptId, @createdAt, @provider, @model, @output, @latencyMs, @status, @error, @replayOfId)`)
      .run({
        id: r.id, promptId: r.promptId, createdAt: r.createdAt, provider: r.provider, model: r.model,
        output: r.output, latencyMs: r.latencyMs, status: r.status, error: r.error ?? null, replayOfId: r.replayOfId ?? null,
      });
    return r;
  }

  listResponses(promptId?: string): ResponseRecord[] {
    const rows = promptId
      ? this.db.prepare('SELECT * FROM responses WHERE prompt_id = ? ORDER BY created_at ASC').all(promptId) as any[]
      : this.db.prepare('SELECT * FROM responses ORDER BY created_at ASC').all() as any[];
    return rows.map(r => ({
      id: r.id, promptId: r.prompt_id, createdAt: r.created_at, provider: r.provider, model: r.model,
      output: r.output, latencyMs: r.latency_ms, status: r.status, error: r.error ?? undefined,
      replayOfId: r.replay_of_id ?? undefined,
    }));
  }

  // --- tags ---
  addTag(name: string, kind: TagRecord['kind'] = 'tag'): TagRecord {
    const existing = this.db.prepare('SELECT * FROM tags WHERE name = ?').get(name) as any;
    if (existing) return this.mapTag(existing);
    const tag: TagRecord = { id: crypto.randomUUID(), name, kind, createdAt: new Date().toISOString() };
    this.db.prepare('INSERT INTO tags (id, name, kind, created_at) VALUES (?, ?, ?, ?)').run(tag.id, tag.name, tag.kind, tag.createdAt);
    return tag;
  }

  tagPrompt(promptId: string, tagName: string): void {
    const tag = this.addTag(tagName);
    this.db.prepare('INSERT OR IGNORE INTO prompt_tags (prompt_id, tag_id) VALUES (?, ?)').run(promptId, tag.id);
  }

  listTags(): TagRecord[] {
    return (this.db.prepare('SELECT * FROM tags ORDER BY name').all() as any[]).map(r => this.mapTag(r));
  }

  private mapTag(row: any): TagRecord {
    return { id: row.id, name: row.name, kind: row.kind, createdAt: row.created_at };
  }

  updatePromptStatus(id: string, status: PromptRecord['status'], severity?: PromptRecord['severity']): void {
    this.db.prepare('UPDATE prompts SET status = ?, severity = ? WHERE id = ?').run(status, severity ?? null, id);
  }

  removeTag(promptId: string, tagName: string): void {
    this.db.prepare(`DELETE FROM prompt_tags WHERE prompt_id = ? AND tag_id = (SELECT id FROM tags WHERE name = ?)`).run(promptId, tagName);
  }

  setCategory(id: string, category: string | undefined): void {
    this.db.prepare('UPDATE prompts SET category = ? WHERE id = ?').run(category ?? null, id);
  }

  setSeverity(id: string, severity: PromptRecord['severity'] | undefined): void {
    this.db.prepare('UPDATE prompts SET severity = ? WHERE id = ?').run(severity ?? null, id);
  }

  // --- snippets ---
  createSnippet(input: { id?: string; name: string; prompt: string; systemPrompt?: string; model?: string; note?: string }): SnippetRecord {
    const existing = this.db.prepare('SELECT * FROM snippets WHERE name = ?').get(input.name) as any;
    if (existing) throw new Error(`Snippet already exists: ${input.name}`);
    const now = new Date().toISOString();
    const id = input.id ?? crypto.randomUUID();
    this.db.prepare(`INSERT INTO snippets (id, name, prompt, system_prompt, model, created_at, updated_at, version) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`)
      .run(id, input.name, input.prompt, input.systemPrompt ?? null, input.model ?? null, now, now);
    this.db.prepare(`INSERT INTO snippet_versions (id, snippet_id, version, prompt, system_prompt, model, note, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?)`)
      .run(crypto.randomUUID(), id, input.prompt, input.systemPrompt ?? null, input.model ?? null, input.note ?? null, now);
    return this.getSnippet(id)!;
  }

  getSnippet(idOrName: string): SnippetRecord | undefined {
    const row = this.db.prepare('SELECT * FROM snippets WHERE id = ? OR name = ?').get(idOrName, idOrName) as any;
    if (!row) return undefined;
    return this.mapSnippet(row);
  }

  listSnippets(): SnippetRecord[] {
    return (this.db.prepare('SELECT * FROM snippets ORDER BY updated_at DESC').all() as any[]).map(r => this.mapSnippet(r));
  }

  updateSnippet(idOrName: string, patch: { prompt?: string; systemPrompt?: string; model?: string; note?: string }): SnippetRecord {
    const existing = this.getSnippet(idOrName);
    if (!existing) throw new Error(`Snippet not found: ${idOrName}`);
    const now = new Date().toISOString();
    const prompt = patch.prompt ?? existing.prompt;
    const systemPrompt = patch.systemPrompt !== undefined ? patch.systemPrompt : existing.systemPrompt;
    const model = patch.model !== undefined ? patch.model : existing.model;
    const newVersion = existing.version + 1;
    this.db.prepare(`UPDATE snippets SET prompt = ?, system_prompt = ?, model = ?, updated_at = ?, version = ? WHERE id = ?`)
      .run(prompt, systemPrompt ?? null, model ?? null, now, newVersion, existing.id);
    this.db.prepare(`INSERT INTO snippet_versions (id, snippet_id, version, prompt, system_prompt, model, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(crypto.randomUUID(), existing.id, newVersion, prompt, systemPrompt ?? null, model ?? null, patch.note ?? null, now);
    return this.getSnippet(existing.id)!;
  }

  deleteSnippet(idOrName: string): boolean {
    const existing = this.getSnippet(idOrName);
    if (!existing) return false;
    this.db.prepare('DELETE FROM snippets WHERE id = ?').run(existing.id);
    return true;
  }

  listSnippetVersions(idOrName: string): SnippetVersion[] {
    const existing = this.getSnippet(idOrName);
    if (!existing) return [];
    return (this.db.prepare('SELECT * FROM snippet_versions WHERE snippet_id = ? ORDER BY version ASC').all(existing.id) as any[]).map(r => ({
      id: r.id, snippetId: r.snippet_id, version: r.version, prompt: r.prompt,
      systemPrompt: r.system_prompt ?? undefined, model: r.model ?? undefined,
      note: r.note ?? undefined, createdAt: r.created_at,
    }));
  }


  addSnippetVersion(snippetId: string, v: { version: number; prompt: string; systemPrompt?: string; model?: string; note?: string; createdAt?: string }): SnippetVersion {
    const id = crypto.randomUUID();
    const createdAt = v.createdAt ?? new Date().toISOString();
    this.db.prepare(`INSERT OR IGNORE INTO snippet_versions (id, snippet_id, version, prompt, system_prompt, model, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, snippetId, v.version, v.prompt, v.systemPrompt ?? null, v.model ?? null, v.note ?? null, createdAt);
    const row = this.db.prepare('SELECT * FROM snippet_versions WHERE snippet_id = ? AND version = ?').get(snippetId, v.version) as any;
    return {
      id: row.id, snippetId: row.snippet_id, version: row.version, prompt: row.prompt,
      systemPrompt: row.system_prompt ?? undefined, model: row.model ?? undefined,
      note: row.note ?? undefined, createdAt: row.created_at,
    };
  }

  private mapSnippet(row: any): SnippetRecord {
    return {
      id: row.id, name: row.name, prompt: row.prompt,
      systemPrompt: row.system_prompt ?? undefined, model: row.model ?? undefined,
      createdAt: row.created_at, updatedAt: row.updated_at, version: row.version,
    };
  }
}
