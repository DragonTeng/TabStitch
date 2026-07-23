# TabStitch

> AI-powered browser tab management extension for Microsoft Edge & Chrome.  
> AI 驱动的浏览器标签管理扩展，适用于 Microsoft Edge 和 Chrome。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Browser: Edge](https://img.shields.io/badge/Browser-Edge-blue.svg)](https://www.microsoft.com/edge)
[![Manifest: V3](https://img.shields.io/badge/Manifest-V3-green.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)

---

## Features | 功能

- **AI Tab Grouping** — Analyzes open tabs and suggests merging, closing, or creating new tab groups using your preferred AI model.  
  **AI 智能分组** — 使用你选择的 AI 模型分析打开的标签页，建议合并、关闭或创建新标签组。

- **Duplicate Tab Detection** — Automatically detects duplicate tabs by URL and offers one-click cleanup (keeps one copy per URL).  
  **重复标签检测** — 自动按 URL 检测重复标签，一键清理（每个 URL 保留一个）。

- **Cross-Workspace Migration** — Export tab groups to clipboard, switch Edge Workspaces, and import them back. A semi-automatic workaround for the lack of a Workspaces API.  
  **跨工作区迁移** — 导出标签组到剪贴板，切换 Edge 工作区后导入。在没有 Workspaces API 限制下的半自动方案。

- **Sidebar Mode** — Runs as a persistent sidebar (Edge Side Panel), staying open while you browse for continuous operation.  
  **侧边栏模式** — 以常驻侧边栏运行（Edge Side Panel），浏览网页时保持打开，方便连续操作。

- **Multi-AI Provider Support** — Supports DeepSeek, Kimi (Moonshot), Qwen (Alibaba), OpenAI (GPT-5.4/5.5/5.6), and any OpenAI-compatible API proxy. Multiple configurations with aliases.  
  **多 AI 厂商支持** — 支持 DeepSeek、Kimi（月之暗面）、通义千问、OpenAI（GPT-5.4/5.5/5.6）及任何 OpenAI 兼容的 API 中转站。多配置管理，别名切换。

- **Debug Panel** — View the full AI prompt and raw API response for troubleshooting.  
  **调试面板** — 可查看完整的 AI 提示词和原始 API 回复，方便排查问题。

---

## Install | 安装

### From Source (Developer Mode) | 从源码安装（开发者模式）

1. Download or clone this repository.  
   下载或克隆本仓库。
2. Open `edge://extensions/` (Edge) or `chrome://extensions/` (Chrome).  
   打开 `edge://extensions/`（Edge）或 `chrome://extensions/`（Chrome）。
3. Enable **Developer mode** (top right toggle).  
   开启右上角的**开发者模式**。
4. Click **Load unpacked** and select the `TabStitch` folder.  
   点击**加载已解压的扩展**，选择 `TabStitch` 文件夹。
5. Pin TabStitch to your toolbar for quick access.  
   将 TabStitch 固定到工具栏方便使用。

---

## Usage | 使用方法

### Step 1: Scan Tabs | 扫描标签

Click the TabStitch icon to open the sidebar. Tabs are auto-scanned on open. You can also click **"Scan Current Tabs"** to refresh.  
点击 TabStitch 图标打开侧边栏，打开时自动扫描标签。也可点击**"扫描当前标签"**刷新。

- **Tab Groups** — Shows currently open tab groups (collapsed by default).  
  **已有标签组** — 显示当前已打开的标签组（默认折叠）。
- **Ungrouped Tabs** — Shows tabs not in any group (collapsed by default).  
  **未分组标签** — 显示不属于任何标签组的标签（默认折叠）。
- **Duplicate Tabs** — Appears when duplicates are detected, with a one-click cleanup button.  
  **重复标签** — 检测到重复时显示，提供一键清理按钮。

### Step 2: AI Analysis | AI 分析

1. Open **AI Settings** and configure your AI provider:  
   打开**AI 设置**，配置你的 AI 服务商：
   - Select a provider (DeepSeek / Kimi / Qwen / OpenAI / Custom)  
     选择服务商（DeepSeek / Kimi / 通义千问 / OpenAI / 自定义）
   - Enter your API Key  
     输入 API Key
   - Select or manually type a model name  
     选择或手动输入模型名
   - If using a proxy/relay (中转站), enter the API address — the path `/v1/chat/completions` is auto-appended  
     如果使用中转站，填写 API 地址 — 路径 `/v1/chat/completions` 会自动补全
2. Click **Save** and give it an alias for easy switching.  
   点击**保存**，设置别名方便切换。
3. Click **"AI Analyze"** to get suggestions.  
   点击**"AI 分析"**获取建议。
4. Review the suggested actions (move / close / new group) with reasons.  
   查看建议操作（合并 / 关闭 / 新建组）及理由。

### Step 3: Execute Actions | 执行建议

Click **"Execute All"** to apply all suggestions, or execute individual actions.  
点击**"全部执行"**应用所有建议，或逐条执行。

### Cross-Workspace Migration | 跨工作区迁移

1. Click **Export** on any tab group card — group data is copied to clipboard as JSON.  
   在标签组卡片上点击**导出** — 标签组数据以 JSON 复制到剪贴板。
2. Switch to another Edge Workspace.  
   切换到另一个 Edge 工作区。
3. Click **"Import Tab Group"** — paste clipboard data, preview, and import.  
   点击**"导入标签组"** — 粘贴剪贴板数据，预览后导入。

---

## Supported AI Providers | 支持的 AI 服务商

| Provider | Models | API URL | Key URL |
|---|---|---|---|
| DeepSeek | deepseek-chat, deepseek-reasoner | api.deepseek.com | platform.deepseek.com/api_keys |
| Kimi (Moonshot) | moonshot-v1-8k/32k/128k | api.moonshot.cn | platform.moonshot.cn |
| Qwen (Alibaba) | qwen-turbo, qwen-plus, qwen-max | dashscope.aliyuncs.com | dashscope.console.aliyun.com |
| OpenAI | gpt-5.6, gpt-5.5, gpt-5.4, gpt-4o, etc. | api.openai.com | platform.openai.com/api-keys |
| Custom | Any OpenAI-compatible model | Your proxy URL | — |

> All providers support manual model name input and proxy/relay addresses.  
> 所有服务商均支持手动输入模型名和中转站地址。

---

## Tech Stack | 技术栈

- **Manifest V3** — Chrome Extension Platform  
- **Side Panel API** — Persistent sidebar (`chrome.sidePanel`)  
- **Tabs API** — Tab querying and manipulation (`chrome.tabs`)  
- **Tab Groups API** — Group management (`chrome.tabGroups`)  
- **Storage API** — Local persistence for AI configs (`chrome.storage.local`)  
- **Clipboard API** — Export/import tab groups (`navigator.clipboard`)  
- **OpenAI-compatible API** — Standardized AI integration via `fetch`  

---

## Project Structure | 项目结构

```
TabStitch/
├── manifest.json      # Extension manifest (V3)
├── sidepanel.html     # Sidebar UI structure
├── sidepanel.js       # All extension logic
├── icon.png           # Extension icon
├── LICENSE            # MIT License
├── README.md          # This file
└── .gitignore         # Git ignore rules
```

---

## Development | 开发

No build step required — TabStitch uses vanilla HTML/CSS/JS.  
无需构建步骤 — TabStitch 使用纯 HTML/CSS/JS。

1. Clone the repo.  
   克隆仓库。
2. Make changes to `sidepanel.html` / `sidepanel.js`.  
   修改 `sidepanel.html` / `sidepanel.js`。
3. Reload the extension in `edge://extensions/`.  
   在 `edge://extensions/` 中重新加载扩展。
4. Test and iterate.  
   测试并迭代。

---

## Limitations | 已知限制

- **Edge Workspaces API** — There is no public extension API for Edge Workspaces. TabStitch can only access tabs in the currently active workspace. Cross-workspace migration is handled via clipboard export/import.  
  **Edge 工作区 API** — Edge Workspaces 没有公开的扩展 API。TabStitch 只能访问当前活动工作区中的标签。跨工作区迁移通过剪贴板导出/导入实现。

- **AI Response Variability** — Different AI models may return varying JSON formats. TabStitch includes robust parsing with fallbacks, but occasional parsing failures may occur with less capable models.  
  **AI 响应差异** — 不同 AI 模型可能返回不同的 JSON 格式。TabStitch 包含容错解析机制，但能力较弱的模型偶尔可能解析失败。

---

## License | 许可证

[MIT](LICENSE) — © 2026 DragonTeng

---

## Contributing | 贡献

Issues and pull requests are welcome!  
欢迎提交 Issue 和 Pull Request！
