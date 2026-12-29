import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,appendPages} from '../collection-store.js';
import {backupOf,researchOf,validateFile} from '../skills/tabstitch/scripts/format.mjs';
import {selection,signature,requestBody,generate} from '../reading-ai.js';
import {validateAnswer,wordKey,enhancedBackup,restoreResults,parseBackup,withoutQuotes,readingMarkdown} from '../reading-data.js';

const text='联网后先打开文档并等待同步，离线修改冲突时应保留副本并核对。'.repeat(5);
const row={source:'page',paragraphs:[{id:'P01',text,on:true},{id:'P02',text:'private',on:false}]};
const input=selection(row);
const config={model:'test',url:'https://model.test',apiKey:'secret',id:'config'};
const raw={summary:'离线编辑',points:[{text:'需要核对',paragraph:'P01',quote:'应保留副本并核对'}],keywords:['ＡI','ai','C++','C#','']};
const answer=validateAnswer(raw,input.paragraphs);
const record=fresh('工具选型','goal');
appendPages(record,[{url:'https://site.test/?key=1',title:'产品'}]);
const id=record.items[0].id;
record.readings={[id]:{...answer,version:crypto.randomUUID(),signature:await signature(input,row.source,'简体中文',config),
  model:'test',language:'简体中文',generated:new Date().toISOString(),extracted:new Date().toISOString(),chars:input.chars,mode:input.mode}};

test('摘录、整页、短文与 Unicode 字符上限',()=>{
  assert.equal(input.mode,'excerpt');
  for (const [n,mode,ok] of [[29,'excerpt',false],[30,'excerpt',true],[119,'excerpt',true],[120,'page',true],[12000,'page',true],[12001,'page',false]]) {
    const result=selection({source:'page',paragraphs:[{id:'P01',text:'😀'.repeat(n),on:true}]});
    assert.equal(result.mode,mode);
    assert.equal(result.chars,n);
    assert.equal(!result.error,ok);
  }
  assert.equal(selection({...row,source:'manual'}).mode,'manual');
  assert.equal(selection({source:'page',partial:true,paragraphs:[row.paragraphs[0]]}).mode,'excerpt');
});
test('按选段构建提示词，保留原编号且不携带链接、密钥或其他字段',()=>{
  const body=requestBody({...input,note:'PRIVATE'},'简体中文',config.model);
  assert.deepEqual(JSON.parse(body.messages[1].content),[{id:'P01',text}]);
  assert(!/private|secret|model.test|P02/i.test(JSON.stringify(body)));
});
test('逐条核对编号和引文，拒绝越界与额外字段',()=>{
  for (const edit of [v=>v.points[0].quote='伪造',v=>v.points[0].paragraph='P02',v=>v.points=[],
    v=>v.summary='x'.repeat(301),v=>v.points[0].quote=' ',v=>v.prompt='text',v=>v.keywords.push('z')]) {
    const v=structuredClone(raw);edit(v);
    assert.throws(()=>validateAnswer(v,input.paragraphs));
  }
  assert(!('quote' in withoutQuotes(answer).points[0]));
  assert.deepEqual(answer.keywords,['ＡI','C++','C#']);
  assert.equal(wordKey(' C  Sharp '),'c sharp');
});
test('复用指纹随输入、提取方式、服务、模型及语言改变',async()=>{
  const key=(i=input,s=row.source,l='简体中文',c=config)=>signature(i,s,l,c);
  const original=await key();
  assert.equal(await key({...input,note:'changed'}),original);
  for (const result of await Promise.all([key({...input,paragraphs:[]}),key(input,'manual'),key(input,'page','跟随原文'),
    key(input,'page','简体中文',{...config,model:'other'}),key(input,'page','简体中文',{...config,url:'https://other.test'})]))
    assert.notEqual(result,original);
});
test('增强备份恢复后重新绑定记录，普通备份和研究文件不携带 AI 数据',()=>{
  const file=enhancedBackup(record);
  const {source,results}=parseBackup(JSON.parse(JSON.stringify(file)));
  const copy=restoreResults(fresh('副本','',source),source,results);
  assert.notEqual(copy.items[0].id,id);
  assert.equal(copy.readings[copy.items[0].id].points[0].quote,answer.points[0].quote);
  assert.throws(()=>validateFile(file,'research'));
  assert.deepEqual(parseBackup(backupOf(record)).results,{});
  assert(!JSON.stringify(researchOf(record,{include:new Set([id]),urls:new Set(),notes:new Set()})).includes('离线编辑'));
  assert(!readingMarkdown(record.items[0],record.readings[id]).includes('应保留副本'));
});
test('增强备份拒绝重复、孤立记录、全文、凭证与无效短引文',()=>{
  for (const edit of [v=>v.readings.push(v.readings[0]),v=>v.readings[0].id='other',
    v=>v.readings[0].result.body=text,v=>v.apiKey='test',v=>v.readings[0].result.points[0].quote=text,
    v=>v.readings[0].result.mode='constructor',v=>v.backup.purpose='research',v=>v.schemaVersion=3]) {
    const v=structuredClone(enhancedBackup(record));edit(v);
    assert.throws(()=>parseBackup(v));
  }
});
test('服务失败时不暴露响应原文，限流和认证失败暂停队列',async t=>{
  for(const status of [401,403,429,500,200]) {
    const mock=t.mock.method(globalThis,'fetch',async()=>new Response('sensitive',{status}));
    await assert.rejects(generate(input,'简体中文',config,new AbortController().signal),e=>
      !e.message.includes('sensitive') && !!e.pause===[401,403,429].includes(status));
    assert.equal(mock.mock.callCount(),1);
    mock.mock.restore();
  }
});
