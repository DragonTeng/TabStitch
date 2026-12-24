// AI and local suggestions use the same immutable snapshot and review format.
export const templates = {
  tabs: `根据下列数据整理未分组标签。优先加入已有组。只有同一主题有至少两个标签时才新建组，组名简短具体。证据不足的标签跳过。
已有组（含示例页面） {{EXISTING_GROUPS}}
未分组标签 {{UNGROUPED_TABS}}
只返回 JSON 数组，格式如
[{"action":"move","tab":"T1","workspace":"G1","reason":"与组内项目相同"},{"action":"newgroup","tabs":["T2","T3"],"workspace":"旅行规划","reason":"同一行程的酒店与交通"}]
每个标签最多出现一次，使用给定编号，仅在同一窗口内整理。理由用简短中文，无建议返回 []。`,
  merge: `找出主题或用途高度相似的已有组，选择将小组合入大组，避免合并后超过 20 页。仅在同一窗口内合并。一个源组只能出现一次，不能同时作为目标。
已有组（含示例页面） {{EXISTING_GROUPS}}
只返回 JSON 数组，使用给定组编号，如 [{"source":"G2","target":"G1","reason":"两个组都在调研同一个产品"}]。理由用简短中文，无建议返回 []。`
};

export const instructions = {
  ai: '综合页面标题、网站和已有组，优先按项目或具体主题整理。',
  function: '按用途归类，例如开发工具、阅读、购物或协作。'
};

export function hostname(url) {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.hostname : '';
  } catch { return ''; }
}

export function scopeFor(tabs, groups, windowId) {
  const eligible = t => !t.pinned && hostname(t.url) && (!windowId || t.windowId === windowId);
  const loose = tabs.filter(t => t.groupId === -1 && eligible(t));
  // A merge moves the whole group. Never propose moving hidden/internal pages.
  const available = groups.filter(g => g.tabs.length && g.tabs.every(eligible));
  return { tabs: loose, groups: available };
}

export function canMerge(groups) {
  return new Set(groups.map(g => g.windowId)).size < groups.length;
}

function cleanTitle(title) {
  return (title || '').replace(/https?:\/\/[^\s]+/gi, url => hostname(url))
    .replace(/[\r\n\t]+/g, ' ').slice(0, 96);
}

export function promptFor(scope, task, rule, allowClose, template = templates[task]) {
  const windows = new Map();
  function windowCode(id) {
    if (!windows.has(id)) windows.set(id, 'W' + (windows.size + 1));
    return windows.get(id);
  }
  const page = t => ({ title: cleanTitle(t.title), site: hostname(t.url) });
  const groups = scope.groups.map((g, i) => {
    const contextOnly = scope.changed && !scope.changed.has(g.id);
    return {
      id: 'G' + (i + 1), window: windowCode(g.windowId), name: cleanTitle(g.title),
      count: g.tabs.length,
      ...(contextOnly ? {contextOnly: true, sites: [...new Set(g.tabs.map(t => hostname(t.url)))].slice(0, 3)}
        : {sample: g.tabs.slice(0, 6).map(page)})
    };
  });
  const data = { EXISTING_GROUPS: groups };
  if (task === 'tabs') {
    data.UNGROUPED_TABS = scope.tabs.map((t, i) => ({
      id: 'T' + (i + 1), window: windowCode(t.windowId), ...page(t)
    }));
  }
  for (const key of Object.keys(data)) {
    if (!template.includes('{{' + key + '}}')) template += '\n' + key + ' {{' + key + '}}';
  }
  let prompt = template.replace(/\{\{(EXISTING_GROUPS|UNGROUPED_TABS)\}\}/g,
    (_, key) => JSON.stringify(data[key] || []));
  if (scope.changed) prompt += task === 'merge'
    ? '\n增量分析：contextOnly 组仅供比较，每条合并至少涉及一个未标记 contextOnly 的组。'
    : '\n增量分析：只整理本次列出的未分组标签。contextOnly 是可移入的已有组摘要。';
  if (task === 'tabs') {
    prompt += '\n分组规则：' + rule;
    prompt += allowClose
      ? '\n仅对明显冗余的页面可以建议 {"action":"close","tab":"T1","reason":"理由"}。'
      : '\n不要提出关闭标签的建议。';
  }
  return prompt;
}

export function parseSuggestions(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('模型没有返回内容，请检查模型或重试。');
  const body = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? text;
  const array = body.match(/\[[\s\S]*\]/)?.[0];
  if (array) {
    try {
      // Ignore trailing commas outside quoted strings. Never guess missing closing brackets.
      return JSON.parse(array.replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g, m => m === ',' ? '' : m));
    } catch { /* report incomplete or malformed results */ }
  }
  throw new Error('回复不是完整的 JSON 数组，请在调试信息中检查回复或缩小分析范围。');
}

function resolveGroup(groups, value) {
  if (typeof value !== 'string') return;
  const name = value.trim();
  const matches = groups.filter((g, i) => 'G' + (i + 1) === name || g.title === name);
  if (matches.length === 1) return matches[0];
}

export function validate(raw, scope, task, allowClose = false) {
  const { tabs, groups } = scope;
  const claimed = new Set(), sources = new Set(), targets = new Set();
  const byLabel = new Map(tabs.map((t, i) => ['T' + (i + 1), t]));
  const results = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const reason = typeof entry.reason === 'string' ? entry.reason.slice(0, 240) : '';
    if (task === 'merge') {
      const src = resolveGroup(groups, entry.source);
      const dest = resolveGroup(groups, entry.target);
      if (!src || !dest || src === dest || src.windowId !== dest.windowId ||
          sources.has(src) || targets.has(src) || sources.has(dest)) continue;
      if (scope.changed && !scope.changed.has(src.id) && !scope.changed.has(dest.id)) continue;
      sources.add(src);
      targets.add(dest);
      results.push({ type: 'merge', src, dest, tabs: src.tabs, reason });
      continue;
    }
    const action = String(entry.action).trim().toLowerCase();
    const type = ({ '合并': 'move', '移动': 'move', '关闭': 'close', '删除': 'close',
      '新建': 'newgroup', '新组': 'newgroup', 'new group': 'newgroup' })[action] || action;
    if (!['newgroup', 'move', 'close'].includes(type) || (type === 'close' && !allowClose)) continue;
    const labels = type === 'newgroup' ? entry.tabs : [entry.tab];
    if (!Array.isArray(labels) || !labels.length) continue;
    const pages = labels.map(l => typeof l === 'string' && byLabel.get(l.trim().toUpperCase()));
    if (pages.some(t => !t || claimed.has(t) || t.windowId !== pages[0].windowId) ||
        new Set(pages).size !== pages.length) continue;
    const name = typeof entry.workspace === 'string' ? entry.workspace.trim() : '';
    const dest = type === 'move' ? resolveGroup(groups, name) : null;
    if (type === 'move' && (!dest || dest.windowId !== pages[0].windowId)) continue;
    if (type === 'newgroup' && (!name || pages.length < 2 || /^G\d+$/.test(name))) continue;
    pages.forEach(t => claimed.add(t));
    results.push({ type, dest, tabs: pages, name: name.slice(0, 80), reason });
  }
  return results;
}

export function groupBySite(scope) {
  const buckets = new Map();
  for (const tab of scope.tabs) {
    const key = tab.windowId + '/' + hostname(tab.url);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(tab);
  }
  const results = [];
  for (const tabs of buckets.values()) {
    const name = hostname(tabs[0].url);
    const matching = scope.groups.filter(g => g.windowId === tabs[0].windowId &&
      g.tabs.every(t => hostname(t.url) === name));
    if (matching.length === 1) {
      results.push({ type: 'move', tabs, dest: matching[0], reason: '该组中的页面均来自 ' + name });
    } else if (!matching.length && tabs.length > 1) {
      results.push({ type: 'newgroup', tabs, name, reason: '来自同一网站的 ' + tabs.length + ' 个页面' });
    }
  }
  return results;
}

export function sameTab(before, after) {
  return after && before.id === after.id && before.windowId === after.windowId &&
    before.groupId === after.groupId && before.url === after.url &&
    before.pinned === after.pinned && (!after.pendingUrl || after.pendingUrl === before.url);
}

export async function applySuggestion(item, api) {
  const { type, tabs, dest, src } = item;
  const changed = new Error('标签或分组已变化，请重新分析。');
  const live = await Promise.all(tabs.map(t => api.tabs.get(t.id)));
  if (!live.every((t, i) => !t.pinned && sameTab(tabs[i], t))) throw changed;
  // Capture the live positions and group attributes immediately before the mutation.
  const undo = {
    type, windowId: live[0].windowId,
    tabs: live.map(({id, index, url}) => ({id, index, url}))
  };
  for (const group of [src, dest].filter(Boolean)) {
    const now = await api.tabGroups.get(group.id);
    if (now.windowId !== group.windowId || (now.title || '未命名') !== group.title) throw changed;
    if (group === src) {
      undo.source = {title: now.title || '', color: now.color, collapsed: now.collapsed};
    } else {
      undo.target = {id: now.id, title: now.title || ''};
    }
  }
  if (src && (await api.tabs.query({groupId: src.id})).length !== tabs.length) throw changed;
  const tabIds = tabs.map(t => t.id);
  if (type === 'close') {
    await api.tabs.remove(tabIds);
    return {undo};
  }
  if (dest) {
    await api.tabs.group({tabIds, groupId: dest.id});
    return {undo};
  }
  const title = item.name.trim();
  if (!title) throw new Error('请填写组名。');
  const id = await api.tabs.group({tabIds, createProperties: {windowId: tabs[0].windowId}});
  try { await api.tabGroups.update(id, {title}); }
  catch {
    undo.target = {id, title: ''};
    return {undo, warning: '已分组，但命名失败。可撤销或在浏览器中修改组名。'};
  }
  undo.target = {id, title};
  return {undo};
}
