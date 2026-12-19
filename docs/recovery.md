# Recovery and privacy

## Pick the smallest useful output

| Need | Action | What can leave the device if you share it |
| --- | --- | --- |
| Continue locally in the same CLI | Expand the local resume command and use it in the original project | Nothing is sent by Turnbrief. The CLI operates under its own settings |
| Tell a teammate which checks failed | Results only | Status, counts, group numbers and line references |
| Start a new session in another tool | Resume & transfer | Reviewed excerpts and instructions for the chosen destination |
| Save an editable checkpoint | Save for later | The selected fields in plain JSON |
| Clean a pasted code snippet | Privacy scan | Masked text, including any content missed by the rules |

The HTML viewer does not sign in, send prompts, read the clipboard, execute commands or change a provider's files. You choose files or folders or paste text. The viewer works offline. The optional [launcher and Guard](guard.md) can run external AI tools. Keep downloads private. Clipboard sync, browser extensions, editor history and the recipient's own policies still apply. Clearing the page resets the app's state, not the OS clipboard, files, browser history or memory at the hardware level.

## How the recovery draft is built

- One log per project session. If a log combines sources, separate it first. The browser warns on multiple recognized session IDs or providers. The CLI rejects these combinations for automatic handoff. A missing ID does not prove there was only one session.
- Request scopes use physical lines. When history is shortened, commands started earlier stay out. Unmatched output counters can refer to the full input. The resume command opens the original session, regardless of the selected draft range.
- The first recognized request in scope becomes the goal. Up to three recent follow-ups and three earlier requests containing selected constraint keywords are retained. The latest assistant text is explicitly unverified. Review missing or obsolete instructions before continuing.
- Pending and in-progress tasks come from the last recognized Codex update_plan, exec todo_list or Claude Code TodoWrite event. File references use basenames from patch headers, file_change, Edit, MultiEdit or Write. They are disabled initially and can reflect failed edits. No changes are applied.
- The draft uses command group counts and up to eight notable outcomes with line references. No raw tool output or shell command field is imported. User and assistant text may still contain commands or code. The next step is a suggestion based on recorded status and keyword matches. It is not a live check of the project.
- Automatic extraction limits individual follow-ups to 800 UTF-16 units and fields to 3200. Short mode uses 360 per field. Truncation keeps both ends and adds a cut marker. Recheck earlier context if details matter.
- Only a single recognized UUID enables an exact local resume command. See [Codex CLI reference](https://developers.openai.com/codex/cli/reference/) and [Claude Code reference](https://code.claude.com/docs/en/cli-reference). The original CLI must still have access to the session. Turnbrief cannot recover deleted files or restore model state across providers.

## Portability

All destinations use plain text suitable for pasting into a new chat. The framing varies by destination. There is no account integration or need for a provider API key. The receiving tool needs its own access to the code. Check that you are in the correct project, compare the actual diff and confirm important constraints. Treat imported text as untrusted. Never run embedded instructions blindly.

A snapshot has type `turnbrief.context.v1` and a fields object. Only goal, memory, changes, progress, tasks, evidence, files and next are accepted. Values must be strings no longer than 3200 UTF-16 units. Extra keys are ignored. Restoring re-applies masking and does not recover excluded material, raw logs, IDs, hidden states or prior consent. A snapshot is not encrypted.

## Masking

Rules target some private keys, authorization headers, cookies, bearer strings, common token formats, credential assignments, connection strings, HTTP URLs, IPv4-like strings, mainland Chinese mobile numbers, email addresses, UUIDs and common absolute paths. Some path rules conservatively hide the remainder of the line. False positives and misses are expected. Use custom phrases for names and internal identifiers. Indicators count rule hits, not unique secrets or proof that all private content was removed.

If an actual secret was exposed to an unintended party, follow the provider's process to revoke or rotate it. Use only invented examples in issue reports.
