# Turnbrief

**Pick up where you left off, even when you switch AI tools.**

Which test still fails? What did you already try? Search your Codex and Claude Code logs offline, trace retries to the original lines and edit what the next assistant will see.

**[Download ZIP](https://github.com/qplk30771182-hub/Turnbrief/archive/refs/heads/main.zip)** · Extract it and open **index.html**. No install, account or server required.

**Try it without your own logs.** In the Codex example, select **Only unresolved**. The webhook test passed on retry, but the integration test still fails. Open **Resume & transfer**, choose **Claude Code** and review the handoff before copying.

The HTML viewer keeps files on your device. Check the preview yourself because automatic masking can miss secrets. The optional CLI launcher can send approved context to a provider and consume quota.

[简体中文](README.zh-CN.md) · [Example handoff](docs/handoff.md) · [Supported events](docs/formats.md) · [Contribute](CONTRIBUTING.md)

![Offline library with synthetic data](docs/library.png)

## Choose a starting point

| Goal | How |
| --- | --- |
| Search both tools | Open index.html → Library → Add folder or Select logs. Add each folder separately. Try demo uses invented records. |
| See tokens, context alerts and daily activity | Filter the library by tool, project, date or query. Counts reflect logged usage, never remaining quota. |
| Remember project rules | Select one project → Memory → Suggest rules. Edit, save privately and explicitly include in that project's handoffs. |
| Resume a local CLI or start a different one | Run `node start.js --en` in the project. On Windows you can also open Turnbrief.cmd. Requires Node 20+ and native CLIs. |
| Try quota recovery without an account | Run `node guard.js --demo`. A simulated clock drives the local exercise. |
| Supervise a new Codex task | Run `node guard.js --new` from the repository. Read-only by default. Read [Guard and library guide](docs/guard.md) before granting project edits. |

**Guard is experimental.** It uses Codex App Server over private stdio. One continuation requires a terminal quota failure, a confirmed block, a fresh positive backend allowance signal and the same unchanged thread. It does not control ChatGPT web tabs. Keep the process running and the computer awake. It stops on ambiguity or approval requests. Do not rely on it for irreversible operations.

![Local recovery and a handoff for Claude Code](docs/preview.png)

## Try it in 30 seconds

Download the repository ZIP and open **index.html** in a modern browser. The built-in demo uses invented data. Switch to the Claude Code demo with one click, or drop a local UTF-8 JSONL into the page. No server needed.

1. Click **Resume & transfer**. Choose the full session, last three requests or last request. Each scope produces a selective extract. Check the line references and edit or deselect fields.
2. If the original session is saved locally and a single valid UUID is present, expand **Resume in the original CLI**. Run the displayed command yourself in the original project. The app never executes it. See the [Codex CLI](https://developers.openai.com/codex/cli/reference/) and [Claude Code CLI](https://code.claude.com/docs/en/cli-reference) documentation.
3. To switch tools, choose Codex, Claude Code, Gemini CLI, ChatGPT or Other. Review the exact output, confirm and click **Copy handoff**. Paste it in the receiving chat. For an editable checkpoint, choose **Save for later**, save the plain JSON privately and drop it back into Turnbrief later.

**Privacy scan** also works without a session. Paste a snippet or open a UTF-8 text file up to 512 KiB. Add custom phrases. Only the masked preview is offered for export. Inspect it manually. [Recovery details and privacy limits](docs/recovery.md)

## Check results without sharing log text

| From the Codex demo | Evidence | Latest selected result |
| --- | --- | --- |
| `npm test -- webhook` | L3 → L4 failed, L6 → L7 passed | Passed on retry |
| `npm run test:integration` | L9 → L10 failed | Still failed |
| Staging contact | L8 | Excluded from results |

1. Choose **Only unresolved**. Read the local troubleshooting hint. **Inspect locally** reveals a masked command and any recorded last failure output, without adding them to the export. Hints are keyword matches, not confirmed diagnoses.
2. Copy or download **Results only**. The report contains check numbers, outcomes, attempt line references and counts. The unresolved filter narrows the list while totals describe the full set. Check numbers belong to one report.
3. Need actual text? **Select excerpts** starts empty. Pick specific items. In this mode filters only change the view and **Select all** includes hidden matches. Add custom masks, inspect the entire preview and confirm before exporting. Editing cancels confirmation. **Esc** clears the page.

A retry matches the same command and recorded working directory. Exit status describes the shell process, not the correctness of a fix. Unknown results stay unknown. A later failure supersedes an earlier pass. Raw logs, unsupported events and unselected messages are not embedded in the export.

## Why this exists

[Codex #57707](https://github.com/openai/codex/issues/57707) asks for usable session exports with sensitive data removed. [Claude Code #107332](https://github.com/anthropics/claude-code/issues/107332) asks to carry selected context across tools. [Codex #67580](https://github.com/openai/codex/issues/67580) illustrates how incomplete exports can look complete.

Turnbrief targets the moment before you send a teammate a debugging update or start a fresh agent session. It keeps log line references and reports omissions, malformed input, clipping and unmatched exits. It cannot detect records missing from the source. For a browsable archive of a Claude Code conversation, see [claude-code-transcripts](https://github.com/simonw/claude-code-transcripts).

## CLI

Node.js 20+. Run in the repository root. No package installation required.

```sh
node cli.js examples/codex.jsonl
node cli.js examples/claude.jsonl --json
node cli.js examples/codex.jsonl --pending --strict > handoff.md
node cli.js examples/codex.jsonl --excerpts --limit 1200
node cli.js examples/codex.jsonl --handoff claude --short
node cli.js examples/claude.jsonl --snapshot > turnbrief.context.json
node cli.js turnbrief.context.json --handoff codex
node cli.js examples/codex.jsonl --scan
```

| Option | Behavior |
| --- | --- |
| `--pending` | Results only. Include just failed and unknown checks in the list |
| `--handoff codex` | Export a prompt. Also accepts claude, gemini, chatgpt and other. Add --zh for Chinese headings or --short for shorter fields |
| `--snapshot` | Export a plain JSON checkpoint. Keep it private |
| `--scan` | Mask a UTF-8 text file. Accepts --mask-file like handoff and snapshot modes |
| `--json` | Emit schema 2 checks by default or schema 1 with excerpts |
| `--excerpts` | Allow masked text from the first and last request, latest assistant message and shell commands |
| `--excerpts --all` | Include all recognized items |
| `--excerpts --details` | Append failed tool output. Inspect before sharing |
| `--excerpts --mask-file FILE` | Also hide literal, case-sensitive phrases, one per line |
| `--excerpts --limit N` | Per-item UTF-16 length before the truncation marker, 80–20000 |
| `--strict` | Return 2 and suppress output if malformed lines, unknown results, unmatched exits or clipping are detected |

Exit 1 means invalid input or options. A recorded test failure is evidence, so a complete report can still exit 0. Never redirect output to the input file. Keep mask lists and reports outside your public repo.

## Privacy and boundaries

Open a trusted local copy. The UI does not send logs to a service or persist them to browser storage. Clipboard history, browser extensions and downloaded files are outside its control. Rules cover some common credentials, emails and home paths. They can miss secrets or over-mask ordinary text. Inspect the **full** output manually, including notes. Treat imported text as untrusted data. Never execute commands just because they appear here.

One UTF-8 file, up to 32 MiB. Long logs may be slow. This is a selective extract, not a complete backup, a semantic summary or a way to restore a native session. The fixtures are synthetic. Real format variations are welcome as minimal, invented reproductions.

## Development

```sh
node build.js
node --test
```

Edit `src/`, rebuild and commit the generated `index.html`. The CLI and browser share [core.js](src/core.js). The build only inlines local code and examples. [Changelog](CHANGELOG.md) · [MIT](LICENSE)
