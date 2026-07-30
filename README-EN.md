# TabStitch

> AI-powered browser tab management extension for Microsoft Edge & Chrome.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Browser: Edge](https://img.shields.io/badge/Browser-Edge-blue.svg)](https://www.microsoft.com/edge)
[![Browser: Chrome](https://img.shields.io/badge/Browser-Chrome-green.svg)](https://www.google.com/chrome)
[![Manifest: V3](https://img.shields.io/badge/Manifest-V3-green.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Version: 3.2.1](https://img.shields.io/badge/Version-3.2.1-purple.svg)]()

**English** | [中文](README-ZH.md)

---

## Table of Contents

- [Features](#features)
- [Install](#install)
- [Usage Guide](#usage-guide)
- [AI Configuration](#ai-configuration)
- [Supported AI Providers](#supported-ai-providers)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Limitations](#limitations)
- [License](#license)

---

## Features

### Tab Scanning & Management
- **Auto Scan** — Automatically scans all open tabs on launch, categorizing them into grouped / ungrouped / internal pages
- **Clickable Tabs** — Every tab in the scan results is clickable to jump directly to it
- **Tab Deletion** — Delete individual tabs directly from the scan results (grouped, ungrouped, and duplicate tabs)
- **Tab Group Operations** — Ungroup (return tabs to ungrouped) or delete an entire tab group (with confirmation dialog)
- **Batch Operations** — Select all tab groups and batch ungroup or batch delete (with confirmation)
- **Expand/Collapse** — Each tab group shows 3 tabs by default with expand/collapse; each window shows 3 groups by default with pagination
- **Window Separation** — Groups tabs by windowId in multi-window scenarios, with custom window alias support
- **Tab Count Breakdown** — Shows total / grouped / ungrouped / internal page counts with explanatory tooltip

### AI Analysis
- **Analyze & Merge Tabs** — AI analyzes ungrouped tabs and suggests grouping, closing, or moving actions with reasons
- **Analyze Mergeable Groups** — AI examines existing tab groups and identifies similar/duplicate groups that can be merged
- **AI Grouping Rules** — Choose how AI groups tabs: by domain, by function, AI-decided, or custom rules
- **Prompt Template Editing** — View and customize both the tab analysis prompt and the group merge analysis prompt
- **Conflict Resolution** — Automatically filters logically conflicting merge suggestions (a group can't be both source and target)

### Suggestion Execution
- **Unified Suggestion Display** — Tab suggestions and group merge suggestions shown in one unified panel with combined statistics
- **Individual or Batch Execution** — Execute suggestions one by one or all at once (includes both tab actions and group merges)
- **Clickable Tab Links** — Each suggested tab is clickable to jump to it before executing

### Cross-Workspace Migration
- **Multi-Select Export** — Select multiple tab groups and export them together as JSON to clipboard
- **Batch Import** — Paste exported JSON (single or multiple groups), preview, and import in one click

### Other Features
- **Duplicate Tab Detection** — Automatically detects duplicate tabs by URL. Each duplicate tab is clickable to jump and individually deletable
- **Sidebar Mode** — Runs as a persistent Edge/Chrome Side Panel, staying open while you browse
- **Multi-AI Provider Support** — Supports DeepSeek, Kimi, Qwen, OpenAI, and any OpenAI-compatible API proxy
- **Debug Panel** — View the full AI prompt and raw API response for troubleshooting
- **API URL Suffix Preview** — Visual indicator shows the auto-appended `/v1/chat/completions` path as you type

---

## Install

### Method 1: From ZIP Package

1. Get the `TabStitch-v3.2.1.zip` file
2. Unzip it to any folder on your computer
3. Open `edge://extensions/` in Microsoft Edge (or `chrome://extensions/` in Google Chrome)
4. Enable **Developer mode** (toggle in the bottom left or top right)
5. Click **Load unpacked** and select the unzipped folder
6. Pin TabStitch to your toolbar for quick access

### Method 2: From Source (Git Clone)

```bash
git clone https://github.com/DragonTeng/TabStitch.git
```

Then follow steps 3-6 from Method 1, selecting the cloned `TabStitch` folder.

---

## Usage Guide

### Step 1: Scan Tabs

Click the TabStitch icon in the toolbar to open the sidebar. Tabs are auto-scanned on open.

**Scan results include:**

| Section | Description |
|---------|-------------|
| Tab Groups | All currently open tab groups, organized by window. Each window shows 3 groups by default (expandable). Each group shows 3 tabs (expandable), with click-to-jump, delete tab, ungroup, and delete group actions |
| Ungrouped Tabs | Tabs not in any group, with window badge. Each is clickable to jump and has a delete button |
| Duplicate Tabs | Appears when duplicate URLs are detected. Each duplicate tab is clickable to jump and individually deletable. Also supports one-click cleanup |

> **About tab counts:** Total = Grouped + Ungrouped + Internal Pages. Internal pages (edge://, chrome://, extension pages) are excluded from AI analysis.

**Tab group card actions:**
- **🔗 Click tab title** — Jump to that tab
- **✕ (red)** — Delete that individual tab
- **🔓 Ungroup** — Remove the group; tabs return to ungrouped
- **🗑️ Delete** — Close all tabs in this group (requires confirmation)
- **📤 Export** — Export this group to clipboard
- **☑ Checkbox** — Select for batch operations

**Batch operation bar:**
- **☑ Select All** — Select/deselect all tab groups
- **🔓 Ungroup** — Batch ungroup selected tab groups
- **🗑️ Delete** — Batch delete all tabs in selected groups (requires confirmation)
- **📤 Export** — Batch export selected groups to clipboard

### Step 2: AI Analysis

#### 2.1 Configure AI

1. Click the **"2. AI Analysis"** step pill at the top
2. Expand **⚙️ AI Settings** at the bottom
3. Select an AI provider and enter your API Key
4. Select a model from the dropdown or type a custom model name
5. If using a proxy/relay, enter the API address — the suffix badge shows what path will be auto-appended
6. Click **💾 Save** and give it an alias

> The API URL input has a live suffix preview:
> - Empty or normal URL → shows `/v1/chat/completions` (grey)
> - URL ending with `/v1` → shows `/chat/completions` (green)
> - URL with full path → suffix hidden, shows "✓"

#### 2.2 Choose Grouping Rules

In the **📋 Grouping Rules** panel, select how AI should group tabs:

| Rule | Description |
|------|-------------|
| 🌐 By Domain | Group tabs by the same website/domain |
| 🧩 By Function | Group by functional purpose (email, coding, social, shopping, etc.) |
| 🤖 AI Decides | Let AI decide based on all factors (default) |
| ✏️ Custom | Type your own grouping criteria |

Click **💾 Save Rule** to persist your choice.

#### 2.3 Run Analysis

- **⚡ Analyze & Merge Tabs** — Analyzes ungrouped tabs and suggests grouping actions
- **🔍 Analyze Mergeable Groups** — Examines existing tab groups and finds similar ones to merge

> You can run both analyses. Results accumulate in Step 3.

#### 2.4 Prompt Templates

Expand **📝 Prompt Templates** to view and edit:
- **Tab Merge Prompt Template** — Controls how AI analyzes ungrouped tabs. Uses `{{EXISTING_GROUPS}}` and `{{UNGROUPED_TABS}}` placeholders
- **Group Merge Prompt Template** — Controls how AI finds mergeable groups. Uses `{{EXISTING_GROUPS}}` placeholder

Click **💾 Save Template** to persist, or **↩️ Reset to Default** to reset.

### Step 3: Execute Suggestions

The unified suggestion panel shows:
- **Top stats bar** — Total suggestion count with breakdown (e.g., "8 suggestions | 📋 Tabs 5 | 🔗 Merges 3")
- **Tab Suggestions** — AI grouping suggestions (move / close / new group) with reasons
- **Group Merge Suggestions** — Merge suggestions showing source → target with one-click merge

**Execution options:**
- **⚡ Execute All** — Executes all tab suggestions AND all merge suggestions in sequence
- **Individual execute** — Click the button on each suggestion card
- **🔗 One-click merge** — On each merge suggestion, merges source group into target group

### Cross-Workspace Migration

1. In the scan results, select tab groups via checkboxes (or click **Select All**)
2. Click **📤 Batch Export Selected** — all selected groups are copied to clipboard as JSON
3. You can also export a single group by clicking its **📤 Export** button
4. Switch to another Edge Workspace or window
5. Click **📥 Import Tab Group (from Clipboard)**
6. Preview the data, enter group names if needed, click import

---

## AI Configuration

### Quick Start with DeepSeek

1. Get an API Key from [platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys)
2. In TabStitch → AI Settings → Provider: select **DeepSeek**
3. Paste your API Key, select model `deepseek-chat` (DeepSeek-V3)
4. Click Save. You're ready to analyze!

### Using a Proxy/Relay

1. In AI Settings, select any provider (or **Custom**)
2. In the **API Address** field, enter your proxy domain (e.g., `https://your-proxy.com`)
3. The suffix badge shows what path will be appended — no need to type it manually
4. Enter your proxy API Key and model name

### Multiple Configurations

- Create multiple AI configs with different aliases (e.g., "My DeepSeek", "GPT-5.6 Proxy")
- Switch between them via the config dropdown

---

## Supported AI Providers

| Provider | Models | Default | Key URL |
|----------|--------|---------|---------|
| DeepSeek | deepseek-chat (V3), deepseek-reasoner (R1) | deepseek-chat | platform.deepseek.com/api_keys |
| Kimi (Moonshot) | moonshot-v1-8k/32k/128k | moonshot-v1-8k | platform.moonshot.cn |
| Qwen (Alibaba) | qwen-turbo, qwen-plus, qwen-max | qwen-turbo | dashscope.console.aliyun.com |
| OpenAI | gpt-5.6, gpt-5.6-terra, gpt-5.6-luna, gpt-5.5, gpt-5.4, gpt-5.4-mini, gpt-4o | gpt-5.6 | platform.openai.com/api-keys |
| Custom | Any OpenAI-compatible model | — | — |

> All providers support manual model name input and proxy/relay addresses.

---

## Tech Stack

- **Manifest V3** — Chrome Extension Platform
- **Side Panel API** — Persistent sidebar (`chrome.sidePanel`)
- **Tabs API** — Tab querying, activation, and deletion (`chrome.tabs`)
- **Tab Groups API** — Group management, ungroup, merge (`chrome.tabGroups`, `chrome.tabs.group`)
- **Storage API** — Local persistence for AI configs, prompt templates, grouping rules, window aliases (`chrome.storage.local`)
- **Clipboard API** — Export/import tab groups (`navigator.clipboard`)
- **OpenAI-compatible API** — Standardized AI integration via `fetch`

---

## Project Structure

```
TabStitch/
├── manifest.json      # Extension manifest (V3)
├── background.js      # Service worker (side panel open-on-click for Chrome)
├── sidepanel.html     # Sidebar UI structure + CSS
├── sidepanel.js       # All extension logic
├── icon.png           # Extension icon
├── LICENSE            # MIT License
├── README-ZH.md       # Chinese documentation
├── README-EN.md       # English documentation
└── .gitignore         # Git ignore rules
```

---

## Development

No build step required — TabStitch uses vanilla HTML/CSS/JS.

```bash
# Clone the repo
git clone https://github.com/DragonTeng/TabStitch.git

# Make changes to sidepanel.html / sidepanel.js

# Reload in Edge: edge://extensions/ → click refresh icon on TabStitch card
# Reload in Chrome: chrome://extensions/ → click refresh icon on TabStitch card
```

---

## Limitations

- **Edge Workspaces API** — No public extension API for Edge Workspaces. TabStitch can only access tabs in the currently active workspace. Cross-workspace migration is handled via clipboard export/import.
- **AI Response Variability** — Different AI models may return varying JSON formats. TabStitch includes robust parsing with fallbacks, but occasional parsing failures may occur with less capable models.
- **Merge Conflict Filtering** — While TabStitch automatically filters logically conflicting merge suggestions, AI may occasionally suggest suboptimal groupings. Always review before executing.

---

## License

[MIT](LICENSE) — © 2026 DragonTeng

---

## Contributing

Issues and pull requests are welcome!

- GitHub: [DragonTeng/TabStitch](https://github.com/DragonTeng/TabStitch)
