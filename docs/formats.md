# Reading a report

Use one JSON object per physical line and one session per file. Blank lines count for line references but do not count as records. Record counts include malformed nonblank lines. Input size is capped at 32 MiB in both entry points.

## Supported subset

See [recovery details](recovery.md) for how scopes, tasks, file hints and portable snapshots work. The subset below also supports Codex exec thread.started and item events for command_execution, agent_message, todo_list and file_change.

- Codex rollouts — user_message and agent_message in event_msg, user/assistant message in response_item, shell, shell_command and exec_command function_call plus matching function_call_output. Arguments can be an object or JSON text. Recognized statuses include Exit code, Process exited with code and JSON text with metadata.exit_code. Empty write_stdin polls can complete a running shell by numeric session ID. Interactive input is excluded and leaves the original status unknown.
- Claude Code — user/assistant message strings and text blocks, Bash tool_use with a matching tool_result. Only explicit boolean is_error is interpreted. Sidechains marked isSidechain and messages marked isMeta are skipped.
- Unsupported structures, developer/system roles, reasoning blocks, attachments, standalone file edits and non-shell tool calls are excluded. Some injected instructions look like ordinary user text. Always inspect the preview. The line scanner does not reconstruct branches, undo rollbacks or validate the completeness of an upstream export.

See [Codex rollout tests](https://github.com/openai/codex/blob/main/codex-rs/rollout/src/tests.rs) and a [community Claude log reference](https://github.com/macgregor/claude-code-toolbox/blob/main/docs/appendix/session-log-messages.md). These formats can change independently.

## Results only (default since 0.2.0)

Schema 2 contains mode, schema, invalid and unmatched counts, failed, unknown, retries and items. Each item includes a report-local check number, status, retry boolean and attempts with line, optional end and status. Items are constructed from counters, line offsets and fixed values. Commands, messages, names, output, hints and provider identifiers have no field in this format. Counts and line positions may still reveal activity patterns.

Each group represents the same trimmed command in the same recorded directory and session segment. A successful latest run after a recorded failure counts once as a recovery. An earlier call without a result or still active at the latest start makes a subsequent success uncertain. Results-only filtering narrows the item list while retaining full totals. Local hints use simple string patterns on the last failure and never run commands.

## Excerpt interpretation (opt-in)

- Call IDs join a command to its output. The status belongs to that call only. Groups use tool family, Codex session segment, trimmed raw command and explicit working directory. An absent directory is the empty string. Environment, branch, code changes and implicit directory changes are not inferred.
- Latest means the last selected call by start line. A passing call counts as a retry if the previous selected call in its group had already finished with a failure. Concurrent jobs may finish out of order. Adjust selection before relying on totals.
- A Codex event and a response with equal trimmed text, same role and opposite views within six lines may be collapsed. This heuristic can miss mirrors or merge legitimate repetitions.
- Omitted counts recognized items excluded by selection. Duplicate views, invalid records and unmatched Codex exit markers are separate counters. Unsupported events may be ignored entirely. Strict mode only checks the documented counters.
- Mask counts are rule applications before clipping. Notes are masked separately. No line identifiers, session IDs or timestamps are required from the service. Line numbers refer to your local copy.
- JSON schema 1 includes formats, records, malformed line numbers, orphan, duplicates, omitted, masks, clipped, failed, unknown, retries, note and items. Each item has line, kind and text. Commands may add end, status and retryOf. Markdown includes only the first 20 malformed line numbers.

## Compatibility contributions

Useful next fixtures include delayed shell completion, split assistant messages, rollback markers and branched sessions. Include invented values and expected behavior. Never attach your real session.
