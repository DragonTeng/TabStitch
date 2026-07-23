// ============================================
// TabStitch v2.8 - Sidebar Mode
// AI-powered tab management: grouping, duplicate detection, cross-workspace migration
// AI 驱动的标签管理：自动分组、重复检测、跨工作区迁移
// v2.8: Clickable scan tabs, tab count breakdown, multi-select export
// v2.8: 扫描标签可点击跳转、计数分类说明、多选导出
// ============================================

// Set sidebar behavior: toggle sidebar on action click
// 设置侧边栏行为：点击扩展图标切换侧边栏
try {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(e => console.warn(e));
} catch (e) { /* Older browsers may not support / 旧版浏览器可能不支持 */ }

// ---- AI Provider Presets / AI 厂商预设 ----
const PROVIDERS = {
  deepseek: {
    name: 'DeepSeek',
    url: 'https://api.deepseek.com/v1/chat/completions',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek-V3 (deepseek-chat)' },
      { id: 'deepseek-reasoner', name: 'DeepSeek-R1 (deepseek-reasoner)' }
    ],
    defaultModel: 'deepseek-chat',
    keyUrl: 'https://platform.deepseek.com/api_keys'
  },
  moonshot: {
    name: 'Kimi',
    url: 'https://api.moonshot.cn/v1/chat/completions',
    models: [
      { id: 'moonshot-v1-8k', name: 'Kimi 8K' },
      { id: 'moonshot-v1-32k', name: 'Kimi 32K' },
      { id: 'moonshot-v1-128k', name: 'Kimi 128K' }
    ],
    defaultModel: 'moonshot-v1-8k',
    keyUrl: 'https://platform.moonshot.cn/console/api-keys'
  },
  qwen: {
    name: '通义千问',
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    models: [
      { id: 'qwen-turbo', name: 'Qwen Turbo (快速)' },
      { id: 'qwen-plus', name: 'Qwen Plus (均衡)' },
      { id: 'qwen-max', name: 'Qwen Max (最强)' }
    ],
    defaultModel: 'qwen-turbo',
    keyUrl: 'https://dashscope.console.aliyun.com/apiKey'
  },
  openai: {
    name: 'OpenAI',
    url: 'https://api.openai.com/v1/chat/completions',
    models: [
      { id: 'gpt-5.6', name: 'GPT-5.6 Sol (最新旗舰)' },
      { id: 'gpt-5.6-terra', name: 'GPT-5.6 Terra (均衡)' },
      { id: 'gpt-5.6-luna', name: 'GPT-5.6 Luna (高效)' },
      { id: 'gpt-5.5', name: 'GPT-5.5' },
      { id: 'gpt-5.4', name: 'GPT-5.4' },
      { id: 'gpt-5.4-mini', name: 'GPT-5.4 Mini (快速)' },
      { id: 'gpt-4o', name: 'GPT-4o' },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini' }
    ],
    defaultModel: 'gpt-5.4-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
    supportsCustomUrl: true
  },
  custom: {
    name: '自定义',
    url: '',
    models: [],
    defaultModel: '',
    keyUrl: ''
  }
};

// ---- Scan Data / 扫描数据 ----
let scanData = {
  openGroups: [],
  ungrouped: [],
  duplicates: [],
  dupMap: {},
  tabMap: {},
  rawStats: { totalTabs: 0, totalGroups: 0, pinnedTabs: 0, internalTabs: 0, groupedTabs: 0 }
};

function getAllWorkspaces() {
  return scanData.openGroups.map(g => ({ ...g, source: 'open' }));
}

// ---- Multi-AI Config / 多 AI 配置 ----
let aiConfigs = [];
let currentConfigId = null;
let lastPrompt = '';
let lastRawResponse = '';

// ---- Prompt Template / 提示词模板 ----
// Placeholders: {{EXISTING_GROUPS}} and {{UNGROUPED_TABS}} will be replaced with actual data
// 占位符: {{EXISTING_GROUPS}} 和 {{UNGROUPED_TABS}} 会被实际标签数据替换
const DEFAULT_PROMPT_TEMPLATE = `你是一个浏览器标签管理助手。请分析以下标签信息，给出整理建议。

## 已有标签组

{{EXISTING_GROUPS}}

## 未分组标签

{{UNGROUPED_TABS}}

## 请分析每个未分组标签，判断它应该：

1. **合并到已有标签组** (move) — 标签内容与某个已有标签组相关
2. **关闭** (close) — 重复标签、临时搜索页、已过时内容、无关页面
3. **创建新标签组** (newgroup) — 多个标签属于同一新主题

## 返回格式

请只返回一个合法的 JSON 数组，不要包含其他文字、解释、markdown 标记或代码块。必须满足：
- 所有字符串使用英文双引号
- 最后一个元素后面不能有逗号
- 数组必须完整闭合

格式示例：
[
  {"action": "move", "tab": "T1", "workspace": "标签组名称", "reason": "简短理由"},
  {"action": "close", "tab": "T3", "reason": "简短理由"},
  {"action": "newgroup", "tabs": ["T5", "T6"], "workspace": "新标签组名称", "reason": "简短理由"}
]

注意：
- "tab" 使用编号 T1, T2, T3...
- "workspace" 必须是已有标签组名称（move）或新名称（newgroup）
- 理由用中文
- 优先合并到已有标签组`;

let customPromptTemplate = '';

function getCurrentConfig() {
  return aiConfigs.find(c => c.id === currentConfigId) || null;
}

// ============================================
// 0. Step Switching / 步骤切换
// ============================================
['step1', 'step2', 'step3'].forEach((id, i) => {
  document.getElementById(id).addEventListener('click', () => showStep(i + 1));
});

function showStep(stepNum) {
  ['panel-scan', 'panel-ai', 'panel-actions'].forEach(id => document.getElementById(id).classList.add('hidden'));
  const panels = ['panel-scan', 'panel-ai', 'panel-actions'];
  document.getElementById(panels[stepNum - 1]).classList.remove('hidden');

  for (let i = 1; i <= 3; i++) {
    const pill = document.getElementById('step' + i);
    pill.classList.remove('active', 'done');
    if (i < stepNum) pill.classList.add('done');
    else if (i === stepNum) pill.classList.add('active');
  }
}

// ============================================
// 1. Scan Tabs / 扫描标签
// ============================================
document.getElementById('btn-scan').addEventListener('click', scanTabs);

async function scanTabs() {
  const btn = document.getElementById('btn-scan');
  btn.innerHTML = '<span class="loader"></span> 扫描中...';
  btn.disabled = true;

  try {
    scanData.openGroups = [];
    scanData.ungrouped = [];
    scanData.duplicates = [];
    scanData.dupMap = {};
    scanData.tabMap = {};
    scanData.rawStats = { totalTabs: 0, totalGroups: 0, pinnedTabs: 0, internalTabs: 0, groupedTabs: 0 };

    let allTabs = [];
    try {
      const windows = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
      windows.forEach(w => { if (w.tabs && Array.isArray(w.tabs)) allTabs = allTabs.concat(w.tabs); });
    } catch (e) { console.warn('windows.getAll failed:', e); }

    if (allTabs.length === 0) { try { allTabs = await chrome.tabs.query({}); } catch (e) {} }
    if (allTabs.length === 0) { try { allTabs = await chrome.tabs.query({ currentWindow: true }); } catch (e) {} }

    let allGroups = [];
    if (chrome.tabGroups && chrome.tabGroups.query) {
      try { allGroups = await chrome.tabGroups.query({}); } catch (e) {}
    }

    scanData.rawStats.totalTabs = allTabs.length;
    scanData.rawStats.totalGroups = allGroups.length;
    scanData.rawStats.groupedTabs = allTabs.filter(t => t.groupId && t.groupId !== -1).length;
    scanData.rawStats.pinnedTabs = allTabs.filter(t => t.pinned).length;
    scanData.rawStats.internalTabs = allTabs.filter(t => isInternalUrl(t.url)).length;

    scanData.openGroups = allGroups.map(group => {
      const groupTabs = allTabs.filter(t => t.groupId === group.id);
      return {
        id: group.id,
        title: group.title || '(未命名)',
        color: group.color || 'grey',
        windowId: group.windowId,
        tabs: groupTabs.map(t => ({ title: t.title || t.url, url: t.url, tabId: t.id }))
      };
    });

    scanData.ungrouped = allTabs.filter(t => {
      if (t.groupId && t.groupId !== -1) return false;
      if (isInternalUrl(t.url)) return false;
      return true;
    }).map((tab, index) => ({
      tabId: tab.id,
      labelId: 'T' + (index + 1),
      title: tab.title || tab.url,
      url: tab.url,
      favIconUrl: tab.favIconUrl
    }));

    scanData.tabMap = {};
    scanData.ungrouped.forEach(t => { scanData.tabMap[t.labelId] = t.tabId; });

    detectDuplicates(allTabs);

    renderWorkspaces();
    renderUngroupedTabs();
    renderDuplicates();
    renderDebugInfo();

    btn.innerHTML = '🔄 重新扫描';
    btn.disabled = false;

    const totalWs = getAllWorkspaces().length;
    if (scanData.ungrouped.length > 0) {
      showStatus('success', `扫描完成！${totalWs} 个标签组，${scanData.ungrouped.length} 个未分组标签。`);
    } else if (scanData.rawStats.totalTabs === 0) {
      showStatus('warn', '没有扫描到任何标签。');
    } else {
      showStatus('info', `扫描完成：共 ${scanData.rawStats.totalTabs} 个标签，没有未分组标签。`);
    }
  } catch (err) {
    btn.innerHTML = '🔍 重新扫描';
    btn.disabled = false;
    showStatus('error', '扫描失败: ' + err.message);
  }
}

function isInternalUrl(url) {
  if (!url) return true;
  return url.startsWith('chrome://') || url.startsWith('edge://') ||
         url.startsWith('chrome-extension://') || url.startsWith('extension://') ||
         url.startsWith('about:') || url.startsWith('moz-extension://') || url.startsWith('file://');
}

// ---- Rendering / 渲染 ----
function renderWorkspaces() {
  const container = document.getElementById('ws-list');
  const allWs = getAllWorkspaces();
  document.getElementById('ws-count').textContent = allWs.length;

  if (allWs.length === 0) {
    container.innerHTML = '<div class="empty">当前没有已打开的标签组。在 Edge 中右键标签 → "将标签添加到组" 即可创建。</div>';
    return;
  }

  const colorMap = {
    grey: '#636e72', blue: '#0984e3', red: '#e17055',
    yellow: '#fdcb6e', green: '#00b894', pink: '#fd79a8',
    purple: '#a29bfe', cyan: '#00cec9', orange: '#ffa502'
  };

  // Batch export bar / 批量导出工具栏
  let html = `
    <div class="ws-batch-bar">
      <label class="ws-select-all-label">
        <input type="checkbox" id="ws-select-all"> 全选
      </label>
      <button class="btn btn-outline btn-sm" id="btn-export-selected" disabled>📤 批量导出选中</button>
    </div>
  `;

  html += allWs.map((ws, idx) => {
    const color = colorMap[ws.color] || '#636e72';
    const tabCount = ws.tabs ? ws.tabs.length : 0;

    let tabItems = '';
    if (ws.tabs && ws.tabs.length > 0) {
      tabItems = ws.tabs.slice(0, 5).map(t =>
        `<div class="ws-tab-item" data-jump-tab="${t.tabId}" title="点击跳转到此标签页">🔗 ${escapeHtml(t.title)}</div>`
      ).join('');
      const more = ws.tabs.length - 5;
      if (more > 0) tabItems += `<div class="ws-tab-more">...还有 ${more} 个</div>`;
    }

    return `
      <div class="ws-card">
        <div class="ws-name">
          <input type="checkbox" class="ws-checkbox" data-ws-index="${idx}">
          <span class="ws-dot" style="background:${color}"></span>
          ${escapeHtml(ws.title)}
          <span style="font-size:11px;color:#b2bec3;">${tabCount} 个</span>
          <button class="ws-export-btn" data-export-index="${idx}">📤 导出</button>
        </div>
        <div class="ws-tabs">${tabItems}</div>
      </div>
    `;
  }).join('');

  container.innerHTML = html;
}

function renderUngroupedTabs() {
  const container = document.getElementById('tab-list-container');
  document.getElementById('tab-count').textContent = scanData.ungrouped.length;

  if (scanData.ungrouped.length === 0) {
    container.innerHTML = '<div class="empty">没有未分组标签，全部已归入标签组！</div>';
    return;
  }

  container.innerHTML = '<div class="tab-list">' + scanData.ungrouped.map(tab => `
    <div class="tab-item" data-jump-tab="${tab.tabId}" title="点击跳转到此标签页">
      <span class="tab-id">${tab.labelId}</span>
      <img class="tab-favicon" src="${tab.favIconUrl || ''}" onerror="this.style.display='none'" alt="">
      <span class="tab-label">${escapeHtml(tab.title)}</span>
    </div>
  `).join('') + '</div>';
}

function renderDebugInfo() {
  const el = document.getElementById('debug-info');
  if (el) {
    const s = scanData.rawStats;
    const ungroupedCount = s.totalTabs - s.groupedTabs - s.internalTabs;
    el.innerHTML = `<div style="font-size:11px;color:#636e72;background:#f9f9ff;padding:8px;border-radius:6px;margin-top:8px;">
      总标签 ${s.totalTabs} | 标签组 ${s.totalGroups} | 已在组中 ${s.groupedTabs} | 未分组 ${ungroupedCount}${s.internalTabs > 0 ? ' | 内部页面 ' + s.internalTabs : ''}${scanData.duplicates.length > 0 ? ' | 重复 ' + scanData.duplicates.length + ' 组' : ''}
      <div style="margin-top:4px;font-size:10px;color:#b2bec3;line-height:1.5;">
        💡 内部页面（edge://、chrome://、扩展页面等）不计入未分组标签，无法被 AI 分析或跳转。总标签 = 已在组中 + 未分组 + 内部页面。
      </div>
    </div>`;
  }
}

function normalizeUrlForDup(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    u.hash = '';
    return u.toString().replace(/\/$/, '');
  } catch (e) {
    return url.replace(/#.*$/, '').replace(/\/$/, '');
  }
}

function detectDuplicates(allTabs) {
  scanData.duplicates = [];
  scanData.dupMap = {};

  const urlGroups = {};
  allTabs.forEach(tab => {
    const key = normalizeUrlForDup(tab.url);
    if (!key || isInternalUrl(tab.url)) return;
    if (!urlGroups[key]) urlGroups[key] = [];
    urlGroups[key].push(tab);
  });

  Object.entries(urlGroups).forEach(([url, tabs]) => {
    if (tabs.length > 1) {
      scanData.duplicates.push({
        url: url,
        count: tabs.length,
        tabs: tabs.map(t => ({
          tabId: t.id,
          title: t.title || t.url,
          url: t.url,
          groupId: t.groupId,
          pinned: t.pinned
        }))
      });
    }
  });

  scanData.duplicates.sort((a, b) => b.count - a.count);
}

function renderDuplicates() {
  const section = document.getElementById('dup-section');
  const container = document.getElementById('dup-list');
  document.getElementById('dup-count').textContent = scanData.duplicates.length;

  if (scanData.duplicates.length === 0) {
    section.classList.add('hidden');
    return;
  }

  section.classList.remove('hidden');
  container.innerHTML = scanData.duplicates.map(dup => `
    <div class="dup-item">
      <span class="dup-count">×${dup.count}</span>
      <span class="dup-url" title="${escapeHtml(dup.url)}">${escapeHtml(dup.url)}</span>
    </div>
  `).join('');
}

document.getElementById('btn-remove-dup').addEventListener('click', removeDuplicateTabs);

async function removeDuplicateTabs() {
  if (scanData.duplicates.length === 0) return;

  const tabIdsToRemove = [];
  scanData.duplicates.forEach(dup => {
    // 保留第一个，关闭其余（跳过固定标签）
    let kept = false;
    dup.tabs.forEach(tab => {
      if (tab.pinned) return; // 不删固定标签
      if (!kept) { kept = true; }
      else { tabIdsToRemove.push(tab.tabId); }
    });
  });

  if (tabIdsToRemove.length === 0) {
    showStatus('info', '没有可删除的重复标签（可能只剩一个或被固定）');
    return;
  }

  try {
    await chrome.tabs.remove(tabIdsToRemove);
    showStatus('success', `已删除 ${tabIdsToRemove.length} 个重复标签`);
    setTimeout(scanTabs, 300);
  } catch (err) {
    showStatus('error', '删除失败: ' + err.message);
  }
}

// ============================================
// 2. Cross-Workspace Migration: Export/Import / 跨工作区迁移：导出/导入
// ============================================

// Event delegation for ws-list: jump-to-tab, export, checkboxes, batch export
// 事件委托：跳转标签、导出、复选框、批量导出（Manifest V3 CSP 禁止内联 onclick）
document.getElementById('ws-list').addEventListener('click', async (e) => {
  // Jump to tab / 跳转到标签页
  const jumpEl = e.target.closest('[data-jump-tab]');
  if (jumpEl) {
    const tabId = parseInt(jumpEl.dataset.jumpTab, 10);
    if (!isNaN(tabId)) { await jumpToTab(tabId); return; }
  }

  // Batch export button / 批量导出按钮
  const batchBtn = e.target.closest('#btn-export-selected');
  if (batchBtn) {
    await exportSelectedGroups();
    return;
  }

  // Select all checkbox / 全选复选框
  const selectAll = e.target.closest('#ws-select-all');
  if (selectAll) {
    document.querySelectorAll('.ws-checkbox').forEach(cb => { cb.checked = selectAll.checked; });
    updateBatchExportButton();
    return;
  }

  // Individual checkbox / 单个复选框
  const checkbox = e.target.closest('.ws-checkbox');
  if (checkbox) {
    updateBatchExportButton();
    return;
  }

  // Single export button / 单个导出按钮
  const btn = e.target.closest('[data-export-index]');
  if (btn) {
    const idx = parseInt(btn.dataset.exportIndex, 10);
    if (!isNaN(idx)) await exportGroup(idx);
    return;
  }
});

// Event delegation for ungrouped tab list: jump-to-tab
// 未分组标签列表事件委托：跳转标签页
document.getElementById('tab-list-container').addEventListener('click', async (e) => {
  const jumpEl = e.target.closest('[data-jump-tab]');
  if (jumpEl) {
    const tabId = parseInt(jumpEl.dataset.jumpTab, 10);
    if (!isNaN(tabId)) await jumpToTab(tabId);
  }
});

// Export tab group URLs to clipboard / 导出标签组 URL 到剪贴板
async function exportGroup(index) {
  const ws = getAllWorkspaces()[index];
  if (!ws || !ws.tabs || ws.tabs.length === 0) {
    showStatus('warn', '该标签组没有标签可导出');
    return;
  }

  const exportData = {
    name: ws.title,
    color: ws.color,
    urls: ws.tabs.map(t => t.url),
    exportedAt: new Date().toISOString()
  };

  const jsonStr = JSON.stringify(exportData, null, 2);

  try {
    await navigator.clipboard.writeText(jsonStr);
    showStatus('success', `已导出 "${ws.title}"（${ws.tabs.length} 个标签）到剪贴板。现在请切换到目标工作区，点击"📥 导入标签组"。`);
  } catch (e) {
    // 备用方案：用 textarea
    const textarea = document.createElement('textarea');
    textarea.value = jsonStr;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      showStatus('success', `已导出 "${ws.title}"（${ws.tabs.length} 个标签）到剪贴板。`);
    } catch (err) {
      showStatus('error', '复制到剪贴板失败: ' + err.message);
    }
    document.body.removeChild(textarea);
  }
}

// Update batch export button state / 更新批量导出按钮状态
function updateBatchExportButton() {
  const checked = document.querySelectorAll('.ws-checkbox:checked');
  const btn = document.getElementById('btn-export-selected');
  if (btn) {
    btn.disabled = checked.length === 0;
    btn.textContent = checked.length > 0
      ? `📤 批量导出选中 (${checked.length})`
      : '📤 批量导出选中';
  }
  // Update select-all checkbox state / 更新全选复选框状态
  const selectAll = document.getElementById('ws-select-all');
  if (selectAll) {
    const allBoxes = document.querySelectorAll('.ws-checkbox');
    selectAll.checked = allBoxes.length > 0 && checked.length === allBoxes.length;
  }
}

// Export multiple selected groups to clipboard / 批量导出选中的标签组到剪贴板
async function exportSelectedGroups() {
  const checkboxes = document.querySelectorAll('.ws-checkbox:checked');
  if (checkboxes.length === 0) return;

  const indices = Array.from(checkboxes).map(cb => parseInt(cb.dataset.wsIndex, 10));
  const allWs = getAllWorkspaces();

  const exportData = indices.map(idx => {
    const ws = allWs[idx];
    if (!ws || !ws.tabs) return null;
    return {
      name: ws.title,
      color: ws.color,
      urls: ws.tabs.map(t => t.url),
      exportedAt: new Date().toISOString()
    };
  }).filter(d => d !== null);

  if (exportData.length === 0) {
    showStatus('warn', '选中的标签组没有标签可导出');
    return;
  }

  const jsonStr = JSON.stringify(exportData, null, 2);
  const totalTabs = exportData.reduce((sum, d) => sum + d.urls.length, 0);

  try {
    await navigator.clipboard.writeText(jsonStr);
    showStatus('success', `已导出 ${exportData.length} 个标签组（共 ${totalTabs} 个标签）到剪贴板。切换到目标工作区后点击"📥 导入标签组"即可导入。`);
  } catch (e) {
    // Fallback: use textarea / 备用方案：用 textarea
    const textarea = document.createElement('textarea');
    textarea.value = jsonStr;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      showStatus('success', `已导出 ${exportData.length} 个标签组（共 ${totalTabs} 个标签）到剪贴板。`);
    } catch (err) {
      showStatus('error', '复制到剪贴板失败: ' + err.message);
    }
    document.body.removeChild(textarea);
  }
}

// Import tab group / 导入标签组
document.getElementById('btn-import').addEventListener('click', showImportDialog);

async function showImportDialog() {
  const container = document.getElementById('import-dialog-container');
  let clipboardText = '';

  try {
    clipboardText = await navigator.clipboard.readText();
  } catch (e) {
    clipboardText = '';
  }

  let importData = null;
  let parseError = '';

  if (clipboardText) {
    try {
      const parsed = JSON.parse(clipboardText);
      if (Array.isArray(parsed)) {
        // Multi-group export format (v2.8+) / 多标签组导出格式
        importData = parsed.filter(g => g.urls && Array.isArray(g.urls));
        if (importData.length === 0) {
          parseError = '剪贴板中的数组不包含有效的标签组数据';
          importData = null;
        }
      } else if (parsed.urls && Array.isArray(parsed.urls)) {
        // Single group export format / 单标签组导出格式
        importData = parsed;
      } else {
        parseError = '剪贴板内容不是有效的导出数据';
      }
    } catch (e) {
      // 尝试当作纯 URL 列表解析（每行一个 URL）
      const lines = clipboardText.trim().split('\n').map(l => l.trim()).filter(l => l.startsWith('http'));
      if (lines.length > 0) {
        importData = { name: '', urls: lines };
      } else {
        parseError = '剪贴板内容无法识别';
      }
    }
  }

  if (importData && Array.isArray(importData) && importData.length > 0) {
    // Multi-group import / 多标签组导入
    const totalUrls = importData.reduce((sum, g) => sum + g.urls.length, 0);
    const groupPreview = importData.map((g, i) =>
      `<div class="url-line"><strong>${i + 1}. ${escapeHtml(g.name || '未命名')}</strong> <span style="color:#b2bec3;">(${g.urls.length} 个标签)</span></div>`
    ).join('');

    container.innerHTML = `
      <div class="import-dialog">
        <h3>📥 导入标签组</h3>
        <p style="font-size:12px;color:#636e72;margin-bottom:8px;">检测到剪贴板中有 <strong>${importData.length} 个标签组</strong>（共 ${totalUrls} 个 URL）：</p>
        <div class="import-preview">${groupPreview}</div>
        <div class="import-actions">
          <button class="btn btn-success btn-sm" id="btn-confirm-import">✅ 确认导入全部</button>
          <button class="btn btn-outline btn-sm" id="btn-cancel-import">取消</button>
        </div>
      </div>
    `;

    document.getElementById('btn-confirm-import').addEventListener('click', () => doImportMulti(importData));
    document.getElementById('btn-cancel-import').addEventListener('click', () => {
      container.innerHTML = '';
    });
  } else if (importData && !Array.isArray(importData) && importData.urls.length > 0) {
    // 显示预览
    const nameInput = importData.name || '';
    const urlPreview = importData.urls.slice(0, 8).map((u, i) =>
      `<div class="url-line">${i + 1}. ${escapeHtml(u)}</div>`
    ).join('');
    const moreCount = importData.urls.length - 8;
    const moreHtml = moreCount > 0 ? `<div class="url-line" style="color:#a29bfe;">...还有 ${moreCount} 个</div>` : '';

    container.innerHTML = `
      <div class="import-dialog">
        <h3>📥 导入标签组</h3>
        <p style="font-size:12px;color:#636e72;margin-bottom:8px;">检测到剪贴板中有 ${importData.urls.length} 个 URL，确认导入：</p>
        <input type="text" class="import-input" id="import-name" value="${escapeHtml(nameInput)}" placeholder="标签组名称（可修改）">
        <div class="import-preview">
          ${urlPreview}
          ${moreHtml}
        </div>
        <div class="import-actions">
          <button class="btn btn-success btn-sm" id="btn-confirm-import">✅ 确认导入</button>
          <button class="btn btn-outline btn-sm" id="btn-cancel-import">取消</button>
        </div>
      </div>
    `;

    document.getElementById('btn-confirm-import').addEventListener('click', () => doImport(importData.urls));
    document.getElementById('btn-cancel-import').addEventListener('click', () => {
      container.innerHTML = '';
    });
  } else {
    // 没有有效数据
    container.innerHTML = `
      <div class="import-dialog">
        <h3>📥 导入标签组</h3>
        <p style="font-size:12px;color:#636e72;margin-bottom:8px;">
          ${parseError ? parseError + '<br>' : ''}
          请先在源工作区点击标签组的"📤 导出"按钮，将 URL 复制到剪贴板，然后切换到目标工作区再点此导入。
        </p>
        <p style="font-size:11px;color:#b2bec3;margin-bottom:8px;">
          也可以手动粘贴 URL（每行一个 http 开头的链接）：
        </p>
        <textarea class="import-input" id="import-manual-text" rows="4" placeholder="https://example.com&#10;https://example2.com" style="resize:vertical;font-family:monospace;"></textarea>
        <input type="text" class="import-input" id="import-manual-name" placeholder="标签组名称">
        <div class="import-actions">
          <button class="btn btn-success btn-sm" id="btn-manual-import">✅ 导入</button>
          <button class="btn btn-outline btn-sm" id="btn-cancel-import">取消</button>
        </div>
      </div>
    `;

    document.getElementById('btn-manual-import').addEventListener('click', () => {
      const text = document.getElementById('import-manual-text').value.trim();
      const name = document.getElementById('import-manual-name').value.trim();
      const urls = text.split('\n').map(l => l.trim()).filter(l => l.startsWith('http'));
      if (urls.length === 0) {
        showStatus('warn', '没有有效的 URL');
        return;
      }
      if (name) {
        window._importGroupName = name;
      }
      doImport(urls);
    });
    document.getElementById('btn-cancel-import').addEventListener('click', () => {
      container.innerHTML = '';
    });
  }
}

async function doImport(urls) {
  const container = document.getElementById('import-dialog-container');
  const nameInput = document.getElementById('import-name');
  const groupName = (nameInput && nameInput.value.trim()) || window._importGroupName || '导入的标签组';
  window._importGroupName = null;

  container.innerHTML = `
    <div class="import-dialog">
      <h3>⏳ 导入中...</h3>
      <p style="font-size:12px;color:#636e72;">正在打开 ${urls.length} 个标签并创建标签组 "${escapeHtml(groupName)}"</p>
      <div class="import-preview" id="import-progress">准备中...</div>
    </div>
  `;

  const progressEl = document.getElementById('import-progress');
  let opened = 0;
  let failed = 0;
  const tabIds = [];

  for (let i = 0; i < urls.length; i++) {
    try {
      const tab = await chrome.tabs.create({ url: urls[i], active: false });
      tabIds.push(tab.id);
      opened++;
      progressEl.innerHTML = `已打开 ${opened}/${urls.length} 个标签...`;
    } catch (e) {
      failed++;
      progressEl.innerHTML = `已打开 ${opened}/${urls.length}（失败 ${failed}）...`;
    }
  }

  await new Promise(r => setTimeout(r, 500));

  if (tabIds.length > 0) {
    try {
      const groupId = await chrome.tabs.group({ tabIds: tabIds });
      await chrome.tabGroups.update(groupId, { title: groupName });
      progressEl.innerHTML += `<br>✅ 已创建标签组 "${escapeHtml(groupName)}"`;
    } catch (e) {
      progressEl.innerHTML += `<br>⚠️ 标签组创建失败: ${e.message}`;
    }
  }

  container.innerHTML = `
    <div class="import-dialog">
      <h3>✅ 导入完成</h3>
      <p style="font-size:12px;color:#636e72;">
        成功打开 ${opened} 个标签，创建标签组 "${escapeHtml(groupName)}"${failed > 0 ? `，失败 ${failed} 个` : ''}。
      </p>
      <p style="font-size:11px;color:#b2bec3;margin-top:6px;">
        💡 如需删除源工作区中的原标签组，请切换回去手动关闭。
      </p>
      <div class="import-actions">
        <button class="btn btn-outline btn-sm" id="btn-close-import-dialog">关闭</button>
      </div>
    </div>
  `;

  document.getElementById('btn-close-import-dialog').addEventListener('click', () => {
    container.innerHTML = '';
    scanTabs();
  });

  showStatus('success', `导入完成：${opened} 个标签已归入 "${groupName}"`);
}

// Import multiple groups (v2.8 batch export format) / 批量导入多个标签组
async function doImportMulti(groups) {
  const container = document.getElementById('import-dialog-container');
  const totalUrls = groups.reduce((sum, g) => sum + g.urls.length, 0);

  container.innerHTML = `
    <div class="import-dialog">
      <h3>⏳ 批量导入中...</h3>
      <p style="font-size:12px;color:#636e72;">正在导入 ${groups.length} 个标签组（共 ${totalUrls} 个标签）</p>
      <div class="import-preview" id="import-progress">准备中...</div>
    </div>
  `;

  const progressEl = document.getElementById('import-progress');
  let totalOpened = 0;
  let totalFailed = 0;
  let groupResults = [];

  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const groupName = g.name || `导入的标签组 ${gi + 1}`;
    const tabIds = [];

    progressEl.innerHTML = `正在导入第 ${gi + 1}/${groups.length} 个标签组 "${escapeHtml(groupName)}"...`;

    for (let i = 0; i < g.urls.length; i++) {
      try {
        const tab = await chrome.tabs.create({ url: g.urls[i], active: false });
        tabIds.push(tab.id);
        totalOpened++;
      } catch (e) {
        totalFailed++;
      }
    }

    await new Promise(r => setTimeout(r, 300));

    if (tabIds.length > 0) {
      try {
        const groupId = await chrome.tabs.group({ tabIds: tabIds });
        await chrome.tabGroups.update(groupId, { title: groupName });
        groupResults.push({ name: groupName, count: tabIds.length, success: true });
      } catch (e) {
        groupResults.push({ name: groupName, count: tabIds.length, success: false, error: e.message });
      }
    }
  }

  const resultsHtml = groupResults.map(r =>
    `<div class="url-line">${r.success ? '✅' : '⚠️'} ${escapeHtml(r.name)} (${r.count} 个标签)${r.error ? ' — ' + escapeHtml(r.error) : ''}</div>`
  ).join('');

  container.innerHTML = `
    <div class="import-dialog">
      <h3>✅ 批量导入完成</h3>
      <p style="font-size:12px;color:#636e72;">
        共导入 ${groups.length} 个标签组，成功打开 ${totalOpened} 个标签${totalFailed > 0 ? `，失败 ${totalFailed} 个` : ''}。
      </p>
      <div class="import-preview">${resultsHtml}</div>
      <div class="import-actions">
        <button class="btn btn-outline btn-sm" id="btn-close-import-dialog">关闭</button>
      </div>
    </div>
  `;

  document.getElementById('btn-close-import-dialog').addEventListener('click', () => {
    container.innerHTML = '';
    scanTabs();
  });

  showStatus('success', `批量导入完成：${groups.length} 个标签组，${totalOpened} 个标签`);
}

// ============================================
// 3. Prompt Generation + AI Analysis / 生成提示词 + AI 分析
// ============================================
function generatePrompt() {
  const allWs = getAllWorkspaces();

  // Build existing groups section / 构建已有标签组部分
  let groupsText = '';
  if (allWs.length === 0) {
    groupsText = '（暂无已有标签组）';
  } else {
    allWs.forEach((ws, i) => {
      groupsText += `### 标签组${i + 1}: "${ws.title}"\n`;
      if (ws.tabs && ws.tabs.length > 0) {
        ws.tabs.forEach(t => { groupsText += `- ${t.title}\n`; });
      } else {
        groupsText += '- （无标签）\n';
      }
      groupsText += '\n';
    });
  }

  // Build ungrouped tabs section / 构建未分组标签部分
  let tabsText = '';
  if (scanData.ungrouped.length === 0) {
    tabsText = '（暂无未分组标签）';
  } else {
    scanData.ungrouped.forEach(tab => {
      tabsText += `- ${tab.labelId}: "${tab.title}" (${tab.url})\n`;
    });
  }

  // Use custom template or default / 使用自定义模板或默认模板
  const template = customPromptTemplate || DEFAULT_PROMPT_TEMPLATE;

  // Replace placeholders with actual data / 用实际数据替换占位符
  if (template.includes('{{EXISTING_GROUPS}}') || template.includes('{{UNGROUPED_TABS}}')) {
    return template
      .replace('{{EXISTING_GROUPS}}', groupsText.trim())
      .replace('{{UNGROUPED_TABS}}', tabsText.trim());
  } else {
    // If no placeholders, append data to the end
    // 如果没有占位符，将数据追加到模板末尾
    return template + '\n\n## 已有标签组\n\n' + groupsText + '\n## 未分组标签\n\n' + tabsText;
  }
}

document.getElementById('btn-auto-analyze').addEventListener('click', autoAnalyze);

async function autoAnalyze() {
  const config = getCurrentConfig();
  if (!config || !config.apiKey) {
    showStatus('warn', '请先在"AI 设置"中配置并保存一个 AI 配置');
    document.getElementById('settings-panel').classList.remove('hidden');
    document.getElementById('settings-arrow').textContent = '▲';
    return;
  }

  if (scanData.ungrouped.length === 0) {
    showStatus('info', '没有未分组标签需要分析，请先到"扫描标签"步骤');
    return;
  }

  const btn = document.getElementById('btn-auto-analyze');
  const originalText = btn.innerHTML;
  btn.innerHTML = '<span class="loader"></span> AI 分析中...';
  btn.disabled = true;

  try {
    const prompt = generatePrompt();
    lastPrompt = prompt;
    document.getElementById('debug-prompt').value = prompt;

    const response = await callAI(prompt, config);
    lastRawResponse = response;
    document.getElementById('debug-response').value = response;
    document.getElementById('debug-toggle').style.display = 'flex';

    const rawActions = parseActionsFromText(response);
    const actions = validateActions(rawActions);

    if (actions.length === 0) {
      showStatus('warn', 'AI 返回的内容无法解析为可执行建议，请点击"调试信息"查看原始回复');
      return;
    }

    renderActions(actions);
    showStatus('success', `AI 分析完成！共 ${actions.length} 条建议。`);
    document.getElementById('action-buttons').classList.remove('hidden');
    showStep(3);
  } catch (err) {
    document.getElementById('debug-toggle').style.display = 'flex';
    if (lastRawResponse) {
      document.getElementById('debug-response').value = lastRawResponse;
    }
    showStatus('error', 'AI 分析失败: ' + err.message + '（请点击"调试信息"查看原始回复）');
  } finally {
    btn.innerHTML = originalText;
    btn.disabled = false;
  }
}

function parseActionsFromText(text) {
  if (!text) throw new Error('AI 返回为空');

  let candidates = [];

  // 1. 提取代码块
  const codeBlockMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (codeBlockMatch) candidates.push(codeBlockMatch[1].trim());

  // 2. 提取最外层 JSON 数组
  const arrayMatch = text.match(/\[[\s\S]*\]/);
  if (arrayMatch) candidates.push(arrayMatch[0]);

  // 3. 原始文本
  candidates.push(text.trim());

  // 4. 修复后重试
  for (const candidate of candidates) {
    const repaired = repairJson(candidate);
    try {
      const actions = JSON.parse(repaired);
      if (Array.isArray(actions)) return actions;
    } catch (e) { /* 继续尝试 */ }

    // 5. 兜底：逐条正则提取 {...} 对象
    const extracted = extractObjects(candidate);
    if (extracted.length > 0) return extracted;
  }

  throw new Error('无法解析 AI 返回的 JSON');
}

function repairJson(str) {
  let s = str.trim();

  // 移除 BOM
  s = s.replace(/^\uFEFF/, '');

  // 如果开头有文字，尝试从第一个 [ 或 { 开始
  const firstBracket = s.search(/[\[{]/);
  if (firstBracket > 0) s = s.slice(firstBracket);

  // 移除 // 注释
  s = s.replace(/\/\/.*$/gm, '');

  // 移除 /* */ 注释
  s = s.replace(/\/\*[\s\S]*?\*\//g, '');

  // 去掉对象/数组末尾的逗号
  s = s.replace(/,(\s*[}\]])/g, '$1');

  // 处理单引号
  s = s.replace(/'/g, '"');

  // 补齐缺失的末尾括号
  const openBrackets = (s.match(/\[/g) || []).length - (s.match(/\]/g) || []).length;
  const openBraces = (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length;
  if (openBrackets > 0) s += ']'.repeat(openBrackets);
  if (openBraces > 0) s += '}'.repeat(openBraces);

  return s;
}

function extractObjects(str) {
  const actions = [];
  const regex = /\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g;
  const matches = str.match(regex) || [];

  for (const raw of matches) {
    const repaired = repairJson(raw);
    try {
      const obj = JSON.parse(repaired);
      if (obj && typeof obj === 'object' && obj.action) {
        actions.push(obj);
      }
    } catch (e) { /* 忽略单条解析失败 */ }
  }

  return actions;
}

function validateActions(rawActions) {
  if (!Array.isArray(rawActions)) return [];
  const valid = [];
  const validTypes = ['move', 'close', 'newgroup'];

  rawActions.forEach(action => {
    if (!action || typeof action !== 'object') return;
    const type = (action.action || '').toLowerCase().trim();

    // 容错：AI 可能用中文描述 action
    const typeMap = {
      '合并': 'move', '移动': 'move', 'move': 'move',
      '关闭': 'close', '删除': 'close', 'close': 'close',
      '新建': 'newgroup', '新组': 'newgroup', 'newgroup': 'newgroup', 'new group': 'newgroup'
    };
    const resolvedType = typeMap[type] || (validTypes.includes(type) ? type : null);
    if (!resolvedType) return;

    const cleaned = { ...action, action: resolvedType };

    if (resolvedType === 'move') {
      if (!cleaned.tab) return;
      cleaned.tab = String(cleaned.tab).toUpperCase().trim();
      if (!cleaned.workspace) return;
    } else if (resolvedType === 'close') {
      if (!cleaned.tab) return;
      cleaned.tab = String(cleaned.tab).toUpperCase().trim();
    } else if (resolvedType === 'newgroup') {
      if (!cleaned.tabs || !Array.isArray(cleaned.tabs) || cleaned.tabs.length === 0) return;
      cleaned.tabs = cleaned.tabs.map(t => String(t).toUpperCase().trim());
      if (!cleaned.workspace) cleaned.workspace = '新标签组';
    }

    valid.push(cleaned);
  });

  return valid;
}

async function callAI(prompt, config) {
  const provider = PROVIDERS[config.provider] || PROVIDERS.custom;
  let url = config.customUrl ? config.customUrl : (config.provider === 'custom' ? '' : provider.url);
  if (!url) throw new Error('API 地址为空，请在设置中填写');

  url = url.trim().replace(/\/+$/, '');
  if (!url.endsWith('/v1/chat/completions')) {
    if (url.endsWith('/v1')) {
      url += '/chat/completions';
    } else if (url.endsWith('/v1/')) {
      url += 'chat/completions';
    } else {
      url += '/v1/chat/completions';
    }
  }

  if (!config.model) throw new Error('模型名称为空，请在设置中选择或输入模型');

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: 'You are a browser tab management assistant. Respond only with the requested JSON array.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.3,
        max_tokens: 4000
      })
    });
  } catch (fetchErr) {
    lastRawResponse = `[网络请求失败] ${fetchErr.message}`;
    throw new Error(`网络请求失败: ${fetchErr.message}（请检查 API 地址是否正确、网络是否畅通）`);
  }

  const responseText = await response.text();

  lastRawResponse = responseText;
  try { document.getElementById('debug-response').value = responseText; } catch(e) {}

  if (responseText.trimStart().startsWith('<')) {
    const titleMatch = responseText.match(/<title[^>]*>([^<]*)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].trim() : '';
    let hint = '请检查 API 地址是否包含完整路径 /v1/chat/completions';
    if (pageTitle.includes('New API') || pageTitle.includes('API')) {
      hint = `你使用的是中转站（${pageTitle}），API 地址需要填完整接口路径，不能只填域名。\n正确格式: https://你的中转站域名/v1/chat/completions`;
    }
    throw new Error(`API 返回了 HTML 网页而非 JSON 数据。\n\n原因: API 地址指向了网站首页，缺少接口路径。\n${hint}\n\n当前请求地址: ${url}`);
  }

  let data;
  try {
    data = JSON.parse(responseText);
  } catch (parseErr) {
    throw new Error(`API 返回内容无法解析为 JSON: ${parseErr.message}`);
  }

  if (!response.ok) {
    let msg = `API 错误 ${response.status}`;
    if (data.error && data.error.message) msg += ': ' + data.error.message;
    else if (data.message) msg += ': ' + data.message;
    throw new Error(msg);
  }

  if (!data.choices || !data.choices[0] || !data.choices[0].message) {
    throw new Error(`AI 返回格式异常（缺少 choices 字段）`);
  }

  return data.choices[0].message.content;
}

// ============================================
// 4. Render Suggestions + Execute / 渲染建议 + 执行
// ============================================
function renderActions(actions) {
  const container = document.getElementById('action-list');
  document.getElementById('action-count').textContent = actions.length;

  const icons = { move: '➡️', close: '🗑️', newgroup: '📁' };

  container.innerHTML = actions.map((action, index) => {
    const type = action.action || 'move';
    const icon = icons[type] || '❓';
    let titleHtml = '', detail = '', tabsHtml = '';

    if (type === 'move') {
      const tabInfo = scanData.ungrouped.find(t => t.labelId === action.tab);
      const tabTitle = tabInfo ? tabInfo.title : `标签 ${action.tab}`;
      const tabId = tabInfo ? tabInfo.tabId : null;
      titleHtml = tabId
        ? `<span class="action-tab-link" data-jump-tab="${tabId}" title="点击跳转到此标签页">🔗 ${escapeHtml(tabTitle)}</span>`
        : escapeHtml(tabTitle);
      detail = `合并到 → "${action.workspace || '?'}"`;
    } else if (type === 'close') {
      const tabInfo = scanData.ungrouped.find(t => t.labelId === action.tab);
      const tabTitle = tabInfo ? tabInfo.title : `标签 ${action.tab}`;
      const tabId = tabInfo ? tabInfo.tabId : null;
      titleHtml = tabId
        ? `<span class="action-tab-link" data-jump-tab="${tabId}" title="点击跳转到此标签页">🔗 ${escapeHtml(tabTitle)}</span>`
        : escapeHtml(tabTitle);
      detail = '关闭此标签';
    } else if (type === 'newgroup') {
      const tabLabels = action.tabs || [];
      const title = `创建新标签组: "${action.workspace || '新组'}"`;
      titleHtml = escapeHtml(title);

      const tabItems = tabLabels.map(l => {
        const t = scanData.ungrouped.find(t => t.labelId === l);
        const tabTitle = t ? t.title : l;
        const tabId = t ? t.tabId : null;
        return tabId
          ? `<div class="action-sub-tab" data-jump-tab="${tabId}" title="点击跳转到此标签页">🔗 ${escapeHtml(tabTitle)}</div>`
          : `<div class="action-sub-tab">${escapeHtml(tabTitle)}</div>`;
      }).join('');

      tabsHtml = `
        <div class="action-tabs-collapse">
          <div class="action-tabs-toggle" data-toggle-index="${index}">
            <span class="chevron-mini">▶</span> 包含 ${tabLabels.length} 个标签（点击展开）
          </div>
          <div class="action-tabs-list hidden" id="action-tabs-${index}">
            ${tabItems}
          </div>
        </div>
      `;
    }

    const reason = action.reason ? `<div class="action-reason">理由: ${escapeHtml(action.reason)}</div>` : '';

    return `
      <div class="action-item" id="action-${index}">
        <div class="action-type ${type}">${icon}</div>
        <div class="action-info">
          <div class="action-title">${titleHtml}</div>
          ${detail ? `<div class="action-detail">${escapeHtml(detail)}</div>` : ''}
          ${tabsHtml}
          ${reason}
        </div>
        <button class="btn btn-sm btn-success" data-exec-index="${index}">执行</button>
      </div>
    `;
  }).join('');

  window._actions = actions;
}

// Event delegation for action list (replaces inline onclick — Manifest V3 CSP fix)
// 事件委托替代内联 onclick（Manifest V3 CSP 修复）
document.getElementById('action-list').addEventListener('click', async (e) => {
  // Execute button / 执行按钮
  const execBtn = e.target.closest('[data-exec-index]');
  if (execBtn) {
    const idx = parseInt(execBtn.dataset.execIndex, 10);
    if (!isNaN(idx)) await executeAction(idx);
    return;
  }

  // Jump to tab / 跳转到标签页
  const jumpEl = e.target.closest('[data-jump-tab]');
  if (jumpEl) {
    const tabId = parseInt(jumpEl.dataset.jumpTab, 10);
    if (!isNaN(tabId)) await jumpToTab(tabId);
    return;
  }

  // Toggle collapsible tab list / 切换折叠标签列表
  const toggleEl = e.target.closest('[data-toggle-index]');
  if (toggleEl) {
    const idx = toggleEl.dataset.toggleIndex;
    const list = document.getElementById('action-tabs-' + idx);
    if (list) {
      list.classList.toggle('hidden');
      const chevron = toggleEl.querySelector('.chevron-mini');
      if (chevron) chevron.textContent = list.classList.contains('hidden') ? '▶' : '▼';
    }
    return;
  }
});

// Jump to a specific tab and focus its window / 跳转到指定标签页并激活其窗口
async function jumpToTab(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.windowId) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    await chrome.tabs.update(tabId, { active: true });
  } catch (err) {
    showStatus('warn', '无法跳转到此标签页：' + err.message);
  }
}

async function executeAction(index) {
  const action = window._actions[index];
  if (!action) return;

  const item = document.getElementById('action-' + index);
  const btn = item.querySelector('[data-exec-index]');
  if (!btn) return;
  btn.innerHTML = '<span class="loader"></span>';
  btn.disabled = true;

  try {
    if (action.action === 'move') await executeMove(action);
    else if (action.action === 'close') await executeClose(action);
    else if (action.action === 'newgroup') await executeNewGroup(action);

    item.classList.add('done');
    btn.innerHTML = '✅';
    btn.classList.remove('btn-success');
    btn.classList.add('btn-outline');
  } catch (err) {
    btn.innerHTML = '❌';
    showStatus('error', `操作失败: ${err.message}`);
  }
}

async function executeMove(action) {
  const tabId = scanData.tabMap[action.tab];
  if (!tabId) throw new Error(`找不到标签 ${action.tab}`);

  const openWs = scanData.openGroups.find(w =>
    w.title === action.workspace || w.title.includes(action.workspace)
  );

  if (openWs) {
    await chrome.tabs.group({ tabIds: [tabId], groupId: openWs.id });
  } else {
    const groupId = await chrome.tabs.group({ tabIds: [tabId] });
    await chrome.tabGroups.update(groupId, { title: action.workspace });
    scanData.openGroups.push({ id: groupId, title: action.workspace, color: 'blue', windowId: null, tabs: [] });
  }
}

async function executeClose(action) {
  const tabId = scanData.tabMap[action.tab];
  if (!tabId) throw new Error(`找不到标签 ${action.tab}`);
  await chrome.tabs.remove(tabId);
}

async function executeNewGroup(action) {
  const tabIds = (action.tabs || []).map(l => scanData.tabMap[l]).filter(id => id);
  if (tabIds.length === 0) throw new Error('没有找到可操作的标签');

  const groupId = await chrome.tabs.group({ tabIds: tabIds });
  await chrome.tabGroups.update(groupId, { title: action.workspace || '新标签组' });
  scanData.openGroups.push({ id: groupId, title: action.workspace || '新标签组', color: 'blue', windowId: null, tabs: [] });
}

document.getElementById('btn-execute-all').addEventListener('click', async () => {
  const btn = document.getElementById('btn-execute-all');
  btn.innerHTML = '<span class="loader"></span> 执行中...';
  btn.disabled = true;

  const actions = window._actions || [];
  let success = 0, fail = 0;

  for (let i = 0; i < actions.length; i++) {
    const item = document.getElementById('action-' + i);
    if (item && item.classList.contains('done')) continue;
    try { await executeAction(i); success++; } catch (err) { fail++; }
  }

  btn.innerHTML = '⚡ 全部执行';
  btn.disabled = false;

  if (fail === 0) showStatus('success', `全部完成！成功 ${success} 条。`);
  else showStatus('warn', `成功 ${success} 条，失败 ${fail} 条。`);
});

document.getElementById('btn-rescan').addEventListener('click', () => {
  clearStatus();
  scanTabs();
  showStep(1);
});

// ============================================
// 5. Multi-AI Config Management / 多 AI 配置管理
// ============================================
document.getElementById('settings-toggle').addEventListener('click', () => {
  const panel = document.getElementById('settings-panel');
  const arrow = document.getElementById('settings-arrow');
  panel.classList.toggle('hidden');
  arrow.textContent = panel.classList.contains('hidden') ? '▼' : '▲';
});

document.getElementById('debug-toggle').addEventListener('click', () => {
  const panel = document.getElementById('debug-panel');
  const arrow = document.getElementById('debug-arrow');
  panel.classList.toggle('hidden');
  arrow.textContent = panel.classList.contains('hidden') ? '▼' : '▲';
});

document.getElementById('config-selector').addEventListener('change', (e) => {
  const val = e.target.value;
  if (val === 'new') {
    currentConfigId = null;
    clearConfigForm();
  } else {
    currentConfigId = val;
    const config = aiConfigs.find(c => c.id === val);
    if (config) fillConfigForm(config);
  }
  updateApiStatus();
});

document.getElementById('ai-provider').addEventListener('change', (e) => {
  const key = e.target.value;
  const provider = PROVIDERS[key];
  const modelSelect = document.getElementById('ai-model');

  if (key === 'custom') {
    modelSelect.innerHTML = '<option value="">-- 手动输入模型名 --</option>';
  } else {
    modelSelect.innerHTML = provider.models.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
    modelSelect.value = provider.defaultModel;
  }

  const keyLink = document.getElementById('get-key-link');
  if (provider.keyUrl) { keyLink.href = provider.keyUrl; keyLink.style.display = 'inline'; }
  else { keyLink.style.display = 'none'; }
});

async function loadAIConfigs() {
  try {
    const stored = await chrome.storage.local.get(['tma_ai_configs', 'tma_current_config']);

    if (!stored.tma_ai_configs) {
      const old = await chrome.storage.local.get(['tma_settings']);
      if (old.tma_settings && old.tma_settings.apiKey) {
        aiConfigs = [{
          id: Date.now().toString(),
          alias: old.tma_settings.alias || `${PROVIDERS[old.tma_settings.provider]?.name || '自定义'} · ${old.tma_settings.model || ''}`,
          provider: old.tma_settings.provider || 'deepseek',
          apiKey: old.tma_settings.apiKey,
          customUrl: old.tma_settings.customUrl || '',
          model: old.tma_settings.model || 'deepseek-chat'
        }];
        currentConfigId = aiConfigs[0].id;
        await chrome.storage.local.set({ tma_ai_configs: aiConfigs, tma_current_config: currentConfigId });
        await chrome.storage.local.remove('tma_settings');
        return;
      }
    }

    aiConfigs = stored.tma_ai_configs || [];
    currentConfigId = stored.tma_current_config || (aiConfigs.length > 0 ? aiConfigs[0].id : null);
  } catch (e) {
    aiConfigs = [];
    currentConfigId = null;
  }
}

async function saveAIConfigs() {
  await chrome.storage.local.set({ tma_ai_configs: aiConfigs, tma_current_config: currentConfigId });
}

function renderConfigSelector() {
  const sel = document.getElementById('config-selector');
  sel.innerHTML = '<option value="new">+ 新建配置</option>' +
    aiConfigs.map(c => `<option value="${c.id}">${escapeHtml(c.alias || '未命名配置')}</option>`).join('');
  sel.value = currentConfigId || 'new';
}

function fillConfigForm(config) {
  document.getElementById('ai-alias').value = config.alias || '';
  document.getElementById('ai-provider').value = config.provider;
  document.getElementById('ai-api-key').value = config.apiKey || '';
  document.getElementById('ai-custom-url').value = config.customUrl || '';

  const provider = PROVIDERS[config.provider] || PROVIDERS.custom;
  const modelSelect = document.getElementById('ai-model');

  if (config.provider === 'custom') {
    modelSelect.innerHTML = '<option value="">-- 手动输入模型名 --</option>';
  } else {
    modelSelect.innerHTML = provider.models.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
  }

  const presetModelIds = provider.models.map(m => m.id);
  const savedModel = config.model || '';
  if (savedModel && presetModelIds.includes(savedModel)) {
    modelSelect.value = savedModel;
    document.getElementById('ai-custom-model').value = '';
  } else if (savedModel) {
    document.getElementById('ai-custom-model').value = savedModel;
  } else {
    modelSelect.value = provider.defaultModel;
    document.getElementById('ai-custom-model').value = '';
  }

  const keyLink = document.getElementById('get-key-link');
  if (provider.keyUrl) { keyLink.href = provider.keyUrl; keyLink.style.display = 'inline'; }
  else { keyLink.style.display = 'none'; }
}

function clearConfigForm() {
  document.getElementById('ai-alias').value = '';
  document.getElementById('ai-provider').value = 'deepseek';
  document.getElementById('ai-api-key').value = '';
  document.getElementById('ai-custom-url').value = '';
  document.getElementById('ai-custom-model').value = '';
  document.getElementById('ai-provider').dispatchEvent(new Event('change'));
}

function getFormValues() {
  const providerKey = document.getElementById('ai-provider').value;
  const manualModel = document.getElementById('ai-custom-model').value.trim();
  const selectModel = document.getElementById('ai-model').value;
  const model = manualModel || selectModel;
  return {
    alias: document.getElementById('ai-alias').value.trim(),
    provider: providerKey,
    apiKey: document.getElementById('ai-api-key').value.trim(),
    customUrl: document.getElementById('ai-custom-url').value.trim(),
    model: model
  };
}

document.getElementById('btn-save-settings').addEventListener('click', async () => {
  const values = getFormValues();
  if (!values.apiKey) { showStatus('warn', '请输入 API Key'); return; }
  if (!values.alias) {
    const pName = PROVIDERS[values.provider]?.name || '自定义';
    values.alias = `${pName} · ${values.model || '默认'}`;
  }

  if (!currentConfigId) {
    const newConfig = { id: Date.now().toString(), ...values };
    aiConfigs.push(newConfig);
    currentConfigId = newConfig.id;
  } else {
    const idx = aiConfigs.findIndex(c => c.id === currentConfigId);
    if (idx >= 0) aiConfigs[idx] = { ...aiConfigs[idx], ...values };
  }

  await saveAIConfigs();
  renderConfigSelector();
  updateApiStatus();
  showStatus('success', `配置已保存：${values.alias}`);
});

document.getElementById('btn-delete-config').addEventListener('click', async () => {
  if (!currentConfigId) { showStatus('warn', '当前是新建模式，无需删除'); return; }
  aiConfigs = aiConfigs.filter(c => c.id !== currentConfigId);
  currentConfigId = aiConfigs.length > 0 ? aiConfigs[0].id : null;
  await saveAIConfigs();
  renderConfigSelector();
  if (currentConfigId) fillConfigForm(getCurrentConfig());
  else clearConfigForm();
  updateApiStatus();
  showStatus('success', '配置已删除');
});

function updateApiStatus() {
  const statusEl = document.getElementById('api-status');
  const config = getCurrentConfig();
  if (config && config.apiKey) {
    statusEl.textContent = `✅ ${config.alias}`;
    statusEl.className = 'api-status ok';
  } else {
    statusEl.textContent = '未配置 API Key';
    statusEl.className = 'api-status missing';
  }
}

// ============================================
// Prompt Template Management / 提示词模板管理
// ============================================
async function loadPromptTemplate() {
  try {
    const stored = await chrome.storage.local.get(['tma_prompt_template']);
    customPromptTemplate = stored.tma_prompt_template || '';
  } catch (e) {
    customPromptTemplate = '';
  }

  const textarea = document.getElementById('prompt-template-editor');
  if (textarea) {
    textarea.value = customPromptTemplate || DEFAULT_PROMPT_TEMPLATE;
  }
}

async function savePromptTemplate() {
  const textarea = document.getElementById('prompt-template-editor');
  if (!textarea) return;

  const value = textarea.value.trim();
  if (value === DEFAULT_PROMPT_TEMPLATE.trim() || value === '') {
    customPromptTemplate = '';
    await chrome.storage.local.remove('tma_prompt_template');
    showStatus('success', '提示词模板已重置为默认');
  } else {
    customPromptTemplate = value;
    await chrome.storage.local.set({ tma_prompt_template: value });
    showStatus('success', '提示词模板已保存');
  }
}

function resetPromptTemplate() {
  const textarea = document.getElementById('prompt-template-editor');
  if (textarea) {
    textarea.value = DEFAULT_PROMPT_TEMPLATE;
  }
  showStatus('info', '已恢复默认模板，点击"保存模板"生效');
}

// ============================================
// Utility Functions / 工具函数
// ============================================
function showStatus(type, message) {
  const area = document.getElementById('status-area');
  area.innerHTML = `<div class="status ${type}">${escapeHtml(message)}</div>`;
  area.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearStatus() {
  document.getElementById('status-area').innerHTML = '';
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

// ============================================
// Collapsible Sections / 折叠面板
// ============================================
function initCollapsible() {
  document.querySelectorAll('.section-title[data-target]').forEach(title => {
    title.addEventListener('click', () => {
      const targetId = title.getAttribute('data-target');
      const content = document.getElementById(targetId);
      if (!content) return;
      title.classList.toggle('collapsed');
      content.classList.toggle('collapsed');
    });
  });
}

// ============================================
// Initialization / 初始化
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
  initCollapsible();
  await loadAIConfigs();
  await loadPromptTemplate();
  renderConfigSelector();
  if (currentConfigId) fillConfigForm(getCurrentConfig());
  else clearConfigForm();
  updateApiStatus();

  // Prompt template panel toggle / 提示词模板面板开关
  const templateToggle = document.getElementById('template-toggle');
  if (templateToggle) {
    templateToggle.addEventListener('click', () => {
      const panel = document.getElementById('template-panel');
      const arrow = document.getElementById('template-arrow');
      if (panel) {
        panel.classList.toggle('hidden');
        if (arrow) arrow.textContent = panel.classList.contains('hidden') ? '▼' : '▲';
      }
    });
  }
  const btnSaveTemplate = document.getElementById('btn-save-template');
  if (btnSaveTemplate) btnSaveTemplate.addEventListener('click', savePromptTemplate);
  const btnResetTemplate = document.getElementById('btn-reset-template');
  if (btnResetTemplate) btnResetTemplate.addEventListener('click', resetPromptTemplate);

  setTimeout(scanTabs, 200);
});
