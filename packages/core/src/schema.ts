export interface Migration {
  version: number;
  name: string;
  up: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial',
    up: `
      CREATE TABLE prompts (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        prompt TEXT NOT NULL,
        system_prompt TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        latency_ms INTEGER,
        error TEXT,
        category TEXT,
        severity TEXT
      );
      CREATE TABLE responses (
        id TEXT PRIMARY KEY,
        prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        output TEXT NOT NULL,
        latency_ms INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'success',
        error TEXT,
        replay_of_id TEXT
      );
      CREATE TABLE tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        kind TEXT NOT NULL DEFAULT 'tag',
        created_at TEXT NOT NULL
      );
      CREATE TABLE prompt_tags (
        prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY (prompt_id, tag_id)
      );
      CREATE INDEX idx_prompts_created_at ON prompts(created_at);
      CREATE INDEX idx_prompts_status ON prompts(status);
      CREATE INDEX idx_responses_prompt_id ON responses(prompt_id);
      CREATE INDEX idx_prompt_tags_tag_id ON prompt_tags(tag_id);
    `,
  },
];
