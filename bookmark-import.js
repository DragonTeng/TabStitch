import { $, escapeHtml as esc, icon, notify } from './ui.js';
import { formDialog } from './collection-dialog.js';
import { listCollections, saveBatch } from './collection-store.js';
import { htmlBookmarks, indexBookmarks, planImport, materialize } from './bookmarks.js';

const permission = {permissions:['bookmarks']};
const menuButton = (id,symbol,label,hint) => `<button type="button" id="${id}" class="box row bm-source">
  ${icon(symbol)}<span class="grow">${label}<small>${hint}</small></span>${icon('right')}</button>`;

export function importMenu(onSaved) {
  const dialog=$('library-dialog');
  const form=formDialog('导入资料',`<p>本地预览，不打开网页或改动收藏夹。</p>
    ${menuButton('bm-browser','bookmark','从浏览器收藏夹导入','首次使用时申请书签权限')}
    ${menuButton('bm-html','import','导入 HTML 书签文件','Edge、Chrome 导出的书签 · 无需授权')}
    ${menuButton('bm-text','edit','批量粘贴网址','每行一个 HTTP 或 HTTPS 地址')}
    ${menuButton('bm-backup','undo','从 JSON 备份恢复','恢复 TabStitch 的完整资料集')}
    <p id="bm-message" role="status"></p>
    <button type="button" class="link" id="bm-revoke" hidden>撤销书签权限</button>`,'',()=>{});
  $('lib-ok').hidden=true;
  $('lib-ok').disabled=true;
  const active=()=>form.isConnected && dialog.open;
  const message=$('bm-message');
  const revoke=$('bm-revoke');
  const picker=form.querySelector('#bm-html');
  const browser=form.querySelector('#bm-browser');
  function error(text) {
    message.classList.add('error');
    message.textContent=text;
  }
  function showPermission(yes) {
    revoke.hidden=!yes;
    browser.querySelector('small').textContent=yes?'已授权 · 读取当前浏览器的收藏夹':'点击申请书签权限 · 仅用于读取';
  }
  chrome.permissions.contains(permission).then(showPermission).catch(()=>{});
  revoke.onclick=async()=>{
    try {
      await chrome.permissions.remove(permission);
      showPermission(await chrome.permissions.contains(permission));
      message.textContent=revoke.hidden?'已撤销书签权限。':'请在扩展管理页检查权限。';
    } catch { error('权限撤销失败，请在扩展管理页检查。'); }
  };
  async function begin(nodes,label,native=false) {
    const index=indexBookmarks(nodes,native);
    const records=await listCollections();
    if (!active()) return;
    dialog.close();
    preview(index,label,records,onSaved);
  }
  browser.onclick=async()=>{
    browser.disabled=true;
    try {
      const allowed=await chrome.permissions.request(permission);
      showPermission(allowed);
      if (!active()) return;
      if (!allowed) return error('未获书签权限。可改用 HTML 文件，无需授权。');
      const [root]=await chrome.bookmarks.getTree();
      if (active()) await begin(root.children,'当前浏览器',true);
    } catch(e) { error('读取收藏夹失败，可改用 HTML 文件。'+e.message); }
    finally { browser.disabled=false; }
  };
  const fileInput=document.createElement('input');
  fileInput.type='file';
  fileInput.accept='.html,.htm,text/html';
  fileInput.hidden=true;
  fileInput.id='bm-file';
  form.append(fileInput);
  picker.onclick=()=>fileInput.click();
  fileInput.onchange=async()=>{
    const file=fileInput.files[0];
    fileInput.value='';
    if (!file) return;
    if (file.size>32*1024*1024) return error('文件超过 32 MiB，请分批导入。');
    picker.disabled=true;
    try {
      const text=await file.text();
      if (active()) await begin(htmlBookmarks(text),file.name);
    } catch(e) { error(e.message); }
    finally { picker.disabled=false; }
  };
  $('bm-backup').onclick=()=>{dialog.close(); $('backup-picker').click();};
  $('bm-text').onclick=()=>{
    dialog.close();
    formDialog('批量粘贴网址','<label>每行一个网址<textarea rows="8" name="links" required placeholder="https://example.org/"></textarea></label>',
      '预览',async data=>{
        const lines=data.get('links').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
        const index=indexBookmarks(lines.map(url=>({url})));
        const records=await listCollections();
        return ()=>preview(index,'粘贴的网址',records,onSaved,true);
      });
  };
}

// Render children on expansion and in pages to keep large bookmark trees usable.
function mountTree(index,selected,update) {
  const tree=$('bm-tree');
  function draw(container,nodes,offset=0) {
    const end=Math.min(nodes.length,offset+100);
    const rows=nodes.slice(offset,end).map(n=>{
      if (n.children) return `<div class="bm-folder"><div class="row">
        <input type="checkbox" aria-label="选择目录 ${esc(n.path)}" data-folder="${n.id}">
        <button type="button" data-expand="${n.id}" aria-expanded="false" class="grow" title="${esc(n.path)}">
          ${icon('right')}<strong class="truncate grow">${esc(n.name)}</strong><small>${n.end-n.start}</small></button>
        </div><div class="bm-children" hidden></div></div>`;
      const p=index.pages[n.i];
      return `<div class="row bm-leaf"><input type="checkbox" data-bookmark="${p.i}" aria-label="选择 ${esc(p.title)}">
        <details class="grow"><summary>${esc(p.title)}</summary><small>${esc(p.url)}</small></details>
        ${p.key?'':'<small>不支持</small>'}</div>`;
    });
    container.insertAdjacentHTML('beforeend',rows.join(''));
    if (end<nodes.length) {
      const more=document.createElement('button');
      more.type='button';
      more.className='link';
      more.textContent='显示更多（剩余 '+(nodes.length-end)+'）';
      more.onclick=()=>{more.remove();draw(container,nodes,end);sync();};
      container.append(more);
    }
  }
  function range(el) {
    if (el.hasAttribute('data-folder')) return index.folders[Number(el.dataset.folder)];
    if (el.hasAttribute('data-bookmark')) {
      const start=Number(el.dataset.bookmark);
      return {start,end:start+1};
    }
    return {start:0,end:index.pages.length};
  }
  function sync() {
    const prefix=new Uint32Array(index.pages.length+1);
    for (let i=0;i<index.pages.length;i++) prefix[i+1]=prefix[i]+Number(selected.has(i));
    for (const el of [$('bm-all'),...tree.querySelectorAll('input')]) {
      const {start,end}=range(el);
      const count=prefix[end]-prefix[start];
      el.checked=count===end-start;
      el.indeterminate=count>0 && !el.checked;
    }
  }
  tree.onclick=e=>{
    const btn=e.target.closest('button[data-expand]');
    if (!btn) return;
    const branch=btn.parentElement.nextElementSibling;
    if (!branch.childElementCount) draw(branch,index.folders[Number(btn.dataset.expand)].children);
    branch.hidden=!branch.hidden;
    btn.setAttribute('aria-expanded',String(!branch.hidden));
    sync();
  };
  $('bm-all').onchange=tree.onchange=e=>{
    const {start,end}=range(e.target);
    for (let i=start;i<end;i++) {
      if (e.target.checked) selected.add(i); else selected.delete(i);
    }
    sync();
    update();
  };
  draw(tree,index.roots);
  if (index.roots.length===1 && index.roots[0].wrapper) tree.querySelector('[data-expand]').click();
  sync();
}

function counts(s) {
  return `已选 ${s.selected} · 新增 ${s.added} · 本批重复 ${s.duplicate} · 已有 ${s.saved} · 不支持 ${s.invalid}`;
}

function preview(index,label,records,onSaved,paste=false) {
  const selected=new Set(index.pages.map(p=>p.i));
  let plan;
  const form=formDialog('导入预览',`<p><span class="truncate">${esc(label)}</span>${index.pages.length} 条书签 · ${index.folders.length} 个非空文件夹</p>
    <label class="row"><input id="bm-all" type="checkbox">全选书签</label>
    <div class="lib-pages" id="bm-tree"></div>
    <div class="stack" id="bm-options">
      <label>导入方式<select id="bm-mode">
        <option value="folder">按文件夹创建资料集</option>
        <option value="top">按一级目录合并</option>
        <option value="single">全部导入指定资料集</option></select></label>
      <label id="bm-path-row" class="row"><input type="checkbox" id="bm-path">使用完整路径命名</label>
      <div id="bm-single" class="stack" hidden>
        <label>目标资料集<select id="bm-dest"><option value="">新建资料集</option>
          ${records.map(r=>`<option value="${r.collection.id}">${esc(r.collection.name)} · ${r.items.length} 页</option>`).join('')}</select></label>
        <label id="bm-name-row">资料集名称<input id="bm-name" value="${paste?'导入的网址':'我的收藏'}"></label>
      </div>
      <label class="row" ${paste?'hidden':''}><input type="checkbox" id="bm-titles" checked>保留原始书签标题</label>
      <label class="row"><input type="checkbox" id="bm-global">跨资料集也跳过重复网址</label>
      <small>同名集自动追加，集内始终去重。保留完整网址，已有标题和备注不变。</small>
    </div>
    <div class="row between"><strong>导入目标</strong>
      <button type="button" id="bm-recheck" class="link">刷新目标资料集</button></div>
    <div id="bm-destinations" class="lib-pages"></div>
    <div class="lib-summary" id="bm-stats" role="status"></div>`,'确认导入',async()=>{
      const pending=plan;
      const writes=materialize(pending);
      const options=$('bm-options');
      const tree=$('bm-tree');
      options.inert=tree.inert=true;
      $('bm-recheck').disabled=$('bm-all').disabled=true;
      try { await saveBatch(writes,{snapshot:$('bm-global').checked ? records : null}); }
      finally {
        options.inert=tree.inert=false;
        $('bm-recheck').disabled=$('bm-all').disabled=false;
      }
      return async()=>{
        await onSaved(writes);
        const stats=pending.stats;
        formDialog('导入完成',`<div class="lib-summary">新增 ${stats.added} 页 · 新建 ${stats.created} 集 · 追加 ${stats.appended} 集</div>
          <p>${counts(stats)}</p><p>已保存到本机，原收藏夹未改动。</p>
          <div class="lib-pages">${destinations(pending)}</div>`,'完成',()=>{});
        $('lib-cancel').hidden=true;
      };
    });
  function destinations(result) {
    return result.targets.map(t=>`<div class="row">
      <span class="grow">${esc(t.name)}</span>
      <small>${t.pages.length?(t.record?'追加':'新建')+' '+t.pages.length+' 页':'无新增'}${t.skipped?' · 跳过 '+t.skipped:''}</small>
    </div>`).join('');
  }
  form.querySelector('.dialog-foot').prepend($('bm-stats'));
  const mode=$('bm-mode'), dest=$('bm-dest');
  if (paste || !index.folders.length) mode.value='single';
  function update() {
    const single=mode.value==='single', record=records.find(r=>r.collection.id===dest.value);
    $('bm-single').hidden=!single;
    $('bm-name-row').hidden=!!record;
    $('bm-path-row').hidden=single;
    plan=planImport(index,records,selected,{
      mode:mode.value,paths:$('bm-path').checked,keepTitles:$('bm-titles').checked,
      single:record?.collection.name || $('bm-name').value,global:$('bm-global').checked
    });
    if (single && !record && plan.targets.some(t=>t.record)) plan.issues.push('已存在同名资料集，请选择该资料集追加，或换一个名称。');
    const s=plan.stats;
    $('bm-destinations').innerHTML=destinations(plan);
    $('bm-destinations').hidden=!plan.targets.length;
    $('bm-stats').textContent=counts(s)+'\n新建 '+s.created+' 集 · 追加 '+s.appended+' 集'+
      (s.shortened?' · '+s.shortened+' 个超长标题将缩短至 300 字。':'');
    $('lib-error').hidden=!plan.issues.length;
    $('lib-error').textContent=plan.issues[0] || '';
    $('lib-ok').disabled=!s.added || !!plan.issues.length;
    $('lib-ok').textContent=s.added ? '确认导入 '+s.added+' 页' : '没有可新增的网页';
  }
  $('bm-recheck').onclick=async()=>{
    try {
      const id=dest.value;
      records=await listCollections();
      if (!form.isConnected) return;
      dest.replaceChildren(new Option('新建资料集',''),...records.map(r=>new Option(r.collection.name+' · '+r.items.length+' 页',r.collection.id)));
      if (records.some(r=>r.collection.id===id)) dest.value=id;
      else if (id) $('bm-name').value='';
      update();
    } catch(e) { notify(e.message,true); }
  };
  $('bm-options').onchange=update;
  $('bm-name').oninput=update;
  mountTree(index,selected,update);
  update();
}
