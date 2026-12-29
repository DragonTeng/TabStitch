# TabStitch

[浏览器插件 v3.6.0 · Extension ZIP](https://github.com/DragonTeng/TabStitch/releases/download/v3.6.0/TabStitch-v3.6.0.zip) · [Skill v1.0.0 · Skill ZIP](https://github.com/DragonTeng/TabStitch/releases/download/v3.5.0/TabStitch-Skill-v1.0.0.zip) · [更新日志 · Changelog](CHANGELOG.md) · [GitHub Releases](https://github.com/DragonTeng/TabStitch/releases)

在 Edge 或 Chrome 侧栏中搜索标签、清理重复页、整理分组。**按网站分组无需 API Key**。也可以让 AI 按项目或用途提出建议，预览后再执行。

Search tabs, review duplicates and organize groups in the Edge or Chrome side panel. Group by hostname locally without a key, or use an AI provider to suggest groups by project or purpose.

[中文使用指南](README-ZH.md) · [English guide](README-EN.md) · [故障排查](README-ZH.md#常见问题) · [Troubleshooting](README-EN.md#troubleshooting) · [MIT](LICENSE)

| 标签总览 · Overview | AI 分析 · Analysis | 建议 · Review |
| :---: | :---: | :---: |
| ![搜索标签、网址或组名](docs/images/overview.png) | ![选择窗口和分组方式](docs/images/analysis.png) | ![查看目标组并勾选要执行的建议](docs/images/ai-results.png) |

截图使用测试页面和模拟建议。Screenshots use sample tabs and simulated suggestions.

## TabStitch v3.6.0 · 标签组与网页阅读 / Groups and page reading

[标签组图文指南](docs/tab-groups.md) · [网页阅读与增强备份](docs/reading.md) · [English instructions](README-EN.md#reading-web-pages)

在「标签总览 → 标签组」展开当前项目，搜索直接定位匹配页。点组名右侧的「⋯」改名、换色或保存到资料集。点「选择组」按窗口批量操作，底栏显示涉及的全部页数。

Browse compact groups, find matching tabs, edit names and colors, and move tabs between groups in the same window. [Group controls](README-EN.md#tab-overview)

在「资料集」中挑选 1–5 页，本机提取正文，确认后生成带段落依据的摘要与关键词。全文仅临时预览。可选保存短引文、导出增强 JSON 备份。日常标签管理无需启用阅读权限。升级前请先导出普通 JSON 备份，旧版无法直接读取升级后的资料库。

Select up to five saved pages, review the extracted text locally, then optionally generate summaries with paragraph references and searchable keywords. Full text is temporary. Short quotes and enhanced backups are opt-in. Export a plain JSON backup before upgrading. Older versions cannot open the upgraded database directly.

## 资料集与 Skill v1.0.0

**资料集 → 导入** 可从当前浏览器读取收藏夹，也可导入 Edge、Chrome 导出的 HTML 书签文件。勾选文件夹或单条链接后，可按文件夹建集、按一级目录合并或追加到指定资料集。确认前会预览重复项与新增数量。[查看导入步骤和截图](docs/collections-and-skill.md#导入浏览器收藏夹)

Import bookmarks from the current browser with optional permission, or use an HTML export without granting access. Preview folder mapping and duplicates before saving to local collections. [English instructions](README-EN.md#bookmark-import)

| 资料集 · Collections | 导入预览 · Import preview | 导出给 AI · Research export |
| :---: | :---: | :---: |
| ![资料集](docs/images/collections.png) | ![书签目录和重复预览](docs/images/bookmark-tree.png) | ![逐页选择分享字段](docs/images/collection-export.png) |

**TabStitch Skill** 是可选的独立下载。将 [Skill ZIP](https://github.com/DragonTeng/TabStitch/releases/download/v3.5.0/TabStitch-Skill-v1.0.0.zip) 解压到 `~/.codex/skills/`，确认存在 `tabstitch/SKILL.md`。在新会话中附上「导出给 AI」的研究文件，输入「`$tabstitch` 按主题整理资料并列出待核实的问题」。[使用指南](docs/collections-and-skill.md)

The optional [Skill](README-EN.md#tabstitch-skill) accepts research exports, legacy tab group JSON and URL lists. Use it with an agent for source-based reports and incremental updates.

## AI 整理 · AI organization

- [增量分析](README-ZH.md#增量分析) 默认开启。刷新后可看到本次要分析的页面数，没有变化时不请求模型。[查看示例](docs/images/incremental.png)
- [撤销上次整理](README-ZH.md#撤销上次整理) 可预览并恢复最近一次执行的建议。关闭的页面只能重新打开原网址。[查看示例](docs/images/undo.png)

[Incremental analysis](README-EN.md#incremental-analysis) skips model requests when nothing has changed. [Undo the last batch](README-EN.md#undo-the-last-batch) lets you review and reverse the most recent set of applied suggestions.

## 快速开始

1. 下载并解压 [TabStitch-v3.6.0.zip](https://github.com/DragonTeng/TabStitch/releases/download/v3.6.0/TabStitch-v3.6.0.zip)，或使用下方 Git 命令克隆项目。无需构建。
2. 打开 `edge://extensions/` 或 `chrome://extensions/`，开启**开发人员模式**，点击**加载解压缩的扩展**，选择包含 `manifest.json` 的目录。
3. 在同一窗口打开同一网站的两个未分组网页，点击工具栏上的 TabStitch 图标。选择 **AI 整理 → 整理未分组 → 按网站 → 生成本地建议**。
4. 在**建议**页检查标签和组名，点击**执行所选**。已安装的用户更新源码后，在扩展管理页重新加载即可。

## Quick start

```bash
git clone https://github.com/DragonTeng/TabStitch.git
```

1. Extract [TabStitch-v3.6.0.zip](https://github.com/DragonTeng/TabStitch/releases/download/v3.6.0/TabStitch-v3.6.0.zip) or clone the repository. No build step is required.
2. Open `edge://extensions/` or `chrome://extensions/`, enable **Developer mode**, choose **Load unpacked** and select the directory containing `manifest.json`.
3. Open two ungrouped pages with the same hostname in one window. In the TabStitch panel, choose **AI 整理 → 整理未分组 → 按网站 → 生成本地建议**.
4. Review the proposed group, edit its name if needed and click **执行所选** to apply the selected actions.

## 数据与权限 · Data and permissions

在线分析前可预览发送给服务商的提示词。导出标签组会把完整网址复制到剪贴板。详见[数据与权限](README-ZH.md#数据与权限)。

Review the prompt before online analysis. Group exports copy full URLs to the clipboard. See [data and permissions](README-EN.md#data-and-permissions).

## 开发 · Development

[资料集与 Skill v1.0.0 使用指南](docs/collections-and-skill.md) · [产品探索计划](docs/exploration/README.md) · [Skill](skills/tabstitch/SKILL.md)

[开发与测试](README-ZH.md#开发与测试) · [Development and testing](README-EN.md#development-and-testing)

```bash
node --test
```
