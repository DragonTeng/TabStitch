# 更新日志 · Changelog

[使用指南](README-ZH.md) · [English guide](README-EN.md) · [GitHub Releases](https://github.com/DragonTeng/TabStitch/releases)

## [3.6.0](https://github.com/DragonTeng/TabStitch/releases/tag/v3.6.0) · 2026-12-29

[下载插件 / Download extension](https://github.com/DragonTeng/TabStitch/releases/download/v3.6.0/TabStitch-v3.6.0.zip) · [标签组图文指南](https://github.com/DragonTeng/TabStitch/blob/v3.6.0/docs/tab-groups.md) · [网页阅读与增强备份](https://github.com/DragonTeng/TabStitch/blob/v3.6.0/docs/reading.md) · [English guide](https://github.com/DragonTeng/TabStitch/blob/v3.6.0/README-EN.md)

### 中文

**升级前请先导出普通 JSON 备份。** 首次使用新版资料集会升级本机数据库。v3.5.0 无法直接读取升级后的数据库，如需回退，请在独立浏览器配置中恢复普通备份。

- **标签总览**　当前窗口排在最前，活动页高亮。各组可以独立展开，刷新后保留有效的展开状态。搜索标题或网址时，直接显示命中的网页。
- **标签组管理**　点「⋯」编辑组名和颜色，点网页行的箭头将网页移到同窗口的其他组。批量选择支持按窗口勾选，底栏显示整组页数。取消组合和关闭整组前可核对范围。
- **网页阅读**　从资料集选取 1–5 页，在本机预览正文、选区或手动摘录。确认后每页单独调用模型，生成摘要、带段落依据的要点和可搜索关键词。支持复用已有结果、停止任务和单独重试失败页。
- **隐私与迁移**　读取网页时按需申请可选的 `scripting` 权限。全文只作临时处理，短引文默认不保存。增强 JSON 备份可恢复 AI 结果和已保存的引文。普通备份和 Skill 研究文件保持 v1 格式，Markdown 可选附加 AI 结果。

下载 `TabStitch-v3.6.0.zip`，完整解压至原安装目录，保留 `skills/tabstitch/scripts/format.mjs`，在 Edge 或 Chrome 扩展管理页重新加载。首次安装请开启开发人员模式，选择「加载解压缩的扩展」，指向包含 `manifest.json` 的目录。

### English

**Export a plain JSON backup before upgrading.** Opening collections upgrades the local database. Version 3.5.0 cannot open it directly. To roll back, restore the plain backup in a separate browser profile.

- Browse compact groups with the current window first, see the active tab and jump directly to matching pages. Edit names and colors, move tabs within a window and review full group counts before batch actions.
- Review extracted text or manual excerpts locally. Confirm which paragraphs to send for summaries, source references and searchable keywords. Process up to five pages at a time, reuse results and retry failed pages individually.
- Page extraction uses optional `scripting` access. Full text is temporary. Short quotes are opt-in. Enhanced JSON backups restore AI results and saved quotes. Plain backups and Skill research exports retain their v1 formats.

Extract the entire extension ZIP into the original installation directory and reload TabStitch in Edge or Chrome. For a new installation, enable Developer mode and load the unpacked directory containing `manifest.json`.

[Skill v1.0.0 · 独立下载 / Optional download](https://github.com/DragonTeng/TabStitch/releases/download/v3.5.0/TabStitch-Skill-v1.0.0.zip) · [完整变更 / Full diff](https://github.com/DragonTeng/TabStitch/compare/v3.5.0...v3.6.0)

## [3.5.0](https://github.com/DragonTeng/TabStitch/releases/tag/v3.5.0) · 2026-12-29

[浏览器插件 / Extension](https://github.com/DragonTeng/TabStitch/releases/download/v3.5.0/TabStitch-v3.5.0.zip) · [Skill v1.0.0](https://github.com/DragonTeng/TabStitch/releases/download/v3.5.0/TabStitch-Skill-v1.0.0.zip) · [使用指南 / Guide](docs/collections-and-skill.md)

### 中文

**TabStitch 浏览器插件 v3.5.0**

- **资料集。** 保存单页、多个标签组或粘贴的网址，关页后仍可按标题、网址、研究目标或备注找回。重开时跳过当前窗口已有的页面。
- **收藏夹导入。** 支持直接读取当前浏览器和导入 Edge、Chrome 的 HTML 书签。可按文件夹建集、按一级目录合并，或追加到指定资料集。确认前可核对新增、重复和不支持的条数。写入冲突时整批回滚。
- **备份和分享。** 支持 Markdown 清单、完整 JSON 备份与恢复、副本式导入。导出给 AI 时默认只包含标题、主机名和必要标识，可逐页选择完整网址和备注。下载文件不会自动上传。
- **权限与升级。** 仅直接读取收藏夹时申请可选的 `bookmarks` 权限，HTML 导入无需授权。资料集只保存在当前浏览器配置中，卸载前请先备份。升级时完整解压到原目录，保留 `skills/tabstitch/scripts/format.mjs`，然后重新加载扩展。

**TabStitch Skill v1.0.0 · 首次发布**

- 支持新版研究文件、旧版标签组 JSON 和逐行网址。可用 Agent 归类资料、对照来源形成 Markdown 报告，区分已核对的事实、推断和待核实内容。
- 用稳定的来源编号增量更新，保留历史报告和核对日期。脚本本身离线运行，语义分析和公开网页读取取决于宿主模型、工具和用户授权。

### English

**TabStitch browser extension v3.5.0**

- **Collections.** Save pages, tab groups and pasted URLs locally. Search by title, URL, research goal or note. Reopen only the pages missing from the current window.
- **Bookmark import.** Select folders or links from the current browser or an Edge or Chrome HTML export. Map folders to collections, combine by top-level folder or append to a destination. Review duplicates and unsupported URLs before an atomic import.
- **Backup and sharing.** Export Markdown lists, restore a full JSON backup as a copy, or prepare a research file. Research exports default to titles, hostnames and identifiers. Select full URLs and notes individually. Downloads stay local until shared.
- **Permissions and upgrades.** Only live bookmark import requests optional `bookmarks` access. HTML import needs no bookmark access. Back up collections before uninstalling. Extract the entire ZIP into the existing folder, including `skills/tabstitch/scripts/format.mjs`, then reload.

**TabStitch Skill v1.0.0 · First release**

- Accepts research files, legacy tab group JSON and URL lists. Work with an agent to organize sources and produce Markdown reports with evidence, inferences and open questions.
- Keep stable references, dated evidence and previous reports when updating a project. Scripts run offline. Semantic analysis and public page access depend on the host model, available tools and user authorization.

## [3.4.0](https://github.com/DragonTeng/TabStitch/releases/tag/v3.4.0) · 2026-12-24

### 中文

- **增量分析默认开启。** 同一侧栏内，整理未分组和合并相似组分别记录上次成功分析的范围。新增或变化的页面才会重新分析，已有组可作为摘要提供给模型。没有变化时跳过请求，取消勾选即可全量重跑。
- **保留已编辑的建议。** 刷新时移除过期建议，增量分析保留仍有效的待执行项目、勾选状态和已修改的组名。失败或取消请求不会推进分析基准。
- **撤销上次整理。** 执行本地或在线建议后，点击顶部「撤销」预览最近一批操作。可将标签移回未分组、重建合并前的源组，或在原窗口重新打开已关闭的网址。撤销前会核对页面和分组状态，跳过冲突项，支持重试。
- **范围和限制。** 撤销仅覆盖最近一次成功执行的建议，不含总览里的手动操作。重新打开网址无法保证恢复表单或浏览历史。侧栏关闭后分析基准清除，撤销记录随浏览器重启或扩展重载、更新而清除。

从 3.3.0 升级无需新增浏览器权限。请将完整安装包解压到原目录，确保包含新增的 `incremental.js` 和 `undo.js`，然后在扩展管理页重新加载。

### English

- **Incremental analysis is on by default.** Each online task tracks its last successful run in the open panel. Only new or changed pages need fresh analysis. Existing groups can be supplied as summaries. No changes means no request. Uncheck the option for a full pass.
- **Keep edits between runs.** Refresh removes stale suggestions. Incremental runs retain compatible pending actions, selections and edited names. Failed or cancelled requests leave the baseline unchanged.
- **Undo the last batch.** Preview and reverse the most recent successful local or online batch. Return pages to the ungrouped list, recreate merged source groups or reopen closed URLs in the original window. Conflicting actions are skipped and can be retried.
- **Scope and limits.** Undo excludes manual overview actions. Reopening a URL cannot guarantee recovery of forms or browsing history. Closing the panel clears analysis baselines. Restarting the browser or reloading or updating the extension clears undo records.

Upgrading from 3.3.0 requires no new browser permissions. Extract the entire ZIP into the original directory, including the new `incremental.js` and `undo.js` modules, then reload the extension.

## [3.3.0](https://github.com/DragonTeng/TabStitch/releases/tag/v3.3.0) · 2026-12-16

### 中文

- **标签总览** 打开侧栏即可搜索标题、网址或组名，在未分组、标签组和重复页之间切换。新增深色模式和窄屏布局，浏览器标签变化时会提示刷新。
- **本地分组** 选择「AI 整理 → 整理未分组 → 按网站」即可按主机名分组，无需 API Key。每个窗口独立整理，多个已有组都匹配时跳过该站点。
- **在线分析** 可限定窗口、预览提示词并停止请求。网址字段只提取主机名，每组最多取前 6 页作为样本。标题、组名和自定义内容仍可能包含敏感信息。
- **建议预览** 可检查目标组、编辑新组名并逐条或批量执行。关闭建议需要主动开启，默认不勾选，执行前再次确认。
- **执行校验** 过滤无效编号、重复分配和冲突的合并建议。执行前核对页面与分组状态，标明失败项，避免将失败计入成功。
- **重复页清理** 先列出将关闭的网址。优先保留固定页，没有固定页时优先保留活动页。网址中仅 `#` 片段不同的页面也可能被视为重复。

升级自 3.2.1 时无需新增浏览器权限。请完整更新安装目录中的文件，并在扩展管理页重新加载。原有 AI 配置、分组偏好、提示词模板和窗口别名沿用原存储位置。

### English

- **Overview** adds search across titles, URLs and group names, a dark theme, narrow layouts and a refresh notice when tabs change.
- **Local grouping** matches exact hostnames within each window without an API key. Choose **AI 整理 → 整理未分组 → 按网站**. Ambiguous group matches are skipped.
- **Online analysis** supports window selection, prompt previews and cancellation. URL fields contribute only hostnames. Each group supplies at most six sample pages. Titles, group names and custom instructions may still contain sensitive information.
- **Review** lets you inspect destination groups, rename new groups and apply individual or selected suggestions. Close suggestions are opt-in, start unchecked and require confirmation.
- **Execution** filters invalid IDs, duplicate assignments and conflicting merges. Tab and group state is checked again before execution. Failed actions are reported separately.
- **Duplicate cleanup** previews removals and keeps pinned pages or, when none are pinned, prefers an active copy. URLs differing only by a `#` fragment can match.

Upgrading from 3.2.1 requires no new browser permissions. Update every file in the original extension directory and reload the extension. Saved AI profiles, grouping preferences, prompt templates and window aliases use the same storage keys.

## 历史版本 · Earlier versions

以下记录依据仓库提交整理。These entries summarize the repository history.

| 版本 · Version | 日期 · Date | 主要变化 · Highlights |
|---|---|---|
| [3.2.1](https://github.com/DragonTeng/TabStitch/commit/00d500d) | 2026-07-30 | 窗口别名、批量操作、分窗口展开和重复页跳转。Window aliases, batch actions, expandable window lists and duplicate navigation. |
| [3.1.0](https://github.com/DragonTeng/TabStitch/commit/c1ae790) | 2026-07-24 | API 地址预览、统一建议页和 Chrome 侧栏兼容性修复。Endpoint previews, a unified review panel and a Chrome side panel fix. |
| [2.8.0](https://github.com/DragonTeng/TabStitch/commit/69c755b) | 2026-07-23 | 标签跳转、分类计数和多组导出。Tab navigation, category counts and multi-group export. |
| [2.7.0](https://github.com/DragonTeng/TabStitch/commit/dade513) | 2026-07-23 | 提示词编辑、点击跳转和 CSP 修复。Prompt editing, clickable tab links and a content security policy fix. |
| [2.6.0](https://github.com/DragonTeng/TabStitch/commit/9f1f74c) | 2026-07-23 | 首次提交。Initial version in this repository. |
