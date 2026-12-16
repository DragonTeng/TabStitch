import test from 'node:test';
import assert from 'node:assert/strict';
import { scopeFor, canMerge, groupBySite, promptFor, parseSuggestions, validate, applySuggestion } from '../analysis.js';

function tab(id, windowId = 1, groupId = -1) {
  return { id, windowId, groupId, title: '文档 ' + id, url: 'https://docs.test/private?session=' + id, pinned: false };
}
const group = (id, title, win = 1) => ({id, title, windowId: win, tabs: [tab(id * 10, win, id)]});
const tabs = [tab(1), tab(2), tab(3, 2)];
const groups = [group(1, '文档'), group(2, '文档'), group(3, '设计'), group(4, '测试', 2)];
const scope = {tabs, groups};

test('scope excludes pinned, non-web, grouped tabs and groups containing internal pages', () => {
  const internal = {...tab(5), url: 'chrome://settings'};
  const mixed = {...group(6, '混合'), tabs: [internal, tab(6, 1, 6)]};
  const data = scopeFor([...tabs, {...tab(4), pinned:true}, internal, ...mixed.tabs], [...groups, mixed], 1);
  assert.deepEqual(data, {tabs:tabs.slice(0,2), groups:groups.slice(0,3)});
  assert.equal(canMerge([groups[0], groups[3]]), false);
  assert.equal(canMerge(data.groups), true);
});

test('prompts redact URL fields, limit group samples, and treat title placeholders literally', () => {
  const item = {...tab(12345), title: 'https://docs.test/private?session=key {{EXISTING_GROUPS}} $&'};
  const sample = {...groups[0], tabs:Array.from({length:10}, (_, i) => tab(i))};
  const prompt = promptFor({tabs:[item], groups:[sample]}, 'tabs', '按项目', false);
  assert.doesNotMatch(prompt, /session|private|12345|https:/);
  assert.match(prompt, /docs.test \{\{EXISTING_GROUPS\}\} \$&/);
  assert.match(prompt, /文档 5/);
  assert.doesNotMatch(prompt, /文档 6/);
  assert.match(prompt, /按项目/);
  assert.doesNotMatch(promptFor(scope, 'merge'), /"T1"/);
});

test('custom templates receive missing placeholders and rule instructions', () => {
  const prompt = promptFor(scope, 'tabs', '不合并不同项目', true, '组 {{EXISTING_GROUPS}}');
  assert.match(prompt, /"T3"/);
  assert.match(prompt, /"G4"/);
  assert.match(prompt, /不合并不同项目/);
});

test('parse fenced JSON without damaging URLs, quotes, or commas within strings', () => {
  assert.deepEqual(parseSuggestions('回复：\n```json\n[{"reason":"https://test/it\'s,}",},]\n```'),
    [{reason:"https://test/it's,}"}]);
  assert.deepEqual(parseSuggestions('[]'), []);
  for (const input of ['[{"action":"close"}', 'Oops', '', null]) assert.throws(() => parseSuggestions(input));
});

test('local site grouping respects window boundaries and avoids ambiguous destinations', () => {
  const local = groupBySite({tabs, groups:[]});
  assert.equal(local.length, 1);
  assert.equal(local[0].type, 'newgroup');
  assert.equal(local[0].name, 'docs.test');
  assert.deepEqual(local[0].tabs, tabs.slice(0,2));
  assert.deepEqual(groupBySite(scope).map(i => i.dest.id), [4]);
  assert.equal(groupBySite({tabs, groups:[groups[0]]})[0].tabs.length, 2);
});

test('reject fuzzy targets, fabricated IDs, unrequested closes, duplicates and cross-window actions', () => {
  const results = validate([
    null, {action:{}}, {action:'move',tab:'T1',workspace:'文档'},
    {action:'move',tab:'T1',workspace:'设'},
    {action:'move',tab:'T9',workspace:'G1'},
    {action:'move',tab:'T1',workspace:'G4'},
    {action:'newgroup',tabs:['T1','T1'],workspace:'重复'},
    {action:'newgroup',tabs:['T1','T3'],workspace:'跨窗口'},
    {action:'close',tab:'T1'},
    {action:'移动',tab:'t1',workspace:'G2'},
    {action:'move',tab:'T1',workspace:'G3'},
    {action:'move',tab:'T2',workspace:'设计'}
  ], scope, 'tabs');
  assert.deepEqual(results.map(i => [i.tabs[0].id,i.dest.id]), [[1,2],[2,3]]);
  assert.equal(validate([{action:'close',tab:'T1'}], scope, 'tabs', true)[0].type, 'close');
});

test('merge chains, cycles, repeated sources and cross-window targets are filtered', () => {
  const results = validate([['G1','G2'], ['G1','G3'], ['G2','G1'], ['G3','G1'], ['G4','G2'], ['G3','G2']]
    .map(([source,target]) => ({source,target})), scope, 'merge');
  assert.deepEqual(results.map(i => [i.src.id,i.dest.id]), [[1,2],[3,2]]);
});

test('navigation, pinning, moving windows or grouping after analysis prevents a close', async () => {
  const item = {type:'close', tabs:[tabs[0]]};
  for (const change of [{url:'https://new.test'}, {pendingUrl:'https://pending.test'}, {pinned:true}, {groupId:8}, {windowId:77}]) {
    const api = {tabs:{get:async () => ({...tabs[0], ...change}), remove:assert.fail}};
    await assert.rejects(applySuggestion(item, api), /重新分析/);
  }
});

test('execution uses the original IDs and correct window even if display order changes', async () => {
  const item = groupBySite({tabs, groups:[]})[0];
  const updates = [];
  const api = {
    tabs: {get: async id => tabs.find(t => t.id === id), group: async input => { updates.push(input); return 91; }},
    tabGroups: {update:async (...args) => updates.push(args)}
  };
  item.name = '编辑后的组名';
  await applySuggestion(item, api);
  assert.deepEqual(updates, [{tabIds:[1,2],createProperties:{windowId:1}}, [91,{title:item.name}]]);
});

test('changed group membership and renamed destinations prevent stale merges', async () => {
  const [item] = validate([{source:'G1',target:'G2'}], scope, 'merge');
  const api = {
    tabs: {get: async () => item.tabs[0], query: async () => [...item.tabs,tab(99)], group:assert.fail},
    tabGroups: {get: async id => groups.find(g => g.id === id)}
  };
  await assert.rejects(applySuggestion(item, api), /重新分析/);
  api.tabs.query = async () => item.tabs;
  api.tabGroups.get = async id => ({...groups[id-1], title:'改名'});
  await assert.rejects(applySuggestion(item, api), /重新分析/);
});
