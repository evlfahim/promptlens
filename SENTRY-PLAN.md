# PromptLens

> A local-first AI prompt inspector that captures slow/failed prompts, tags them, and replays them with one click, turning chat logs into reusable prompt assets.

Task: PromptLens: local-first AI prompt inspector that captures failed/slow prompts, tags them, and replays them with one click; better than chat logs by turning prompts into reusable assets and later a VS Code plugin #productivity #vscode #web _(idea from Jarvis)_

## Why it is better than what exists
- Chat logs that are read-only history: PromptLens treats prompts as editable, tagged, replayable assets
- ryul99/PromptLens's raw append-only JSONL: adds failure/latency detection, tagging, and one-click replay instead of just logging
- dodge1218/PromptLens's analytics-only reports: adds actionable per-prompt replay and asset reuse, not just topic clusters
- wildbyteai/PromptLens's single-purpose image-to-prompt tool: covers general prompts across providers, not just image prompts

## Features
- Local capture proxy/CLI that logs every prompt with latency, status, and error
- Automatic failure/slow-prompt detection (configurable thresholds)
- Manual and auto tagging (tags, categories, severity) with search and filters
- One-click replay: re-run a saved prompt against the same or a different model and compare outputs
- Prompt asset library: save, version, and reuse prompts as snippets
- Local web dashboard (no backend, no telemetry) showing stats, top failures, and slow prompts
- Export/import prompt library as JSON for portability
- Core logic as a framework-agnostic library so it can be wrapped as a VS Code plugin

## Stack
TypeScript/Node (CLI + local web UI) with SQLite (better-sqlite3) for storage; core logic in a separate package from the UI

## Becoming a plugin
VS Code plugin: the core library (capture, tag, replay, storage) is framework-agnostic; the plugin wraps it as a webview panel and commands (e.g. 'PromptLens: Replay prompt', 'PromptLens: Tag prompt'), reusing the same SQLite store and replay engine without duplicating logic

## Steps
- [x] 1. Scaffold the project: npm init, TypeScript, vitest, and a core/ui package layout; run `npm test` to confirm the test runner works
- [x] 2. Define the data model (prompt, response, tags, latency, status) and a SQLite schema; add a migration test
- [x] 3. Implement the capture layer: a local HTTP proxy/CLI that records prompts with timestamp, latency, status, and error; test with a mock provider
- [x] 4. Implement failure/slow-prompt detection with configurable thresholds; test with synthetic slow/failed records
- [x] 5. Implement tagging and search/filter over the library; test tag assignment and query results
- [x] 6. Implement one-click replay: re-run a saved prompt against the same or another model and store the comparison; test with a mock provider
- [x] 7. Build the local web dashboard (stats, top failures, slow prompts, tag filters) reading from the SQLite store; verify it renders with seeded data
- [x] 8. Add JSON export/import for the prompt library; test round-trip
- [x] 9. Write the README with how to run the CLI/dashboard and how to turn the core library into a VS Code plugin
- [ ] 10. Fix README core example to pass a `run` runner (or make it optional with a real mock default) and document it
- [ ] 11. Add CLI commands for replay, tag/search, and detect, plus input validation for latency/status with clean errors
- [ ] 12. Implement the prompt asset library (save/version/reuse snippets) in schema, types, CLI, and dashboard
- [ ] 13. Handle EADDRINUSE gracefully in the dashboard server and give `npm run build` a real build step
