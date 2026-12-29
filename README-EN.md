# TabStitch user guide

[Overview and screenshots](README.md) · [中文](README-ZH.md) · [AI configuration](#ai-configuration) · [Data and permissions](#data-and-permissions) · [Troubleshooting](#troubleshooting) · [Development and testing](#development-and-testing)

## Install and update

**v3.6.0** adds a [compact group overview](#tab-overview), [page summaries and keywords](#reading-web-pages) and optional enhanced backups.

Choose **保存网页** to save links and **资料集** to search, reopen, back up or export a selection. Research exports omit full URLs and notes by default. Review titles and hosts before sharing. See the [standalone Skill](skills/tabstitch/SKILL.md). The two ZIP files can be used independently.

1. Extract [TabStitch-v3.6.0.zip](https://github.com/DragonTeng/TabStitch/releases/download/v3.6.0/TabStitch-v3.6.0.zip) or run `git clone https://github.com/DragonTeng/TabStitch.git`.
2. Open `edge://extensions/` or `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked**, choose the directory that directly contains `manifest.json` and pin TabStitch to the toolbar. Click the icon to open the side panel.

**Export a plain JSON backup before upgrading.** The older extension cannot open the upgraded database directly. Extract all files into the original installation directory or pull the latest source. Reload TabStitch on the extensions page, verify version **3.6.0** and reopen the panel. The refresh button inside the panel only rescans tabs. [Read the changelog](CHANGELOG.md)

## Reading web pages

In **资料集**, click **提取正文** on a saved page or select up to five entries. Opening a closed bookmark visits the site. Grant the optional scripting permission to extract from accessible pages, or paste a manual excerpt. Review the numbered paragraphs locally and deselect sensitive text. Copying text works without a key.

Check the endpoint and request preview before generating. Each page uses a separate request for up to 12,000 characters. Summaries, key points and searchable keywords stay in the local library. Click a paragraph number to inspect the supporting quote. Full text is temporary. To keep quotes after leaving, enable **保存核对用短引文** before generating. Retry failed pages separately. Stopping cannot recall requests already sent.

Choose **导出 → 增强 JSON 备份** to include AI results and saved excerpts. Restore as a new collection with **从备份恢复**. Plain v1 backups and Skill research files omit AI results. Markdown can optionally include summaries, points and keywords. Both backup types contain private links and notes in plain text. Back up before upgrading. The older extension cannot open the upgraded IndexedDB directly.

## TabStitch Skill

Download [TabStitch Skill v1.0.0](https://github.com/DragonTeng/TabStitch/releases/download/v3.5.0/TabStitch-Skill-v1.0.0.zip) separately. Extract the ZIP into `~/.codex/skills/` so that `~/.codex/skills/tabstitch/SKILL.md` exists. Use Node.js 22.7 or later for the bundled scripts.

In a new Codex session, attach a research file from **资料集 → 导出 → 导出给 AI** and ask `$tabstitch` to group sources by topic, identify evidence gaps or update a previous project. Only share the fields needed for the task. A full backup contains private notes and URLs. The scripts work offline. The host agent provides model and web tools.

## First run

Open two different pages on a site you use, both in the same window. Leave them ungrouped and unpinned. The interface is in Chinese.

1. Choose **AI 整理 → 整理未分组 → 按网站 → 生成本地建议** to generate local suggestions without a key.
2. If exactly one existing group contains only pages from this hostname, TabStitch suggests joining it. If there are no matches, two or more pages can form a new group.
3. In **建议**, click titles to inspect the pages, edit the proposed name or deselect suggestions. Click **执行所选** to apply your selection.

Hostname matching treats `docs.example.com` and `shop.example.com` separately. The local rule skips a hostname when multiple existing groups match.

## Usage Guide

### Bookmark import

Choose **资料集 → 导入**. Select the current browser's bookmarks, a UTF-8 HTML bookmark export, one URL per line or a full TabStitch JSON backup. To move links between Edge and Chrome, export HTML from the source browser and open that file in the destination extension.

Expand folders and select individual links or entire branches. Create one collection per folder, combine descendants under each top-level folder, or choose one new or existing collection. Full paths are optional. Check the preview for existing destinations, duplicates and unsupported links. Confirming appends new links without changing prior notes or opening tabs. [Preview screenshot](docs/images/bookmark-tree.png)

Duplicate checks always apply within a destination. To keep only the first occurrence across all destinations, enable **跨资料集也跳过重复网址**. Query strings and fragments are preserved. The limit is 2,000 entries per collection and 30,000 bookmarks per source. Split large imports by folder. Backups follow the separate restore flow.

### Tab overview

The panel scans regular browser windows when opened. Refresh when the browser changes. Search by title, URL or group name. Counts follow the search.

- **未分组 (Ungrouped)** lists web pages outside groups. Click a title to switch tabs. The × immediately closes an unpinned tab.
- **标签组 (Groups)** puts the current window first and highlights the active page. Expand groups independently. Refresh preserves valid expansion states for this panel. Searching for a title or URL reveals matching pages. Clear the search to restore the previous view.
- Use **⋯** to change a group's name and color, save it to a collection, export, ungroup or close it. The pencil only changes a window alias. Use the arrow beside an unpinned page to move it to another existing group in the same window. Moving the last page removes its old group.
- **选择组 (Select groups)** adds per-group, per-window and all-group checkboxes. The bottom bar counts **every page in the selected groups**, including hidden search results. Ungroup keeps pages open. Closing a group closes every member. Review the confirmation carefully. Manual changes are outside AI undo. [Screenshots and group guide](docs/tab-groups.md)
- **重复 (Duplicates)** compares addresses while ignoring URL fragments. Review the proposed removals carefully, since some sites use fragments for navigation. Cleanup keeps pinned pages and otherwise prefers an active copy.

### AI analysis

1. Click **AI 整理** and select all windows or one window. Each suggestion stays within one window. Pinned tabs, non-HTTP(S) pages and groups containing either are excluded.
2. Choose **整理未分组** to organize loose tabs or **合并相似组** to compare existing groups. Merging requires two eligible groups in one window.
3. Choose a grouping mode for loose tabs. The panel remembers your preference.

| Mode | Behavior |
|---|---|
| 智能推荐 | Infer projects and topics from titles, sites and groups |
| 按网站 | Match exact hostnames locally without a key. Join a unique matching single-site group or create a group for two or more pages from one site |
| 按用途 | Classify by purpose such as development, reading or shopping |
| 自定义 | Specify a rule such as keeping client projects separate |

4. For online analysis, use the settings gear to select a provider and model, enter a key and click **保存并使用**.
5. Expand **预览发送内容** to review the prompt. Requests include rules, temporary identifiers, page titles, hostnames and group names. Each group contributes up to six sample pages. Only hostnames are extracted from URL fields. Titles, group names and custom instructions may still contain private information.
6. Click **生成整理建议**. You can cancel pending requests. Check the debug section for failed or malformed responses. Redact private information before sharing any debug text.

### Incremental analysis

For example, analyze six ungrouped pages, then open one more and refresh. The panel [shows 1 of 7 pages](docs/images/incremental.png). Only the new loose page and summaries of relevant groups are sent with the instructions.

Online tasks default to **增量分析**. Each task compares against its last successful run in the open panel. When tabs change, refresh the list and check the scope counts and prompt preview.

- Organization sends new loose tabs and those with changed titles, URLs or windows, plus group names, sizes and hostname summaries for affected windows. Uncheck the option to group new pages with previously analyzed loose pages.
- Merge analysis compares changed groups with other candidates in the same window using compact summaries for unchanged groups. With no actionable changes the panel skips the request.
- Reopening the panel, changing the window scope or changing relevant models, rules or templates starts a full pass. Cancelled and failed requests do not advance the baseline. Local hostname grouping always checks the full selection.

### Review suggestions

- Generating suggestions leaves tabs unchanged. Click titles to inspect pages, expand destination previews or rename proposed groups.
- Apply individual suggestions or select several and click **执行所选**. Closing suggestions require opt-in, start unchecked and require confirmation before closing any page.
- Incremental runs preserve compatible pending suggestions, edited names and selections. A full run replaces that task’s suggestions. The other task may retain pending actions even across scope changes. Check window names before applying a batch.
- The extension checks tab identities, locations and group membership before execution. A failed action shows an error and stays pending.

### Undo the last batch

The [undo preview](docs/images/undo.png) lists the affected windows and actions. Click **取消** to leave everything as it is.

After applying a suggestion or batch, click **撤销** in the header, review the affected windows and pages, then click **确认撤销**. Undo covers the latest successful local or online batch. Another successful execution replaces it. Manual overview actions, duplicate cleanup and imports are excluded.

- Moves and new groups return the affected pages to the ungrouped list. Merges recreate the original source group, attempting to restore its name, color, collapsed state and position.
- Closed pages can only reopen their URLs in the original window if it still exists. Login state, history, scroll position and unsaved forms may be lost.
- Changed pages or renamed destinations can prevent restoration. Only failed entries remain available for retry.
- Analysis baselines stay in the open panel. Undo stores affected URLs, positions and group metadata in `chrome.storage.session` across panel openings. Restarting the browser, reloading or updating the extension clears undo.

### Cross-workspace migration

Export one or more groups from **标签组**. The clipboard receives names, colors and full URLs. In a different workspace or window, click **导入** to preview groups, edit names and confirm. You can also paste exported JSON or one URL per line. Only HTTP(S) addresses are imported. Source tabs remain open.

## AI configuration

Open the settings gear and use **当前配置** to select an existing profile or create one. Choose a provider, enter a key, select a model and check the complete request address. Click **保存并使用** to save and activate the profile, including when switching profiles. A typed model name overrides the dropdown.

These are the defaults in [settings.js](settings.js). Model availability depends on your account.

| Provider | Extension default | Key management |
|---|---|---|
| DeepSeek | `deepseek-chat` | [DeepSeek](https://platform.deepseek.com/api_keys) |
| Kimi | `moonshot-v1-8k` | [Moonshot](https://platform.moonshot.cn/console/api-keys) |
| Qwen | `qwen-turbo` | [DashScope](https://dashscope.console.aliyun.com/apiKey) |
| OpenAI | `gpt-5.4-mini` | [OpenAI](https://platform.openai.com/api-keys) |
| Custom | Enter manually | Use a key for your chosen Chat Completions-compatible endpoint |

### Custom endpoints

Both `https://api.example.com` and `https://api.example.com/v1` resolve to `https://api.example.com/v1/chat/completions`. A full endpoint ending in `/chat/completions` is used directly. A relay receives both the key and the request content.

### Prompt templates and response format

Open **AI 设置 → 高级设置** for separate organization and merge templates. The extension automatically appends missing data placeholders. After resetting a template with **恢复默认**, click **保存模板** to apply it. Local grouping skips these templates.

- `{{EXISTING_GROUPS}}` supplies groups and sample tabs for both tasks.
- `{{UNGROUPED_TABS}}` supplies loose pages for the organization task only.
- Use the IDs in the current prompt. Assign each tab at most once and keep each action within a single window. Return `[]` for no suggestions.

Example response for ungrouped tabs

```json
[
  {"action":"move","tab":"T1","workspace":"G1","reason":"Project documentation"},
  {"action":"newgroup","tabs":["T2","T3"],"workspace":"Trip planning","reason":"Hotel and transport for the same trip"}
]
```

Example merge response moving the contents of G2 into G1 and keeping G1

```json
[{"source":"G2","target":"G1","reason":"Both groups cover the same product"}]
```

## Data and permissions

| Action | Data handling |
|---|---|
| Collections | Full URLs, titles, goals and notes stay in IndexedDB. Plain backups omit AI results. Enhanced backups include them and any saved quotes. Research files use the previewed selection and are not uploaded automatically. Back up before uninstalling. |
| Overview, search and local grouping | Tab and group permissions allow the extension to read titles, URLs, window and group details. Local grouping makes no model requests. The overview may load site icons. |
| Save settings | API keys, profiles, templates, grouping preferences and window aliases stay in `chrome.storage.local`. TabStitch applies no additional encryption to keys. Delete a profile in AI settings to remove its saved key. |
| Incremental analysis and undo | The current panel keeps analysis baselines in memory. Undo temporarily stores full URLs, positions and group details for the last batch in `chrome.storage.session`. |
| Reading | Optional `scripting` access enables local extraction for selected pages with site access. Generating summaries sends the selected text to the configured service. |
| Tab analysis | The configured endpoint receives the prompt and authentication information. The extension extracts hostnames from URL fields and truncates titles and group names. Tab grouping does not read page bodies. Titles, names and custom templates may still contain sensitive information. |
| Tab group migration in Overview | Clicking import reads the clipboard. Export writes group names, colors, full URLs and export times. Avoid sharing exports containing private links or tokens. |
| Bookmark import | Only the direct browser option requests the optional `bookmarks` permission. The browser may describe read and write access. TabStitch reads the tree without altering it. Revoke access with **撤销书签权限** in the import menu. HTML import works without this permission. No bookmarks are sent to AI during import. |

The [manifest](manifest.json) includes `https://*/*` to support custom HTTPS endpoints. Web page extraction is subject to host access. Model requests start when you generate online suggestions or summaries. Cancelling stops the local request but cannot recall data already sent.

## Troubleshooting

| Symptom | What to check |
|---|---|
| More tabs are analyzed than appear in search | Search filters the overview only. Choose the analysis window separately and preview the prompt. |
| Group new tabs with previously analyzed ones | Refresh the list, uncheck **增量分析** and run a full pass. |
| The undo button is missing | Undo only covers actions applied from the suggestions view. It disappears after reloading the extension, restarting the browser or fully reversing the last batch. |
| No local suggestions | Check the hostname, window, pin status and existing groups. A single loose page needs a matching group. |
| Merging is disabled | One window needs at least two eligible groups. A group containing a pinned tab or a non-HTTP(S) page is excluded. |
| Request failed | For 401 check the key, 403 check access, 404 check the endpoint and model, and 429 check usage limits or request frequency. |
| Timeout or incomplete response | Requests time out after 90 seconds. Try one window. Inspect the debug view for a complete JSON array. Redact debug text before sharing. |
| Tab or group changed | Refresh and analyze again. Batches apply actions individually. Successful actions remain applied if another action fails. |
| Keep pages open when removing a group | Choose **取消组合** to ungroup. **关闭整组** closes all pages in the group and is outside the scope of undo. |

## Development and testing

TabStitch uses Manifest V3, HTML, CSS and JavaScript modules with no build step. Run the tests from the repository root with Node.js 22.7 or later. No API key is required.

```bash
node --test
```

```
TabStitch/
├── manifest.json      # Extension manifest (V3)
├── background.js      # Service worker (side panel open-on-click for Chrome)
├── sidepanel.html     # Panel structure
├── sidepanel.css      # Responsive and dark theme styles
├── sidepanel.js       # Navigation, analysis and review
├── reading*.js        # On-demand reading, previews, model calls and enhanced backups
├── overview.js        # Scan, search, group tree and selection
├── group-actions.js   # On-demand group edits, moves and bulk operations
├── analysis.js        # Local grouping, prompts, validation and execution
├── incremental.js     # Scope comparison and pending suggestions
├── undo.js            # Restore the latest batch of suggestions
├── settings.js        # Local configuration and model requests
├── ui.js              # Icons, dialogs and feedback
├── collections.js     # Collection views, capture and restore
├── collection-store.js # IndexedDB storage and atomic writes
├── collection-dialog.js # Preview and selective exports
├── collection-open.js  # Reopen missing URLs
├── bookmarks.js       # HTML tree and destination mapping
├── bookmark-import.js # Import controls and preview
├── skills/tabstitch/  # Skill and shared scripts/format.mjs
├── checks/            # Browser integration checks
├── tests/             # Analysis, collections, imports and Skill tests
├── docs/images/       # Panel screenshots
├── README.md          # Quick start
├── CHANGELOG.md       # Bilingual release notes
├── icon.png           # Extension icon
├── LICENSE            # MIT License
├── README-ZH.md       # Chinese documentation
├── README-EN.md       # English documentation
└── .gitignore         # Git ignore rules
```

The test suite covers local grouping, prompt generation, parsing, cross-window conflicts, incremental scope, retained suggestions, validation before execution and undo. After panel changes, reload the extension and use test tabs to check both themes, narrow layouts, cancellation and partial execution. Assess live model quality separately.

[Report an issue](https://github.com/DragonTeng/TabStitch/issues) · [MIT license](LICENSE)
