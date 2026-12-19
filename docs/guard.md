# Turnbrief Guard and local launcher

## 使用前先了解

- 离线页面不会启动 AI。监管由独立的 Node 进程完成。仅支持兼容的 Codex CLI，使用已登录的 ChatGPT 账户。它无法替你在 ChatGPT 网页里点“继续”，不会自动换模型、买额度或使用重置券。
- 最可靠的入口是**由监管器新建任务**。它能直接收到回合结果。已有会话能否监管，取决于当前 CLI 能否读取该回合和结构化错误。若显示未知或没有有效回合，请回原工具核对。
- 双击 Windows 的 Turnbrief.cmd，在菜单选 3 演练，或选 2 新建任务。选 1 会先询问是否索引本机会话。监控已有会话时选中该会话，再选 5。工作区写入必须明确选择 write。首次使用建议在测试项目、独立分支或临时副本上试跑。
- 终端保持打开，电脑保持唤醒并联网。默认 24 小时后停止，最多允许等待 168 小时。Ctrl+C 停止监管。关闭进程不会撤销已经产生的文件变更，也不保证终止外部启动的程序。重启后不会自行恢复监管。
- 遇到审批、账户不一致、付费限制、接口不兼容、连接中断、无法确认剩余额度、会话已发生变化时会停止。原回合正常完成就结束。达到额度但回合还在运行时不会重复提交。只允许一次自动续跑。请勿同时从另一个客户端操作同一会话。
- 续跑是给同一个会话追加一条核对进度并继续的请求。无法恢复已退出的操作系统进程，不能保证大模型没有重复操作。请勿用来无人值守部署、付款、删除数据、发送消息或运行不可重复的操作。
- 这里的只读或工作区写入是 Codex 的工作区沙箱设置。已有的插件、钩子和外部服务可能具备其他权限。请使用可信项目与适合无人值守的工具配置。工作区写入和真实模型调用各有风险。检查账户的计费、自动补充与外部工具设置。
- 终端交接会把核对过的文字作为命令行参数交给目标程序，可能被系统进程列表或日志记录。敏感内容建议留在离线页面，手动删减再粘贴。项目记忆、日报和快照均为明文。

## Commands

Run from the intended project, with Node.js 20+ and the official Codex CLI available as a native executable on PATH. In these examples replace the script path with your own absolute path. The current directory is the workspace. No package installation is required.

```powershell
node "D:\Tools\Turnbrief\guard.js" --demo
node "D:\Tools\Turnbrief\guard.js" --new
node "D:\Tools\Turnbrief\guard.js" --new --write --hours 12
node "D:\Tools\Turnbrief\guard.js" --watch <UUID>
node "D:\Tools\Turnbrief\guard.js" --resume <UUID> --write
```

Replace the entire UUID placeholder. **--new** reads one line of task text from the terminal. **--resume** submits a new user-entered task in a saved idle thread. **--watch** follows the current or already quota-failed turn only. No prompt is submitted for a completed or manually interrupted turn. Prefer starting a task through Guard because another client's active state and failure metadata may not be visible. Native resume or transfer via start.js does not enable Guard automatically.

## Decisions

1. Guard starts the official [Codex App Server](https://developers.openai.com/codex/app-server/) over a private stdio pipe. It checks the ChatGPT login, project and account identity. It does not read token files, listen on a port or save a copy of the transcript. A temporary per-thread directory deters concurrent Guard instances. An abrupt crash may leave a stale lock. Check running processes and the original thread before considering manual cleanup.
2. For a new task it waits for ordinary usage to be available first. During a monitored run, only a final failed turn with structured usageLimitExceeded or rateLimitExceeded can qualify. A message containing a similar phrase, a network issue, context exhaustion or an active turn does not qualify.
3. A quota retry requires a confirmed backend block. Guard takes the latest reported reset of exhausted windows, waits an extra 30 seconds and checks again. Without a usable reset it checks every 15 minutes until the deadline. A timer alone never starts a turn. [Account limits vary by plan](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan).
4. The local Codex CLI 0.170.0 generated protocol describes ordinaryUsageAllowed as the backend permission for ordinary usage. Guard requires an explicit true value and no contrary blockers. A missing or inconsistent signal stops the run. It re-reads the account and thread before the single continuation. The checks cannot prevent races with a different client acting after the last read.
5. The continuation asks Codex to inspect work already completed and avoid external actions. This is guidance to the model. Guard declines child requests for permissions or interaction. The terminal prints state changes, high-context notices and new thread IDs. Review final work in the original Codex thread. A completed turn does not certify task success.

The transport was checked with an isolated local CLI initialization and simulated events. No production account quota was exhausted, no real task was submitted, and real recovery depends on the installed version and backend.

## Library and daily reports

- The HTML viewer indexes recognized prompts, replies and shell commands after masking. It does not index raw command output. Add folders separately to search both providers. It scans supported JSONL or NDJSON files up to 32 MiB each, with a limit of 600 entries and 192 MiB of input. Skip counts include unsupported and over-limit files. Select a narrower folder if needed. Refresh adds and updates sessions. Clear and reselect folders to drop deleted files. A browser with folder handles supports opt-in refresh every minute while the page is running. Browsers can delay timers in background tabs.
- The CLI uses local Codex sessions and Claude projects roots after confirmation. `node start.js --daily` explicitly requests a report for today's local date on stdout. `node start.js --dir examples --daily` uses only the supplied sample directory. The CLI scans JSONL files. It skips symlinks during enumeration. This does not install a scheduler.
- Daily totals use local event dates or the file modification date when no timestamp exists. Failures include earlier attempts later fixed. Token counts use logged Codex cumulative differences, exec turn usage and Claude message usage including cache tokens. Repeated Claude message IDs are counted by the highest observed total. Forks, missing or duplicated logs, timezone changes and incomplete records can skew totals. These values are neither prices nor remaining account allowance.
- Context pressure uses the most recently observed turn usage divided by the logged window or an optional fallback. An alert is a suggestion to hand off. Compaction counts come from supported boundary events. There is no automatic deletion or forced compression.
- Memory suggestions extract candidate rules from recognized requests. Confirm the project and correct the notes. Save up to 3100 characters in a private text file. Reload it into the intended project for future sessions. Memory is not automatically uploaded. Opening a draft with the attachment enabled includes the text in the draft and any resulting snapshot.
- The native launcher uses fixed executable names and a shell-free argument list. It prompts before sending a reviewed cross-tool handoff. Some Windows npm installations provide only command-file shims. Use the HTML workflow when a native executable is unavailable. See [Claude Code CLI](https://code.claude.com/docs/en/cli-reference) and [Gemini CLI interactive prompts](https://geminicli.com/docs/reference/configuration/).
