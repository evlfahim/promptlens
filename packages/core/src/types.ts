export type PromptStatus = 'success' | 'failed' | 'slow' | 'pending';

export interface PromptRecord {
  id: string;
  createdAt: string; // ISO timestamp
  provider: string;
  model: string;
  prompt: string;
  systemPrompt?: string;
  status: PromptStatus;
  latencyMs?: number;
  error?: string;
  tags: string[];
  category?: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
}

export interface ResponseRecord {
  id: string;
  promptId: string;
  createdAt: string;
  provider: string;
  model: string;
  output: string;
  latencyMs: number;
  status: PromptStatus;
  error?: string;
  replayOfId?: string;
}

export interface TagRecord {
  id: string;
  name: string;
  kind: 'tag' | 'category' | 'severity';
  createdAt: string;
}

export interface SnippetRecord {
  id: string;
  name: string;
  prompt: string;
  systemPrompt?: string;
  model?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface SnippetVersion {
  id: string;
  snippetId: string;
  version: number;
  prompt: string;
  systemPrompt?: string;
  model?: string;
  note?: string;
  createdAt: string;
}
