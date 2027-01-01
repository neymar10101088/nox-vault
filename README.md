# Nox Vault · 黑猫 Nox 的工具库

[MIT · 代码 / Code](LICENSE) · [品牌与素材 / Brand & media](BRAND-RIGHTS.md)

**English quick start** — A local-first library for developer tools, bookmarks and screenshots, searchable from AI assistants via MCP. With Node.js 24.3+, run `npm ci --ignore-scripts && npm run build && npm start` from the repository root.

本仓库提供源码。首次使用请按下方源码步骤启动，安装包和本地数据不在仓库中。

把随手收藏的 GitHub 仓库、工具网站、X 帖子和截图，整理成下一次对话可以找回的本地工具库。看板负责投喂、核实和编译，MCP 服务负责在任务开始时找出合适的工具。**Nox Vault 不运行收藏项目里的脚本。**

[Windows 桌面版](#windows-桌面版) · [源码启动](#启动) · [投喂与去重](#投喂与去重) · [本机 Codex CLI](#本机-codex-cli) · [BYOK](#byok) · [截图演示](#截图演示) · [验真和分流](#验真和分流) · [接入新对话](#接入新对话) · [数据和隐私](#数据和隐私) · [开发和验收](#开发和验收)

## Windows 桌面版

安装发行文件 `NoxVault-1.3.1-Setup-x64.exe`，选择中文或英文向导完成安装。适用于 Windows 10 / 11 x64，本次在 Windows 11 x64 验证。程序包含本地服务、Node 运行时、MCP、面板和桌面猫咪，无需自行安装 Node、Python 或数据库。安装包只写入当前账户，默认勾选登录时启动和桌面快捷方式。此个人构建未签署发布者证书，请确认来源和随包提供的 SHA-256。

![Nox 张嘴接住链接和截图，动画由实际组件渲染](docs/screenshots/nox.gif)

**登录 Windows 后直接使用。** 启用静默自启后，Nox Vault 在系统托盘待命，不弹出看板或命令行。左键点击图标打开武器库，右键可选择“快速投喂”或“框选截图”。关掉看板后仍能接收快捷键。要彻底退出，右键选“退出 Nox Vault”。

**桌面猫咪可选。** 右键托盘勾选“显示桌面猫咪 · Nox”。单击 Nox 打开投喂面板，把链接拖到它身上会看到张嘴、吸入和成功反馈。想找回位置可选“将 Nox 移回右下角”。隐藏后只保留托盘，重启也会记住。

**试试让 Nox 偷看你。** 闲置 5 秒，它会趴在原位，只露出半颗脑袋和两只小爪子，偶尔眨眼、左右瞄。藏起的部分会让出鼠标点击区域。把鼠标或链接移到露出的头上，Nox 就会起身。拖着不放，它会先吸气再张大嘴。拖开会收嘴，松手会把链接或图片吸进去。看板右上角的“Nox → 试喂一下”能空手体验，不会写入收藏，也不会调用模型。

[观看 60 帧动作演示](docs/screenshots/nox.mp4) · [趴下偷看](docs/screenshots/pet-peek.png) · [张嘴等待](docs/screenshots/pet-hungry.png) · [吸入链接](docs/screenshots/pet-bite.png) · [接住截图](docs/screenshots/pet-screenshot.png)

**关于 Nox Vault。** 在看板、任务召回或接入向导底部点“关于 Nox Vault”，也可以打开“设置 → 关于”，查看当前版本和 [NOX 个人品牌与版权声明](docs/screenshots/about.png)。

**中文和英文。** 默认中文。看板右上角点 **EN** 切换英文，点 **中文** 切回来。桌面版同时切换托盘、桌宠菜单、快速投喂、截图与设置。独立浏览器保存自己的偏好。原始帖子、README、用户写的内容和模型产生的证据保持原文。可预览[英文看板](docs/screenshots/board-en.png)、[英文投喂窗](docs/screenshots/quick-en.png)和 [Nox 形象设计](docs/brand.md)。

| 你想做什么 | 操作 |
| --- | --- |
| 收藏一个工具 | 从浏览器把公开网址、选中的链接或 `.url` 快捷方式拖到 Nox 身上。松开直接进验真队列，重复链接会提示已收藏 |
| 贴一段说明 | 单击 Nox 或按快速投喂键，再用 Ctrl+V 粘贴。Enter 投喂，Shift+Enter 换行，Esc 关闭 |
| 框选截图 | 悬停 Nox 点取景框，或按截图快捷键。按住左键框选，松开进入预览，Esc 或右键取消 |
| 导入现成截图 | 把 PNG、JPEG 或 WebP 拖给 Nox，也可以在快速投喂窗或桌面看板中 Ctrl+V 粘贴 |
| 调整位置和大小 | 按住 Nox 拖动。看板右上角“Nox”可调整三档大小、归位、关闭动效、切换显示与登录自启 |
| 查看实际快捷键 | 右键 Nox 或托盘图标。托盘左键打开武器库，右键可进入“桌面与快捷键设置” |
| 只用托盘 | 在设置里隐藏 Nox。仍能用快捷键、托盘、MCP 和本地看板 |

优先尝试 `Alt + Space` 快速投喂和 `Ctrl + Alt + S` 框选截图。如果按键已被其他程序占用，自动尝试 `Ctrl + Shift + Space`、`Alt + Shift + S` 等备选。**以本次启动的菜单为准**。可改成其他预设组合或关闭快捷键。全部冲突时可继续点击 Nox 或使用托盘。只监听已注册的组合键，不轮询剪贴板，不在后台截屏。

![真实的快速投喂窗口](docs/screenshots/quick.png)

### 截图默认留在本机

Windows 组件只截取你选中的矩形。原图经内存管道进入预览，默认用 Windows OCR 提取文字，界面支持逐字修正。未安装对应识别语言时可手动填写，或安装 Windows 的语言识别组件。**本机 OCR 不会把图片发给模型**。提交后，识别文字会像普通投喂内容一样按当前联网和文本模型设置验真。需要完全离线时先开启“设置 → 本地与隐私 → 离线模式”。

可把 [示例截图](examples/example-post.png) 拖到 Nox 身上。你应该能在识别框中找到 MarkItDown 和仓库地址。请核对 OCR 容易出错的标点、大小写和路径。只有点击“投喂”后才会保存识别内容。要让视觉模型分析整张图片，在预览里选“视觉模型”，核对模型与接收主机，再点“确认发送”。服务地址或模型在确认前被更改时，请重新预览。

![框选后核对 OCR 结果](docs/screenshots/desktop-ocr.png)

### 桌面版的数据和升级

| 位置 | 内容 |
| --- | --- |
| `%LOCALAPPDATA%\Programs\Nox Vault` | 首次安装的应用、内置 Node、MCP 和卸载程序 |
| `%LOCALAPPDATA%\Programs\AgentArmory` | 从旧版升级时沿用此安装位置。主程序名为 `NoxVault.exe` |
| `%LOCALAPPDATA%\AgentArmory\Library\data` | 数据库、验真队列和密钥配置 |
| `%LOCALAPPDATA%\AgentArmory\Library\compiled-skills` | 自动编译的本地手册 |
| `%LOCALAPPDATA%\AgentArmory\Desktop` | 桌面猫咪位置、大小、快捷键偏好和窗口设置。运行时 `session.json` 记录当前进程、端口和有效按键 |

应用优先使用 `127.0.0.1:4317`。端口已被占用时，程序自行绑定另一个回环端口。实际地址见右上角“Nox → 桌面与快捷键”底部。服务由应用管理，启动第二个实例只唤回现有窗口。`NoxVault.exe --background` 仅显示托盘和已启用的 Nox，`--quick` 直接打开投喂，`--quit` 退出。桌面应用关闭不影响 Agent 自己启动的 MCP 进程。

1.1 版升级会沿用 AgentArmory 数据目录、桌宠显示状态、快捷键和原有库。请保留这些目录。升级前请先从托盘退出 Nox Vault，再运行新安装包。如果内置 Node 运行时的文件内容完全相同，安装程序会复用它，已连接的 MCP 会话可以继续运行。如果提示文件正在使用，请结束相关连接后重试。新建的连接会加载新版。卸载入口在 Windows“设置 → 应用 → 已安装的应用”中。卸载程序按文件清单移除程序、快捷方式和登录启动项，保留个人资料目录以及已经同步到其他客户端的 Skills。安装包不会删除原先的源码目录或自动更改其他 Agent 的配置。

从源码版迁移时，请在安装后首次打开应用之前将原数据库和设置复制到上述 `Library\data`，也可在源码目录运行 `node --disable-warning=ExperimentalWarning scripts/migrate-desktop.mjs`。脚本使用 SQLite 一致性备份，拒绝覆盖已有桌面库，保留原件。关闭其他写入进程可避免迁移后继续写入旧库。已验真卡片的 Skills 会在启动时重新生成。桌面版和旧源码版是独立目录，旧的 MCP 配置需要从桌面看板的接入向导重新生成。

![桌面偏好设置](docs/screenshots/desktop-settings.png)

![含五条示例的中文看板](docs/screenshots/board.png)

## 启动

以下仅适用于源码 Web 版或开发环境。用 `.exe` 安装后可跳过本节。

需要 **Node.js 24.3 或更高版本**，推荐 Node 24 LTS。项目使用 Node 自带的 `node:sqlite` 和 FTS5，不需要另装 SQLite、Python、Docker 或数据库服务。首次安装需要获取 npm 依赖。

在包含本文件的 `NoxVault` 目录运行以下命令。

```sh
npm ci --ignore-scripts
npm run build
npm start
```

浏览器打开 [本地看板](http://127.0.0.1:4317/)。关闭当前服务可在终端按 Ctrl+C。日常使用只需 `npm start`，更新源码后请重新构建。Windows 可双击 [start.cmd](start.cmd)，已构建的目录直接启动，首次运行会按锁文件准备依赖和构建产物。

**第一次使用建议先试召回，无需密钥。** 打开[任务召回](http://127.0.0.1:4317/#recall)，输入“把一批 PDF 转成 Markdown”，应命中 MarkItDown。输入“测试登录页并截图”，应命中 Playwright。展开手册能看到输入输出、命令和注意事项。

![任务召回示例](docs/screenshots/recall.png)

初次创建数据库时写入 5 条**静态示例**，演示待验真、已入库、仅参考和已淘汰四种状态。分数、星标、时间和风险提示用于展示，AutoGPT Lite 是虚构死链。示例不会在启动时自动联网。点“开始验真”或“重新验真”可取得实际证据。首次投喂与示例相同的仓库时会更新那条示例。

- “设置 → 本地与隐私 → 清空示例数据”可删除未编辑、未手动调整的示例。重启不会重新添加。
- 如需空库，首次启动前设置 `ARMORY_SEED=0` 并指定全新的 `ARMORY_HOME`。
- [深色预览](docs/screenshots/dark.png)和[窄屏预览](docs/screenshots/mobile.png)展示了不同布局。主题和列表偏好保存在本机浏览器。

## 投喂与去重

| 来源 | 操作 | 会发生什么 |
| --- | --- | --- |
| GitHub 或工具官网 | 粘贴网址，按 Enter | 进入本地验真队列，完成后自动更新分栏 |
| X 帖子正文 | 连同项目链接一起粘贴，Shift+Enter 可换行 | 保留帖子内容供对照，优先核对仓库 |
| X 帖子链接 | 粘贴公开的 `x.com/账号/status/数字` 或 `twitter.com` 链接 | 请求公开 oEmbed，尝试解析项目外链，不读取浏览器登录信息 |
| 无链接的笔记 | 直接投喂文字 | 保存至“仅参考”。点开详情，填写网址后点“补充链接并验真” |
| 批量网址 | 打开“批量导入 → 链接列表”，每行一个，也可直接粘贴多行 | [示例链接列表](examples/links.txt)包含两个不同目标和一个重复仓库 |
| X 书签 | “批量导入 → X 书签 JSON”，或直接拖入文件 | 支持常见数组、bookmarks / tweets / data、嵌套 tweet / legacy、entities.urls 和部分 window.YTD 存档 |
| 截图 | 上传、拖入，或在武器库按 Ctrl+V | 桌面版默认做本机文字识别，可选视觉接口。Web 版使用已配置的视觉接口。需要确认才投喂 |

试用 [X 书签样例](examples/x-bookmarks.json)。在空库导入该文件应新增 3 条、去重 1 条。批次最多 500 条，书签文件建议在 5 MB 以内，单条文字最长 12,000 字。导入程序只解析数据，不执行存档中的 JavaScript。只有帖子 ID 的导出请保留为字符串，避免大整数丢失精度。

仓库按 owner/repo 去重，忽略大小写、`.git`、文件与分支子路径。普通网址忽略片段、常见追踪参数、查询参数顺序和末尾斜杠。X 帖子按状态 ID 合并。多个链接解析到同一仓库时，保留一份记录和入口别名。请不要投喂带签名、令牌或密码的 URL。

按 Ctrl+K 或 `/` 聚焦搜索。点击标签或“全部场景”筛选，也可切换看板与列表。详情支持查看证据、修改分流、重新验真和删除。每次提交或重验都有版本校验，旧任务不能覆盖之后的手动决定。

## 本机 Codex CLI

已经用 ChatGPT 登录 Codex CLI 的用户，可以直接复用登录，无需在 Nox Vault 里再填 API Key。**这条通道会联网并使用 ChatGPT 账号额度。** 想让原图始终留在电脑上，可继续用 Windows OCR。需要整条流程离线，请先启用“设置 → 本地与隐私 → 离线模式”。

1. 在终端运行 `codex --version` 和 `codex login status`。如果尚未安装，参阅 [Codex CLI](https://developers.openai.com/codex/cli/)。尚未登录可运行 `codex login` 并选择 [ChatGPT 登录](https://developers.openai.com/codex/auth/)。应用不会代你登录或读取登录文件里的令牌。
2. 在“设置 → 文本验真”选择“本机 CLI”，检查显示的版本和“已登录 ChatGPT”状态，按需开启“启用文本验真”。“重新检测”只查询本机版本、功能和登录状态，不产生模型请求。
3. 在“设置 → 截图识别”独立选择“本机 CLI”，打开开关，点“保存设置”。两个通道可以分别启用、关闭或改回“兼容 API”。切换接入方式会保留原接口的地址、模型和凭据。全新安装默认关闭两个通道。
4. 新投喂和手动重验的项目，在取得 README 或网页证据后才做模型对照。验真证据会标注“Codex CLI + 规则”。保存设置不会把已有收藏重新发一遍。
5. 桌面上拖入或框选图片后，默认显示本机文字识别。要用 Codex 看图，选“视觉模型”，核对“Codex CLI · ChatGPT”，再点“确认发送”。每张图都要单独确认，取消不会发送。网页端在图片预览下点“确认发送给 Codex”。

![本机 CLI 登录检测和截图设置](docs/screenshots/codex-cli.png)

![桌面版逐张确认图片去向](docs/screenshots/desktop-codex.png)

**数据范围。** 文字验真发送当前项目的原帖片段、公开元数据和所需的 README 或网页摘录。截图识别仅附上本次确认的图片，识别出的项目按当前验真设置继续处理。CLI 可能附带全局 `AGENTS.md` 和环境上下文，避免在这些文件内写入秘密。ChatGPT 的保留和额度规则适用。**本机文字识别只保证原图不上传**，确认投喂后的识别文字仍受文字验真设置控制。

**运行限制。** Nox 以 [Codex 非交互模式](https://developers.openai.com/codex/noninteractive/) 调用本机程序，使用独立临时工作目录、只读沙箱、临时会话、结构化输出。启动时跳过常规用户配置，禁用 Shell、外部图片读取工具、插件、钩子和网页搜索，避免启动常规用户 MCP 或回调自己的验真入口。输入走标准输入，截图短暂写入当前用户的临时目录，正常完成或失败后清除。原图不写入 Nox Vault 数据库。CLI 不接收应用保存的 API Key。验真输出只用于资料提取和评分，不能生成或执行安装命令。

**无法使用时。** 本版在 Windows x64、Codex CLI 0.179.0 上验证过登录检测及本机模拟端点，未向云端发送测试图片。Windows 支持官方 npm 包内的 `codex.exe`、用户目录 `.local\bin` 和绝对 PATH 目录。调用 CLI 时不会执行 .cmd 或 PowerShell 启动脚本。新安装后可退出托盘应用再打开，让它获得更新的 PATH。版本缺少必要参数、登录失效或使用 API Key 登录时，按提示处理再检测。文字模型失败时保留本地规则评分，截图识别失败时可改用本机 OCR。不会自动改用其他提供商。

**与 MCP 的关系。** 这里由 Nox 调用 Codex 分析资料。接入向导中的 MCP 让 Codex 反过来搜索你的 Nox 工具库。关闭其中一项不影响另一项。召回本身始终使用本机检索，命中工具后仍须经用户同意才可执行。

## BYOK

模型功能初始关闭。基础网页核对、GitHub REST、本地打分、武器卡、全文检索、桌面版 Windows OCR 和 MCP 均可在无模型 Key 时使用。网页端识图、桌面端完整图片分析需要已启用的视觉模型。第三方 API 可能产生费用，项目自身没有付费后端。

1. 点右上角齿轮。需要 GitHub 凭据时，在“本地与隐私”填写只读 Token。公开库可匿名请求。
2. 在“文本验真”开启开关，点“兼容 API”，选提供商，检查 Base URL 和模型 ID，填入自己的 Key。开启后会把当前条目的原帖片段、元数据、部分 README 或网页文字发给指定接口。
3. 在“截图识别”单独选择支持图片输入的模型。文本和视觉各自保管凭据，即使使用同一提供商也请分别填写。更改服务地址后需重新输入密钥。
4. 点“保存设置”。新配置应用于之后的任务。对已收藏条目，可以点击“重新验真”。

| 预设 | Base URL | 示例模型 ID |
| --- | --- | --- |
| [OpenAI](https://developers.openai.com/api/docs/models/gpt-4.1-mini) | `https://api.openai.com/v1` | `gpt-4.1-mini` |
| [DeepSeek](https://api-docs.deepseek.com/) | `https://api.deepseek.com` | `deepseek-flash` |
| [OpenRouter](https://openrouter.ai/docs/quickstart) | `https://openrouter.ai/api/v1` | `openai/gpt-4.1-mini` |
| 本机兼容接口 | `http://127.0.0.1:11434/v1` | 文本 `qwen3:8b`，视觉 `qwen2.5vl:7b`，按已安装模型修改 |
| 自定义 | 提供商给出的 OpenAI 兼容地址 | 选择该服务已授权的 ID |

客户端向 Base URL 追加 `/chat/completions`，读取 `choices[0].message.content` 中的 JSON。视觉接口需接受 `image_url` 格式的 Base64 数据。请按提供商实际权限和当前支持能力选择模型。远程接口要求 HTTPS，本机回环地址可用 HTTP。本项目不会安装或启动本地模型。

## 截图演示

桌面版优先使用上面的 Windows 本机识别。以下演示 Web 版与可选的视觉服务。

1. 在“设置 → 截图识别”启用视觉模型。想让截图始终留在设备上，请使用本机模型。先确认它没有再把请求转发给外部服务。
2. 把 [example-post.png](examples/example-post.png) 拖入看板，或复制这张图片后按 Ctrl+V。无需将文件上传到图床。
3. 核对预览、模型和目标主机。兼容接口点“识别并投喂”，Codex CLI 点“确认发送给 Codex”。在这之前可点取消或按 Esc。
4. 这张图展示 MarkItDown、仓库地址、文档转换和结构保留等信息。识别结果能否完整提取取决于你选择的模型。若链接无法辨认，可在详情里补上。图中仓库与一条内置示例相同，首次投喂会用真实验真结果替换演示内容。

![截图预览和发送确认](docs/screenshots/vision.png)

原图只在处理请求时使用，不写入 Nox Vault 数据库或图片目录。数据库保存识别文字、链接、证据和武器卡。视觉模型未启用时不会自动选择云端服务。模型请求失败时会显示原因，文本模型分析失败则回到规则打分。

## 验真和分流

SQLite 保存任务队列。Web 和 MCP 可独立运行，共享最多两个并发验真任务。已有库的 MCP 检索只打开只读连接，不加载密钥、不启动验真队列、不写入手册。首次空库会初始化表和可选示例。只有明确投喂时，MCP 才建立写入连接。正常退出会释放任务，进程意外中止后未完成任务的租约约两分钟到期。继续处理待办时请保持桌面服务或 Web 服务运行。

- **GitHub** 读取[仓库元数据](https://docs.github.com/en/rest/repos/repos)、[默认分支最近提交](https://docs.github.com/en/rest/commits/commits)和 [README](https://docs.github.com/en/rest/repos/contents)。界面展示 HTTP 状态、归档、最后提交距核对日的天数、Stars、Forks、协议、环境与复杂度。提交时间无法核实时不会拿推送时间代替。环境根据文档估算，可能包含可选依赖。检测到私有仓库后停止读取正文和模型分析。
- **网页** 检查 HTTP 状态、重定向、页面标题、说明与静态正文，提取收费和绑卡提示。不会登录、提交表单或运行第三方网页脚本。页面未提到费用时只标“未确认”。登录墙、动态空页和超时归入“仅参考”。
- **宣传核对** 在启用文本模型后，将原帖和真实资料作对照。模型提供支持程度、评分、中文评语和触发建议。模型不能单独推翻归档、停更、缺少 README 或死链等硬性限制。

| 分数 | 状态 | 后续处理 |
| --- | --- | --- |
| 等待中 | `pending` | 可查看进行状态，或手动指定分流 |
| 70–100 | `verified` | 生成结构化武器卡、标准 Skill，加入任务召回 |
| 30–69 | `reference` | 保留证据和检索能力，不作为可运行工具推荐 |
| 0–29 | `rejected` | 保留淘汰原因，可重新检查或删除 |

规则综合维护时间、文档完整性、授权信息、环境复杂度和少量社区信号。启用模型且返回有效结果时，规则分占 68%，模型分占 32%，再应用限制。超过一年没有提交最高 69 分，超过两年或已归档最高 55 分，模型判定明显夸大最高 60 分。不可访问的 HTTP 404 / 410 按当前不可用处理。GitHub 的 [404 也可能表示无权访问](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api)，请核对权限。遇到明确的配额耗尽信号会暂缓后续 GitHub 请求，按提示在额度恢复后重验。

商业使用提示按常见 SPDX 标识作初筛。授权义务取决于具体版本、修改与分发方式，未声明许可时不要默认可商用。请阅读项目的 LICENSE 及依赖条款，可参考[常见协议对照](https://choosealicense.com/licenses/)和[没有许可证的情况](https://choosealicense.com/no-permission/)。可用性分数也不能证明第三方代码安全。

## 武器卡与标准 Skill

打开已入库的条目，选择“武器卡 & Skill”。SQLite 的 `weapon_cards` 视图列出 `trigger_scenarios`、`capabilities`、`install_cmd`、`run_cmd`、`risk_level` 及完整 card JSON。卡片还包括输入输出、操作步骤和注意事项。

安装与运行示例只从真实 README 的有限命令模式提取。未识别到时保持为空，避免编造。网页工具可以只提供经确认后访问原站的步骤。点击“编辑武器卡”能补充自用触发语、标签与命令，保存只更新索引和 Skill。重验或移出已入库状态会重建或撤销原卡片，请先导出需要保留的自定义内容。

![武器卡与导出](docs/screenshots/runbook.png)

- 自动编译路径为 `compiled-skills/armory-<id>/SKILL.md`。文件含 YAML 元数据和使用说明，正文明确要求先验证当前状态、后征得用户许可。
- 点击“导出 SKILL.md”下载单条手册。在卡片底部选择客户端并点击“同步 Skill”可写入对应个人目录。非本项目管理的同名文件不会被覆盖。
- 重新验真、降级或删除会撤销本地编译版本。已导出的文件和外部客户端副本不会自动删除。重新同步可更新副本，废弃的外部副本请手动移除。路由规则会要求客户端再次核对当前状态。

## 接入新对话

### Windows 桌面版一键接入 Codex

1. 启动一次 Nox Vault，进入“接入向导 → Codex”。“本地 MCP 路径”“全局规则”“Skill”三项全绿，表示对应的本地配置已就绪。无需重复添加。
2. 缺项时复制状态卡中的 PowerShell 命令，运行后点“重新检测”。命令使用桌面版内置 Node。源码目录已安装依赖且桌面版已经初始化时，也能运行 `npm run connect:codex -- --check` 预检，再运行 `npm run connect:codex` 合并配置。脚本只连接桌面版资料库。单独运行源码版请参考下方的手动配置。
3. 在 Codex 新建对话，给出“把一批 PDF 转成 Markdown”这样的普通任务。全局规则要求先发脱敏的目标摘要给 `match_armory_for_task`，再用 `get_tool_runbook` 核对推荐项。示例库会匹配 MarkItDown，它是演示数据，实际使用前需重新验真。无关任务应直接继续。已经打开的会话若没加载 MCP，请保存工作后重开 Codex。
4. 对需要使用的工具，Codex 应解释匹配原因、来源、安装和运行命令、数据读写、网络、费用、风险与撤销方式，等你明确同意后再操作。手动入库要标明，拒绝后不能运行该工具。换了命令、文件范围或权限需要重新确认。

![桌面版接入向导的 Codex 状态](docs/screenshots/codex.png)

接入脚本只合并 `nox_vault` 服务、[全局指令](https://developers.openai.com/codex/guides/agents-md/)中的标记区和个人路由 Skill。默认目录为 `~/.codex`，设置了 `CODEX_HOME` 时改用该目录。非空的 `AGENTS.override.md` 存在时优先写入它。已存在且需要改动的文件会先备份到该目录下面的 `backups/nox-vault-*`。备份可能含原配置的私密信息，请勿共享。重复接入会核对已有内容，遇到同名的其他服务或 Skill 时会停止。

**取消接入**时先退出使用中会话，移除配置和全局指令内 `Nox Vault: start` 至 `Nox Vault: end` 的管理区块，以及 `~/.agents/skills/nox-vault/SKILL.md` 中本应用安装的路由。保留其他配置。如需恢复原文，可对照接入前的备份逐项合并。卸载客户端本身会保留这些配置。

### 其他客户端和手动配置

桌面版从托盘打开武器库，点击“接入向导”。源码版完成构建后打开[接入向导](http://127.0.0.1:4317/#setup)。选择客户端后，向导会按实际 Node 路径、项目目录和数据目录生成配置，不会修改已有配置。桌面版会指向安装目录内置的 Node 和个人资料库。MCP 是 stdio 子进程，不需要监听额外端口，浏览器和看板关闭后仍可使用。

| 客户端 | MCP 配置 | 路由规则 | 个人 Skills 路径 |
| --- | --- | --- | --- |
| [Codex](https://developers.openai.com/codex/mcp/) | `~/.codex/config.toml` 或向导中的 CLI 命令 | `~/.codex/AGENTS.md` | [`~/.agents/skills/`](https://developers.openai.com/codex/skills/) |
| [Claude Code](https://code.claude.com/docs/en/mcp) | 项目根目录 `.mcp.json`，全局接入可用向导生成的 `--scope user` 命令 | `~/.claude/CLAUDE.md` | [`~/.claude/skills/`](https://code.claude.com/docs/en/skills) |
| [Cursor](https://cursor.com/docs/context/mcp) | `~/.cursor/mcp.json` | Settings → Rules → User Rules | [`~/.cursor/skills/`](https://cursor.com/docs/context/skills) |

### 1. 注册 MCP

向导提供可复制的绝对路径。只合并 `nox_vault` 一项，保留已有的服务器。以下是通用 JSON 结构示例，使用时请替换示例路径。

```json
{
  "mcpServers": {
    "nox_vault": {
      "command": "node",
      "args": [
        "--disable-warning=ExperimentalWarning",
        "/absolute/path/NoxVault/apps/mcp/dist/index.js",
        "--home",
        "/absolute/path/NoxVault"
      ]
    }
  }
}
```

Codex 原生配置使用 TOML。通用 JSON 适用于支持 `mcpServers` 的配置界面。Windows 建议直接复制向导输出，避免手工处理反斜杠和含空格路径。

```toml
[mcp_servers.nox_vault]
command = "node"
args = ["--disable-warning=ExperimentalWarning", "/absolute/path/NoxVault/apps/mcp/dist/index.js", "--home", "/absolute/path/NoxVault"]
default_tools_approval_mode = "writes"

[mcp_servers.nox_vault.tools.ingest_and_vet]
approval_mode = "prompt"
```

### 2. 安装路由规则

将 [AGENTS_SNIPPET.md](AGENTS_SNIPPET.md) 追加到上表中的全局规则文件或 User Rules。再从向导复制安装命令，或在项目根目录选择一条命令安装[路由 Skill](skills/nox-vault/SKILL.md)。

```sh
node apps/server/dist/install.js codex
node apps/server/dist/install.js claude
node apps/server/dist/install.js cursor
```

安装命令只写所选客户端的 `nox-vault/SKILL.md`，不会改写全局指令或注册其他工具。Skill 是可发现的操作手册。若希望每次新任务都先查询，请同时加入全局规则。客户端是否遵循规则和调用工具取决于其版本、加载范围、信任设置和权限，MCP 服务不能主动监听其他应用的新窗口。

### 3. 验证调用与安全确认

重新打开客户端并新建对话，确认 `nox_vault` 下有以下四个工具。

| 工具 | 行为 |
| --- | --- |
| `match_armory_for_task(task_description)` | 基于中英文场景词、中文相邻双字、FTS5 / BM25、触发场景与名称加权。有命中时返回 1–3 条，无关时返回空数组 |
| `search_armory(query, status?)` | 查询所有状态或按状态过滤，最多返回 30 条概要 |
| `ingest_and_vet(url_or_text)` | 保存并验真。慢请求在约 19 秒后返回当前状态，任务可在后台继续 |
| `get_tool_runbook(id)` | 只返回当前 verified 的完整手册，带 `approval_required: true` |

试着输入“我需要把几份 PDF 转成 Markdown，请先看看我收藏过什么”。若有匹配，规则要求 Agent 核对最新状态，再提示“你在 Nox Vault 里收藏的 XXX 可以完成这项任务，是否允许我按上面的步骤运行？”

**授权前只检索和解释。** Agent 应列出完整命令、来源、文件改动、网络访问、费用和撤销方式。示例工具要先重新验真。获得明确许可后，在隔离环境中使用最小权限，范围变化要再次确认。MCP 没有执行命令的工具。宿主 Agent 自己的终端权限仍由客户端控制，请保持安装、网络和写入审批。

## 数据和隐私

| 项目 | 存放或请求范围 |
| --- | --- |
| `data/armory.sqlite` 与 WAL | 原帖、URL、证据、状态、队列、卡片和 FTS5 索引。本地普通 SQLite，未做整库加密 |
| `data/settings.json` | 模型地址、模型名称、开关和受保护的凭据。不向浏览器回传已存密钥 |
| Windows 凭据 | 当前用户 DPAPI 保护，不能假设换机器或换账户后还能解密 |
| macOS / Linux 凭据 | AES-256-GCM 与同目录 `.local-key`，文件按当前用户权限创建。整个目录被复制后密钥也可能随之泄漏 |
| `compiled-skills/` 与客户端目录 | 可读 Markdown，可能含私密用途和命令，不要公开提交 |
| 联网验真 | 仅针对投喂内容请求 GitHub REST、公开 X oEmbed 和目标网页，跟随有限次数跳转。外部网站能看到请求 |
| 任务召回 | 本地 SQLite 查询，无外部向量服务。通过 MCP 返回的内容会进入你选用的 Agent 上下文 |
| 截图与模型 | 只有启用并使用对应功能后才调用服务商。第三方的计费、日志和保留策略由其决定 |
| Codex CLI | 使用本机安装和 ChatGPT 登录，模型请求联网。确认的图片在临时目录中短暂存在，CLI 可能读取全局指令。离线模式暂停这条通道 |

服务只监听 `127.0.0.1`，校验 Host、浏览器来源和写入令牌，页面资源均在本机。公开链接验真会检查地址、DNS 结果和重定向，阻止回环、内网及保留地址并限制响应大小。具备 198.18/15 虚拟接口的本地代理环境可对标准端口 HTTPS 域名启用兼容解析，仍要求证书验证，不接受直接访问该网段的 IP。严格模式可关闭此兼容行为。关于相关防护可参阅 [OWASP SSRF 防护指南](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)。

**需要完全离线时**，先在“设置 → 本地与隐私”启用离线模式，不使用会外发数据的模型或 Agent 客户端。新任务只在本机处理，无法在线核实的收藏进入仅参考。已发出的请求不会被撤回。回环服务不提供多用户隔离，同机恶意程序仍可能访问本地数据。建议启用磁盘加密，避免把数据目录放进云同步文件夹。

### 可选环境变量

进程直接读取环境变量，不自动加载 `.env`。需要在 Web、MCP 两侧都生效的开关推荐在界面保存，或让两个进程继承相同环境。不要把真实 Key 写入共享配置或仓库。

| 变量 | 用途 |
| --- | --- |
| `ARMORY_HOME` | 源码 Web 和 MCP 的数据根目录，默认是项目目录。其下创建 `data/` 和 `compiled-skills/`。向导中的 `--home` 参数优先。安装版固定使用当前用户的 Library |
| `ARMORY_PORT` | 源码 Web 看板端口，默认 4317。安装版如遇端口冲突会自动改用可用端口 |
| `ARMORY_SEED=0` | 仅首次建库时禁用种子 |
| `ARMORY_OFFLINE=1` | 强制当前进程离线 |
| `ARMORY_STRICT_DNS=1` | 禁用虚拟网卡兼容解析 |
| `ARMORY_GITHUB_TOKEN` | 覆盖本地 GitHub 凭据 |
| `ARMORY_TEXT_KEY`、`ARMORY_VISION_KEY` | 对应模型密钥。默认只匹配 OpenAI 地址 |
| `ARMORY_TEXT_BASE_URL`、`ARMORY_VISION_BASE_URL` | 绑定环境密钥可以发送到的地址，必须和界面设置一致。这两个变量不会自动启用模型 |

PowerShell 示例，使用单独的开发目录和端口。

```powershell
$env:ARMORY_HOME = Join-Path $env:LOCALAPPDATA "NoxVault-Dev"
$env:ARMORY_PORT = "4318"
npm start
```

迁移时请先停止 Web 和相关 MCP 进程，再备份 `data/` 全目录，或使用 SQLite 的在线备份功能。跨 Windows 用户恢复时，只迁移数据库并重新配置凭据。删除项目记录不等于安全擦除已有磁盘页、备份或导出的 Skill。移动项目或数据目录后，请重新复制向导配置。

## 开发和验收

```text
NoxVault/
├── apps/web/               React、Vite、Tailwind CSS、本机字体和 SVG
├── apps/desktop/           Electron 主进程、沙箱桥接、托盘、Windows 截图与 NSIS 安装向导
├── apps/server/            仅回环的 HTTP API、静态资源和 Skill 安装入口
├── apps/mcp/               官方 MCP SDK 和 stdio 入口
├── packages/shared/        前后端类型、状态与模型预设
├── packages/core/          投喂、网络、模型、SQLite、验真、编译和召回
├── scripts/                stdio 自检和 Chromium 端到端验收
├── tests/                  Node 测试、仓库与模型样本
├── examples/               可直接导入的链接、书签、演示截图
├── skills/nox-vault/       全局路由 Skill
└── AGENTS_SNIPPET.md       新对话的路由规则
```

| 命令 | 检查内容 |
| --- | --- |
| `npm run typecheck` | 强制检查所有 TypeScript 工作区 |
| `npm run build` | TypeScript 项目引用构建与 Vite 生产打包 |
| `npm test` | 隔离临时库中的核心和 HTTP 测试，不访问付费模型 |
| `npm run selfcheck` | 启动真实 stdio 子进程，完成握手、列工具、四种调用及未入库拦截 |
| `npm run verify` | 顺序执行类型检查、构建、单元与集成测试、MCP 自检 |
| `npm run test:ui` | 在已有构建上运行中英文 Chromium 页面验收，使用临时库、测试凭据与隔离 Skills 目录 |
| `node scripts/cli-check.mjs` | 选测。需要已构建源码和本机 Codex CLI。使用隔离的空白测试目录、模拟登录状态与本机回环响应，检查真实 CLI 接收文字、单图和 JSON Schema，全程不使用个人账号或在线模型 |
| `npm run desktop` | 构建并启动 Windows 开发版。默认使用 `.qa/desktop-profile`，不注册登录启动 |
| `npm run test:desktop` | 已完成构建后，在 Windows 交互桌面测试静默启动、注册快捷键、投喂、文件拖放、OCR、退出与重启，再用纯色测试窗验证原生框选与取消 |
| `npm run dist:win` | 构建并校验独立运行时，生成 `releases/NoxVault-1.3.1-Setup-x64.exe` 和 SHA-256 文件 |
| `npm run dev` | 构建并启动本地看板 |
| `npm run format` | 用 Prettier 格式化源代码和测试 |

UI 验收需安装 Playwright Chromium。可运行 `npx playwright install chromium`，也可通过 `ARMORY_CHROMIUM` 指定兼容的浏览器可执行文件绝对路径。测试用固定响应校验异常分支，并用回环 HTTP 服务检查模型请求格式。它们不证明公网此刻可用，或你的模型支持图片。

### 重建 Windows 安装程序

使用 Windows x64、Node 24 LTS、系统的 .NET Framework 4.8 编译器和 [NSIS 3](https://nsis.sourceforge.io/Download)。在根目录执行 `npm ci --ignore-scripts`。脚本会查找系统 NSIS 及已有的 electron-builder 编译器缓存，或读取 `MAKENSIS` 绝对路径。首次准备桌面开发版时会下载与锁文件匹配的 Electron。若 GitHub 发布资源不可达，可在当前 PowerShell 会话配置可信的 Electron 下载镜像。下载器会核对 npm 包内的 SHA-256。

```powershell
$env:ELECTRON_MIRROR = "https://cdn.npmmirror.com/binaries/electron/"
$env:ELECTRON_CUSTOM_DIR = "{{ version }}"
npm run verify
npm run test:desktop
npm run dist:win
Get-FileHash -Algorithm SHA256 .\releases\NoxVault-1.3.1-Setup-x64.exe
```

开发测试会短暂出现 Nox 和截图色板，需要已登录且未锁定的桌面及可用的 Windows OCR 语言包。清单内有已生成的图标和安装侧图。改动美术后可用 `node scripts/icons.mjs`、`node scripts/welcome.mjs` 重新生成，动画预览用 `node scripts/pet-preview.mjs` 并需要路径中有 FFmpeg。安装程序不会包含开发目录、个人 SQLite、已编译卡片、测试图片或密钥。

桌面窗口启用渲染沙箱、上下文隔离、受限消息接口和 [ASAR 完整性检查](https://www.electronjs.org/docs/latest/tutorial/asar-integrity)。本地服务在独立的 Node 子进程中运行。可参考 [Electron 安全说明](https://www.electronjs.org/docs/latest/tutorial/security)、[登录项 API](https://www.electronjs.org/docs/latest/api/app#appsetloginitemsettingssettings-macos-windows)、[Windows 登录启动项](https://learn.microsoft.com/en-us/windows/win32/setupapi/run-and-runonce-registry-keys)和[全局快捷键](https://www.electronjs.org/docs/latest/api/global-shortcut)。若系统或组织策略禁用启动项，请在 Windows 的“设置 → 应用 → 启动”核对 Nox Vault 的状态。此应用不要求提升权限，也不会定期重建被禁用的启动项。

### 常见问题

- **GitHub 握手失败 / 网络超时**。先检查本机对 `api.github.com` 的 HTTPS 访问和代理状态，恢复后点“重新验真”。无需关闭证书校验。Token 只解决权限和配额问题。
- **X 无法展开或只有登录页**。请直接投喂帖子文字、截图或原仓库 URL。应用不会读取私人会话或绕过登录。
- **识别失败**。核对服务地址、模型是否支持图片、是否兼容 Chat Completions 以及密钥权限。裁剪无关区域后再试。单张图片上限 8 MB，支持 PNG、JPEG、WebP。
- **Agent 看不到工具**。先运行 `npm run selfcheck`，确认客户端使用绝对路径和相同 `--home`。不要把带 npm 日志的命令作为 stdio 入口。确认全局规则已加载、客户端允许 MCP，再新开一条对话。
- **重验时旧卡片消失**。只有当前处于 verified 的工具才可供运行，因此重验期间会撤销旧手册。已导出的外部副本需要重新核对和同步。

## NOX 个人品牌与版权声明

© 2026–2027 NOX 原创出品，归属 NOX 个人品牌系列作品，未经授权禁止冒用名义二次打包或商业分发


以上品牌声明仅适用于品牌和相关素材；原创代码可依 [MIT](LICENSE) 用于商业项目。详见[授权范围](BRAND-RIGHTS.md)。
