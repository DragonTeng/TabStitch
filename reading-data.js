import { backupOf, validateFile, LIMIT, serialize, md, link } from './skills/tabstitch/scripts/format.mjs';

export const wordKey = text => text.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export const coverage = {page:'已提取正文', excerpt:'节选', manual:'手动摘录'};
export const lengthOf = value => [...value].length;
export const MAX_CHARS = 12000;
export const MAX_PAGES = 5;

function requireValid(ok) {
  if (!ok) throw new Error('摘要内容、编号或引文不符合要求，请核对材料后重试。');
}
function fields(obj,keys) {
  requireValid(obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).every(key=>keys.includes(key)));
}
function str(text,max) {
  requireValid(typeof text==='string' && text.trim() && !text.includes('\0') && lengthOf(text)<=max);
  return text.trim();
}

// Return only the allowed fields. Quotes are required on the wire but optional on disk.
export function validateAnswer(value, paragraphs=null) {
  fields(value,['summary','points','keywords']);
  const summary=str(value.summary,300);
  requireValid(Array.isArray(value.points) && value.points.length>=1 && value.points.length<=3);
  const points=value.points.map(p=>{
    fields(p,['text','paragraph','quote']);
    const text=str(p.text,150), paragraph=str(p.paragraph,10);
    requireValid(/^P\d{2,8}$/.test(paragraph) && Number(paragraph.slice(1))>0);
    const result={text,paragraph};
    if (paragraphs || 'quote' in p) {
      result.quote=str(p.quote,80);
      const norm=s=>s.replace(/\s+/g,' ');
      if (paragraphs) requireValid(paragraphs.some(row=>row.id===paragraph && norm(row.text).includes(norm(result.quote))));
    }
    return result;
  });
  requireValid(Array.isArray(value.keywords) && value.keywords.length<=5);
  const keywords=[], seen=new Set();
  for (const word of value.keywords) {
    if (typeof word==='string' && !word.trim()) continue;
    const key=wordKey(str(word,32));
    if (!seen.has(key)) keywords.push(word.trim());
    seen.add(key);
  }
  return {summary,points,keywords};
}

export function withoutQuotes(value) {
  return {...value,points:value.points.map(({text,paragraph})=>({text,paragraph}))};
}

function validateReading(value) {
  fields(value,['summary','points','keywords','mode','chars','generated','extracted','model','language','signature','version']);
  const {summary,points,keywords,mode,chars,generated,extracted,model,language,signature,version}=value;
  requireValid(Object.hasOwn(coverage,str(mode,10)) && ['简体中文','跟随原文'].includes(language));
  requireValid(Number.isInteger(chars) && chars>=30 && chars<=MAX_CHARS);
  requireValid(/^[a-f0-9]{64}$/.test(str(signature,64)) && /^[a-f0-9-]{36}$/.test(str(version,36)));
  for (const date of [generated,extracted]) {
    requireValid(Number.isFinite(Date.parse(str(date,24))) && new Date(date).toISOString()===date);
  }
  return {...validateAnswer({summary,points,keywords}),mode,chars,generated,extracted,model:str(model,200),language,signature,version};
}

// The Skill's strict v1 protocol stays unchanged. v2 wraps a complete, validated v1 backup.
export function parseBackup(file) {
  if (file?.format!=='tabstitch.enhanced') return {source:validateFile(file,'backup'),results:{}};
  fields(file,['format','schemaVersion','backup','readings']);
  requireValid(file.schemaVersion===2);
  const source=validateFile(file.backup,'backup'), results={};
  const ids=new Set(source.items.map(i=>i.id));
  requireValid(Array.isArray(file.readings) && file.readings.length<=ids.size);
  for (const row of file.readings) {
    fields(row,['id','result']);
    requireValid(ids.delete(row.id));
    results[row.id]=validateReading(row.result);
  }
  if (new TextEncoder().encode(serialize(file)).length>LIMIT) throw new Error('增强备份超过 10 MiB，请先分集或使用普通备份。');
  return {source,results};
}

export function enhancedBackup(record) {
  const file={format:'tabstitch.enhanced',schemaVersion:2,backup:backupOf(record),
    readings:Object.entries(record.readings||{}).map(([id,result])=>({id,result}))};
  parseBackup(file);
  return file;
}

export function restoreResults(record,source,results) {
  record.readings={};
  source.items.forEach((item,index)=>{
    const r=results[item.id];
    if (r) record.readings[record.items[index].id]={...r,version:crypto.randomUUID()};
  });
  return record;
}

export function readingMarkdown(item,result,notes=false) {
  const rows=['- '+link(item.title,item.url)+(notes && item.note?' — '+md(item.note):'')];
  if (result) {
    rows.push('  - AI 生成 · '+coverage[result.mode]+' · '+result.generated.slice(0,10)+' — '+md(result.summary));
    for (const p of result.points) rows.push('    - '+md(p.text)+' 〔'+p.paragraph+'〕');
    if (result.keywords.length) rows.push('  - 关键词 · '+result.keywords.map(md).join('、'));
  }
  return rows.join('\n');
}
