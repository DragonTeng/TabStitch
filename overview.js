import { $, icon, escapeHtml as esc, ask, notify } from './ui.js';
import { hostname, sameTab } from './analysis.js';

export let tabs = [], groups = [], windows = [];
let aliases = {}, filter = 'loose', duplicates = [];
let visible = [], currentWindow, selecting=false;
const groupCounts = new Map();
const selected = new Set(), expanded = new Set(), folded = new Set();
const searchExpanded = new Set(), searchCollapsed = new Set(), searchFolded = new Set(), showAll = new Set();
const searchText = ()=>$('search').value.trim().toLowerCase();
const matches = (t,q)=>[t.title,t.url].some(s=>s?.toLowerCase().includes(q));
function endSelection() {
  selected.clear();
  selecting=false;
}
function resetSearch() {
  endSelection();
  for (const set of [searchExpanded,searchCollapsed,searchFolded,showAll]) set.clear();
}
function redrawGroup(id) {
  const node = $('list').querySelector('[data-node="'+id+'"]');
  if (node) node.outerHTML=groupCard(groups.find(g=>g.id===id));
}
const colors = {grey:'#8992a4',blue:'#4681e8',red:'#e76762',yellow:'#eab433',green:'#25a379',
  pink:'#ec7dba',purple:'#9471ee',cyan:'#21b7bf',orange:'#f38c35'};
export function windowName(id) {
  if (!windows.includes(id)) return '原窗口已关闭';
  return aliases[id] || '窗口 ' + (windows.indexOf(id) + 1);
}

export function showOrganizedGroups() {
  $('search').value = '';
  filter = groups.length ? 'groups' : 'loose';
  resetSearch();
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
    const [all, data, here] = await Promise.all([
      chrome.windows.getAll({populate:true,windowTypes:['normal']})
        .then(ws=>ws.flatMap(w=>w.tabs||[])).catch(()=>chrome.tabs.query({})),
      chrome.tabGroups.query({}), chrome.windows.getCurrent()
    ]);
    const previous = new Map(groups.map(g=>[g.id,g]));
    const oldActive = tabs.find(t=>t.active && t.windowId===here.id);
    currentWindow = here.id;
    tabs = all;
    // Keep the existing numbering and AI scope order stable. Only the tree is current-window first.
    windows = [...new Set(tabs.map(t=>t.windowId))];
    const members = new Map();
    for (const t of tabs) {
      if (t.groupId===-1) continue;
      if (!members.has(t.groupId)) members.set(t.groupId,[]);
      members.get(t.groupId).push(t);
    }
    groups = data.filter(g=>members.has(g.id)).map(g=>({...g,rawTitle:g.title||'',title:g.title||'未命名',tabs:members.get(g.id)}));
    groupCounts.clear();
    for (const g of groups) groupCounts.set(g.windowId,(groupCounts.get(g.windowId)||0)+1);
    const ids = new Set(groups.map(g=>g.id));
    for (const set of [expanded,showAll,searchExpanded,searchCollapsed,selected]) {
      for (const id of set) if (!ids.has(id)) set.delete(id);
    }
    for (const id of folded) if (!windows.includes(id)) folded.delete(id);
    for (const g of groups) {
      const old = previous.get(g.id);
      if (selected.has(g.id) && (!old || old.rawTitle!==g.rawTitle || old.color!==g.color ||
          old.tabs.length!==g.tabs.length || !old.tabs.every((t,i)=>sameTab(t,g.tabs[i])))) selected.delete(g.id);
    }
    const active = tabs.find(t=>t.active && t.windowId===here.id);
    if (active && ids.has(active.groupId) && (initial || oldActive?.id!==active.id || oldActive?.groupId!==active.groupId)) {
      expanded.add(active.groupId);
    }
    duplicates = findDuplicates();
    const loose = tabs.filter(t=>t.groupId===-1 && hostname(t.url));
    const internal = tabs.filter(t=>!hostname(t.url)).length;
    $('total').textContent = tabs.length;
    $('stats').textContent = `${windows.length} 个窗口 · ${loose.length} 个未分组`;
    $('internal').textContent = internal ? `${internal} 个内部或非网页标签已排除在分析之外` : '';
    if (initial && !loose.length && groups.length) filter = 'groups';
    render();
  } finally { $('btn-scan').disabled = false; }
}

function highlight(text, query) {
  if (!query) return esc(text);
  const at = text.toLowerCase().indexOf(query);
  if (at<0) return esc(text);
  return esc(text.slice(0,at))+'<mark>'+esc(text.slice(at,at+query.length))+'</mark>'+esc(text.slice(at+query.length));
}

export function tabRow(t, overview = true, query='', inGroup=false) {
  const actions = overview && !(inGroup && selecting);
  const domain = hostname(t.url);
  const favicon = /^(https:\/\/|data:image\/)/i.test(t.favIconUrl) && t.favIconUrl ?
    `<img width="17" height="17" loading="lazy" alt="" referrerpolicy="no-referrer" src="${esc(t.favIconUrl)}">` : '';
  const title = t.title || domain || t.url || '内部页面';
  const current = overview && t.active && t.windowId===currentWindow;
  const movable = actions && !t.pinned && groupCounts.get(t.windowId)>(t.groupId===-1?0:1);
  const urlMatch = query && t.url?.toLowerCase().includes(query) && !title.toLowerCase().includes(query);
  const info = [t.pinned && '已固定', urlMatch?t.url:domain||'内部页面',
    windows.length>1 && !inGroup && windowName(t.windowId)].filter(Boolean).join(' · ');
  return `<div class="tab row${current?' active-tab':''}">
    <button class="jump row" data-jump="${t.id}" title="${esc(title)}" ${current?'aria-current="page"':''}>
      <span class="favicon">${favicon || icon('globe')}</span>
      <span class="grow"><span class="${query?'matched-text':'truncate'}">${highlight(title,query)}</span>
      <small class="${urlMatch?'matched-text':'truncate'}"><b class="current-tag">当前 · </b>${highlight(info,query)}</small></span>
    </button>
    ${movable?`<button class="icon-btn" title="移动到标签组" data-move="${t.id}" aria-label="移动到标签组 ${esc(title)}">${icon('move')}</button>`:''}
    ${actions && domain && !t.incognito ? `<button class="icon-btn" title="保存到资料集" data-save-page="${t.id}" aria-label="保存到资料集 ${esc(title)}">${icon('bookmark')}</button>` : ''}
    ${actions && !t.pinned ? `<button class="icon-btn close" data-close="${t.id}" aria-label="关闭标签 ${esc(title)}" title="关闭标签">${icon('x')}</button>` : ''}
  </div>`;
}

function groupCard(g) {
  const query = searchText();
  const hits = query ? g.tabs.filter(t=>matches(t,query)) : [];
  const open = query ? !searchCollapsed.has(g.id) && (hits.length || searchExpanded.has(g.id)) : expanded.has(g.id);
  const onlyHits = hits.length>0 && !showAll.has(g.id);
  const pages = onlyHits?hits:g.tabs;
  const hint = !g.rawTitle ? `<small class="truncate">${esc(g.tabs[0].title || g.tabs[0].url)}</small>` : '';
  const count = hits.length ? `命中 ${hits.length} / ${g.tabs.length}` : g.tabs.length+' 页';
  const more = hits.length && hits.length<g.tabs.length;
  return `<section class="tree-group" data-node="${g.id}">
    <div class="row group-row">
      ${selecting?`<input type="checkbox" data-group="${g.id}" aria-label="选择整组 ${esc(g.title)}" ${selected.has(g.id)?'checked':''}>`:''}
      <button class="row group-title grow" data-expand-group="${g.id}" aria-expanded="${!!open}" aria-controls="pages-${g.id}" title="${esc(g.title)}">
        ${icon('right')}<span class="dot" style="background:${colors[g.color]||colors.grey}"></span>
        <span class="grow"><strong>${highlight(g.title,query)}</strong>${hint}</span><small>${count}</small>
      </button>
      ${selecting?'':`<button class="icon-btn" aria-label="管理整组 ${esc(g.title)}" title="管理整组" data-group-menu="${g.id}" popovertarget="group-menu">${icon('more')}</button>`}
    </div>
    <div id="pages-${g.id}" class="group-pages" ${open?'':'hidden'}>
      ${open?pages.map(t=>tabRow(t,true,query,true)).join(''):''}
      ${open && more?`<button class="link reveal" data-reveal="${g.id}">${onlyHits?'查看组内其余 '+(g.tabs.length-hits.length)+' 页':'只看匹配网页'}</button>`:''}
    </div></section>`;
}

export function selectedGroups() {
  return groups.filter(g=>selected.has(g.id));
}

function syncBatch() {
  if (!selecting || !$('batch')) return;
  const sync = (box,list)=>{
    const count = list.filter(g=>selected.has(g.id)).length;
    box.checked = !!count && count===list.length;
    box.indeterminate = !!count && count<list.length;
  };
  sync($('select-groups'),visible);
  for (const box of $('list').querySelectorAll('[data-pick-window]')) {
    sync(box,visible.filter(g=>g.windowId===Number(box.dataset.pickWindow)));
  }
  for (const box of $('list').querySelectorAll('[data-group]')) box.checked = selected.has(Number(box.dataset.group));
  const count = selectedGroups().reduce((n,g)=>n+g.tabs.length,0);
  $('selection').textContent = `已选 ${selected.size} 组 · 共 ${count} 页`;
  for (const b of $('batch').querySelectorAll('button:not([data-select-mode])')) b.disabled=!count;
}

function renderGroups() {
  const query = searchText();
  const hits = visible.reduce((n,g)=>n+g.tabs.filter(t=>matches(t,query)).length,0);
  let html = `<div class="row between tree-tools">
    ${selecting?`<label class="row"><input id="select-groups" type="checkbox">全选${query?'匹配的':''}整组</label>`:
      `<small>${query?(hits?visible.length+' 组匹配 · '+hits+' 页命中':visible.length+' 个组名匹配'):visible.length+' 组 · '+visible.reduce((n,g)=>n+g.tabs.length,0)+' 页'}</small>`}
    ${query?'<button class="link push" data-clear>清除搜索</button>':''}
    ${selecting?'':`<button class="link" data-select-mode>${query?'选择整组':'选择组'}</button>`}</div>`;
  const order = [currentWindow,...windows.filter(id=>id!==currentWindow)];
  for (const id of order) {
    const list = visible.filter(g=>g.windowId===id).sort((a,b)=>a.tabs[0].index-b.tabs[0].index);
    if (!list.length) continue;
    html += `<div class="tree-window">
      <div class="row window-row">
        ${selecting?`<input type="checkbox" data-pick-window="${id}" aria-label="全选 ${esc(windowName(id))} 的整组">`:''}
        <button class="row grow" data-fold="${id}" aria-expanded="${!(query?searchFolded:folded).has(id)}">
          ${icon('right')}<span class="truncate">${esc(windowName(id))}</span>
          ${id===currentWindow && windows.length>1?'<span class="here">当前</span>':''}<span>${list.length} 组</span>
        </button>
        ${selecting?'':`<button class="icon-btn" data-rename="${id}" title="编辑窗口别名" aria-label="编辑窗口别名">${icon('edit')}</button>`}
      </div>
      <div class="box tree-list" ${(query?searchFolded:folded).has(id)?'hidden':''}>${list.map(groupCard).join('')}</div>
    </div>`;
  }
  if (selecting) html += `<div id="batch">
    <div class="row between"><strong id="selection" role="status"></strong><button class="link" data-select-mode>取消选择</button></div>
    ${query?'<small>整组操作包含未命中的网页</small>':''}
    <div class="row"><button class="primary grow" data-save-groups="">保存到资料集</button><button class="secondary" data-export="">导出</button>
    <button class="secondary" data-group-menu="" popovertarget="group-menu">更多</button></div></div>`;
  $('list').innerHTML = html+'<div id="group-menu" popover aria-label="整组操作"></div>';
  syncBatch();
}

function fillMenu(button) {
  const id = button.dataset.groupMenu;
  const g = id && groups.find(g=>g.id===Number(id));
  const menu = $('group-menu');
  menu.innerHTML = `<small>${g?'整组 · '+g.tabs.length+' 页':$('selection').textContent}</small>
    ${g?`<button data-edit-group="${id}">${icon('edit')}组名与颜色</button>
      <button data-save-groups="${id}">${icon('bookmark')}保存到资料集</button>
      <button data-export="${id}">${icon('export')}导出整组</button>`:''}
    <button data-ungroup="${id}">${icon('ungroup')}取消组合，保留网页</button>
    <button class="danger" data-delete="${id}">${icon('x')}关闭整组</button>`;
  const rect = button.getBoundingClientRect();
  const above = rect.top>innerHeight-rect.bottom;
  menu.style.inset = above ? `auto var(--gap) ${innerHeight-rect.top+4}px auto` : `${rect.bottom+4}px var(--gap) auto auto`;
  menu.style.maxHeight = Math.max(rect.top,innerHeight-rect.bottom)-12+'px';
}

function render() {
  const query = searchText();
  const match = t=>!query || matches(t,query);
  const loose = tabs.filter(t => t.groupId === -1 && hostname(t.url) && match(t));
  const grouped = groups.filter(g => match(g) || g.tabs.some(match));
  const repeated = duplicates.filter(d => d.tabs.some(match));
  $('panel-scan').classList.toggle('compact',filter!=='loose'||!!query);
  $('quick-stats').textContent=`${tabs.length} 页 · ${windows.length} 个窗口`;
  if (selecting) {
    const found = new Set(grouped.map(g=>g.id));
    for (const id of selected) if (!found.has(id)) selected.delete(id);
    if (!grouped.length) endSelection();
  }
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
    $('list').innerHTML = '<div class="box tab-list">' + loose.map(t => tabRow(t,true,query)).join('') + '</div>';
  } else if (filter === 'groups') {
    renderGroups();
  } else {
    $('list').innerHTML = `<div class="row between"><p>忽略网址中的 # 片段</p>
      <button class="danger" data-deduplicate>清理重复项</button></div>` +
      repeated.map(d => `<div class="box group"><div class="row"><strong>×${d.tabs.length}</strong>
        <span class="truncate" title="${esc(d.url)}">${esc(d.url)}</span></div>${d.tabs.map(t => tabRow(t,true,query)).join('')}</div>`).join('');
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
  resetSearch();
  $('search').value = '';
}

export async function initOverview(refresh) {
  aliases = (await chrome.storage.local.get('windowAliases')).windowAliases || {};
  document.addEventListener('error', e => {
    if (e.target.matches?.('.favicon img')) e.target.parentElement.innerHTML = icon('globe');
  }, true);
  $('search').oninput = () => {
    resetSearch();
    render();
    if (!visible.length && $('search').value.trim()) {
      const alt = Number($('tab-count').textContent) ? 'loose' : Number($('ws-count').textContent) ? 'groups' : null;
      if (alt) { filter = alt; render(); }
    }
  };
  $('filters').onclick = e => {
    const button = e.target.closest('[data-list]');
    if (button) { filter = button.dataset.list; endSelection(); render(); }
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
    if (!selecting) return;
    const box = e.target;
    let scope;
    if (box.id==='select-groups') scope=visible;
    else if (box.dataset.pickWindow) scope=visible.filter(g=>g.windowId===Number(box.dataset.pickWindow));
    else if (box.dataset.group) scope=visible.filter(g=>g.id===Number(box.dataset.group));
    else return;
    for (const g of scope) {
      if (box.checked) selected.add(g.id);
      else selected.delete(g.id);
    }
    syncBatch();
  };

  chrome.tabs.onActivated.addListener(({tabId,windowId})=>{
    const active = tabs.find(t=>t.id===tabId);
    if (!active) return;
    for (const t of tabs) if (t.windowId===windowId) t.active=t.id===tabId;
    if (windowId!==currentWindow) return;
    const id=active.groupId;
    if (id!==-1 && !expanded.has(id)) {
      expanded.add(id);
      if (filter==='groups' && !searchText()) redrawGroup(id);
    }
    for (const b of $('list').querySelectorAll('[data-jump]')) {
      const current = Number(b.dataset.jump)===tabId;
      b.closest('.tab').classList.toggle('active-tab',current);
      if (current) b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
  });

  $('list').onclick = async e => {
    const button = e.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if ('groupMenu' in d) return fillMenu(button);
    if (button.closest('#group-menu')) $('group-menu').hidePopover();
    if ('clear' in d) { $('search').value = ''; $('search').oninput(); return; }
    if ('view' in d || 'jump' in d) return;
    if ('selectMode' in d) {
      selecting=!selecting;
      selected.clear();
      renderGroups();
      (selecting?$('select-groups'):$('list').querySelector('[data-select-mode]')).focus({preventScroll:true});
      return;
    }
    if (d.fold) {
      const id = Number(d.fold);
      const closed = searchText()?searchFolded:folded;
      if (closed.has(id)) closed.delete(id); else closed.add(id);
      button.setAttribute('aria-expanded',!closed.has(id));
      button.closest('.tree-window').querySelector('.tree-list').hidden=closed.has(id);
      return;
    }
    if (d.expandGroup || d.reveal) {
      const id = Number(d.expandGroup||d.reveal);
      if (d.reveal) {
        if (showAll.has(id)) showAll.delete(id); else showAll.add(id);
      } else {
        const open = button.getAttribute('aria-expanded')==='true';
        if (searchText()) {
          (open?searchCollapsed:searchExpanded).add(id);
          (open?searchExpanded:searchCollapsed).delete(id);
        } else if (open) expanded.delete(id);
        else expanded.add(id);
      }
      redrawGroup(id);
      $('list').querySelector('[data-expand-group="'+id+'"]').focus({preventScroll:true});
      return;
    }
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
      else if (d.editGroup) {
        const {editGroup} = await import('./group-actions.js');
        if (!await editGroup(groups.find(g=>g.id===Number(d.editGroup)),colors)) return;
      } else if (d.move) {
        const {moveTab} = await import('./group-actions.js');
        const id = await moveTab(tabs.find(t=>t.id===Number(d.move)),groups);
        if (id==null) return;
        expanded.add(id);
      } else {
        const action = ['export','ungroup','delete'].find(key => key in d);
        if (!action) return;
        const id = d[action];
        const chosen = id?groups.filter(g=>g.id===Number(id)):selectedGroups();
        const {manageGroups} = await import('./group-actions.js');
        if (!await manageGroups(action,chosen,!!id,windowName)) return;
        endSelection();
      }
      await refresh();
    } catch (err) { notify(err.message, true); }
  };
}
