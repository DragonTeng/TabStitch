# TabStitch

> AI-powered browser tab management extension for Microsoft Edge & Chrome.  
> AI 驱动的浏览器标签管理扩展，适用于 Microsoft Edge 和 Chrome。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Browser: Edge](https://img.shields.io/badge/Browser-Edge-blue.svg)](https://www.microsoft.com/edge)
[![Browser: Chrome](https://img.shields.io/badge/Browser-Chrome-green.svg)](https://www.google.com/chrome)
[![Manifest: V3](https://img.shields.io/badge/Manifest-V3-green.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Version: 3.1](https://img.shields.io/badge/Version-3.1-purple.svg)]()

---

## Table of Contents | 目录

- [Features | 功能总览](#features--功能总览)
- [Install | 安装方法](#install--安装方法)
- [Usage Guide | 使用指南](#usage-guide--使用指南)
- [AI Configuration | AI 配置](#ai-configuration--ai-配置)
- [Supported AI Providers | 支持的 AI 服务商](#supported-ai-providers--支持的-ai-服务商)
- [Tech Stack | 技术栈](#tech-stack--技术栈)
- [Project Structure | 项目结构](#project-structure--项目结构)
- [Limitations | 已知限制](#limitations--已知限制)
- [License | 许可证](#license--许可证)

---

## Features | 功能总览

### Tab Scanning & Management | 标签扫描与管理
- **Auto Scan** — Automatically scans all open tabs on launch, categorizing them into grouped / ungrouped / internal pages.  
  **自动扫描** — 启动时自动扫描所有打开的标签页，分类为已分组 / 未分组 / 内部页面。
- **Clickable Tabs** — Every tab in the scan results is clickable to jump directly to it.  
  **可点击跳转** — 扫描结果中的每个标签页均可点击直接跳转。
- **Tab Deletion** — Delete individual tabs directly from the scan results (both grouped and ungrouped).  
  **标签删除** — 可直接从扫描结果中删除单个标签页（已分组和未分组均可）。
- **Tab Group Operations** — Ungroup (return tabs to ungrouped) or delete an entire tab group (with confirmation dialog).  
  **标签组操作** — 取消组合（标签回归未分组）或删除整个标签组（带确认弹窗）。
- **Expand/Collapse** — Tab groups show 3 tabs by default with expand/collapse; group list shows 5 groups by default with pagination.  
  **展开/折叠** — 标签组默认显示 3 个标签可展开；标签组列表默认显示 5 个可分页展开。
- **Tab Count Breakdown** — Shows total / grouped / ungrouped / internal page counts with explanatory tooltip.  
  **标签计数分类** — 显示总数 / 已分组 / 未分组 / 内部页面，附说明提示。

### AI Analysis | AI 分析
- **Analyze & Merge Tabs** — AI analyzes ungrouped tabs and suggests grouping, closing, or moving actions with reasons.  
  **分析并合并标签页** — AI 分析未分组标签，建议分组、关闭或移动操作及理由。
- **Analyze Mergeable Groups** — AI examines existing tab groups and identifies similar/duplicate groups that can be merged.  
  **分析可合并标签组** — AI 检查已有标签组，识别可合并的相似/重复标签组。
- **AI Grouping Rules** — Choose how AI groups tabs: by domain, by function, AI-decided, or custom rules.  
  **AI 分组规则** — 选择 AI 分组方式：按域名、按功能、AI 自主决定或自定义规则。
- **Prompt Template Editing** — View and customize both the tab analysis prompt and the group merge analysis prompt.  
  **提示词模板编辑** — 可查看和自定义标签页分析提示词和标签组合并分析提示词。
- **Conflict Resolution** — Automatically filters logically conflicting merge suggestions (a group can't be both source and target).  
  **冲突解决** — 自动过滤逻辑冲突的合并建议（同一标签组不能同时作为源和目标）。

### Suggestion Execution | 建议执行
- **Unified Suggestion Display** — Tab suggestions and group merge suggestions shown in one unified panel with combined statistics.  
  **统一建议展示** — 标签页建议和标签组合并建议在统一面板展示，附合计统计。
- **Individual or Batch Execution** — Execute suggestions one by one or all at once (includes both tab actions and group merges).  
  **逐条或批量执行** — 逐条执行或一键全部执行（同时包含标签页操作和标签组合并）。
- **Clickable Tab Links** — Each suggested tab is clickable to jump to it before executing.  
  **可点击标签链接** — 每条建议中的标签页可点击跳转后再决定是否执行。

### Cross-Workspace Migration | 跨工作区迁移
- **Multi-Select Export** — Select multiple tab groups and export them together as JSON to clipboard.  
  **多选导出** — 选择多个标签组，一起导出为 JSON 到剪贴板。
- **Batch Import** — Paste exported JSON (single or multiple groups), preview, and import in one click.  
  **批量导入** — 粘贴导出的 JSON（单个或多个标签组），预览后一键导入。

### Other Features | 其他功能
- **Duplicate Tab Detection** — Automatically detects duplicate tabs by URL with one-click cleanup.  
  **重复标签检测** — 自动按 URL 检测重复标签，一键清理。
- **Sidebar Mode** — Runs as a persistent Edge Side Panel, staying open while you browse.  
  **侧边栏模式** — 以常驻侧边栏运行，浏览网页时保持打开。
- **Multi-AI Provider Support** — Supports DeepSeek, Kimi, Qwen, OpenAI, and any OpenAI-compatible API proxy.  
  **多 AI 厂商支持** — 支持 DeepSeek、Kimi、通义千问、OpenAI 及任何 OpenAI 兼容的 API 中转站。
- **Debug Panel** — View the full AI prompt and raw API response for troubleshooting.  
  **调试面板** — 可查看完整的 AI 提示词和原始 API 回复。
- **API URL Suffix Preview** — Visual indicator shows the auto-appended `/v1/chat/completions` path as you type.  
  **API 地址路径预览** — 输入时实时显示自动补全的 `/v1/chat/completions` 路径。

---

## Install | 安装方法

### Method 1: From ZIP Package | 方式一：从 ZIP 包安装

1. Get the `TabStitch-v3.1.0.zip` file.  
   获取 `TabStitch-v3.1.0.zip` 文件。
2. Unzip it to any folder on your computer.  
   解压到电脑上任意文件夹。
3. Open `edge://extensions/` in Microsoft Edge.  
   在 Microsoft Edge 中打开 `edge://extensions/`。
4. Enable **Developer mode** (toggle in the bottom left or top right).  
   开启**开发人员模式**（左下角或右上角开关）。
5. Click **Load unpacked** and select the unzipped folder.  
   点击**加载解压缩的扩展**，选择解压后的文件夹。
6. Pin TabStitch to your toolbar for quick access.  
   将 TabStitch 固定到工具栏方便使用。

### Method 2: From Source (Git Clone) | 方式二：从源码安装（Git 克隆）

```bash
git clone https://github.com/DragonTeng/TabStitch.git
```

Then follow steps 3-6 from Method 1, selecting the cloned `TabStitch` folder.  
然后按方式一的步骤 3-6 操作，选择克隆的 `TabStitch` 文件夹。

---

## Usage Guide | 使用指南

### Step 1: Scan Tabs | 第一步：扫描标签

Click the TabStitch icon in the toolbar to open the sidebar. Tabs are auto-scanned on open.  
点击工具栏中的 TabStitch 图标打开侧边栏，打开时会自动扫描标签。

**Scan results include:**  
**扫描结果包含：**

| Section | Description |
|---------|-------------|
| 已有标签组 | All currently open tab groups. Each shows 3 tabs (expandable), with click-to-jump, delete tab, ungroup, and delete group actions. |
| 未分组标签 | Tabs not in any group. Each is clickable to jump and has a delete button. |
| 重复标签 | Appears when duplicate URLs are detected. One-click cleanup keeps one tab per URL. |

> **About tab counts:** Total = Grouped + Ungrouped + Internal Pages. Internal pages (edge://, chrome://, extension pages) are excluded from AI analysis.  
> **关于标签计数：** 总数 = 已分组 + 未分组 + 内部页面。内部页面（edge://、chrome://、扩展页面）不计入 AI 分析。

**Tab group card actions:**  
**标签组卡片操作：**

- **🔗 Click tab title** — Jump to that tab  
  **🔗 点击标签标题** — 跳转到该标签页
- **✕ (red)** — Delete that individual tab  
  **✕ (红色)** — 删除该单个标签页
- **🔓 Ungroup** — Remove the group; tabs return to ungrouped  
  **🔓 取消组合** — 解散标签组；标签回归未分组
- **🗑️ Delete** — Close all tabs in this group (requires confirmation)  
  **🗑️ 删除** — 关闭该组所有标签页（需确认）
- **📤 Export** — Export this group to clipboard  
  **📤 导出** — 导出该标签组到剪贴板
- **☑ Checkbox** — Select for batch export  
  **☑ 复选框** — 勾选用于批量导出

### Step 2: AI Analysis | 第二步：AI 分析

#### 2.1 Configure AI | 配置 AI

1. Click the **"2. AI 分析"** step pill at the top.  
   点击顶部的 **"2. AI 分析"** 步骤标签。
2. Expand **⚙️ AI 设置** at the bottom.  
   展开底部的 **⚙️ AI 设置**。
3. Select an AI provider and enter your API Key.  
   选择 AI 服务商并输入 API Key。
4. Select a model from the dropdown or type a custom model name.  
   从下拉列表选择模型或手动输入模型名。
5. If using a proxy/relay (中转站), enter the API address — the suffix badge shows what path will be auto-appended.  
   如果使用中转站，填写 API 地址 — 后缀标识会显示自动补全的路径。
6. Click **💾 保存** and give it an alias.  
   点击 **💾 保存** 并设置别名。

> The API URL input has a live suffix preview:  
> API 地址输入框有实时后缀预览：
> - Empty or normal URL → shows `/v1/chat/completions` (grey)  
>   空或普通 URL → 显示 `/v1/chat/completions`（灰色）
> - URL ending with `/v1` → shows `/chat/completions` (green)  
>   以 `/v1` 结尾 → 显示 `/chat/completions`（绿色）
> - URL with full path → suffix hidden, shows "✓"  
>   已含完整路径 → 后缀隐藏，显示 "✓"

#### 2.2 Choose Grouping Rules | 选择分组规则

In the **📋 分组规则** panel, select how AI should group tabs:  
在 **📋 分组规则** 面板中选择 AI 分组方式：

| Rule | Description |
|------|-------------|
| 🌐 按域名分组 | Group tabs by the same website/domain |
| 🧩 按功能分组 | Group by functional purpose (email, coding, social, shopping, etc.) |
| 🤖 AI 自主决定 | Let AI decide based on all factors (default) |
| ✏️ 自定义规则 | Type your own grouping criteria |

Click **💾 保存规则** to persist your choice.  
点击 **💾 保存规则** 保存选择。

#### 2.3 Run Analysis | 运行分析

- **⚡ 分析并合并标签页** — Analyzes ungrouped tabs and suggests grouping actions.  
  **⚡ 分析并合并标签页** — 分析未分组标签并建议分组操作。

- **🔍 分析可合并标签组** — Examines existing tab groups and finds similar ones to merge.  
  **🔍 分析可合并标签组** — 检查已有标签组并找出可合并的相似组。

> You can run both analyses. Results accumulate in Step 3.  
> 可以两个分析都运行，结果会同时保留在第三步。

#### 2.4 Prompt Templates | 提示词模板

Expand **📝 提示词模板** to view and edit:  
展开 **📝 提示词模板** 可查看和编辑：

- **合并标签页提示词模板** — Controls how AI analyzes ungrouped tabs. Uses `{{EXISTING_GROUPS}}` and `{{UNGROUPED_TABS}}` placeholders.  
  **合并标签页提示词模板** — 控制 AI 如何分析未分组标签。使用 `{{EXISTING_GROUPS}}` 和 `{{UNGROUPED_TABS}}` 占位符。

- **合并标签组提示词模板** — Controls how AI finds mergeable groups. Uses `{{EXISTING_GROUPS}}` placeholder.  
  **合并标签组提示词模板** — 控制 AI 如何寻找可合并标签组。使用 `{{EXISTING_GROUPS}}` 占位符。

Click **💾 保存模板** to persist, or **↩️ 恢复默认** to reset.  
点击 **💾 保存模板** 保存，或 **↩️ 恢复默认** 重置。

### Step 3: Execute Suggestions | 第三步：执行建议

The unified suggestion panel shows:  
统一建议面板显示：

- **Top stats bar** — Total suggestion count with breakdown (e.g., "8 条建议 | 📋 标签页 5 | 🔗 合并 3")  
  **顶部统计栏** — 总建议数及分类（如"8 条建议 | 📋 标签页 5 | 🔗 合并 3"）
- **标签页建议** — AI grouping suggestions (move / close / new group) with reasons  
  **标签页建议** — AI 分组建议（移动 / 关闭 / 新建组）及理由
- **标签组合并建议** — Merge suggestions showing source → target with one-click merge  
  **标签组合并建议** — 合并建议显示源 → 目标，可一键合并

**Execution options:**  
**执行方式：**

- **⚡ 全部执行** — Executes all tab suggestions AND all merge suggestions in sequence.  
  **⚡ 全部执行** — 依次执行所有标签页建议和所有合并建议。
- **Individual execute** — Click the button on each suggestion card.  
  **逐条执行** — 点击每条建议卡片上的按钮。
- **🔗 一键合并** — On each merge suggestion, merges source group into target group.  
  **🔗 一键合并** — 在每条合并建议上，将源标签组合并到目标标签组。

### Cross-Workspace Migration | 跨工作区迁移

1. In the scan results, select tab groups via checkboxes (or click **全选**).  
   在扫描结果中，通过复选框选择标签组（或点击 **全选**）。
2. Click **📤 批量导出选中** — all selected groups are copied to clipboard as JSON.  
   点击 **📤 批量导出选中** — 所有选中的标签组以 JSON 复制到剪贴板。
3. You can also export a single group by clicking its **📤 导出** button.  
   也可以点击单个标签组的 **📤 导出** 按钮导出。
4. Switch to another Edge Workspace or window.  
   切换到另一个 Edge 工作区或窗口。
5. Click **📥 导入标签组（从剪贴板）**.  
   点击 **📥 导入标签组（从剪贴板）**。
6. Preview the data, enter group names if needed, click import.  
   预览数据，按需输入组名，点击导入。

---

## AI Configuration | AI 配置

### Quick Start with DeepSeek | DeepSeek 快速开始

1. Get an API Key from [platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys).  
   从 [platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys) 获取 API Key。
2. In TabStitch → AI Settings → Provider: select **DeepSeek**.  
   在 TabStitch → AI 设置 → 服务商：选择 **DeepSeek**。
3. Paste your API Key, select model `deepseek-chat` (DeepSeek-V3).  
   粘贴 API Key，选择模型 `deepseek-chat`（DeepSeek-V3）。
4. Click Save. You're ready to analyze!  
   点击保存，即可开始分析！

### Using a Proxy/Relay (中转站) | 使用中转站

1. In AI Settings, select any provider (or **Custom**).  
   在 AI 设置中选择任意服务商（或 **自定义**）。
2. In the **API 地址** field, enter your proxy domain (e.g., `https://your-proxy.com`).  
   在 **API 地址** 输入框中填写中转站域名（如 `https://your-proxy.com`）。
3. The suffix badge shows what path will be appended — no need to type it manually.  
   后缀标识显示将补全的路径 — 无需手动输入。
4. Enter your proxy API Key and model name.  
   输入中转站 API Key 和模型名。

### Multiple Configurations | 多配置管理

- Create multiple AI configs with different aliases (e.g., "My DeepSeek", "GPT-5.6 Proxy").  
  创建多个 AI 配置并设置别名（如"我的 DeepSeek"、"GPT-5.6 中转"）。
- Switch between them via the config dropdown.  
  通过配置下拉列表切换。

---

## Supported AI Providers | 支持的 AI 服务商

| Provider | Models | Default | Key URL |
|----------|--------|---------|---------|
| DeepSeek | deepseek-chat (V3), deepseek-reasoner (R1) | deepseek-chat | platform.deepseek.com/api_keys |
| Kimi (Moonshot) | moonshot-v1-8k/32k/128k | moonshot-v1-8k | platform.moonshot.cn |
| Qwen (Alibaba) | qwen-turbo, qwen-plus, qwen-max | qwen-turbo | dashscope.console.aliyun.com |
| OpenAI | gpt-5.6, gpt-5.6-terra, gpt-5.6-luna, gpt-5.5, gpt-5.4, gpt-5.4-mini, gpt-4o | gpt-5.6 | platform.openai.com/api-keys |
| Custom | Any OpenAI-compatible model | — | — |

> All providers support manual model name input and proxy/relay addresses.  
> 所有服务商均支持手动输入模型名和中转站地址。

---

## Tech Stack | 技术栈

- **Manifest V3** — Chrome Extension Platform  
- **Side Panel API** — Persistent sidebar (`chrome.sidePanel`)  
- **Tabs API** — Tab querying, activation, and deletion (`chrome.tabs`)  
- **Tab Groups API** — Group management, ungroup, merge (`chrome.tabGroups`, `chrome.tabs.group`)  
- **Storage API** — Local persistence for AI configs, prompt templates, grouping rules (`chrome.storage.local`)  
- **Clipboard API** — Export/import tab groups (`navigator.clipboard`)  
- **OpenAI-compatible API** — Standardized AI integration via `fetch`  

---

## Project Structure | 项目结构

```
TabStitch/
├── manifest.json      # Extension manifest (V3)
├── background.js      # Service worker (side panel open-on-click for Chrome)
├── sidepanel.html     # Sidebar UI structure + CSS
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

```bash
# Clone the repo
git clone https://github.com/DragonTeng/TabStitch.git

# Make changes to sidepanel.html / sidepanel.js
# 修改 sidepanel.html / sidepanel.js

# Reload in Edge: edge://extensions/ → click refresh icon on TabStitch card
# 在 Edge 中重新加载：edge://extensions/ → 点击 TabStitch 卡片上的刷新图标
```

---

## Limitations | 已知限制

- **Edge Workspaces API** — No public extension API for Edge Workspaces. TabStitch can only access tabs in the currently active workspace. Cross-workspace migration is handled via clipboard export/import.  
  **Edge 工作区 API** — Edge Workspaces 没有公开的扩展 API。TabStitch 只能访问当前活动工作区中的标签。跨工作区迁移通过剪贴板导出/导入实现。

- **AI Response Variability** — Different AI models may return varying JSON formats. TabStitch includes robust parsing with fallbacks, but occasional parsing failures may occur with less capable models.  
  **AI 响应差异** — 不同 AI 模型可能返回不同的 JSON 格式。TabStitch 包含容错解析机制，但能力较弱的模型偶尔可能解析失败。

- **Merge Conflict Filtering** — While TabStitch automatically filters logically conflicting merge suggestions, AI may occasionally suggest suboptimal groupings. Always review before executing.  
  **合并冲突过滤** — 虽然 TabStitch 自动过滤逻辑冲突的合并建议，AI 偶尔可能建议不理想的分组。执行前请检查。

---

## License | 许可证

[MIT](LICENSE) — © 2026 DragonTeng

---

## Contributing | 贡献

Issues and pull requests are welcome!  
欢迎提交 Issue 和 Pull Request！

- GitHub: [DragonTeng/TabStitch](https://github.com/DragonTeng/TabStitch)
