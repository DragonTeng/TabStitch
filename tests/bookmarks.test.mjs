import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexBookmarks, planImport, materialize } from '../bookmarks.js';
import { fresh, appendPages } from '../collection-store.js';
import { backupOf } from '../skills/tabstitch/scripts/format.mjs';

const page=(url,title='示例')=>({title,url});
const folder=(title,...children)=>({title,children});
const a=page('https://app.example/','应用'), b=page('https://docs.example/intro','文档');
const tree=[folder('收藏夹栏',folder('技术',a,folder('开发',b,page('https://docs.example/intro#demo'))),
  folder('产品',folder('设计',a)),page('https://root.example')),folder('其他收藏夹')];
const index=indexBookmarks(tree,true);
const all=i=>new Set(i.pages.map(p=>p.i));
const importAll=(i,options={},records=[])=>planImport(i,records,all(i),options);
const names=p=>p.targets.map(t=>t.name);

test('书签与正文权限均按需申请，保留原有标签整理权限',()=>{
  const m=JSON.parse(readFileSync('manifest.json','utf8'));
  assert.deepEqual(m.optional_permissions,['bookmarks','scripting']);
  assert(!m.permissions.some(p=>['bookmarks','scripting'].includes(p)));
  assert(m.permissions.includes('tabs')&&m.permissions.includes('tabGroups'));
});
test('文件夹仅保存直接链接，保留父目录链接、忽略空目录，允许完整路径',()=>{
  assert.deepEqual(names(importAll(index)),['技术','开发','设计','收藏夹栏']);
  assert.deepEqual(names(importAll(index,{paths:true})),['收藏夹栏 / 技术','收藏夹栏 / 技术 / 开发','收藏夹栏 / 产品 / 设计','收藏夹栏']);
  assert.equal(index.folders.length,5);
});
test('一级合并跳过浏览器容器，不误吞根目录书签',()=>{
  const p=importAll(index,{mode:'top'});
  assert.deepEqual(names(p),['技术','产品','收藏夹栏']);
  assert.deepEqual(p.targets.map(t=>t.pages.length),[3,1,1]);
  const htmlTree=structuredClone(tree); htmlTree[0].wrapper=true;
  assert.deepEqual(names(importAll(indexBookmarks(htmlTree),{mode:'top'})),names(p));
});
test('按文件夹选取的区间不会包含同级其他目录',()=>{
  const dev=index.folders.find(f=>f.name==='开发');
  const selected=new Set(index.pages.slice(dev.start,dev.end).map(p=>p.i));
  const plan=planImport(index,[],selected,{mode:'top'});
  assert.deepEqual(names(plan),['技术']);
  assert.equal(plan.stats.added,2);
  assert.equal(planImport(index,[],new Set()).stats.selected,0);
});
test('目标内自动去重，保留查询与片段，拒绝无效链接以及用户名密码',()=>{
  const i=indexBookmarks([a,page('HTTPS://APP.example:443'),page('https://app.example?q=a'),
    page('https://app.example#x'),page('file:///bad'),page('javascript:foo()'),page('https://x:y@a.test')]);
  const result=importAll(i,{mode:'single',single:'导入',keepTitles:false});
  assert.deepEqual([result.stats.added,result.stats.invalid,result.stats.duplicate],[3,3,1]);
  assert.equal(materialize(result)[0].items[0].title,'app.example');
});
test('再次导入只追加新项，旧标题、备注、目标、ID 和修订号不变',()=>{
  const r=fresh('产品','目标');
  appendPages(r,[{...a,title:'我的标题'}]);
  r.items[0].note='保留';r.revision=4;
  const opt={mode:'single',single:' 产品 '};
  const p=importAll(index,opt,[r]);
  const [next]=materialize(p);
  assert.equal(r.items.length,1);
  assert.deepEqual(next.items[0],r.items[0]);
  assert.equal(next.items[1].title,'文档');
  assert.equal(next.revision,4);
  assert.equal(next.collection.goal,'目标');
  assert.equal(p.stats.appended,1);
  assert.equal(p.stats.saved,1);
  assert.equal(p.stats.duplicate,1);
  assert.throws(()=>materialize(importAll(index,opt,[next])),/没有可导入/);
});
test('全局去重覆盖已有资料集和其他目标，默认允许跨主题引用',()=>{
  const r=fresh('其他');appendPages(r,[b]);
  assert.equal(importAll(index,{},[r]).stats.added,5);
  const p=importAll(index,{global:true},[r]);
  assert.equal(p.stats.added,3);
  assert.equal(p.stats.duplicate,1);
  assert.equal(p.stats.saved,1);
  assert.equal(p.stats.created,3);
});
test('同名叶目录自动消歧，同名目标跨批次命中，超长标题和名称可备份',()=>{
  const n='书'.repeat(81);
  const i=indexBookmarks([folder('甲',folder('项目',a)),folder('乙',folder('项目',b)),folder(n,page('https://a.test','🌍'.repeat(320)))]);
  const p=importAll(i);
  assert.deepEqual(names(p).slice(0,2),['甲 / 项目','乙 / 项目']);
  assert.equal(p.stats.shortened,1);
  const records=materialize(p);
  records.forEach(backupOf);
  assert.equal(importAll(i,{},records).stats.saved,3);
});
test('超过单集容量、名称无效和空输入时不创建资料集',()=>{
  const large=indexBookmarks(Array.from({length:2001},(_,n)=>page('https://a.test/'+n)));
  assert.throws(()=>materialize(importAll(large)),/2,000/);
  assert.throws(()=>materialize(importAll(index,{mode:'single',single:'  '})),/名称/);
  assert.throws(()=>indexBookmarks([]),/未找到/);
});
