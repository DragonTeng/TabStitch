// Baselines belong to the currently open panel. No persistent browsing log.
import { sameTab } from './analysis.js';

function unchangedPage(before, now) {
  return sameTab(before, now) && before.title === now.title;
}

function unchangedGroup(before, now) {
  if (!before || !now || before.id !== now.id || before.windowId !== now.windowId ||
      before.title !== now.title || before.tabs.length !== now.tabs.length) return false;
  const pages = new Map(now.tabs.map(t => [t.id, t]));
  return before.tabs.every(t => unchangedPage(t, pages.get(t.id)));
}

export function analysisKey(task, windowId, config, template, instruction, allowClose) {
  return JSON.stringify([task, windowId, config?.id, config?.provider, config?.model,
    config?.customUrl, template, ...(task === 'tabs' ? [instruction, allowClose] : [])]);
}

// A page that left the eligible set (e.g. grouped or pinned) must be considered
// new if it becomes eligible again, even without a successful request in between.
export function reconcile(scope, baselines, items) {
  const pages = new Map(scope.tabs.map(t => [t.id, t]));
  const groups = new Map(scope.groups.map(g => [g.id, g]));
  for (const previous of Object.values(baselines)) {
    previous.scope = {
      tabs: previous.scope.tabs.filter(t => pages.has(t.id)),
      groups: previous.scope.groups.filter(g => groups.has(g.id))
    };
  }
  const matches = item => {
    if (item.done || item.error) return true;
    if (item.dest) {
      const dest = groups.get(item.dest.id);
      if (!dest || dest.windowId !== item.dest.windowId || dest.title !== item.dest.title) return false;
    }
    return item.src ? unchangedGroup(item.src, groups.get(item.src.id)) :
      item.tabs.every(t => unchangedPage(t, pages.get(t.id)));
  };
  return items.filter(matches);
}

// Keep each task's last successful baseline separate from the mutable review cards.
export function planAnalysis(scope, task, key, previous, incremental = true) {
  const baseline = {scope, key};
  if (!incremental || !previous || previous.key !== key) {
    return {baseline, input: scope, delta: false, retain: () => false};
  }
  const oldGroups = new Map(previous.scope.groups.map(g => [g.id, g]));
  const changed = new Set(scope.groups.filter(g => !unchangedGroup(oldGroups.get(g.id), g)).map(g => g.id));
  const groups = new Map(scope.groups.map(g => [g.id, g]));
  const stable = g => groups.has(g.id) && !changed.has(g.id);

  if (task === 'merge') {
    const sizes = new Map();
    for (const g of scope.groups) sizes.set(g.windowId, (sizes.get(g.windowId) || 0) + 1);
    for (const g of scope.groups) if (sizes.get(g.windowId) < 2) changed.delete(g.id);
    const affected = new Set(scope.groups.filter(g => changed.has(g.id)).map(g => g.windowId));
    const candidates = scope.groups.filter(g => affected.has(g.windowId));
    return {
      baseline, delta: true, input: {tabs: [], groups: candidates, changed},
      retain: item => stable(item.src) && stable(item.dest)
    };
  }

  const oldTabs = new Map(previous.scope.tabs.map(t => [t.id, t]));
  const tabs = scope.tabs.filter(t => !oldTabs.has(t.id) || !unchangedPage(oldTabs.get(t.id), t));
  const affected = new Set(tabs.map(t => t.windowId));
  const live = new Map(scope.tabs.map(t => [t.id, t]));
  return {
    baseline, delta: true,
    // Pages that have just been grouped should not be sent again as samples.
    input: {tabs, groups: scope.groups.filter(g => affected.has(g.windowId)), changed: new Set()},
    retain: item => item.tabs.every(t => oldTabs.has(t.id) && unchangedPage(t, live.get(t.id))) &&
      (!item.dest || (item.dest.title === groups.get(item.dest.id)?.title &&
        item.dest.windowId === groups.get(item.dest.id)?.windowId))
  };
}

export function combinePlans(task, fresh, previous, retain) {
  const isMerge = item => item.type === 'merge';
  const pending = previous.filter(item => !item.done);
  const other = pending.filter(item => isMerge(item) !== (task === 'merge'));
  const old = pending.filter(item => isMerge(item) === (task === 'merge') && retain(item));
  const next = [...fresh];
  const sources = new Set(fresh.map(item => item.src?.id));
  const targets = new Set(fresh.map(item => item.dest?.id));
  for (const item of old) {
    if (item.src && (sources.has(item.src.id) || targets.has(item.src.id) || sources.has(item.dest.id))) continue;
    next.push(item);
  }
  const pages = task === 'tabs' ? next : other;
  const merges = task === 'merge' ? next : other;
  const destinations = new Set(pages.filter(i => i.type === 'move').map(i => i.dest.id));
  const safe = merges.filter(i => !destinations.has(i.src.id));
  const items = [...pages, ...safe];
  const added = items.filter(item => fresh.includes(item)).length;
  return {items, added, rejected: merges.length - safe.length};
}
