import { hostname } from './analysis.js';

// An entry reverses a single successful action. Apply entries in reverse order
// because the captured index of each page is relative to that step.
export async function undoAction(entry, api) {
  const { type, target, source, windowId } = entry;
  const pages = [...entry.tabs].sort((a, b) => a.index - b.index);
  const ids = pages.map(t => t.id);
  const changed = new Error('页面或分组已改变，已跳过');
  if (type === 'close') {
    const [page] = pages;
    const current = await api.tabs.query({windowId});
    if (pages.length !== 1 || !hostname(page.url) || !current.length || current.some(t => t.id === page.id)) {
      throw changed;
    }
    await api.tabs.create({url: page.url, windowId, index: page.index, active: false});
    return '';
  }

  const now = await api.tabGroups.get(target.id);
  if (now.windowId !== windowId || (now.title || '') !== target.title) throw changed;
  const members = await api.tabs.query({groupId: target.id});
  if (type === 'newgroup' && members.length !== pages.length) throw changed;
  const byId = new Map(members.map(t => [t.id, t]));
  for (const page of pages) {
    const t = byId.get(page.id);
    if (!t || t.windowId !== windowId || t.pinned || t.url !== page.url ||
        (t.pendingUrl && t.pendingUrl !== page.url)) throw changed;
  }

  if (type === 'merge') {
    const id = await api.tabs.group({tabIds: ids, createProperties: {windowId}});
    try { await api.tabGroups.update(id, source); }
    catch { return '已拆回原组，部分组属性未恢复'; }
    try { await api.tabGroups.move(id, {index: pages[0].index}); }
    catch { return '已拆回原组，组位置未恢复'; }
  } else {
    await api.tabs.ungroup(ids);
    try {
      for (const page of pages) await api.tabs.move(page.id, {index: page.index});
    } catch { return '已取消分组，部分位置未恢复'; }
  }
  return '';
}

export async function undoBatch(entries, api) {
  const failures = [], warnings = [];
  for (const entry of [...entries].reverse()) {
    try {
      const warning = await undoAction(entry, api);
      if (warning) warnings.push(warning);
    } catch (error) {
      failures.unshift({entry, reason: error.message});
    }
  }
  return {failures, warnings, restored: entries.length - failures.length};
}
