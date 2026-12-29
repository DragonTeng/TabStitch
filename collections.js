import { $, icon, escapeHtml as esc, notify } from './ui.js';
import { groups, tabs, selectedGroups, windowName } from './overview.js';
import { fresh, listCollections, save, updateReadings, classify, appendPages } from './collection-store.js';
import { formDialog, button, checked, download, exportDialog } from './collection-dialog.js';
import { currentWindow, openOne, reopen } from './collection-open.js';
import { wordKey, coverage, parseBackup, restoreResults, enhancedBackup, MAX_PAGES } from './reading-data.js';
import { LIMIT, timestamp, nameKey, webURL, backupOf, serialize } from './skills/tabstitch/scripts/format.mjs';

const panel = $('panel-library'), channel = new BroadcastChannel('tabstitch-library');
const warn = '仅保存在本机。卸载扩展或清除数据可能丢失资料，请定期备份。';
let records = [], currentId = '', listQuery = '', detailQuery = '', listScroll = 0, go;
let selected = null, filter='all', keyword='', reading=false;
const current = () => records.find(r => r.collection.id === currentId);
const fail = e => notify(e.message,true);
const search = (placeholder,value) => `<label class="search row">${icon('search')}<input type="search" id="lib-search"
  aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(value)}"></label>`;
const match = (text,q) => text.toLowerCase().includes(q.trim().toLowerCase());
const ai = id => current()?.readings?.[id];
const countAI = r => Object.keys(r.readings||{}).length;
function reasonFor(item,q,r) {
  if (!q || match(item.title,q)) return '标题';
  if (match(item.note,q)) return '备注';
  if (match(item.url,q)) return '网址';
  if (r?.keywords.some(k=>wordKey(k).includes(wordKey(q)))) return '关键词';
  if (r && [r.summary,...r.points.map(p=>p.text)].some(t=>match(t,q))) return '摘要';
  return '';
}
const visible = () => current().items.filter(i=>{
  const r=ai(i.id);
  return (filter==='all'||(filter==='done')===!!r) && (!keyword||r?.keywords.some(k=>wordKey(k)===wordKey(keyword)))
    && reasonFor(i,detailQuery,r);
});
function preview(id) {
  const r=ai(id);
  if (!r || selected) return '';
  return `<p class="read-snippet">AI · ${coverage[r.mode]}　${esc(r.summary)}</p>
    <div class="row wrap read-tags">${r.keywords.map((k,n)=>`<button class="read-tag" ${n>=2?'hidden':''} data-keyword="${esc(k)}">${esc(k)}</button>`).join('')}
    ${r.keywords.length>2?button('more-tags','+'+(r.keywords.length-2)):''}</div>`;
}
const field = (key,label,value,max,area=false) => `<label class="lib-field">${label}
  ${area ? `<textarea name="${key}" rows="3">${esc(value)}</textarea>`
    : `<input name="${key}" value="${esc(value)}" required>`}
  <small data-limit="${max}">最多 ${max} 字</small></label>`;
const info = (c={}) => field('name','资料集名称',c.name,80)+field('goal','研究目标（可选）',c.goal,500,true);
const date = iso => new Date(iso).toLocaleDateString('zh-CN');

function renderList() {
  const rows = [];
  for (const record of records) {
    const {collection:c,items,readings}=record;
    const hits = listQuery ? items.filter(i=>reasonFor(i,listQuery,readings?.[i.id])) : [];
    const reason = listQuery && (match(c.name,listQuery) ? '名称匹配' : match(c.goal,listQuery) ? '目标匹配'
      : hits.length ? `${hits.length} 条网页匹配 · ${reasonFor(hits[0],listQuery,readings?.[hits[0].id])}` : '');
    if (listQuery && !reason) continue;
    rows.push(`<button class="box lib-card" data-enter="${c.id}">
      <span class="row"><span class="dot"></span><strong class="truncate grow">${esc(c.name)}</strong>
      <small>${items.length} 页</small>${icon('right')}</span>
      ${c.goal?`<span class="truncate">${esc(c.goal)}</span>`:''}
      <small>${countAI(record)?'已摘要 '+countAI(record)+' / '+items.length+' · ':''}${date(c.updatedAt)} 更新 ${reason?' · '+reason:''}</small></button>`);
  }
  $('lib-results').innerHTML = rows.join('') || `<div class="empty box">${icon('library')}
    <h2>${listQuery?'没有找到相关资料':'把今天的网页留下，明天接着看'}</h2>
    ${listQuery?button('clear','清除搜索'):button('capture','保存当前网页','primary')}</div>`;
}

function renderItems() {
  const pages = visible(), count = selected ? selected.size : current().items.length;
  const active=detailQuery||keyword||filter!=='all';
  const filters=`<div class="row wrap read-filter">${[['all','全部'],['todo','待摘要'],['done','已摘要']].map(([id,label])=>
    `<button data-filter="${id}" aria-pressed="${filter===id}">${label}</button>`).join('')}
    ${button('select',selected?'取消选择':'选择','link push')}</div>
    ${keyword?`<div>${button('unfilter','关键词 · '+esc(keyword)+' ×','read-tag')}</div>`:''}`;
  $('lib-results').innerHTML = filters+`<div class="row between">
    ${selected ? `<label class="row"><input type="checkbox" id="lib-all" ${checked(count && count===pages.length)}>全选结果</label>`
        : `<small>${pages.length} 条资料</small>`}
    ${active?button('clear','清除筛选'):''}</div>`+
    (pages.length ? pages.map(i=>`<div class="box lib-item">
      <div class="row">${selected?`<input type="checkbox" aria-label="选择 ${esc(i.title)}" data-pick="${i.id}" ${checked(selected.has(i.id))}>`:''}
      <button class="lib-title grow" data-${selected?'toggle':'open'}="${i.id}" title="${esc(i.url)}">
        <strong class="truncate">${esc(i.title)}</strong>
        <small class="truncate">${esc(webURL(i.url).hostname)}</small>
      </button>
      ${selected?'':`<button class="link read-link" data-read="${i.id}">${ai(i.id)?'查看摘要':'提取正文'}</button><button class="icon-btn" data-item="${i.id}" aria-label="编辑与管理 ${esc(i.title)}">${icon('edit')}</button>`}</div>
      ${i.note?`<p class="lib-note">我的备注　${esc(i.note)}</p>`:''}${preview(i.id)}</div>`).join('')
      : `<div class="empty box"><p>${active?'没有找到相关资料':'这个资料集还是空的'}</p>
          ${active?'':button('capture','添加网页')}</div>`);
  if ($('lib-all')) $('lib-all').indeterminate = count>0 && count<pages.length;
  $('lib-toolbar').innerHTML = `<div class="row wrap">
    ${selected?`<strong>已选 ${count} 页</strong>`:button('capture',icon('plus')+'添加网页','primary')}
    <button class="secondary" data-lib="open" ${count?'':'disabled'}>重开${selected?'':active?'全部':''} ${count} 页</button>
    <button class="secondary" data-lib="export" ${selected&&!count?'disabled':''}>导出${active&&!selected?'全部':''}</button>
    ${selected&&count?button('read','提取正文（'+count+'）','primary'):''}${selected&&count?button('remove','移除','danger'):''}</div>`;
}

function render() {
  const record = current();
  if (!record) {
    currentId = '';
    selected = null;
    panel.innerHTML = `<div class="stack"><div class="row between"><h1>我的资料集</h1>
      <div class="row">${button('import',icon('import')+'导入','secondary')}${button('new',icon('plus')+'新建','primary')}</div></div>
      ${search('搜索资料集、网页、备注或摘要',listQuery)}
      <div class="row between"><strong>最近修改</strong><small>${records.length} 个资料集</small></div>
      <div id="lib-results" class="stack"></div>
      <div class="row between"><small>仅保存在本机</small>${button('restore','从备份恢复')}</div>
      <small>${warn}</small></div>`;
    renderList();
    return;
  }
  const {collection:c} = record;
  panel.innerHTML = `<div class="stack">
    <div class="row">${button('back',icon('back')+'资料集')}<small class="push">${countAI(record)?'已摘要 '+countAI(record)+' / ':''}${record.items.length} 页</small>${button('edit','管理')}</div>
    <div><h1>${esc(c.name)}</h1><p class="lib-note">${esc(c.goal)||'在「管理」中添加研究目标。'}</p></div>
    <div id="lib-toolbar"></div>${search('搜索标题、网址、备注、摘要或关键词',detailQuery)}
    <div class="stack" id="lib-results"></div></div>`;
  renderItems();
}

async function refresh() {
  records = await listCollections(true);
  if (!reading) render();
}

function enter(id, query='') {
  if (!currentId) listScroll = window.scrollY;
  currentId = id;
  selected = null;
  detailQuery = query;
  filter='all'; keyword='';
  go('library');
  render();
  $('lib-search').focus({preventScroll:true});
}

async function commit(record, message, remove=false, stay=false, added=null) {
  const id = await save(record, remove);
  channel.postMessage(id);
  return async () => {
    selected = null;
    await refresh();
    if (!stay) enter(remove?'':id);
    if (stay && !$('panel-scan').hidden) {
      $('saved-link')?.remove();
      const el = document.createElement('div');
      el.id = 'saved-link';
      el.className = 'row between';
      el.innerHTML = `<span class="grow"></span>${added?`<button class="link" data-quick="${id}" data-read="${added}">提取正文</button>`:''}<button class="link" data-enter="${id}">查看资料集</button>`;
      el.firstChild.textContent = message;
      $('panel-scan').prepend(el);
    } else notify(message);
  };
}

function editRecord(record) {
  const c = record?.collection;
  formDialog(c?'管理资料集':'新建资料集',info(c)+`<small>${warn}</small>`+
    (c && countAI(record)?button('clear-ai','清空本集 AI 结果（'+countAI(record)+'）','danger'):'')+
    (c?button('delete','删除资料集','danger'):''), c?'保存':'新建', data=>{
      const name = data.get('name').trim(), goal = data.get('goal');
      if (!c) return commit(fresh(name,goal),'资料集已创建');
      if (name===c.name && goal===c.goal) return;
      return commit({...record,collection:{...c,name,goal,updatedAt:timestamp()}},'已更新资料集');
    },{guard:true});
}

function editItem(record,item) {
  const form = formDialog('编辑资料', field('title','网页标题',item.title,300)+
    field('note','个人备注',item.note,2000,true)+`<p>${esc(item.url)}</p>
    <div class="row between">${button('copy','复制链接')}${button('remove-one','移除','danger')}</div>`,'保存',data=>{
      const title = data.get('title').trim() || webURL(item.url).hostname, note = data.get('note');
      if (title===item.title && note===item.note) return;
      const next = structuredClone(record);
      const updatedAt = timestamp();
      next.collection.updatedAt = updatedAt;
      Object.assign(next.items.find(i=>i.id===item.id),{title,note,updatedAt});
      return commit(next,'已保存资料',false,true);
    },{guard:true});
  form.querySelector('[name=title]').required = false;
  form.querySelector('[data-lib=copy]').onclick = async e=>{
    try { await navigator.clipboard.writeText(item.url); e.target.textContent = '已复制'; }
    catch { e.target.textContent = '复制失败，请手动复制'; }
  };
  form.querySelector('[data-lib=remove-one]').onclick = ()=>removeItems(record,new Set([item.id]));
}

function removeItems(record, ids) {
  const all = !ids;
  const pages = all ? record.items : record.items.filter(i=>ids.has(i.id));
  $('library-dialog').close();
  const label = all?'删除资料集':'移除 '+pages.length+' 页';
  formDialog(label+'？', `<p>「${esc(record.collection.name)}」· ${pages.length} 页，含 ${pages.filter(i=>i.note).length} 条备注。</p>
    <p class="error">同时移除 ${pages.filter(i=>record.readings?.[i.id]).length} 条 AI 结果及其短引文。无法撤销。不会关闭网页，也不影响其他资料集。</p>
    ${all?button('before-delete','先导出备份'):''}`,label,()=>{
      if (all) return commit(record,'已删除资料集',true);
      const next = structuredClone(record);
      next.items = next.items.filter(i=>!ids.has(i.id));
      next.collection.updatedAt = timestamp();
      return commit(next,'已移除 '+pages.length+' 页',false,true);
    },{danger:true});
}

async function restore(file) {
  if (!file) return;
  if (file.size>LIMIT) throw new Error('备份文件超过 10 MiB');
  let source;
  try { source = JSON.parse(await file.text()); } catch { throw new Error('无法读取 JSON 备份'); }
  const parsed=parseBackup(source);
  source=parsed.source;
  const results=parsed.results, total=Object.keys(results).length;
  const names = new Set((await listCollections()).map(r=>r.key));
  let name = source.collection.name, index = 1;
  while (names.has(nameKey(name))) {
    const tail = `（副本${index===1?'':' '+index}）`;
    name = [...source.collection.name].slice(0,80-tail.length).join('')+tail;
    index++;
  }
  formDialog('从备份恢复',`<p>原名称「${esc(source.collection.name)}」 · ${source.items.length} 页 · ${source.items.filter(i=>i.note).length} 条备注</p>
    <p>${total?'增强备份 · '+total+' 条 AI 结果，含 '+Object.values(results).flatMap(r=>r.points).filter(p=>p.quote).length+' 段短引文。':'此文件不含 AI 结果。'}</p>
    <p>${index>1?'已有同名资料集，已建议副本名称。':''}仅创建新资料集，不会覆盖原内容或打开网页。</p>
    ${field('name','新资料集名称',name,80)}`,'恢复为新资料集',
    data=>commit(restoreResults(fresh(data.get('name'),source.collection.goal,source),source,results),'备份已恢复'),{guard:true});
}

async function capture(pages, lock, groupName='', wholeGroup=false) {
  const isWindow = !pages;
  if (isWindow) pages = (await currentWindow()).tabs;
  const list = lock ? [lock] : await listCollections();
  const initial = pages.map((p,i)=>!p.pinned && (!isWindow || p.active) && !p.incognito ? i : -1);
  const form = formDialog('保存到资料集', `
    ${lock ? `<strong>追加到「${esc(lock.collection.name)}」</strong>` :
      `<label>保存位置<select id="lib-target" required>
        ${list.length?'<option value="">选择已有资料集或新建…</option>':''}
        <option value="new">＋ 新建资料集</option>
        ${list.map(r=>`<option value="${r.collection.id}">${esc(r.collection.name)} · ${r.items.length} 页</option>`).join('')}
      </select></label>
      ${list.length>5?'<input type="search" id="lib-find" placeholder="筛选已有资料集" aria-label="筛选已有资料集">':''}
      <div id="lib-new" class="stack">${info({name:groupName})}</div>`}
    <div class="row between"><strong>${wholeGroup?'包含组内全部 '+pages.length+' 页':isWindow?'当前窗口':'已选网页'}</strong>
      ${pages.length>1?button('pick-all','全选普通网页'):''}</div>
    <div class="lib-pages" id="lib-candidates"></div>
    ${isWindow?'<label>或粘贴网址，每行一个<textarea id="lib-paste" rows="2" placeholder="https://example.org/"></textarea></label>':''}
    <div class="lib-summary" id="lib-count" role="status"></div>
    <small>保存完整网址，可能含个人信息。原标签保持打开。${warn}</small>
    <div class="row wrap">${button('fallback','导出候选清单')}${button('review-again','重新检查')}</div>`,
    '保存',async data=>{
      const chosen = additions();
      if (!chosen.length) throw new Error('没有可添加的网页');
      const live = new Map((await chrome.tabs.query({})).map(t=>[t.id,t]));
      for (const p of chosen) {
        if (p.id == null) continue;
        const t = live.get(p.id);
        if (!t || t.incognito || t.url!==p.url || t.windowId!==p.windowId || wholeGroup && t.groupId!==p.groupId || t.pendingUrl && t.pendingUrl!==p.url) {
          throw new Error('选中的标签已关闭或变化，请重新检查。');
        }
      }
      const target = destination();
      const record = target ? structuredClone(target) : fresh(data.get('name'),data.get('goal'));
      appendPages(record,chosen);
      return commit(record,`已添加 ${chosen.length} 页到「${record.collection.name}」`,false,true,chosen.length===1 ? record.items.at(-1).id : null);
    },{guard:true});
  const target = $('lib-target');
  const destination = () => lock || list.find(r=>r.collection.id===target.value);
  const selectedIndices = new Set(initial.filter(i=>i>=0));
  const paste = () => ($('lib-paste')?.value || '').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(url=>({url}));
  function status() {
    return classify(destination()?.items || [],[...pages.filter((_,i)=>selectedIndices.has(i)),...paste()]);
  }
  function additions() {
    return status().filter(o=>!o.reason).map(({page})=>page);
  }
  function draw() {
    $('lib-candidates').innerHTML = pages.map((p,i)=>`<div>
        <label class="row"><input data-page="${i}" type="checkbox" ${checked(selectedIndices.has(i))} ${p.incognito?'disabled':''}>
          <span class="truncate grow">${esc(p.title||p.url)}</span><small id="reason-${i}"></small></label>
        <details><summary>${esc(webURL(p.url)?.hostname || '不支持的地址')}${p.pinned?' · 固定页':''}${wholeGroup?' · '+esc(windowName(p.windowId)):''}</summary>
          <small>${esc(p.url)}</small></details>
      </div>`).join('');
  }
  function update() {
    const dest = destination();
    if (!lock) {
      $('lib-new').hidden = target.value !== 'new';
      for (const field of $('lib-new').querySelectorAll('input,textarea')) field.disabled = target.value !== 'new';
    }
    const rows = status(), counts = {}, reasons = new Map();
    for (const {page,reason} of rows) {
      reasons.set(page,reason||'新增');
      counts[reason] = (counts[reason]||0)+1;
    }
    pages.forEach((page,i)=>{ $('reason-'+i).textContent = reasons.get(page)||''; });
    const count = counts[''] || 0;
    const details = Object.keys(counts).filter(Boolean).map(r=>r+' '+counts[r]).join(' · ');
    $('lib-count').textContent = `选中 ${rows.length} 页 · 预计新增 ${count} 页${details?' · '+details:''}`;
    $('lib-ok').disabled = !count || !lock && !target.value;
    $('lib-ok').textContent = (dest?'添加 ':'保存 ')+count+' 页';
  }
  form.addEventListener('change',e=>{
    if (e.target.dataset.page) {
      const i = Number(e.target.dataset.page);
      if (e.target.checked) selectedIndices.add(i); else selectedIndices.delete(i);
    }
    update();
  });
  if ($('lib-find')) $('lib-find').oninput = e=>{
    for(const opt of target.options) if(opt.value.startsWith('c_')) opt.hidden = !match(opt.textContent,e.target.value);
    target.value = '';
    update();
  };
  if ($('lib-paste')) $('lib-paste').oninput = update;
  form.querySelector('[data-lib=pick-all]')?.addEventListener('click',()=>{
    pages.forEach((p,i)=>{if (!p.incognito&&!p.pinned&&webURL(p.url)) selectedIndices.add(i);});
    draw(); update();
  });
  form.querySelector('[data-lib=fallback]').onclick = ()=>download('tabstitch-links.txt', additions().map(p=>p.url).join('\n'),'text/plain');
  form.querySelector('[data-lib=review-again]').onclick = async ()=>{
    try {
      const live = await chrome.tabs.query({});
      pages = pages.map((p,i)=>{
        const t = live.find(t=>t.id===p.id && !t.incognito);
        if (!t || t.url!==p.url) selectedIndices.delete(i);
        return t || {...p,url:'',title:'已关闭'};
      });
      const dest = destination();
      if (dest) {
        const latest = (await listCollections()).find(r=>r.collection.id===dest.collection.id);
        if (!latest) throw new Error('资料集已删除，请取消后重新选择。');
        if (latest.collection.name!==dest.collection.name) throw new Error('资料集已改名，请重新选择。');
        if (lock) lock = latest;
        else list[list.indexOf(dest)] = latest;
      }
      draw(); update();
      $('lib-error').textContent = '已更新，变化的网页已取消勾选。请核对后再保存。';
      $('lib-error').hidden = false;
    } catch(e) { $('lib-error').hidden = false; $('lib-error').textContent = e.message; }
  };
  draw(); update();
}

async function startReading(record,items,edit=false) {
  if (reading || !record || !items.length) return;
  if (items.length>MAX_PAGES) return formDialog('每次最多提取 5 页',
    `<p>已选 ${items.length} 页。取消可调整选择，或按资料集顺序处理前 5 页。</p>`,
    '仅处理前 5 页',()=>()=>startReading(record,items.slice(0,MAX_PAGES)));
  const scroll=window.scrollY;
  reading=true;
  try {
    const {openReader}=await import('./reading.js');
    await openReader({panel,record,items,edit,changed:()=>channel.postMessage(record.collection.id),
      exit:async (key,editId)=>{
        reading=false;
        if (key) {keyword=key; filter='all'; detailQuery=''; selected=null;}
        await refresh();
        window.scrollTo(0,key?0:scroll);
        const item=current()?.items.find(i=>i.id===editId);
        if (item) editItem(current(),item);
        else panel.querySelector(key?'[data-lib=unfilter]':'[data-read],[data-lib=read]')?.focus({preventScroll:true});
      }});
  } catch (err) {reading=false; render(); throw err;}
}

async function action(btn) {
  const d = btn.dataset;
  if (d.view==='library') { $('saved-link')?.remove(); if (!reading) await refresh(); return; }
  if (reading && (d.quick||d.enter)) {go('library');return notify('请先结束当前阅读任务');}
  if (d.enter||d.quick) {
    $('saved-link')?.remove();
    await refresh();
    const id=d.enter||d.quick;
    const target=records.find(r=>r.collection.id===id);
    if (!target) return notify('资料集已变化，请重新选择',true);
    const query=!d.quick && target.items.some(i=>['摘要','关键词'].includes(reasonFor(i,listQuery,target.readings?.[i.id]))) ? listQuery : '';
    enter(id,query);
    if (!d.quick) return;
  }
  if (d.savePage) return capture(tabs.filter(t=>t.id===Number(d.savePage)));
  if ('saveGroups' in d) {
    const chosen = d.saveGroups ? groups.filter(g=>g.id===Number(d.saveGroups)) : selectedGroups();
    const title = chosen.length===1 && chosen[0].title!=='未命名' ? chosen[0].title : '';
    return capture(chosen.flatMap(g=>g.tabs).filter(t=>!t.incognito),null,title,true);
  }
  if (btn.id==='save-window') return capture();
  const record = current();
  if (d.read) return startReading(record,record.items.filter(i=>i.id===d.read));
  if (d.filter || d.keyword || d.lib==='unfilter') {
    if (d.filter) filter=d.filter;
    else {keyword=d.keyword||'';filter='all';}
    selected?.clear();
    return renderItems();
  }
  if (d.item) return editItem(record,record.items.find(i=>i.id===d.item));
  if (d.open) return openOne(record.items.find(i=>i.id===d.open));
  if (d.toggle) return panel.querySelector('[data-pick="'+d.toggle+'"]').click();
  switch(d.lib) {
    case 'read': return startReading(record,record.items.filter(i=>selected.has(i.id)),true);
    case 'more-tags':
      btn.parentNode.querySelectorAll('[hidden]').forEach(el=>el.hidden=false);
      return btn.remove();
    case 'clear-ai':
      $('library-dialog').close();
      return formDialog('清空本集 AI 结果？',`<p>将删除 ${countAI(record)} 条摘要及其短引文。网页和个人备注保留。</p>`,
        '确认清空',async()=>{
          await updateReadings(record,record.items.filter(i=>ai(i.id)));
          channel.postMessage(currentId);
          return refresh;
        },{danger:true});
    case 'import': return (await import('./bookmark-import.js')).importMenu(async writes=>{
      channel.postMessage(writes.map(r=>r.collection.id));
      listQuery='';
      await refresh();
    });
    case 'new': return editRecord();
    case 'edit': return editRecord(record);
    case 'delete': return removeItems(record);
    case 'before-delete': {
      download(countAI(record)?'tabstitch.enhanced.json':'tabstitch.backup.json',
        serialize(countAI(record)?enhancedBackup(record):backupOf(record))); return;
    }
    case 'restore': return $('backup-picker').click();
    case 'capture': return capture(null,record);
    case 'clear': filter='all';keyword='';$('lib-search').value=''; return $('lib-search').dispatchEvent(new Event('input',{bubbles:true}));
    case 'back': {
      const id = currentId;
      enter('');
      panel.querySelector('[data-enter="'+id+'"]')?.focus({preventScroll:true});
      return window.scrollTo(0,listScroll);
    }
    case 'select': selected = selected ? null : new Set(); return renderItems();
    case 'remove': return removeItems(record,selected);
    case 'open': return reopen(record.collection.name,record.items.filter(i=>!selected||selected.has(i.id)));
    case 'export': return exportDialog(record,selected);
  }
}

export function initLibrary(showView) {
  go = showView;

  $('backup-picker').onchange = e=>{
    restore(e.target.files[0]).catch(fail);
    e.target.value = '';
  };
  panel.oninput = e=>{
    if (e.target.id!=='lib-search') return;
    if (!current()) {listQuery = e.target.value; renderList();}
    else {
      detailQuery = e.target.value;
      if (selected?.size) notify('搜索条件已变化，已清除选择');
      selected?.clear();
      renderItems();
    }
  };
  panel.onchange = e=>{
    if (!selected) return;
    const id = e.target.dataset.pick;
    if (e.target.id==='lib-all') selected = new Set(e.target.checked ? visible().map(i=>i.id) : []);
    else if (id) { if (e.target.checked) selected.add(id); else selected.delete(id); }
    else return;
    renderItems();
    (id?panel.querySelector('[data-pick="'+id+'"]'):$('lib-all'))?.focus({preventScroll:true});
  };
  channel.onmessage = e => {
    if (reading) return;
    selected = null;
    const dialog = $('library-dialog');
    if (dialog.open) {
      if (e.data===currentId || Array.isArray(e.data) && e.data.includes(currentId)) $('lib-conflict').hidden = false;
      $('lib-error').hidden = false;
      $('lib-error').textContent = '另一窗口已更新资料。请保留草稿，重新检查或取消后重新载入。';
      dialog.addEventListener('close',()=>refresh().catch(fail),{once:true});
    } else if (!panel.hidden) refresh().catch(fail);
  };
  return action;
}
