// Loaded on demand for manual group changes. Keep these actions outside AI undo.
import { ask, escapeHtml as esc, notify } from './ui.js';
import { sameTab } from './analysis.js';

const labels = {grey:'灰色',blue:'蓝色',red:'红色',yellow:'黄色',green:'绿色',
  pink:'粉色',purple:'紫色',cyan:'青色',orange:'橙色'};
const stale = () => new Error('标签或分组已变化，请刷新列表后重新操作。');

export function groupUnchanged(group, live, pages) {
  if (!live || group.id!==live.id || live.windowId!==group.windowId ||
      (live.title||'')!==group.rawTitle || live.color!==group.color || group.tabs.length!==pages.length) return false;
  const byId = new Map(pages.map(t=>[t.id,t]));
  return group.tabs.every(t=>sameTab(t,byId.get(t.id)));
}

// A newly added member changes the scope even when all original tabs still match.
async function verifyGroups(chosen) {
  const [all,pages] = await Promise.all([chrome.tabGroups.query({}),chrome.tabs.query({})]);
  const byId = new Map(all.map(g=>[g.id,g]));
  const members = new Map();
  for (const t of pages) {
    if (!members.has(t.groupId)) members.set(t.groupId,[]);
    members.get(t.groupId).push(t);
  }
  if (!chosen.every(g=>groupUnchanged(g,byId.get(g.id),members.get(g.id)||[]))) throw stale();
}

export async function editGroup(group, colors) {
  const form = await ask('编辑标签组',`<label>组名<input name="title" value="${esc(group.rawTitle)}" placeholder="留空显示未命名" autofocus></label>
    <fieldset><legend>组颜色</legend><div class="palette">
    ${Object.entries(colors).map(([key,value])=>`<label><input type="radio" name="color" value="${key}"
      ${key===group.color?'checked':''}><span class="dot" style="background:${value}"></span>${labels[key]}</label>`).join('')}
    </div></fieldset><p>同时修改浏览器中的组名和颜色。</p>`,'保存');
  if (!form) return false;
  const title = form.get('title').trim(), color = form.get('color');
  if (title===group.rawTitle && color===group.color) return false;
  await verifyGroups([group]);
  await chrome.tabGroups.update(group.id,{title,color});
  notify('已更新标签组');
  return true;
}

export function destinations(tab, groups) {
  return groups.filter(g=>!tab.pinned && g.windowId===tab.windowId && g.id!==tab.groupId);
}

export async function moveTab(tab, groups) {
  const targets = destinations(tab,groups);
  if (!targets.length) throw new Error('当前窗口没有其他可用标签组。');
  const src = groups.find(g=>g.id===tab.groupId);
  const form = await ask('移动到标签组',`<div class="stack"><strong>${esc(tab.title||tab.url)}</strong>
    <p>从「${esc(src?.title||'未分组')}」移动，仅列出同一窗口的其他组。</p>
    <label>目标组<select name="target" required><option value="">选择标签组…</option>
      ${targets.map(g=>`<option value="${g.id}">${esc(g.title)} · ${labels[g.color]} · ${g.tabs.length} 页 · ${esc(g.tabs[0].title||g.tabs[0].url)}</option>`).join('')}
    </select></label>
    ${src?.tabs.length===1?'<p class="error">这是原组最后一页，移动后原组会消失。</p>':''}</div>`,'移动');
  if (!form) return;
  const target = targets.find(g=>g.id===Number(form.get('target')));
  if (!target) throw stale();
  await verifyGroups(src?[src,target]:[target]);
  if (!sameTab(tab,await chrome.tabs.get(tab.id))) throw stale();
  await chrome.tabs.group({tabIds:[tab.id],groupId:target.id});
  notify('已移到「'+target.title+'」');
  return target.id;
}

export async function manageGroups(action, chosen, single, windowName) {
  if (!chosen.length) return false;
  const pages = chosen.flatMap(g=>g.tabs);
  if (action==='export') {
    await verifyGroups(chosen);
    const data = chosen.map(g=>({name:g.title,color:g.color,urls:g.tabs.map(t=>t.url),exportedAt:new Date().toISOString()}));
    await navigator.clipboard.writeText(JSON.stringify(single ? data[0] : data,null,2));
    notify(`已复制 ${chosen.length} 组 · ${pages.length} 页，可切换窗口后导入`);
    return false;
  }
  const close = action==='delete';
  const title = close ? '关闭 '+pages.length+' 个标签？' : '取消 '+chosen.length+' 个组的组合？';
  const info = close?'会关闭所列组的全部网页，包括未展开和未命中搜索的页面。请先保存工作。':
    '移除所列标签组，全部 '+pages.length+' 个网页保持打开。';
  const preview = chosen.map(g=>`<p>${esc(windowName(g.windowId))} · ${esc(g.title)} · ${g.tabs.length} 页</p>`).join('');
  if (!await ask(title,`<p>${info}</p><div class="preview-list">${preview}</div>`,close?'关闭整组':'取消组合',close)) return false;
  await verifyGroups(chosen);
  const ids = pages.map(t=>t.id);
  if (close) await chrome.tabs.remove(ids);
  else await chrome.tabs.ungroup(ids);
  notify(close?'已关闭 '+ids.length+' 个标签':'已取消组合，标签页仍然打开');
  return true;
}
