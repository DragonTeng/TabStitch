import { $, icon, escapeHtml as esc, ask, notify } from './ui.js';
import { hostname, sameTab } from './analysis.js';

export let tabs = [], groups = [], windows = [];
let aliases = {}, filter = 'loose', duplicates = [];
let visible = [], selected = new Set();
const colors = {grey:'#8992a4',blue:'#4681e8',red:'#e76762',yellow:'#eab433',green:'#25a379',
  pink:'#ec7dba',purple:'#9471ee',cyan:'#21b7bf',orange:'#f38c35'};
export function windowName(id) {
  if (!windows.includes(id)) return '原窗口已关闭';
  return aliases[id] || '窗口 ' + (windows.indexOf(id) + 1);
}

export function showOrganizedGroups() {
  $('search').value = '';
  filter = groups.length ? 'groups' : 'loose';
  selected.clear();
  render();
}

function findDuplicates() {
  const byUrl = new Map();
  for (const tab of tabs) {
    if (!hostname(tab.url)) continue;
    const url = new URL(tab.url);
    url.hash = '';
    const key = url.href.replace(/\/$/, '');
    if (!byUrl.has(key)) byUrl.set(key, {url: key, tabs: []});
    byUrl.get(key).tabs.push(tab);
  }
  return [...byUrl.values()].filter(g => g.tabs.length > 1).sort((a, b) => b.tabs.length - a.tabs.length);
}

export async function scanTabs(initial = false) {
  $('btn-scan').disabled = true;
  try {
    const [all, data] = await Promise.all([
      chrome.windows.getAll({populate: true, windowTypes: ['normal']})
        .then(ws => ws.flatMap(w => w.tabs || [])).catch(() => chrome.tabs.query({})),
      chrome.tabGroups.query({})
    ]);
    tabs = all;
    windows = [...new Set(tabs.map(t => t.windowId))];
    groups = data.map(g => ({...g, title: g.title || '未命名', tabs: tabs.filter(t => t.groupId === g.id)}))
      .filter(g => g.tabs.length);
    duplicates = findDuplicates();
    const loose = tabs.filter(t => t.groupId === -1 && hostname(t.url));
    const internal = tabs.filter(t => !hostname(t.url)).length;
    $('total').textContent = tabs.length;
    $('stats').textContent = `${windows.length} 个窗口 · ${loose.length} 个未分组`;
    $('internal').textContent = internal ? `${internal} 个内部或非网页标签已排除在分析之外` : '';
    if (initial && !loose.length && groups.length) filter = 'groups';
    selected.clear();
    render();
  } finally { $('btn-scan').disabled = false; }
}

export function tabRow(t, canClose = true) {
  const domain = hostname(t.url);
  const favicon = /^(https:\/\/|data:image\/)/i.test(t.favIconUrl) && t.favIconUrl ?
    `<img width="17" height="17" loading="lazy" alt="" referrerpolicy="no-referrer" src="${esc(t.favIconUrl)}">` : '';
  const info = [t.pinned && '已固定', domain || '内部页面', windows.length > 1 && windowName(t.windowId)].filter(Boolean);
  return `<div class="tab row">
    <button class="jump row" data-jump="${t.id}" title="${esc(t.title || t.url)}">
      <span class="favicon">${favicon || icon('globe')}</span>
      <span class="grow"><span class="truncate">${esc(t.title || domain || t.url)}</span><small class="truncate">${esc(info.join(' · '))}</small></span>
    </button>
    ${canClose && domain && !t.incognito ? `<button class="icon-btn" title="保存到资料集" data-save-page="${t.id}" aria-label="保存到资料集 ${esc(t.title)}">${icon('bookmark')}</button>` : ''}
    ${canClose && !t.pinned ? `<button class="icon-btn close" data-close="${t.id}" aria-label="关闭标签 ${esc(t.title)}" title="关闭标签">${icon('x')}</button>` : ''}
  </div>`;
}

function expandable(items, limit, draw, label) {
  const remainder = items.length - limit;
  return items.slice(0, limit).map(draw).join('') + (remainder > 0
    ? `<details class="more"><summary><span>展开其余 ${remainder} ${label}</span><span>收起</span></summary>${items.slice(limit).map(draw).join('')}</details>` : '');
}

function groupCard(g) {
  return `<div class="box group">
    <div class="row">
      <input type="checkbox" data-group="${g.id}" aria-label="选择 ${esc(g.title)}" ${selected.has(g.id) ? 'checked' : ''}>
      <span class="dot" style="background:${colors[g.color] || colors.grey}"></span>
      <strong class="truncate" title="${esc(g.title)}">${esc(g.title)}</strong><small>${g.tabs.length}</small>
      <button class="link push" data-save-groups="${g.id}">保存</button>
      <button class="link" title="跨窗口迁移" data-export="${g.id}">导出</button>
    </div>
    ${expandable(g.tabs, 3, t => tabRow(t), '个标签')}
    <div class="row group-links">
      <button class="link" data-ungroup="${g.id}">取消组合</button>
      <button class="danger" data-delete="${g.id}">关闭整组</button>
    </div>
  </div>`;
}

function syncBatch() {
  $('select-groups').checked = selected.size === visible.length;
  $('select-groups').indeterminate = selected.size > 0 && selected.size < visible.length;
  $('batch').hidden = !selected.size;
  $('selection').textContent = selected.size ? '已选 ' + selected.size + ' 组' : '全选';
}

export function selectedGroups() {
  return groups.filter(g => selected.has(g.id));
}

function renderGroups() {
  let html = `<div class="row batch-wrap"><label class="row"><input id="select-groups" type="checkbox"><span id="selection"></span></label>
    <div id="batch" class="row push"><button class="link" data-save-groups="">保存</button><button class="link" data-export="">导出</button>
    <button class="link" data-ungroup="">取消组合</button><button class="danger" data-delete="">关闭</button></div></div>`;
  for (const id of windows) {
    const list = visible.filter(g => g.windowId === id);
    if (!list.length) continue;
    html += `<details class="window" open><summary>${icon('window')} ${esc(windowName(id))} · ${list.length} 组</summary>
      <button class="icon-btn" data-rename="${id}" title="编辑窗口别名" aria-label="编辑窗口别名">${icon('edit')}</button>
      ${expandable(list, 3, groupCard, '个标签组')}</details>`;
  }
  $('list').innerHTML = html;
  syncBatch();
}

function render() {
  const query = $('search').value.trim().toLowerCase();
  const matches = t => !query || [t.title, t.url].some(s => s?.toLowerCase().includes(query));
  const loose = tabs.filter(t => t.groupId === -1 && hostname(t.url) && matches(t));
  const grouped = groups.filter(g => matches(g) || g.tabs.some(matches));
  const repeated = duplicates.filter(d => d.tabs.some(matches));
  $('tab-count').textContent = loose.length;
  $('ws-count').textContent = grouped.length;
  $('dup-count').textContent = repeated.length;
  document.querySelectorAll('[data-list]').forEach(b => b.setAttribute('aria-pressed', b.dataset.list === filter));
  visible = {loose, groups: grouped, duplicates: repeated}[filter];
  if (!visible.length) {
    const other = query && (loose.length || grouped.length || repeated.length);
    const message = query ? (other ? '其他分类中有匹配项' : '没有匹配的标签或组') :
      {loose: '没有未分组的网页', groups: '暂无标签组', duplicates: '没有发现重复网址'}[filter];
    $('list').innerHTML = `<div class="empty box">${icon(query ? 'search' : 'tabs')}<h2>${message}</h2>
      ${query ? '<button class="link" data-clear>清除搜索</button>' :
        filter === 'groups' && loose.length ? '<button class="link" data-view="ai">生成分组建议</button>' :
        '<p>打开新网页后，可点右上角刷新。</p>'}</div>`;
  } else if (filter === 'loose') {
    $('list').innerHTML = '<div class="box tab-list">' + loose.map(t => tabRow(t)).join('') + '</div>';
  } else if (filter === 'groups') {
    renderGroups();
  } else {
    $('list').innerHTML = `<div class="row between"><p>忽略网址中的 # 片段</p>
      <button class="danger" data-deduplicate>清理重复项</button></div>` +
      repeated.map(d => `<div class="box group"><div class="row"><strong>×${d.tabs.length}</strong>
        <span class="truncate" title="${esc(d.url)}">${esc(d.url)}</span></div>${d.tabs.map(t => tabRow(t)).join('')}</div>`).join('');
  }
}

async function removeDuplicates() {
  const remove = [], keep = [];
  for (const d of visible) {
    const pinned = d.tabs.filter(t => t.pinned);
    const saved = pinned.length ? pinned : [d.tabs.find(t => t.active) || d.tabs[0]];
    keep.push(...saved);
    remove.push(...d.tabs.filter(t => !saved.includes(t)));
  }
  if (!remove.length) return notify('已固定的标签会保留，无需清理');
  if (!await ask('关闭 ' + remove.length + ' 个重复标签？',
    `<p>保留固定标签，否则优先保留当前页。下列标签将关闭，包括网址仅 # 片段不同的页面。</p>
    <div class="preview-list">${remove.map(t => `<p>${esc(t.url)}</p>`).join('')}</div>`, '确认关闭', true)) return;
  await verify([...keep, ...remove]);
  await chrome.tabs.remove(remove.map(t => t.id));
  notify('已关闭 ' + remove.length + ' 个重复标签');
}

async function verify(pages) {
  const current = await Promise.all(pages.map(t => chrome.tabs.get(t.id)));
  if (!current.every((t, i) => sameTab(pages[i], t))) {
    throw new Error('标签已变化，请刷新后再操作。');
  }
}

async function manageGroups(action, id) {
  const chosen = groups.filter(g => id ? g.id === Number(id) : selected.has(g.id));
  if (!chosen.length) return;
  const pages = chosen.flatMap(g => g.tabs);
  if (action === 'export') {
    const data = chosen.map(g => ({name: g.title, color: g.color, urls: g.tabs.map(t => t.url), exportedAt: new Date().toISOString()}));
    await navigator.clipboard.writeText(JSON.stringify(id ? data[0] : data, null, 2));
    notify('已复制 ' + chosen.length + ' 个组，可切换窗口后点击「导入」');
    return;
  }
  const ids = pages.map(t => t.id);
  if (action === 'delete') {
    if (!await ask('关闭 ' + pages.length + ' 个标签？',
      '<p>将关闭以下组内的所有标签，请先保存工作。</p><div class="preview-list">' +
      chosen.map(g => `<p>${esc(g.title)} · ${g.tabs.length} 个标签</p>`).join('') + '</div>', '关闭整组', true)) return;
    await verify(pages);
    await chrome.tabs.remove(ids);
  } else {
    await verify(pages);
    await chrome.tabs.ungroup(ids);
    notify('已取消组合，标签页仍然打开');
  }
}

function parseImport(text) {
  let data;
  try { data = JSON.parse(text); }
  catch { data = {urls: text.split(/\r?\n/).map(s => s.trim())}; }
  if (data?.format === 'tabstitch.collection') throw new Error(data.purpose === 'backup'
    ? '请在「资料集 → 从备份恢复」中选择备份文件。' : '研究文件不用于打开标签或恢复备份。');
  return (Array.isArray(data) ? data : [data]).filter(g => Array.isArray(g?.urls))
    .map(g => ({...g, urls: g.urls.filter(u => typeof u === 'string' && hostname(u))}))
    .filter(g => g.urls.length);
}

async function importGroups() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { /* allow manual paste */ }
  let data = parseImport(text);
  if (!data.length) {
    const form = await ask('导入标签组', '<p>从其他窗口导出后，粘贴 JSON 或每行一个网页地址。</p><textarea name="text" rows="6" required placeholder="https://example.com"></textarea>', '预览');
    if (!form) return;
    data = parseImport(form.get('text'));
    if (!data.length) throw new Error('未找到有效的网页地址。');
  }
  const total = data.reduce((n, g) => n + g.urls.length, 0);
  const form = await ask('导入 ' + data.length + ' 个标签组',
    `<p>将在当前窗口打开 ${total} 个网页，仅导入 HTTP 和 HTTPS 地址。</p>
    <div class="preview-list">${data.map((g, i) => `<input name="group" aria-label="标签组名称" value="${esc(g.name || '导入的标签组 ' + (i + 1))}">
      ${g.urls.map(u => `<small>${esc(u)}</small>`).join('')}`).join('')}</div>`, '确认导入');
  if (!form) return;
  const names = form.getAll('group');
  let opened = 0, created = 0;
  for (const [i, g] of data.entries()) {
    const tabIds = [];
    for (const url of g.urls) {
      $('btn-import').textContent = opened + '/' + total;
      try { tabIds.push((await chrome.tabs.create({url, active: false})).id); opened++; }
      catch { /* report actual counts below */ }
    }
    if (!tabIds.length) continue;
    try {
      const groupId = await chrome.tabs.group({tabIds});
      const color = Object.hasOwn(colors, g.color) ? g.color : 'grey';
      await chrome.tabGroups.update(groupId, {title: names[i].trim() || '导入的标签组', color});
      created++;
    } catch { /* keep successfully opened pages */ }
  }
  notify(`已打开 ${opened}/${total} 个网页，已建组 ${created}/${data.length}`, opened !== total || created !== data.length);
  filter = 'groups';
  $('search').value = '';
}

export async function initOverview(refresh) {
  aliases = (await chrome.storage.local.get('windowAliases')).windowAliases || {};
  document.addEventListener('error', e => {
    if (e.target.matches?.('.favicon img')) e.target.parentElement.innerHTML = icon('globe');
  }, true);
  $('search').oninput = () => {
    selected.clear();
    render();
    if (!visible.length && $('search').value.trim()) {
      const alt = Number($('tab-count').textContent) ? 'loose' : Number($('ws-count').textContent) ? 'groups' : null;
      if (alt) { filter = alt; render(); }
    }
  };
  $('filters').onclick = e => {
    const button = e.target.closest('[data-list]');
    if (button) { filter = button.dataset.list; selected.clear(); render(); }
  };
  $('btn-import').onclick = async () => {
    $('btn-import').disabled = true;
    try { await importGroups(); }
    catch (e) { notify(e.message, true); }
    finally {
      $('btn-import').innerHTML = icon('import') + '导入';
      $('btn-import').disabled = false;
      await refresh();
    }
  };
  $('list').onchange = e => {
    const box = e.target;
    if (box.id === 'select-groups') {
      selected = new Set(box.checked ? visible.map(g => g.id) : []);
      document.querySelectorAll('[data-group]').forEach(el => { el.checked = box.checked; });
    } else if (box.hasAttribute('data-group')) {
      const id = Number(box.dataset.group);
      if (box.checked) selected.add(id);
      else selected.delete(id);
    } else return;
    syncBatch();
  };
  $('list').onclick = async e => {
    const button = e.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if ('clear' in d) { $('search').value = ''; $('search').oninput(); return; }
    if ('view' in d || 'jump' in d) return;
    try {
      if (d.rename) {
        const form = await ask('窗口别名', `<input name="alias" value="${esc(aliases[d.rename])}" placeholder="留空恢复默认名称">`, '保存');
        if (!form) return;
        aliases[d.rename] = form.get('alias').trim();
        await chrome.storage.local.set({windowAliases: aliases});
      } else if (d.close) {
        const tab = tabs.find(t => t.id === Number(d.close));
        if (!tab || tab.pinned) return;
        await verify([tab]);
        await chrome.tabs.remove(tab.id);
      } else if ('deduplicate' in d) await removeDuplicates();
      else {
        const action = ['export','ungroup','delete'].find(key => key in d);
        if (!action) return;
        await manageGroups(action, d[action]);
        if (action === 'export') return;
      }
      await refresh();
    } catch (err) { notify(err.message, true); }
  };
}
