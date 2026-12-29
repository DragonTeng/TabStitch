import { $, escapeHtml as esc, notify } from './ui.js';
import { webURL } from './skills/tabstitch/scripts/format.mjs';
import { formDialog } from './collection-dialog.js';

// Chrome can briefly report an empty URL between navigation and commit.
// Only bridge that interval for tabs we just created, never a later navigation.
const starting = new Map();
function remember(tab,url) {
  starting.set(tab.id,url);
  setTimeout(()=>starting.delete(tab.id),10000);
}
chrome.tabs.onRemoved.addListener(id=>starting.delete(id));
chrome.tabs.onUpdated.addListener((id,change)=>{
  if (change.status==='complete' || change.url && change.url!==starting.get(id)) starting.delete(id);
});
function address(tab) {
  return webURL(tab.pendingUrl) || webURL(tab.url) ||
    (tab.status==='loading' && (!tab.url || tab.url==='about:blank') ? webURL(starting.get(tab.id)) : null);
}

export async function currentWindow() {
  const win = await chrome.windows.getCurrent({populate:true});
  if (win.incognito || win.type !== 'normal') throw new Error('请在普通窗口中使用资料集。');
  return win;
}
export function missing(items, tabs) {
  const open = new Set(tabs.map(t => address(t)?.href));
  return items.filter(item => !open.has(webURL(item.url).href));
}
export async function openOne(item) {
  const win = await currentWindow();
  const tab = win.tabs.find(t => address(t)?.href === webURL(item.url).href);
  if (tab) await chrome.tabs.update(tab.id,{active:true});
  else remember(await chrome.tabs.create({windowId:win.id,url:item.url,active:true}),item.url);
}

export async function reopen(name,items) {
  const win = await currentWindow();
  const pages = missing(items, win.tabs);
  const skip = items.length - pages.length;
  if (!pages.length) {
    formDialog('这些网页均已打开','<p>不会移动或重复打开已有网页。</p>','定位第一页',()=>openOne(items[0]));
    return;
  }
  const form = formDialog('重开「'+name+'」',`
    <p>当前窗口共选 ${items.length} 页，跳过已打开的 ${skip} 页。只能访问网址，无法恢复表单或阅读位置。</p>
    <div class="lib-pages">${pages.map(i=>`<p>${esc(i.title)}<small>${esc(i.url)}</small></p>`).join('')}</div>
    <label class="row"><input name="group" type="checkbox" checked>将新页面组成标签组</label>
    ${pages.length>20?'<p class="error">一次打开大量网页会占用较多内存。</p>':''}
    <div class="row"><p role="status" id="open-progress"></p>
      <button type="button" id="stop-open" class="link push" hidden>停止</button></div>`,
    '打开 '+pages.length+' 页',async data => {
      const latest = await currentWindow();
      const todo = missing(items, latest.tabs);
      if (latest.id !== win.id || pages.length !== todo.length || pages.some((p,i)=>p!==todo[i])) {
        return () => { notify('窗口内容已变化，请再次核对。'); return reopen(name,items); };
      }
      const created = [], failed = [];
      let stopped = false, extra = 0, warning = '';
      const stop = $('stop-open');
      stop.hidden = false;
      stop.onclick = () => { stopped = true; stop.disabled = true; };
      form.elements.group.disabled = true;
      $('lib-cancel').disabled = true;
      for (let start=0; start<todo.length && !stopped; start+=10) {
        const batch = todo.slice(start,start+10);
        try {
          const remaining = missing(batch,await chrome.tabs.query({windowId:win.id}));
          extra += batch.length-remaining.length;
          for (const item of remaining) {
            if (stopped) break;
            try {
              const t = await chrome.tabs.create({windowId:win.id,url:item.url,active:false});
              remember(t,item.url);
              created.push(t.id);
            } catch { failed.push(item); }
            $('open-progress').textContent = `已处理 ${created.length+failed.length+extra} / ${todo.length} 页`;
          }
        } catch { warning = '窗口不可用。'; break; }
      }
      if (created.length && data.has('group')) {
        try {
          const id = await chrome.tabs.group({tabIds:created});
          await chrome.tabGroups.update(id,{title:name});
        } catch { warning += '建组未完成，已打开的页面仍保留。'; }
      }
      const result = `新开 ${created.length} 页，跳过 ${skip+extra} 页，失败 ${failed.length} 页，未尝试 ${todo.length-created.length-failed.length-extra} 页。${warning}`;
      return () => {
        if (!failed.length) return notify(result,!!warning);
        formDialog('部分网页未打开',`<p>${result}</p>${failed.map(t=>'<small>'+esc(t.url)+'</small>').join('')}`,
          '重试失败项',()=>()=>reopen(name,failed));
      };
    });
}
