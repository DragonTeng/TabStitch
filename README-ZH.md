# TabStitch

> AI 驱动的浏览器标签管理扩展，适用于 Microsoft Edge 和 Chrome。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Browser: Edge](https://img.shields.io/badge/Browser-Edge-blue.svg)](https://www.microsoft.com/edge)
[![Browser: Chrome](https://img.shields.io/badge/Browser-Chrome-green.svg)](https://www.google.com/chrome)
[![Manifest: V3](https://img.shields.io/badge/Manifest-V3-green.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Version: 3.2.1](https://img.shields.io/badge/Version-3.2.1-purple.svg)]()

[English](README-EN.md) | **中文**

---

## 目录

- [功能总览](#功能总览)
- [安装方法](#安装方法)
- [使用指南](#使用指南)
- [AI 配置](#ai-配置)
- [支持的 AI 服务商](#支持的-ai-服务商)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [已知限制](#已知限制)
- [许可证](#许可证)

---

## 功能总览

### 标签扫描与管理
- **自动扫描** — 启动时自动扫描所有打开的标签页，分类为已分组 / 未分组 / 内部页面
- **可点击跳转** — 扫描结果中的每个标签页均可点击直接跳转
- **标签删除** — 可直接从扫描结果中删除单个标签页（已分组、未分组和重复标签均可）
- **标签组操作** — 取消组合（标签回归未分组）或删除整个标签组（带确认弹窗）
- **批量操作** — 全选标签组后批量取消组合、批量删除（带二次确认）
- **展开/折叠** — 每个标签组默认显示 3 个标签可展开；每个窗口下默认显示 3 个标签组可分页
- **窗口区分** — 多窗口场景下按 windowId 分组展示，支持自定义窗口别名
- **标签计数分类** — 显示总数 / 已分组 / 未分组 / 内部页面，附说明提示

### AI 分析
- **分析并合并标签页** — AI 分析未分组标签，建议分组、关闭或移动操作及理由
- **分析可合并标签组** — AI 检查已有标签组，识别可合并的相似/重复标签组
- **AI 分组规则** — 选择 AI 分组方式：按域名、按功能、AI 自主决定或自定义规则
- **提示词模板编辑** — 可查看和自定义标签页分析提示词和标签组合并分析提示词
- **冲突解决** — 自动过滤逻辑冲突的合并建议（同一标签组不能同时作为源和目标）

### 建议执行
- **统一建议展示** — 标签页建议和标签组合并建议在统一面板展示，附合计统计
- **逐条或批量执行** — 逐条执行或一键全部执行（同时包含标签页操作和标签组合并）
- **可点击标签链接** — 每条建议中的标签页可点击跳转后再决定是否执行

### 跨工作区迁移
- **多选导出** — 选择多个标签组，一起导出为 JSON 到剪贴板
- **批量导入** — 粘贴导出的 JSON（单个或多个标签组），预览后一键导入

### 其他功能
- **重复标签检测** — 自动按 URL 检测重复标签，每个重复标签可点击跳转和自主选择删除
- **侧边栏模式** — 以常驻侧边栏运行，浏览网页时保持打开
- **多 AI 厂商支持** — 支持 DeepSeek、Kimi、通义千问、OpenAI 及任何 OpenAI 兼容的 API 中转站
- **调试面板** — 可查看完整的 AI 提示词和原始 API 回复
- **API 地址路径预览** — 输入时实时显示自动补全的 `/v1/chat/completions` 路径

---

## 安装方法

### 方式一：从 ZIP 包安装

1. 获取 `TabStitch-v3.2.1.zip` 文件
2. 解压到电脑上任意文件夹
3. 在 Microsoft Edge 中打开 `edge://extensions/`（或在 Chrome 中打开 `chrome://extensions/`）
4. 开启**开发人员模式**（左下角或右上角开关）
5. 点击**加载解压缩的扩展**，选择解压后的文件夹
6. 将 TabStitch 固定到工具栏方便使用

### 方式二：从源码安装（Git 克隆）

```bash
git clone https://github.com/DragonTeng/TabStitch.git
```

然后按方式一的步骤 3-6 操作，选择克隆的 `TabStitch` 文件夹。

---

## 使用指南

### 第一步：扫描标签

点击工具栏中的 TabStitch 图标打开侧边栏，打开时会自动扫描标签。

**扫描结果包含：**

| 区域 | 说明 |
|------|------|
| 已有标签组 | 当前所有打开的标签组，按窗口分区展示。每个窗口下默认显示前 3 个标签组（可展开）。每个标签组显示 3 个标签（可展开），支持点击跳转、删除标签、取消组合、删除标签组 |
| 未分组标签 | 未归入任何标签组的标签页，带窗口徽章标识，可点击跳转和删除 |
| 重复标签 | 检测到 URL 重复时出现，每个重复标签可点击跳转和自主选择删除，也支持一键清理 |

> **关于标签计数：** 总数 = 已分组 + 未分组 + 内部页面。内部页面（edge://、chrome://、扩展页面）不计入 AI 分析。

**标签组卡片操作：**
- **🔗 点击标签标题** — 跳转到该标签页
- **✕ (红色)** — 删除该单个标签页
- **🔓 取消组合** — 解散标签组；标签回归未分组
- **🗑️ 删除** — 关闭该组所有标签页（需确认）
- **📤 导出** — 导出该标签组到剪贴板
- **☑ 复选框** — 勾选用于批量操作

**批量操作栏：**
- **☑ 全选** — 选中/取消选中所有标签组
- **🔓 取消组合** — 批量解散选中的标签组
- **🗑️ 删除** — 批量删除选中标签组内的所有标签页（需确认）
- **📤 导出** — 批量导出选中的标签组到剪贴板

### 第二步：AI 分析

#### 2.1 配置 AI

1. 点击顶部的 **"2. AI 分析"** 步骤标签
2. 展开底部的 **⚙️ AI 设置**
3. 选择 AI 服务商并输入 API Key
4. 从下拉列表选择模型或手动输入模型名
5. 如果使用中转站，填写 API 地址 — 后缀标识会显示自动补全的路径
6. 点击 **💾 保存** 并设置别名

> API 地址输入框有实时后缀预览：
> - 空或普通 URL → 显示 `/v1/chat/completions`（灰色）
> - 以 `/v1` 结尾 → 显示 `/chat/completions`（绿色）
> - 已含完整路径 → 后缀隐藏，显示 "✓"

#### 2.2 选择分组规则

在 **📋 分组规则** 面板中选择 AI 分组方式：

| 规则 | 说明 |
|------|------|
| 🌐 按域名分组 | 按相同网站/域名分组 |
| 🧩 按功能分组 | 按功能类型分组（邮箱、编程、社交、购物等） |
| 🤖 AI 自主决定 | 由 AI 根据综合因素决定（默认） |
| ✏️ 自定义规则 | 输入你自己的分组标准 |

点击 **💾 保存规则** 保存选择。

#### 2.3 运行分析

- **⚡ 分析并合并标签页** — 分析未分组标签并建议分组操作
- **🔍 分析可合并标签组** — 检查已有标签组并找出可合并的相似组

> 可以两个分析都运行，结果会同时保留在第三步。

#### 2.4 提示词模板

展开 **📝 提示词模板** 可查看和编辑：
- **合并标签页提示词模板** — 控制 AI 如何分析未分组标签。使用 `{{EXISTING_GROUPS}}` 和 `{{UNGROUPED_TABS}}` 占位符
- **合并标签组提示词模板** — 控制 AI 如何寻找可合并标签组。使用 `{{EXISTING_GROUPS}}` 占位符

点击 **💾 保存模板** 保存，或 **↩️ 恢复默认** 重置。

### 第三步：执行建议

统一建议面板显示：
- **顶部统计栏** — 总建议数及分类（如"8 条建议 | 📋 标签页 5 | 🔗 合并 3"）
- **标签页建议** — AI 分组建议（移动 / 关闭 / 新建组）及理由
- **标签组合并建议** — 合并建议显示源 → 目标，可一键合并

**执行方式：**
- **⚡ 全部执行** — 依次执行所有标签页建议和所有合并建议
- **逐条执行** — 点击每条建议卡片上的按钮
- **🔗 一键合并** — 在每条合并建议上，将源标签组合并到目标标签组

### 跨工作区迁移

1. 在扫描结果中，通过复选框选择标签组（或点击 **全选**）
2. 点击 **📤 批量导出选中** — 所有选中的标签组以 JSON 复制到剪贴板
3. 也可以点击单个标签组的 **📤 导出** 按钮导出
4. 切换到另一个 Edge 工作区或窗口
5. 点击 **📥 导入标签组（从剪贴板）**
6. 预览数据，按需输入组名，点击导入

---

## AI 配置

### DeepSeek 快速开始

1. 从 [platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys) 获取 API Key
2. 在 TabStitch → AI 设置 → 服务商：选择 **DeepSeek**
3. 粘贴 API Key，选择模型 `deepseek-chat`（DeepSeek-V3）
4. 点击保存，即可开始分析！

### 使用中转站

1. 在 AI 设置中选择任意服务商（或 **自定义**）
2. 在 **API 地址** 输入框中填写中转站域名（如 `https://your-proxy.com`）
3. 后缀标识显示将补全的路径 — 无需手动输入
4. 输入中转站 API Key 和模型名

### 多配置管理

- 创建多个 AI 配置并设置别名（如"我的 DeepSeek"、"GPT-5.6 中转"）
- 通过配置下拉列表切换

---

## 支持的 AI 服务商

| 服务商 | 模型 | 默认 | 获取 Key |
|--------|------|------|---------|
| DeepSeek | deepseek-chat (V3), deepseek-reasoner (R1) | deepseek-chat | platform.deepseek.com/api_keys |
| Kimi (月之暗面) | moonshot-v1-8k/32k/128k | moonshot-v1-8k | platform.moonshot.cn |
| 通义千问 (阿里) | qwen-turbo, qwen-plus, qwen-max | qwen-turbo | dashscope.console.aliyun.com |
| OpenAI | gpt-5.6, gpt-5.6-terra, gpt-5.6-luna, gpt-5.5, gpt-5.4, gpt-5.4-mini, gpt-4o | gpt-5.6 | platform.openai.com/api-keys |
| 自定义 | 任何 OpenAI 兼容模型 | — | — |

> 所有服务商均支持手动输入模型名和中转站地址。

---

## 技术栈

- **Manifest V3** — Chrome 扩展平台
- **Side Panel API** — 常驻侧边栏（`chrome.sidePanel`）
- **Tabs API** — 标签查询、激活和删除（`chrome.tabs`）
- **Tab Groups API** — 标签组管理、取消组合、合并（`chrome.tabGroups`, `chrome.tabs.group`）
- **Storage API** — AI 配置、提示词模板、分组规则、窗口别名的本地持久化（`chrome.storage.local`）
- **Clipboard API** — 标签组导出/导入（`navigator.clipboard`）
- **OpenAI 兼容 API** — 通过 `fetch` 标准化 AI 集成

---

## 项目结构

```
TabStitch/
├── manifest.json      # 扩展清单 (V3)
├── background.js      # Service Worker（Chrome 点击图标打开侧边栏）
├── sidepanel.html     # 侧边栏 UI 结构 + CSS
├── sidepanel.js       # 全部扩展逻辑
├── icon.png           # 扩展图标
├── LICENSE            # MIT 许可证
├── README-ZH.md       # 中文说明
├── README-EN.md       # 英文说明
└── .gitignore         # Git 忽略规则
```

---

## 开发

无需构建步骤 — TabStitch 使用纯 HTML/CSS/JS。

```bash
# 克隆仓库
git clone https://github.com/DragonTeng/TabStitch.git

# 修改 sidepanel.html / sidepanel.js

# 在 Edge 中重新加载：edge://extensions/ → 点击 TabStitch 卡片上的刷新图标
# 在 Chrome 中重新加载：chrome://extensions/ → 点击 TabStitch 卡片上的刷新图标
```

---

## 已知限制

- **Edge 工作区 API** — Edge Workspaces 没有公开的扩展 API。TabStitch 只能访问当前活动工作区中的标签。跨工作区迁移通过剪贴板导出/导入实现。
- **AI 响应差异** — 不同 AI 模型可能返回不同的 JSON 格式。TabStitch 包含容错解析机制，但能力较弱的模型偶尔可能解析失败。
- **合并冲突过滤** — 虽然 TabStitch 自动过滤逻辑冲突的合并建议，AI 偶尔可能建议不理想的分组。执行前请检查。

---

## 许可证

[MIT](LICENSE) — © 2026 DragonTeng

---

## 贡献

欢迎提交 Issue 和 Pull Request！

- GitHub: [DragonTeng/TabStitch](https://github.com/DragonTeng/TabStitch)
