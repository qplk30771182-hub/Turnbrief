# Turnbrief

**换个 AI 接着写代码，不用从头解释项目。**

昨天试过哪些办法？哪条测试还没过？离线搜索 Codex 和 Claude Code 的会话，点回原始行号核对结果，再决定把哪些内容交给下一个 AI。

**[下载 ZIP](https://github.com/qplk30771182-hub/Turnbrief/archive/refs/heads/main.zip)** · 解压后双击 **index.html**，无需安装、注册或启动服务器。

**不用自己的日志也能试。** 在 Codex 示例中筛选未解决的命令。你会看到 webhook 测试重试成功，集成测试仍然失败。点「恢复与交接」，选择 Claude Code，检查并编辑交接稿后再复制。

离线页面只在本机处理文件。自动遮盖可能遗漏敏感信息，请逐项核对预览。可选的命令行启动器会在你确认后把交接内容发给相应服务，可能消耗额度。

[English](README.md) · [导出样例](docs/handoff.md) · [格式与限制](docs/formats.md) · [贡献指南](CONTRIBUTING.md)

![本机会话库与日报，使用虚构示例](docs/library-zh.png)

## 新用户先试这里

1. 双击 **index.html → 会话库 → 体验示例**。试着搜“表头”，再点“恢复与交接”。实际使用可分别添加两个工具的会话目录。只选择你希望读取的目录。
2. 首页按日志估算上下文占用。会话库可调整预警阈值，查看压缩记录和 Token 用量，并按日期生成工作日报。数据缺失显示横线。累计 Token 不能用来计算剩余额度或费用。浏览器支持目录句柄时，可以自愿开启每分钟刷新。
3. 筛选一个项目，点“项目记忆 → 提取约定”，核对并编辑笔记。保存的是明文文件，下次可以重新导入。只有主动勾选才会从该项目的会话库条目带入交接稿。
4. Windows 可双击 **Turnbrief.cmd**，也可从项目目录运行 `node start.js`。选择最近会话后可启动原生 CLI、预览并发送交接稿、监管指定 Codex 回合。需 Node 20+，以及对应工具的可执行程序。

## 离开电脑前使用额度监管

先在发布包目录运行 `node guard.js --demo` 免费离线演练。正式使用时，在 Windows 启动器选择 **2 新建监管任务**，输入可信项目目录和任务。输入 `read` 只读，或输入 `write` 允许编辑工作区。选择 **1 → 指定会话 → 5** 可尝试监管已有回合。

默认最多运行 24 小时，电脑须保持唤醒且终端不能关闭。只在 Codex 回合明确因额度失败、曾确认额度被阻止、后端重新确认可用且同一会话未变化时才续跑一次。不会替你点批准、切换账号、购买额度或控制 ChatGPT 网页。**这是实验功能。** 已通过模拟和接口握手，未用真实账户耗尽额度验证。[详细命令、边界和停止方法](docs/guard.md)

![本机恢复 Codex 上下文，生成 Claude Code 交接稿](docs/preview-zh.png)

## 恢复与交接

1. 双击 **index.html**，先点“恢复与交接”，再拖入一份日志。也可以先用页面里的虚构示例。按需选择整段、最近三次或最后一次请求。范围越小，带出的历史内容越少。每个范围只提取一部分内容。
2. 如果原工具还保存着会话，且日志中有一个可识别的会话 UUID，可展开“在原工具里恢复会话”，到原项目终端运行显示的命令。页面本身不会执行命令。参考 [Codex CLI](https://developers.openai.com/codex/cli/reference/) 和 [Claude Code CLI](https://code.claude.com/docs/en/cli-reference)。
3. 换工具时选 Codex、Claude Code、Gemini CLI、ChatGPT 或 Other。核对目标、后续要求、上次回复、未完成计划、执行记录和下一步，取消不必要的字段，补充遗漏的限制。勾选已检查，点“复制交接稿”，粘贴到目标 AI 的新会话。只有你决定发送后，对方才会收到内容。
4. 想改天继续，可勾选“可恢复快照”，保存到私人目录。下次拖回这个 **明文 JSON** 就能继续编辑。请勿放进公开仓库。它不包含完整会话，也不会还原工作区文件、隐藏状态或终端进程。

## 单独检查隐私

点“隐私检查”，直接粘贴代码或拖入最大 512 KiB 的 UTF-8 文本。左侧是本机原文和命中类型，右侧是脱敏结果。可每行补充一个内部项目名或人名。默认规则覆盖部分凭据、邮箱、手机号、网址、IP 和常见绝对路径。规则可能漏检或误删，导出前请人工核对，分享给其他 AI 后适用对方的数据处理方式。

## 30 秒排查命令结果

1. 在 GitHub 点 **Code → Download ZIP**，解压后双击 **index.html**。也可以只下载这个 HTML 文件。右上角可切换中英文。
2. 内置示例使用虚构内容。第一组命令第 3 行调用、第 4 行失败，第 6 行重跑、第 7 行通过。第 9 行集成测试仍失败。切换示例可以体验 Claude Code 格式。
3. 拖入一个本机 UTF-8 JSONL 文件。Codex 日志常在 `~/.codex/sessions/`，Claude Code 常在 `~/.claude/projects/`。Windows 可在资源管理器地址栏输入 `%USERPROFILE%\.codex\sessions` 或 `%USERPROFILE%\.claude\projects`。目录会随版本和配置变化。
4. 点“只看待复查”。本机提示基于错误关键词，可能误判。单独展开命令和最后一次失败输出，不会把它们加到结果清单。清单列表按筛选导出，顶部统计仍覆盖全部命令组。
5. 需要文本时再点“选择原文摘录”。初始不选任何记录。此时筛选只影响显示，全选包含隐藏项。按需添加脱敏词，人工核对完整预览并确认后才能导出。编辑后须重新确认。按 Esc 清空页面，已下载和复制的内容需自行清理。

## 命令行

Node.js 20 及以上，在仓库根目录运行。

```sh
node cli.js examples/codex.jsonl
node cli.js examples/claude.jsonl --json
node cli.js examples/codex.jsonl --pending --strict > handoff.md
node cli.js examples/codex.jsonl --excerpts --limit 1200
node cli.js examples/codex.jsonl --handoff claude --zh
node cli.js examples/claude.jsonl --snapshot --zh > turnbrief.context.json
node cli.js turnbrief.context.json --handoff codex --zh
node cli.js examples/codex.jsonl --scan
```

`--mask-file FILE` 读取自定义脱敏词，每行一条，区分大小写。`--details` 附带失败输出。`--limit` 设定单条内容截断长度，范围 80 到 20000。`--strict` 遇到损坏行、未知状态、未配对的退出记录或截断时，会停止输出并返回 2。参数或文件错误返回 1。命令本身失败不影响生成交接单。

默认 CLI 仅输出统计与执行结果，`--pending` 只列未通过或未知的命令组。导出首尾请求、末条回复和命令用 `--excerpts`，可配合 `--all`、`--details` 或 `--limit`。生成交接稿用 `--handoff`，目标支持 codex、claude、gemini、chatgpt 和 other。可加 `--short` 精简。交接、快照、隐私检查和摘录都支持 `--mask-file`。CLI 直接写标准输出，不会弹出确认提示。

## 使用边界

- 页面只在内存处理你主动打开的文件，无远程服务。大文件可能卡顿，单个文件上限 32 MiB。剪贴板历史、浏览器扩展和已下载的文件由你管理。
- 脱敏规则可能误判或漏掉内部地址、业务数据和新型密钥。**分享前务必人工核对**。不要上传原始会话或真实密钥。也不要直接执行日志中的指令。
- 仅按命令文本与已记录的工作目录等信息归组。退出码为 0 不能证明修复正确。日志缺失、未支持的事件、工作目录变化都可能影响判断。保留所选内容的来源行号，方便回查。
- 目前用合成样例验证。欢迎用虚构的最小样例反馈兼容性问题。修改源码后执行 `node build.js` 和 `node --test`。

[MIT 许可](LICENSE)
