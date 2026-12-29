import fs from 'node:fs';
import {join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {validateFile,serialize,LIMIT} from './format.mjs';
import {plan,render} from './research.mjs';

function read(path) {
  const st=fs.lstatSync(path);
  if (!st.isFile() || st.size>LIMIT) throw new Error('输入必须为不超过 10 MiB 的普通文件');
  return fs.readFileSync(path,'utf8').replace(/^\uFEFF/,'');
}
function loadHistory(dir) {
  if (!dir || !fs.existsSync(dir)) return [];
  if (!fs.lstatSync(dir).isDirectory()) throw new Error('请指定研究项目目录');
  const dirs=fs.readdirSync(dir).filter(name=>/^run-\d{3,}$/.test(name))
    .sort((a,b)=>Number(a.slice(4))-Number(b.slice(4)));
  const history=[];
  for(const id of dirs) {
    const folder=join(dir,id);
    if (!fs.lstatSync(folder).isDirectory()) throw new Error('版本目录无效');
    const path=join(folder,'run.json');
    if (!fs.existsSync(path)) continue; // an interrupted draft is never a baseline
    const run=JSON.parse(read(path));
    const input=validateFile(JSON.parse(read(join(folder,'input.json'))),'research');
    if (run.format!=='tabstitch.run'||run.schemaVersion!==1||run.runId!==id||
        run.previousRunId!==(history.at(-1)?.run.runId??null)||run.projectId!==input.collection.id||
        !Array.isArray(run.sources)) throw new Error('研究目录不完整或版本链冲突，请选择完整项目');
    for (const s of run.sources) {
      if (!/^S[1-9]\d*$/.test(s.ref)) throw new Error('引用格式错误');
      if (s.status==='read' && (s.evidence!=='sources/'+s.ref+'.md' || !s.summary || !s.checkedAt ||
        !fs.lstatSync(join(folder,'sources')).isDirectory() || !fs.lstatSync(join(folder,s.evidence)).isFile()))
        throw new Error('缺失原核对记录，请重新核对');
    }
    history.push({input,run});
  }
  return history;
}
function write(path,data) {
  if(Buffer.byteLength(data)>LIMIT) throw new Error('输出超过 10 MiB，请分批');
  fs.writeFileSync(path,data,{flag:'wx'});
}

function main() {
  const {values:opts,positionals:[command,file]} = parseArgs({allowPositionals:true,
    options:{project:{type:'string'},answers:{type:'string'},question:{type:'string'},refresh:{type:'boolean'},base:{type:'string'}}});
  if (!['inspect','build'].includes(command)||!file) throw new Error('用法: node tabstitch.mjs inspect|build INPUT [--project DIR] [--answers FILE] [--question TEXT] [--refresh]');
  const dir=opts.project && resolve(opts.project);
  const history=loadHistory(dir);
  const task=plan(read(file),history,opts.question);
  if (opts.base && opts.base!==(task.previous || 'none')) throw new Error('研究版本已更新，请重新 inspect');
  const summary={total:task.entries.length,duplicates:task.duplicates,invalid:task.invalid,
    urls:task.entries.filter(e=>e.item.url).length,base:task.previous||'none',unchanged:task.unchanged};
  if (command==='inspect') return {...summary,question:task.question,legacy:task.legacy,entries:task.entries};
  if (!dir) throw new Error('build 需要 --project，使用专属目录保存版本');
  if (task.unchanged && !opts.refresh && !opts.answers) return {...summary,reused:join(dir,task.previous,'report.md')};
  const answers=opts.answers ? JSON.parse(read(opts.answers)) : {};
  if (!answers || Array.isArray(answers) || typeof answers!=='object') throw new Error('answers 格式错误');
  fs.mkdirSync(dir,{recursive:true});
  const serial=Math.max(0,...fs.readdirSync(dir).filter(f=>/^run-\d+$/.test(f)).map(f=>Number(f.slice(4))))+1;
  const id='run-'+String(serial).padStart(3,'0');
  const {run,files}=render(task,id,answers);
  const folder=join(dir,id);
  fs.mkdirSync(folder);
  if (loadHistory(dir).length!==history.length) throw new Error('存在并发研究任务，请重新检查');
  fs.mkdirSync(join(folder,'sources'));
  write(join(folder,'input.json'),serialize(task.input));
  for (const [name,body] of Object.entries(files)) write(join(folder,name),body);
  write(join(folder,'run.json'),serialize(run)); // commit marker
  return {...summary,mode:run.mode,read:run.sources.filter(s=>s.status==='read').length,folder};
}
try { console.log(serialize(main())); }
catch (e) { console.error(e instanceof SyntaxError?'JSON 无效，请检查输入。':e.message); process.exitCode=1; }
