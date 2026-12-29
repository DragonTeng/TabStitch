import { nameKey, webURL } from './skills/tabstitch/scripts/format.mjs';
import { appendPages, fresh } from './collection-store.js';

const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
function shorten(s,max) {
  if (s.length<=max) return s;
  const chars = [...s];
  return chars.length<=max ? s : chars.slice(0,max-1).join('')+'…';
}

// Parse the Netscape DL/H3/A format inside inert template content. Never attach
// imported markup to the extension, resolve relative links or load favicon data.
export function htmlBookmarks(text) {
  const template = document.createElement('template');
  template.innerHTML = text;
  const root = {children:[]}, lists = new Map(), pending = new Map();
  for (const el of template.content.querySelectorAll('dl,h3,a[href]')) {
    const parent = el.parentElement?.closest('dl');
    const owner = parent ? lists.get(parent) : root;
    if (el.localName==='h3') {
      pending.set(owner,{title:el.textContent,wrapper:el.getAttribute('personal_toolbar_folder')?.toLowerCase()==='true',children:[]});
    } else if (el.localName==='dl') {
      const child = pending.get(owner);
      if (child) owner.children.push(child);
      lists.set(el,child || owner);
      pending.delete(owner);
    } else if (parent) {
      pending.delete(owner);
      owner.children.push({url:el.getAttribute('href'),title:el.textContent});
    }
  }
  return root.children;
}

// Each folder covers a contiguous span of the depth-first page list.
// A browser's built-in toolbar is a container, not a user's first-level project.
export function indexBookmarks(nodes, browser=false) {
  const folders=[], pages=[], roots=[];
  function visit(nodes, parent, depth) {
    if (depth>100) throw new Error('收藏夹嵌套超过 100 层，请拆分后导入。');
    for (const node of nodes) {
      if (typeof node.url==='string') {
        const u=webURL(node.url);
        const title=clean(node.title) || u?.hostname || '无标题';
        const i=pages.length;
        const clipped=shorten(title,300);
        pages.push({i,folder:parent,title:clipped,truncated:clipped!==title,
          url:node.url.trim(),key:u?.href,host:u?.hostname});
        if (pages.length>30000) throw new Error('一次最多预览 30,000 条书签，请分批导入。');
        if (parent) parent.children.push({i});
        else roots.push({i});
      } else if (Array.isArray(node.children)) {
        const name=clean(node.title)||'未命名文件夹';
        const wrapper=depth===0 && (browser || node.wrapper);
        const folder={name,children:[],start:pages.length,depth,wrapper};
        folder.path=parent ? parent.path+' / '+name : name;
        folder.top=parent && !parent.wrapper ? parent.top : folder;
        visit(node.children,folder,depth+1);
        folder.end=pages.length;
        if (folder.end===folder.start) continue;
        folder.id=folders.length;
        folders.push(folder);
        (parent?.children || roots).push(folder);
      }
    }
  }
  visit(nodes,null,0);
  if (!pages.length) throw new Error('未找到书签。请选择浏览器导出的 HTML 书签文件，或粘贴每行一个网址。');
  return {folders,pages,roots};
}

function destinationNames(index,mode,paths) {
  const owners=new Set(index.pages.map(p=>mode==='top' ? p.folder?.top : p.folder));
  const counts=new Map(), used=new Set(), names=new Map();
  for (const folder of owners) {
    const key=nameKey(folder?.name || '未分类书签');
    counts.set(key,(counts.get(key)||0)+1);
  }
  for (const folder of owners) {
    const name=folder?.name || '未分类书签';
    const base=folder && (paths || counts.get(nameKey(name))>1) ? folder.path : name;
    let candidate=shorten(base,80), n=2;
    while (used.has(nameKey(candidate))) {
      const suffix=' ('+(n++)+')';
      candidate=shorten(base,80-suffix.length)+suffix;
    }
    names.set(folder,candidate);
    used.add(nameKey(candidate));
  }
  return names;
}

export function planImport(index,records,selected,{mode='folder',paths=false,single='',keepTitles=true,global=false}={}) {
  const names=mode==='single' ? null : destinationNames(index,mode,paths);
  const byName=new Map(records.map(r=>[nameKey(r.collection.name),r]));
  const targets=new Map(), processed=new Set(), existing=new Map();
  const stats={selected:0,invalid:0,duplicate:0,saved:0,added:0,shortened:0,created:0,appended:0};
  const issues=[];
  if (mode==='single' && (!single.trim() || [...single.trim()].length>80)) issues.push('请填写 1–80 字的资料集名称。');
  if (global) {
    const urls=new Set();
    for (const r of records) for (const item of r.items) urls.add(webURL(item.url).href);
    existing.set('',urls);
  }
  for (const page of index.pages) {
    if (!selected.has(page.i)) continue;
    stats.selected++;
    if (!page.key) { stats.invalid++; continue; }
    const name=mode==='single' ? single.trim() : names.get(mode==='top'?page.folder?.top:page.folder);
    const key=nameKey(name), record=byName.get(key);
    if (!targets.has(key)) {
      targets.set(key,{name:record?.collection.name||name,record,pages:[],skipped:0});
      if (record && !global) existing.set(key,new Set(record.items.map(i=>webURL(i.url).href)));
    }
    const target=targets.get(key);
    const unique=(global?'':key)+'\0'+page.key;
    if (processed.has(unique)) { stats.duplicate++; target.skipped++; continue; }
    processed.add(unique);
    if (existing.get(global?'':key)?.has(page.key)) { stats.saved++; target.skipped++; continue; }
    if (keepTitles && page.truncated) stats.shortened++;
    target.pages.push({title:keepTitles?page.title:page.host,url:page.url});
    stats.added++;
  }
  for (const target of targets.values()) {
    if (!target.pages.length) continue;
    stats[target.record?'appended':'created']++;
    if ((target.record?.items.length||0)+target.pages.length>2000)
      issues.push('「'+target.name+'」将超过 2,000 页，请减少勾选或拆分到其他资料集。');
  }
  return {targets:[...targets.values()],stats,issues};
}

export function materialize(plan) {
  if (plan.issues.length || !plan.stats.added) throw new Error(plan.issues[0] || '没有可导入的新网页。');
  return plan.targets.filter(t=>t.pages.length).map(t=>{
    const record=t.record ? structuredClone(t.record) : fresh(t.name);
    appendPages(record,t.pages);
    return record;
  });
}
