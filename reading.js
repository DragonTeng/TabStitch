import { $, escapeHtml as esc, notify, ask } from './ui.js';
import { updateReadings, checkReading } from './collection-store.js';
import { openOne } from './collection-open.js';
import { openSettings, endpoint } from './settings.js';
import { access, findPages, extract, verifyPage } from './reading-extract.js';
import { MAX_CHARS, lengthOf, readingMarkdown, withoutQuotes } from './reading-data.js';
import { selection, generate, signature } from './reading-ai.js';
import { view } from './reading-view.js';

async function configuration() {
  const {tma_ai_configs:all=[],tma_current_config:id}=await chrome.storage.local.get(['tma_ai_configs','tma_current_config']);
  const config=id?all.find(c=>c.id===id):all[0];
  if (!config?.model || config.model.length>200 || !config.apiKey) return null;
  try {
    const u=new URL(endpoint(config));
    if (!['https:','http:'].includes(u.protocol) || u.username || u.password || u.search || u.hash) return null;
    return {...config,url:u.href};
  } catch { return null; }
}

const now=()=>new Date().toISOString();
function prepare(row,{texts,source,partial=false}) {
  Object.assign(row,{source,partial,extracted:now(),error:'',choose:false,failed:false,
    candidate:null,live:null,saved:false,undo:null,open:false,
    paragraphs:texts.map((text,i)=>({text,on:true,id:'P'+String(i+1).padStart(2,'0')}))});
  const input=selection(row);
  row.send=!row.old && !input.error && input.mode==='page';
}

// A single panel-scoped session owns all temporary text, including transient quotes.
export async function openReader({panel,record,items,edit,changed,exit}) {
  const rows=items.map(item=>({item,old:record.readings?.[item.id],open:true}));
  const batch=rows.length>1;
  const s={rows,record,batch,row:rows[0],config:await configuration(),quotes:false,
    language:'简体中文',screen:'list',done:false};
  const life=new AbortController();
  const on=(el,event,fn)=>el.addEventListener(event,fn,{signal:life.signal});
  let controller,closed=false;
  const root=document.createElement('div');
  root.className='reader stack';
  panel.replaceChildren(root);

  function paint(keep=false) {
    if (closed) return;
    const y=window.scrollY;
    const offset=root.querySelector('.read-text')?.scrollTop;
    root.innerHTML=view(s);
    if (keep && offset) root.querySelector('.read-text')?.scrollTo(0,offset);
    if (!panel.hidden) window.scrollTo(0,keep?y:0);
  }
  function show(screen,message='') {
    Object.assign(s,{screen,message});
    paint();
  }
  function problem(e) {
    if (closed) return;
    s.message=e.message || '操作失败，请检查后重试。';
    paint();
  }
  async function compare(row) {
    row.same=!!(row.old && s.config && row.paragraphs &&
      row.old.signature===await signature(selection(row),row.source,s.language,s.config));
  }
  async function leave(key='',editId='') {
    if (rows.some(r=>r.candidate || r.paragraphs) && !await ask('结束本次阅读？',
      '<p>将清除临时正文、未保存的引文与候选结果。已保存的摘要和备注会保留。</p>','结束阅读')) return;
    closed=true;
    life.abort();
    root.replaceChildren();
    await exit(key,editId);
  }
  async function read(group,mode='auto') {
    const permit=await chrome.permissions.contains(access);
    if (!permit) {s.pending={group,mode};return show('permission');}
    controller=new AbortController();
    const {signal}=controller;
    s.done=false;
    for (const [index,r] of group.entries()) {
      if (signal.aborted) break;
      s.busy='正在本机提取 '+(index+1)+' / '+group.length+' · '+r.item.title;
      paint();
      r.error='';
      try {
        const data=await extract(r,mode,signal);
        if (signal.aborted) break;
        if (data.choose) {r.choose=true;continue;}
        prepare(r,data);
        await compare(r);
      } catch (err) {
        r.choose=false;
        if (!signal.aborted) r.error=err.message;
      }
    }
    s.busy='';
    show(!batch && s.row.paragraphs?'preview':'list',signal.aborted?'已停止提取。':'');
  }
  async function begin(group) {
    await findPages(group);
    const matched=group.filter(r=>r.tab);
    if (matched.length) return read(matched);
    show('list');
  }
  async function commit(row) {
    const value=row.candidate;
    await updateReadings(record,[row.item],value);
    (record.readings??={})[row.item.id]=row.old=value;
    row.saved=true;
    row.candidate=null;
    row.error='';
    row.send=false;
    changed();
  }
  async function send() {
    const chosen=batch?rows.filter(r=>r.send && !r.saved && !r.candidate && r.paragraphs):[s.row];
    if (!chosen.length || !s.config || chosen.some(r=>selection(r).error)) return;
    const conf=s.config;
    const request=chosen.map(row=>({row,input:selection(row)}));
    controller=new AbortController();
    const {signal}=controller;
    s.message='';
    for (const [index,{row,input}] of request.entries()) {
      if (signal.aborted) break;
      s.busy='已完成 '+index+' / '+chosen.length+' · 正在处理《'+row.item.title+'》';
      paint();
      row.failed=false;
      row.error='';
      try {
        const next=await configuration();
        if (JSON.stringify(next)!==JSON.stringify(conf)) {
          s.config=next;
          await Promise.all(rows.map(compare));
          s.message='AI 配置已改变，请重新核对地址和模型。';
          break;
        }
        await checkReading(record.collection.id,row.item,row.old?.version);
        await verifyPage(row);
        const key=await signature(input,row.source,s.language,conf);
        signal.throwIfAborted();
        const answer=await generate(input,s.language,conf,signal);
        signal.throwIfAborted();
        row.live={...answer,version:crypto.randomUUID(),mode:input.mode,chars:input.chars,generated:now(),
          extracted:row.extracted,model:conf.model,language:s.language,signature:key};
        row.candidate=s.quotes?row.live:withoutQuotes(row.live);
        row.send=false;
        if (!row.old) await commit(row);
      } catch (err) {
        if (signal.aborted) break;
        row.error=err.message;
        row.failed=!row.candidate;
        if (err.pause) {s.message='服务暂不可用，已暂停后续请求。';break;}
      }
    }
    s.busy='';
    s.done=batch;
    if (signal.aborted) s.message='已停止。已提交的请求仍可能计费。';
    const r=s.row;
    show(batch?'list':r.candidate || r.saved?'result':'preview',s.message || (!batch && r.error));
  }

  function back() {
    if (s.screen==='context') {
      show('result');
      const point=root.querySelectorAll('.read-point')[s.point];
      point.open=true;
      point.querySelector('summary').focus();
      return;
    }
    if (s.screen==='manual') return show(s.before);
    if (batch && ['result','preview'].includes(s.screen)) return show('list');
    return leave();
  }
  function getRow(target) {
    const i=target.closest('[data-index]')?.dataset.index;
    return i!=null?rows[Number(i)]:s.row;
  }
  async function adjust(r,fn) {
    r.undo=r.paragraphs.map(p=>p.on);
    r.paragraphs.forEach(fn);
    r.send=false;
    await compare(r);
    paint(true);
  }
  async function change(el) {
    const r=getRow(el);
    if (el.dataset.p) {
      await adjust(r,p=>{if (p.id===el.dataset.p) p.on=el.checked;});
      return root.querySelector('[data-p="'+el.dataset.p+'"]')?.focus({preventScroll:true});
    }
    const key=el.dataset.check;
    if (key==='quotes') {s.quotes=el.checked;return;}
    if (key==='send'||key==='open') r[key]=el.checked;
    else if (el.id==='read-language') {
      s.language=el.value;
      await Promise.all(rows.map(compare));
    } else return;
    paint(true);
    const target=key?root.querySelector('[data-index="'+rows.indexOf(r)+'"] [data-check="'+key+'"]'):$('read-language');
    target?.focus({preventScroll:true});
  }

  async function click(el) {
    const [cmd,index]=el.dataset.r.split('-');
    if (cmd==='stop') {controller?.abort();return;}
    if (s.busy) return;
    const r=s.row=getRow(el), result=r.candidate||r.old;
    const copy=async text=>{
      try {await navigator.clipboard.writeText(text);notify('已复制');}
      catch {notify('复制失败，请手动复制。',true);}
    };
    switch(cmd) {
      case 'back': return back();
      case 'allow': {
        if (!await chrome.permissions.request(access)) return show('list','未授权读取网页。可以改用粘贴摘录，或重新提取。');
        return read(s.pending.group,s.pending.mode);
      }
      case 'skip': s.before='list';return show(batch?'list':'manual');
      case 'open': return read(rows.filter(row=>row.open && !row.tab && !row.matches?.length && !row.paragraphs),'open');
      case 'tab': r.tab=r.matches.find(t=>t.id===Number(index)); return read([r]);
      case 'selection': case 'page': return read([r],cmd);
      case 'extract': return read([r]);
      case 'again':
        Object.assign(r,{saved:false,candidate:null,live:null,paragraphs:null,error:'',send:false,open:true,choose:false,same:false,failed:false});
        s.done=false;
        return begin([r]);
      case 'manual': s.before=s.screen;show('manual');return $('read-paste').focus();
      case 'paste': {
        const text=$('read-paste').value.trim();
        if (!text || text.length>250000) return notify('请粘贴 1 至 250,000 字的摘录。',true);
        const texts=text.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
        if (texts.length>3000) return notify('段落超过 3,000 段，请缩小范围。',true);
        prepare(r,{texts,source:'manual'});
        await compare(r);
        return show('preview');
      }
      case 'trim': {
        let n=0;
        return adjust(r,p=>{n+=lengthOf(p.text)+(n?1:0);p.on=n<=MAX_CHARS;});
      }
      case 'reset': return adjust(r,p=>p.on=true);
      case 'undo': {
        const last=r.undo;
        return adjust(r,(p,i)=>p.on=last[i]);
      }
      case 'include': r.send=true;s.done=false;return show('list');
      case 'copy': return copy(selection(r).text);
      case 'settings':
        $('settings').addEventListener('close',async()=>{
          if (closed) return;
          s.config=await configuration();
          await Promise.all(rows.map(compare));
          paint(true);
        },{once:true,signal:life.signal});
        return openSettings();
      case 'send': return send();
      case 'list': s.done=false;return show('list');
      case 'retry':
        for (const row of rows) row.send=!!row.failed;
        s.done=false;
        return show('list','已选中生成失败的页面，请核对后再次发送。');
      case 'preview': return show('preview');
      case 'result': return show('result',r.error);
      case 'locate':
        s.point=Number(index);
        s.focus=r.live.points[s.point].paragraph;
        show('context');
        return $('ctx-'+s.focus)?.scrollIntoView({block:'center'});
      case 'original': return openOne(r.item);
      case 'keyword': return leave(result.keywords[index]);
      case 'note': return leave('',r.item.id);
      case 'md': return copy(readingMarkdown(r.item,result));
      case 'summary': return copy(result.summary);
      case 'save':
        await commit(r);
        return show('result');
      case 'discard':
        Object.assign(r,{candidate:null,live:null,saved:!!r.old,error:''});
        return show(r.old?'result':batch?'list':'preview');
      case 'delete':
        if (!await ask('删除 AI 结果？','<p>删除「'+esc(r.item.title)+'」的摘要、关键词和短引文。保留链接与个人备注。</p>','删除',true)) return;
        await updateReadings(record,[r.item]);
        delete record.readings[r.item.id];
        changed();
        Object.assign(r,{old:null,saved:false,live:null,paragraphs:null,same:false,error:''});
        if (batch) return begin([r]);
        return leave();
    }
  }

  on(root,'click',e=>{
    const el=e.target.closest('[data-r]');
    if (el) click(el).catch(problem);
  });
  on(root,'change',e=>change(e.target).catch(problem));
  on(document,'keydown',e=>{
    if (e.key==='Escape' && !s.busy && !panel.hidden && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      Promise.resolve(back()).catch(problem);
    }
  });
  on(window,'pagehide',()=>{controller?.abort();life.abort();root.replaceChildren();});
  if (!edit && !batch && rows[0].old) return show('result');
  await begin(rows).catch(problem);
}
