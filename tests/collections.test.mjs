import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appendPages, classify, fresh} from '../collection-store.js';
import {backupOf,markdown,nameKey,researchOf,validateFile,webURL} from '../skills/tabstitch/scripts/format.mjs';

const samples=Array.from(readFileSync(new URL('../docs/exploration/data-v1.md',import.meta.url),'utf8')
  .matchAll(/```json\s+([\s\S]*?)```/g),m=>JSON.parse(m[1]));
const [backup,research,shared]=samples;
test('文档里的备份、默认和自选研究文件符合 v1 协议',()=>{
  for(const file of [backup,research,shared]) assert.equal(validateFile(file,file.purpose),file);
  assert.throws(()=>validateFile(backup,'research'),/请勿提交/);
  assert.throws(()=>validateFile(shared,'backup'),/完整 JSON/);
});
test('规范化保留查询顺序、路径、片段，拒绝内部页和含凭据地址',()=>{
  for(const s of ['file:///x','http://bad:pw@example.org','javascript:test()','https://@example.org','data:,','chrome://settings','/path','https://a\\b','https://a\tb',123])
    assert.equal(webURL(s),null);
  assert.equal(webURL('HTTPS://ExAmple.org:443').href,'https://example.org/');
  for(const s of ['/docs/','/Docs','/docs#1','/docs?a=b']) assert.notEqual(webURL('https://a'+s).href,'https://a/docs');
  assert.equal(nameKey(' É '),nameKey('e\u0301'));
});
test('同批重复、集内已有和隐私窗口分别计数，不改写备注',()=>{
  const c=fresh('  技术选型  ');
  appendPages(c,[{url:'https://a',title:'first'}]);
  c.items[0].note='私有';
  const pages=['https://a','https://b/','HTTPs://B','edge://settings','https://b/#two'].map(url=>({url}));
  pages.push({url:'https://c',incognito:true});
  assert.deepEqual(classify(c.items,pages).map(o=>o.reason),['已有','','本批重复','不支持','','隐私窗口']);
  appendPages(c,pages);
  assert.equal(c.items.length,3);
  assert.equal(c.items[0].note,'私有');
  assert.equal(backupOf(c).collection.name,'技术选型');
});
test('副本独立生成 ID，保留来源顺序、时间、备注和目标',()=>{
  const copy=fresh('副本',backup.collection.goal,backup);
  assert.notEqual(copy.collection.id,backup.collection.id);
  for(const [i,page] of copy.items.entries()){
    assert.notEqual(page.id,backup.items[i].id);
    assert.deepEqual({...page,id:backup.items[i].id},backup.items[i]);
  }
  assert.equal(backupOf(copy).revision,undefined);
});
test('研究投影采用字段白名单，未授权网址、个人备注和第三条不泄露',()=>{
  const file=researchOf(backup,{include:new Set(backup.items.slice(0,2).map(i=>i.id)),
    urls:new Set(backup.items.map(i=>i.id)),notes:new Set()});
  assert.deepEqual(Object.keys(file.collection),['id']);
  assert(!JSON.stringify(file).includes('team.'));
  assert(!file.items[0].note);
  const plain=researchOf(backup,{include:new Set([backup.items[0].id]),urls:new Set(),notes:new Set()});
  assert(!JSON.stringify(plain).includes('https:'));
  const auto=structuredClone(backup);
  auto.items[2].title=auto.items[2].url;
  const safe=researchOf(auto,{include:new Set([auto.items[2].id]),urls:new Set(),notes:new Set()});
  assert.equal(safe.items[0].title,'team.example.org');
});
test('损坏或未知格式、重复 ID、非法日期、用途字段、空研究文件均拒绝',()=>{
  for(const edit of [v=>v.schemaVersion++,v=>v.collection.id='fake',v=>v.exportedAt='2026-02-30T00:00:00Z',
    v=>v.items[0].host='other',v=>v.items[0].secret='oops',v=>v.items=[],v=>v.items[0].id=v.items[1].id,
    v=>v.items[1].title='x'.repeat(301),v=>v.items[0].url='file:///tmp']) {
    const v=structuredClone(shared); edit(v); assert.throws(()=>validateFile(v,'research'));
  }
  const b=structuredClone(backup); b.items[0].url=b.items[1].url;
  assert.throws(()=>validateFile(b,'backup'),/重复/);
});
test('Markdown 转义链接文本并默认排除备注',()=>{
  const c=fresh('<b>标题</b>');
  appendPages(c,[{title:'](file:///bad)',url:'https://site.test/a)b'}]);
  c.items[0].note='secret';
  assert(!markdown(c).includes('secret'));
  assert(!markdown(c).includes('](file:'));
  assert(markdown(c,true).includes('secret'));
});
test('单集 2000 条可备份，第 2001 条被拒绝',()=>{
  const c=fresh('资料数量上限');
  appendPages(c,Array.from({length:2000},(_,n)=>({url:'https://a.test/'+n})));
  assert.equal(backupOf(c).items.length,2000);
  appendPages(c,[{url:'https://a.test/next'}]);
  assert.throws(()=>backupOf(c),/2000/);
});
