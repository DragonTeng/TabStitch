# TabStitch

[下载 v3.4.0 · Download ZIP](https://github.com/DragonTeng/TabStitch/releases/download/v3.4.0/TabStitch-v3.4.0.zip) · [更新日志 · Changelog](CHANGELOG.md) · [GitHub Releases](https://github.com/DragonTeng/TabStitch/releases)

在 Edge 或 Chrome 侧栏中搜索标签、清理重复页、整理分组。**按网站分组无需 API Key**。也可以让 AI 按项目或用途提出建议，预览后再执行。

Search tabs, review duplicates and organize groups in the Edge or Chrome side panel. Group by hostname locally without a key, or use an AI provider to suggest groups by project or purpose.

[中文使用指南](README-ZH.md) · [English guide](README-EN.md) · [故障排查](README-ZH.md#常见问题) · [Troubleshooting](README-EN.md#troubleshooting) · [MIT](LICENSE)

| 标签总览 · Overview | AI 分析 · Analysis | 建议 · Review |
| :---: | :---: | :---: |
| ![搜索标签、网址或组名](docs/images/overview.png) | ![选择窗口和分组方式](docs/images/analysis.png) | ![查看目标组并勾选要执行的建议](docs/images/ai-results.png) |

截图使用测试页面和模拟建议。Screenshots use sample tabs and simulated suggestions.

## 3.4.0 新功能 · What's new

- [增量分析](README-ZH.md#增量分析) 默认开启。刷新后可看到本次要分析的页面数，没有变化时不请求模型。[查看示例](docs/images/incremental.png)
- [撤销上次整理](README-ZH.md#撤销上次整理) 可预览并恢复最近一次执行的建议。关闭的页面只能重新打开原网址。[查看示例](docs/images/undo.png)

[Incremental analysis](README-EN.md#incremental-analysis) skips model requests when nothing has changed. [Undo the last batch](README-EN.md#undo-the-last-batch) lets you review and reverse the most recent set of applied suggestions.

## 快速开始

1. 下载并解压 [TabStitch-v3.4.0.zip](https://github.com/DragonTeng/TabStitch/releases/download/v3.4.0/TabStitch-v3.4.0.zip)，或使用下方 Git 命令克隆项目。无需构建。
2. 打开 `edge://extensions/` 或 `chrome://extensions/`，开启**开发人员模式**，点击**加载解压缩的扩展**，选择包含 `manifest.json` 的目录。
3. 在同一窗口打开同一网站的两个未分组网页，点击工具栏上的 TabStitch 图标。选择 **AI 整理 → 整理未分组 → 按网站 → 生成本地建议**。
4. 在**建议**页检查标签和组名，点击**执行所选**。已安装的用户更新源码后，在扩展管理页重新加载即可。

## Quick start

```bash
git clone https://github.com/DragonTeng/TabStitch.git
```

1. Extract [TabStitch-v3.4.0.zip](https://github.com/DragonTeng/TabStitch/releases/download/v3.4.0/TabStitch-v3.4.0.zip) or clone the repository. No build step is required.
2. Open `edge://extensions/` or `chrome://extensions/`, enable **Developer mode**, choose **Load unpacked** and select the directory containing `manifest.json`.
3. Open two ungrouped pages with the same hostname in one window. In the TabStitch panel, choose **AI 整理 → 整理未分组 → 按网站 → 生成本地建议**.
4. Review the proposed group, edit its name if needed and click **执行所选** to apply the selected actions.

## 数据与权限 · Data and permissions

在线分析前可预览发送给服务商的提示词。导出标签组会把完整网址复制到剪贴板。详见[数据与权限](README-ZH.md#数据与权限)。

Review the prompt before online analysis. Group exports copy full URLs to the clipboard. See [data and permissions](README-EN.md#data-and-permissions).

## 开发 · Development

[开发与测试](README-ZH.md#开发与测试) · [Development and testing](README-EN.md#development-and-testing)

```bash
node --test
```
