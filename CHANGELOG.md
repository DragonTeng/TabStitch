# 更新日志 · Changelog

[使用指南](README-ZH.md) · [English guide](README-EN.md) · [GitHub Releases](https://github.com/DragonTeng/TabStitch/releases)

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
