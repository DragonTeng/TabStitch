import test from 'node:test';
import assert from 'node:assert/strict';
import { applySuggestion } from '../analysis.js';
import { undoAction, undoBatch } from '../undo.js';

const page = (id, groupId = -1) => ({
  id, windowId: 7, index: id - 1, groupId, pinned: false, url: 'https://example.test/' + id
});
const target = {id: 20, title:'目标'};
const source = {title:'原组',color:'cyan',collapsed:true};
const entry = {type:'move',windowId:7,tabs:[page(1)],target};

function fixture(members = [page(1,20)]) {
  const calls = [];
  const api = {
    tabs: {
      get: async id => members.find(t => t.id === id),
      query: async () => members,
      group: async properties => { calls.push(['group',properties]); return 99; },
      ungroup: async ids => calls.push(['ungroup',ids]),
      move: async (id,properties) => calls.push(['move',id,properties]),
      create: async properties => calls.push(['create',properties]),
      remove: async ids => calls.push(['remove',ids])
    },
    tabGroups: {
      get: async id => ({windowId:7,...(id === 20 ? target : {id,...source})}),
      update: async (id,properties) => calls.push(['update',id,properties]),
      move: async (id,properties) => calls.push(['moveGroup',id,properties])
    }
  };
  return {api,calls};
}

test('move undo leaves unrelated pages in the destination and uses the live pre-action index', async () => {
  const {api,calls} = fixture([{...page(1), index:4}]);
  const {undo} = await applySuggestion({...entry,dest:{...target,windowId:7}},api);
  api.tabs.query = async () => [page(1,20),page(5,20)];
  await undoAction(undo,api);
  assert.deepEqual(calls.slice(1),[['ungroup',[1]],['move',1,{index:4}]]);
});

test('merge undo restores name, color, collapsed state and original position in the original window', async () => {
  const {api,calls} = fixture([page(2,9),page(3,9)]);
  const {undo} = await applySuggestion({type:'merge',tabs:[page(2,9),page(3,9)],
    src:{id:9,windowId:7,title:source.title},dest:{windowId:7,...target}},api);
  api.tabs.query = async () => [page(2,20),page(3,20),page(4,20)];
  await undoAction(undo,api);
  assert.deepEqual(calls.slice(1),[
    ['group',{tabIds:[2,3],createProperties:{windowId:7}}],
    ['update',99,source], ['moveGroup',99,{index:1}]
  ]);
});

test('skip a changed, moved, pinned or missing tab, and a renamed group', async () => {
  for (const patch of [{windowId:3}, {pinned:true}, {url:'https://new.test/'},
    {pendingUrl:'https://new.test/'}, {id:88}]) {
    const {api,calls} = fixture([{...page(1,20), ...patch}]);
    await assert.rejects(undoAction(entry,api));
    assert.deepEqual(calls,[]);
  }
  const {api,calls} = fixture();
  api.tabGroups.get = async () => ({...target,windowId:7,title:'新名称'});
  await assert.rejects(undoAction(entry,api));
  assert.deepEqual(calls,[]);
});

test('do not dissolve a new group to which the user added pages', async () => {
  const {api,calls} = fixture([page(1,20),page(2,20)]);
  await assert.rejects(undoAction({...entry,type:'newgroup'},api));
  assert.deepEqual(calls,[]);
});

test('close undo only opens an HTTP(S) URL once, in its existing window', async () => {
  const {api,calls} = fixture([page(2)]);
  const close = {type:'close',windowId:7,tabs:[page(1)]};
  await undoAction(close,api);
  assert.deepEqual(calls,[['create',{windowId:7,index:0,url:page(1).url,active:false}]]);
  await assert.rejects(undoAction({...close,tabs:[{...page(1),url:'chrome://settings/'}]},api));
  api.tabs.query = async () => [];
  await assert.rejects(undoAction(close,api));
  assert.equal(calls.length,1);
});

test('reverse batch order and return only skipped entries for retry', async () => {
  const {api,calls} = fixture([page(1,20),page(2,20)]);
  const stale = {...entry,tabs:[page(8)]};
  const {restored,failures} = await undoBatch([entry,stale,{...entry,tabs:[page(2)]}],api);
  assert.equal(restored,2);
  assert.deepEqual(failures.map(f=>f.entry),[stale]);
  assert.deepEqual(calls.filter(c=>c[0]==='ungroup'),[['ungroup',[2]],['ungroup',[1]]]);
});

test('a failed rename still provides undo, and failed repositioning does not repeat a mutation', async () => {
  const {api} = fixture([page(1),page(2)]);
  api.tabGroups.update = async () => { throw new Error('failed'); };
  const {undo,warning} = await applySuggestion({type:'newgroup',name:'组',tabs:[page(1),page(2)]},api);
  assert.match(warning,/命名失败/);
  api.tabGroups.get = async () => ({id:99,windowId:7});
  api.tabs.query = async () => [page(1,99),page(2,99)];
  api.tabs.move = async () => {throw new Error('failed')};
  const result = await undoBatch([undo],api);
  assert.equal(result.failures.length,0);
  assert.equal(result.warnings.length,1);
});
