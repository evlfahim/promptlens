# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2026-11-30

### Added
- Local capture layer: CLI + local HTTP proxy recording prompts with timestamp, latency, status, and error
- Automatic failure/slow-prompt detection with configurable thresholds
- Tagging and search/filter over the library (tags, categories, severity, free-text, sorting, pagination)
- One-click replay: re-run a saved prompt against the same or a different model and store the comparison
- Prompt asset library: save, version, and reuse prompts as snippets (with JSON export/import)
- Local web dashboard: stats, top failures, slow prompts, tag filters, snippet library — no backend
- JSON export/import for the prompt library (idempotent round-trip)
- Framework-agnostic core package (`@promptlens/core`) ready to wrap as a VS Code plugin
- CLI commands: capture, proxy, list, export, import, replay, tag, search, detect, snippet
- Dashboard server with graceful EADDRINUSE handling (exit code 2 with a clear message)
- Real build step (`npm run build`) emitting `dist/*.js` + `.d.ts` per workspace
