import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseInput,plan,render} from '../skills/tabstitch/scripts/research.mjs';

const cases=Array.from(readFileSync(new URL('../docs/exploration/data-v1.md',import.meta.url),'utf8')
  .matchAll(/```json\s+([\s\S]*?)```/g),m=>JSON.parse(m[1]));
const [backup,limited,shared,legacy]=cases;
const json=JSON.stringify;
const answers={sources:{S1:{topic:'离线',status:'read',summary:'需要在线准备。',location:'第一节'}},
  facts:[{text:'需要在线准备。',refs:['S1']}]};
function baseline(){
  const first=plan(json(shared));
  return [{input:shared,run:render(first,'run-001',answers).run}];
}
test('旧多组去重，保留分组，普通文本非法地址只报行号',()=>{
  const result=parseInput(json([legacy,{name:'复制',urls:legacy.urls}]));
  assert.equal(result.duplicates,2);
  assert.equal(result.input.items.length,2);
  assert.match(result.input.items[0].note,/复制/);
  const raw=parseInput('https://a\nfile:///secret\nhttps://a#1');
  assert.deepEqual(raw.invalid,[{group:1,line:2}]);
  assert.equal(raw.input.items.length,2);
});
test('旧版输入在同一项目重排引用不变，移除后追加不回收旧编号',()=>{
  const first=plan(json(legacy));
  const history=[{input:first.input,run:render(first,'run-001').run}];
  const second=plan(json({...legacy,urls:[legacy.urls[1],'https://new.test/']}),history);
  assert.deepEqual(second.entries.map(e=>e.ref),['S2','S3']);
  history.push({input:second.input,run:render(second,'run-002').run});
  const third=plan(json({...legacy,urls:[legacy.urls[0],'https://again.test/']}),history);
  assert.deepEqual(third.entries.map(e=>e.ref),['S1','S4']);
});
test('读取失败与受限资料保留待重试状态，不生成伪证据',()=>{
  const first=plan(json(shared));
  const out=render(first,'run-001',{sources:{S1:{status:'failed',reason:'网络失败'},S2:{status:'blocked',reason:'需登录'}}});
  assert(out.run.sources.every(s=>!s.evidence));
  assert(!Object.keys(out.files).some(path=>path.startsWith('sources/')));
  assert(plan(json(shared),[{input:shared,run:out.run}]).entries.every(s=>s.retry));
});
test('历史有引用冲突时拒绝继续',()=>{
  const history=baseline();
  history[0].run.sources[1].ref='S1';
  assert.throws(()=>plan(json(shared),history),/冲突/);
});
test('损坏 JSON 不能降为 URL 列表，完整备份不能进入 Skill',()=>{
  for(const t of [json(backup),'[oops\nhttps://a','{"name":"x"}','not a url','[]']) assert.throws(()=>parseInput(t));
});
test('不允许推断元数据页面为已读，不能用未读来源支持结论',()=>{
  const task=plan(json(shared));
  assert.throws(()=>render(task,'run-001',{sources:{S2:answers.sources.S1}}),/无网址/);
  for(const ref of ['S2','S3']) assert.throws(()=>render(task,'run-001',{facts:[{text:'x',refs:[ref]}]}),/引用/);
  assert.throws(()=>render(task,'run-001',{sources:{S9:{}}}),/未知来源/);
  assert.equal(render(task,'run-001',{sources:{S2:{...answers.sources.S1,origin:'excerpt'}}}).run.sources[1].origin,'用户摘录');
});
test('排序变化、再次导出不触发新分析，增加网址保留编号和日期',()=>{
  const history=baseline(), next=structuredClone(shared);
  next.items.reverse(); next.exportedAt='2026-12-30T01:02:03Z';
  assert(plan(json(next),history).unchanged);
  next.items[0].url=backup.items[1].url;
  const second=plan(json(next),history);
  assert.deepEqual(second.entries.map(e=>[e.ref,e.change]),[['S2','changed'],['S1','same']]);
  const out=render(second,'run-002',{sources:{S2:answers.sources.S1}});
  assert.equal(out.run.sources[1].checkedAt,history[0].run.sources[0].checkedAt);
  assert(out.files['changes.md'].includes('S2'));
});
test('撤回网址后不沿用旧证据，排除来源后不输出原网址或研究目标',()=>{
  const task=plan(json(limited),baseline());
  assert(!task.entries[0].reuse);
  const out=json(render(task,'run-002'));
  assert(!out.includes('https://')&&!out.includes('需要在线准备')&&!out.includes(shared.collection.goal));
});
test('来源地址异常变化或指定了另一项目必须停止',()=>{
  const changed=structuredClone(shared); changed.items[0].url+='/other';
  assert.throws(()=>plan(json(changed),baseline()),/冲突/);
  changed.collection.id='c_'+'0'.repeat(32);
  assert.throws(()=>plan(json(changed),baseline()),/项目不匹配/);
});
test('命令行 inspect 不写盘，构建保留旧稿，重复调用无空版本，失败不推进基线',()=>{
  const cli=fileURLToPath(new URL('../skills/tabstitch/scripts/tabstitch.mjs',import.meta.url));
  const dir=mkdtempSync(join(tmpdir(),'ts-skill-')), project=join(dir,'study');
  const input=join(dir,'in.json'), answer=join(dir,'answers.json');
  const run=(mode,...args)=>JSON.parse(execFileSync(process.execPath,[cli,mode,input,'--project',project,...args],{encoding:'utf8',stdio:'pipe'}));
  writeFileSync(input,json(shared));writeFileSync(answer,json(answers));
  assert.equal(run('inspect').base,'none');assert(!existsSync(project));
  const result=run('build','--answers',answer,'--base','none');
  assert.equal(result.read,1);
  const original=join(result.folder,'report.md');
  writeFileSync(original,'手写备注');
  assert.equal(run('build').reused,original);
  assert.throws(()=>run('build','--base','none'));
  writeFileSync(input,json(limited));
  assert.throws(()=>run('build','--answers',answer));
  assert.equal(readdirSync(project).length,1);
  const update=run('build');
  assert.equal(update.mode,'update');
  assert.equal(readFileSync(original,'utf8'),'手写备注');
  assert(!readFileSync(join(update.folder,'report.md'),'utf8').includes('https:'));
});
