import { webURL } from './skills/tabstitch/scripts/format.mjs';

export const access={permissions:['scripting']};

export async function findPages(rows) {
  const current=await chrome.windows.getCurrent();
  if (current.incognito || current.type!=='normal') throw new Error('请在普通窗口中使用资料阅读。');
  const all=await chrome.tabs.query({windowType:'normal'});
  for (const row of rows) {
    const same=all.filter(t=>!t.incognito && t.url===webURL(row.item.url).href && !t.pendingUrl);
    const local=same.filter(t=>t.windowId===current.id);
    const active=local.find(t=>t.active);
    row.tab=active || (local.length===1 ? local[0] : null);
    row.matches=local.length ? local : same;
  }
}

// Serialized into the isolated world of one top-level document. No external dependencies.
export function article(expected,mode) {
  if (location.href!==expected || document.contentType!=='text/html' && document.contentType!=='application/xhtml+xml')
    return {error:'地址或文档类型已变化，请检查原页或粘贴摘录。'};
  if (mode==='verify') return {ok:true};
  const skip='script,style,template,noscript,nav,header,footer,aside,dialog,form,input,textarea,select,button,iframe,object,embed,canvas,svg,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=navigation],[role=banner],[role=dialog],[role=alertdialog],[role=complementary],[aria-hidden=true],[hidden],[inert],.advertisement,.ads,.comments,.sidebar,.cookie-banner';
  const shown=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:false}) && el.getClientRects().length>0;
  const selection=window.getSelection();
  const selected=selection?.rangeCount && !selection.isCollapsed;
  if (mode==='probe') return {selected:!!selected};
  if (mode==='selection' && !selected) return {error:'选区已变化，请重新选择或粘贴摘录。'};
  if (mode==='page' && (Array.from(document.querySelectorAll('input[type=password]')).some(shown) ||
    /^(登录|请登录|安全验证|验证码|sign in|log in|access denied|captcha)(\s|$|[|·-])/i.test(document.title.trim())))
    return {error:'疑似登录或验证页面，请在原页检查后重试。'};
  const range=mode==='selection' ? selection.getRangeAt(0) : null;
  const candidates=Array.from(document.querySelectorAll('article, main, [role=main], .article-content, .post-content'))
    .filter(el=>!el.closest(skip) && shown(el));
  const root=range ? document.body : candidates.map(el=>({el,size:el.innerText.length}))
    .sort((a,b)=>b.size-a.size)[0]?.el || document.body;
  if (!root || root.isContentEditable || document.designMode==='on') return {error:'无法提取编辑区，请粘贴允许使用的文字。'};
  const rows=[];
  let partial=false, size=0, lastBlock=null, count=0;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for (let node=walker.nextNode(); node; node=walker.nextNode()) {
    if (++count>50000 || size>250000 || rows.length>=3000) {partial=true;break;}
    if (!node.data.trim() || range && !range.intersectsNode(node)) continue;
    const el=node.parentElement;
    if (!el || el.closest(skip) || el.isContentEditable || !shown(el)) continue;
    const block=el.closest('p,div,li,pre,blockquote,h1,h2,h3,h4,h5,h6,section,td,th,dt,dd,figcaption') || root;
    const value=node.data.slice(range?.startContainer===node ? range.startOffset : 0,
      range?.endContainer===node ? range.endOffset : undefined);
    if (!value.trim()) continue;
    if (value.length>250000-size) {partial=true;break;}
    size+=value.length;
    if (block===lastBlock) rows[rows.length-1]+=value;
    else rows.push(value);
    lastBlock=block;
  }
  const texts=rows.map(s=>s.replace(/[ \t]+/g,' ').trim()).filter((s,i,a)=>s && s!==a[i-1]);
  if (!texts.length || /^(请先登录|登录后|需要登录|请完成验证|sign in to|log in to|access denied|verify you are)/i.test(texts.slice(0,2).join(' ')))
    return {error:'未识别到可用正文，请检查登录或加载状态，或改用摘录。'};
  return {texts,partial:partial || !range && !candidates.length && !!document.querySelector('table,iframe,[role=feed]')};
}

async function run(row,mode) {
  const url=webURL(row.item.url)?.href;
  const tab=await chrome.tabs.get(row.tab.id).catch(()=>null);
  if (!tab || tab.incognito || tab.windowId!==row.tab.windowId || !url || tab.url!==url || tab.pendingUrl || tab.status!=='complete')
    throw new Error('网页已关闭、跳转或正在加载，请检查原页后重新提取。');
  const target={tabId:tab.id,...(row.documentId && {documentIds:[row.documentId]})};
  const [frame]=await chrome.scripting.executeScript({target,func:article,args:[url,mode]})
    .catch(()=>{throw new Error('网页受限、已重载或权限不足，请重新提取或粘贴摘录。');});
  if (!frame?.result || frame.frameId!==0 || !frame.documentId || row.documentId && row.documentId!==frame.documentId)
    throw new Error('无法确认原文位置，请重新提取。');
  if (frame.result.error) throw new Error(frame.result.error);
  row.documentId=frame.documentId;
  return frame.result;
}

export async function verifyPage(row) {
  if (row.source!=='manual') await run(row,'verify');
}

export async function extract(row,mode,signal) {
  if (!row.tab) {
    const url=webURL(row.item.url)?.href;
    if (!url || row.matches.length || mode!=='open') throw new Error('请先选择网页。');
    row.tab=await chrome.tabs.create({url,active:false});
  }
  if (!['selection','page'].includes(mode)) {
    row.documentId=null;
    for (let i=0;i<60;i++) {
      signal.throwIfAborted();
      const t=await chrome.tabs.get(row.tab.id).catch(()=>null);
      if (!t) throw new Error('标签已关闭，请返回后重新选择。');
      if (t.status==='complete' && !t.pendingUrl && t.url!=='about:blank') break;
      if (i===59) throw new Error('等待加载超时，请在原页加载完成后重试。');
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    if ((await run(row,'probe')).selected) return {choose:true};
    mode='page';
  }
  signal.throwIfAborted();
  const result=await run(row,mode);
  await run(row,'verify');
  return {...result,source:mode};
}
