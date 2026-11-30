# PromptLens

Local-first AI prompt inspector. Captures slow/failed prompts, tags them, and replays them with one click — turning chat logs into reusable prompt assets. No backend, no telemetry; everything lives in a local SQLite database.

## Features

- **Capture** every prompt with timestamp, latency, status, and error (CLI or local HTTP proxy)
- **Automatic failure/slow-prompt detection** with configurable thresholds
- **Tagging & search**: tags, categories, severity, free-text, filters, sorting, pagination
- **One-click replay**: re-run a saved prompt against the same or a different model and compare outputs
- **Prompt asset library**: save, version, and reuse prompts as snippets
- **Local web dashboard**: stats, top failures, slow prompts, tag filters — no backend
- **JSON export/import** for portability
- **Framework-agnostic core** (`@promptlens/core`) — ready to wrap as a VS Code plugin

## Repository layout

```
packages/core   @promptlens/core — framework-agnostic library (capture, detect, search, replay, export, SQLite store)
packages/ui     @promptlens/ui   — CLI + local web dashboard (wraps the core)
```

## Requirements

- Node.js >= 20 (developed on Node 22)
- npm workspaces

## Setup

```bash
npm install
```

## Running tests & typecheck

```bash
npm test          # vitest
npm run typecheck # tsc --noEmit across workspaces
npm run build     # tsc build into packages/*/dist (emits .js + .d.ts)
```

## CLI

The CLI is run via `npm run cli -- <command>` (or `npx tsx packages/ui/src/cli.ts <command>`).

```bash
# Capture a prompt (records latency/status/error)
npm run cli -- capture --prompt "Summarize this" --model gpt-4o --latency 1200

# Capture via a local HTTP proxy (records the real request/response)
npm run cli -- proxy --target http://127.0.0.1:8080 --path /v1/chat/completions --body '{"model":"gpt-4o","prompt":"hi"}'

# List captured prompts
npm run cli -- list

# Export the library to JSON (or stdout)
npm run cli -- export --out library.json

# Import a library from JSON (idempotent)
npm run cli -- import --path library.json

# Replay a saved prompt (mock runner by default; no provider needed)
npm run cli -- replay --id <prompt-id>
npm run cli -- replay --id <prompt-id> --model gpt-4o-mini

# Tag / categorize / set severity on a prompt
npm run cli -- tag --id <prompt-id> --tag bug --category support --severity high

# Search and filter the library
npm run cli -- search --query "summarize" --tags bug --status failed --limit 10

# Detect slow/failed prompts (optionally apply status/severity updates)
npm run cli -- detect
npm run cli -- detect --apply --slowMs 3000

# Prompt asset library: save, version, reuse snippets
npm run cli -- snippet save --name greeting --prompt "Summarize this" --model gpt-4o
npm run cli -- snippet list
npm run cli -- snippet get --id greeting
npm run cli -- snippet update --id greeting --prompt "Summarize this in 3 bullets" --note "tighter"
npm run cli -- snippet delete --id greeting
npm run cli -- snippet export > snippets.json
npm run cli -- snippet import --path snippets.json
```

All commands accept `--db <path>` (default `promptlens.db`).

## Dashboard

```bash
npm run dashboard                 # http://127.0.0.1:4173
npm run dashboard -- --port 8080  # custom port

If the port is already in use, the dashboard exits with a clear error (exit code 2) telling you to stop the other process or pass `--port`.
```

The dashboard shows stats cards, tag/category clouds (click to filter), top failures, slow prompts, and a recent-prompts table. It reads directly from the SQLite store — no server-side state beyond the DB file.

## Core library API (`@promptlens/core`)

```ts
import {
  PromptLensStore, capturePrompt, proxyRequest,
  classifyPrompt, detectIssues, findSlowPrompts, findFailedPrompts, applyDetection,
  searchPrompts, tagCloud, categoryCloud,
  replayPrompt, mockReplayRunner,
  exportLibraryJson, importLibraryJson,
} from '@promptlens/core';

const store = new PromptLensStore('promptlens.db');

// Capture
const { prompt, response } = capturePrompt(store, { provider: 'openai', model: 'gpt-4o', prompt: 'hi', latencyMs: 1200 });

// Detect slow/failed
const issues = detectIssues(store, { slowMs: 5000, criticalMs: 15000 });

// Search / filter
const { prompts, total } = searchPrompts(store, { tags: ['bug'], status: 'failed', sort: 'latency', limit: 20 });

// Replay (injectable runner; defaults to a deterministic mock)
const comparison = await replayPrompt(store, prompt.id, { model: 'gpt-4o-mini' });

// ...or pass your own runner for a real provider
const comparison2 = await replayPrompt(store, prompt.id, {
  model: 'gpt-4o-mini',
  run: async ({ prompt, model, provider }) => {
    // call your provider here and return { output, latencyMs, status, error? }
    return { output: '...', latencyMs: 120, status: 'success' };
  },
});

// Export / import
const json = exportLibraryJson(store);
importLibraryJson(store, json);

store.close();
```

## Turning the core into a VS Code plugin

The core package is deliberately framework-agnostic: it has no DOM, no VS Code imports, and no UI dependencies. To build a plugin:

1. **Create the plugin scaffold** (e.g. `vscode-promptlens/`) with `yo code` or a minimal `package.json` + `tsconfig.json`.
2. **Depend on the core**: add `@promptlens/core` as a dependency (or vendor the `packages/core` sources). The core exposes everything the plugin needs: `PromptLensStore`, `capturePrompt`, `replayPrompt`, `searchPrompts`, `detectIssues`, `exportLibraryJson`/`importLibraryJson`.
3. **Register commands** in `package.json` (`contributes.commands`), e.g.:
   - `PromptLens: Replay prompt` — call `replayPrompt(store, id, { model })` and show the comparison in an output channel or quick-pick.
   - `PromptLens: Tag prompt` — call `searchPrompts`/`store` tag APIs and write tags back.
   - `PromptLens: Show dashboard` — open the dashboard HTML (or a webview panel) in a webview.
4. **Reuse the same SQLite store**: point the plugin at the same `promptlens.db` (or a workspace-local `.promptlens/promptlens.db`) so CLI, dashboard, and plugin share one library.
5. **Webview panel**: render the dashboard HTML (`renderDashboardHtml` from `@promptlens/ui`, or a minimal webview) inside a `WebviewPanel`; post messages to run replays/tagging and refresh the view.
6. **Keep logic in core**: all capture/detect/search/replay/export logic stays in `@promptlens/core`; the plugin only wires commands, UI, and the webview.

## Data model

- **prompts**: id, provider, model, prompt text, latencyMs, status (`success`/`failed`/`slow`), severity, category, createdAt
- **responses**: id, promptId, output, status, error, latencyMs, createdAt, replayOfId (for replays)
- **tags**: id, promptId, name (many-to-many via prompt_tags)

Schema is created/migrated automatically by `PromptLensStore` on open.

## License

MIT
