# Changelog

## 0.4.0

- Search multiple local session folders. Generate daily reports and optionally carry reviewed, file-backed notes across sessions in the same project.
- Track reported token counts, compaction events and estimated context pressure. Refresh authorized folders where the browser supports it.
- Add a Windows launcher and interactive CLI for native resume and reviewed transfers.
- Add experimental Codex Guard with structured quota checks, bounded waiting, per-thread locking, an offline simulation and one automatic continuation.

## 0.3.0

- Recover a selected range of a session, including open plan items and observed command outcomes. Offer local resume commands for recognized session UUIDs.
- Prepare editable handoffs for five destinations. Save and reopen reviewed JSON snapshots. Add CLI handoff, snapshot and mask-only modes.
- Scan snippets offline, hide common absolute paths and add custom phrases. Require a fresh browser review after edits.
- Recognize more Codex exec events, planned steps, patch paths and Claude Code edit references.

## 0.2.0

- Default to a results-only schema in the offline app and CLI. Existing scripts requiring text must explicitly pass `--excerpts`.
- Group shell attempts and highlight unresolved checks. Show troubleshooting suggestions locally. Keep overlapping runs with ambiguous outcomes open for review.
- Start browser excerpts empty. Require a preview check after every content change. Add quick clearing with Esc and local log location help.

## 0.1.0

- Offline bilingual viewer with two synthetic demos and a shared Node CLI.
- Selective Markdown and JSON export with line references, shell retries, masking and partial-input warnings.
- Initial support for Codex rollouts and Claude Code Bash events.
