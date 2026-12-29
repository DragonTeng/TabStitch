import { isDeepStrictEqual as equal } from 'node:util';
import { FORMAT, LIMIT, newId, timestamp, validateFile, webURL, link, md } from './format.mjs';

export function parseInput(text, history=[]) {
  if (Buffer.byteLength(text)>LIMIT) throw new Error('输入超过 10 MiB，请分批整理');
  text = text.trim();
  const last = history.at(-1);
  let groups;
  if (/^[\[{]/.test(text)) {
    const value = JSON.parse(text);
    if (value && !Array.isArray(value) && ('format' in Object(value) || 'schemaVersion' in Object(value) || 'purpose' in Object(value))) {
      const input = validateFile(value,'research');
      if (last && (last.run.legacy || input.collection.id!==last.run.projectId)) throw new Error('项目不匹配，请指定原项目或新目录');
      return {input,legacy:false,invalid:[],duplicates:0};
    }
    groups = Array.isArray(value)?value:[value];
  } else groups = [{urls:text.split(/\r?\n/)}];
  if (last && !last.run.legacy) throw new Error('旧格式不能自动关联新版项目');
  const byURL = new Map(), prior = new Map(), invalid = [];
  for (const {input} of history) for (const i of input.items) prior.set(webURL(i.url).href,i.id);
  let duplicates=0;
  for (const [g,group] of groups.entries()) {
    if (!group || !Array.isArray(group.urls)) throw new Error('仅支持研究文件、旧版标签组或逐行网址');
    for (const [n,raw] of group.urls.entries()) {
      if (typeof raw==='string' && !raw.trim()) continue;
      const u = webURL(raw);
      if (!u) { invalid.push({group:g+1,line:n+1}); continue; }
      if (byURL.has(u.href)) duplicates++;
      else byURL.set(u.href,{id:prior.get(u.href)||newId('i'),url:raw.trim(),host:u.hostname,title:u.hostname});
      const item = byURL.get(u.href);
      if (typeof group.name==='string' && group.name.trim()) {
        const names = new Set(item.note?.split('\n') || []);
        names.add(group.name.trim());
        item.note=[...names].join('\n');
      }
    }
  }
  if (!byURL.size) throw new Error('没有有效的 HTTP(S) 网址');
  const input = validateFile({format:FORMAT,schemaVersion:1,purpose:'research',scope:'selection',
    exportedAt:timestamp(),collection:{id:last?.run.projectId || newId('c')},items:[...byURL.values()]},'research');
  return {input,legacy:true,duplicates,invalid};
}

export function plan(text, history=[], question='') {
  const parsed = parseInput(text,history);
  const {input} = parsed, last = history.at(-1);
  question = question.trim() || input.collection.goal || '';
  let high = 0;
  const refs = new Map(), reverse = new Map(), addresses = new Map();
  for (const {input:saved,run} of history) {
    if (run.projectId!==input.collection.id || run.sources.length!==saved.items.length) throw new Error('研究记录与输入不一致');
    for (const [i,item] of saved.items.entries()) {
      const {id,ref} = run.sources[i];
      if (id!==item.id || !/^S[1-9]\d*$/.test(ref) || refs.has(id) && refs.get(id)!==ref ||
        reverse.has(ref) && reverse.get(ref)!==id) throw new Error('历史引用编号冲突');
      refs.set(id,ref);
      reverse.set(ref,id);
      high = Math.max(high,Number(ref.slice(1)));
      if (item.url) addresses.set(id,webURL(item.url).href);
    }
  }
  const before = new Map(last?.input.items.map((item,i)=>[item.id,{item,source:last.run.sources[i]}]));
  const entries = input.items.map(item=>{
    const old = before.get(item.id);
    if (addresses.has(item.id) && item.url && addresses.get(item.id)!==webURL(item.url).href)
      throw new Error('同一来源的地址冲突，请先核对 '+refs.get(item.id));
    const change = !old ? 'new' : equal(old.item,item) ? 'same' : 'changed';
    const entry = {ref:refs.get(item.id)||'S'+(++high),item,change};
    // Never copy an old URL, note or evidence into a reduced projection.
    if (old && old.item.host===item.host && old.item.url===item.url &&
        (!old.item.note || old.item.note===item.note) && old.source.status==='read' &&
        equal(last.input.collection,input.collection) && (item.url || change==='same')) {
      entry.reuse = old.source;
    }
    if (old && ['failed','blocked'].includes(old.source.status)) entry.retry = true;
    return entry;
  });
  const unchanged = !!last && last.run.question===question && equal(input.collection,last.input.collection) &&
    entries.length===before.size && entries.every(e=>e.change==='same');
  return {...parsed,question,entries,unchanged,previous:last?.run.runId || null};
}

function assertString(s, field) {
  if (typeof s!=='string' || !s.trim()) throw new Error('缺少有效文本 '+field);
  return s.trim();
}
function makeSource(entry, answer, now) {
  const {ref,item,reuse} = entry;
  const base = {id:item.id,ref,topic:answer.topic ? assertString(answer.topic,'topic') : (reuse?.topic || item.host)};
  if (!answer.status && reuse) return {...reuse,...base};
  const status = answer.status || (item.url?'skipped':'metadata');
  if (!['read','metadata','skipped','failed','blocked'].includes(status)) throw new Error('未知状态 '+ref);
  if (status!=='read') return {...base,status,checkedAt:['failed','blocked'].includes(status)?now:null,evidence:null,
    reason:answer.reason ? assertString(answer.reason,'reason') : ''};
  if (!item.url && answer.origin!=='excerpt') throw new Error(ref+' 无网址，须提供用户摘录');
  return {...base,status,checkedAt:now,evidence:'sources/'+ref+'.md',
    origin:answer.origin==='excerpt'?'用户摘录':'公开正文',
    location:assertString(answer.location,ref+'.location'),summary:assertString(answer.summary,ref+'.summary')};
}
const labels = {read:'已核对',metadata:'仅元数据',skipped:'未读取',failed:'读取失败',blocked:'受限'};
const changes = {new:'新增',changed:'字段变化',same:'未变'};
export function render(plan,runId,answers={}) {
  const {input,entries,question,previous,legacy} = plan;
  const now=timestamp(), data=answers.sources || {};
  const valid=new Set(entries.map(e=>e.ref));
  for(const ref of Object.keys(data)) if(!valid.has(ref)) throw new Error('未知来源 '+ref);
  const sources = entries.map(e=>makeSource(e,data[e.ref] || {},now));
  const read = new Set(sources.filter(s=>s.status==='read').map(s=>s.ref));
  const facts = (answers.facts || []).map(f=>{
    if (!Array.isArray(f.refs) || !f.refs.length || f.refs.some(r=>!read.has(r))) throw new Error('事实必须引用本次已核对的来源');
    return md(assertString(f.text,'fact'))+' ['+f.refs.join(', ')+']';
  });
  const name = input.collection.name || (question ? '专题研究':'资料目录');
  const lines=['# '+md(name),'',runId+' · 共 '+entries.length+' 条资料 · 已核对 '+read.size+' 条',''];
  if (question) lines.push('研究问题：'+md(question),'');
  function section(title,content) {
    if (content?.length) lines.push('## '+title,'',...content.map(s=>'- '+s),'');
  }
  section('有依据的结论',facts);
  if (!facts.length) lines.push('当前仅整理资料，尚无可引用的综合结论。','');
  for (const [key,title] of [['inferences','推断'],['gaps','待核实'],['next','建议验证']])
    section(title,answers[key]?.map(v=>md(assertString(v,key))));
  const topics=new Map(), files={};
  for(const [i,s] of sources.entries()) {
    const item=entries[i].item;
    const header=s.ref+' · '+link(item.title,item.url)+' · '+md(item.host);
    const group=topics.get(s.topic)||[];
    group.push(header+' · '+labels[s.status]+(s.reason?' · '+md(s.reason):'')+
      (s.evidence?' · [核对记录]('+s.evidence+') · '+s.checkedAt.slice(0,10)+' · '+md(s.summary):'')+
      (item.note?' · '+(legacy?'原分组':'用户备注')+' '+md(item.note):''));
    topics.set(s.topic,group);
    if (s.evidence) files[s.evidence]=['# '+header,'',s.origin+' · '+s.checkedAt,'','位置：'+md(s.location),'',md(s.summary),''].join('\n');
  }
  for(const [title,group] of topics) section('资料 · '+md(title),group);
  files['report.md']=lines.join('\n');
  if (previous) files['changes.md']=['# 研究更新 · '+previous+' → '+runId,'',
    '只列出本次获准的来源，未选条目不代表删除。','',
    ...entries.map((e,i)=>'- '+e.ref+' · '+changes[e.change]+' · '+
      (e.reuse && !data[e.ref]?.status?'沿用 '+e.reuse.checkedAt.slice(0,10):labels[sources[i].status])),
    '',...(answers.changes||[]).map(s=>'- '+md(assertString(s,'changes'))),''].join('\n');
  return {files,run:{format:'tabstitch.run',schemaVersion:1,projectId:input.collection.id,runId,
    previousRunId:previous,completedAt:now,mode:previous?'update':facts.length||read.size?'report':'catalog',
    legacy,question,sources}};
}
