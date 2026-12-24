import test from 'node:test';
import assert from 'node:assert/strict';
import { planAnalysis, analysisKey, combinePlans, reconcile } from '../incremental.js';
import { promptFor, validate } from '../analysis.js';

const page = (id, windowId = 1, groupId = -1) => ({
  id, title: '页面-' + id, url: 'https://docs.test/path?secret=' + id,
  windowId, groupId, pinned: false
});
const group = (id, windowId = 1) => ({
  id, windowId, title: '组-' + id, tabs: [page(id * 10, windowId, id)]
});
const scope = {tabs: [page(1), page(2), page(3, 2)], groups: [group(1),group(2),group(3),group(4, 2)]};
const base = {scope, key:'same'};

test('refresh drops stale cards and a page returning to the loose list is picked up', () => {
  const baselines = {tabs:structuredClone(base)};
  const old = {type:'newgroup',tabs:[page(1),page(2)]};
  const valid = {type:'move',tabs:[page(3,2)],dest:group(4,2)};
  const live = {...scope,tabs:[page(2),page(3,2)]};
  assert.deepEqual(reconcile(live,baselines,[old,valid]),[valid]);
  assert.deepEqual(planAnalysis(scope,'tabs','same',baselines.tabs).input.tabs,[page(1)]);
});

test('first request, full refresh and changed options analyze the whole scope', () => {
  assert.equal(planAnalysis(scope, 'tabs', 'same').input, scope);
  assert.equal(planAnalysis(scope, 'tabs', 'same', base, false).input, scope);
  assert.equal(planAnalysis(scope, 'tabs', 'new', base).input, scope);
  const config = {id:'a', provider:'deepseek', model:'test', customUrl:'', apiKey:'do-not-store'};
  const args = ['tabs', 1, config, 'template', 'custom rule', false];
  const key = analysisKey(...args);
  assert(!key.includes(config.apiKey));
  for (const [index, value] of [[0,'merge'], [1,2], [2,{...config,model:'other'}],
    [2,{...config,customUrl:'https://relay.test'}],[3,'other'],[4,'other'],[5,true]]) {
    assert.notEqual(analysisKey(...args.with(index, value)), key);
  }
});

test('new, navigated, renamed and relocated pages are selected, reorder and removal are ignored', () => {
  const {input} = planAnalysis({...scope,tabs:[page(2),page(1)]}, 'tabs', 'same', base);
  assert.deepEqual(input.tabs, []);
  assert.deepEqual(input.groups, []);
  for (const tab of [page(7), {...page(1), title:'changed'}, {...page(1), url:'https://docs.test/new'}, page(1,2)]) {
    const next = {...scope, tabs:[page(2),tab]};
    const plan = planAnalysis(next,'tabs','same',base);
    assert.deepEqual(plan.input.tabs,[tab]);
    assert(plan.input.groups.every(g => g.windowId === tab.windowId));
    assert.deepEqual(planAnalysis(next,'tabs','same',plan.baseline).input.tabs,[]);
  }
});

test('incremental request sends only changed loose pages and compact summaries of groups in scope', () => {
  const next = {...scope, tabs:[...scope.tabs,page(8)], groups:[...scope.groups, group(9)]};
  const plan = planAnalysis(next, 'tabs','same',base);
  const prompt = promptFor(plan.input,'tabs','test',false);
  assert.match(prompt,/页面-8/);
  assert.doesNotMatch(prompt,/页面-[12349]|组-4|secret|path/);
  assert.match(prompt,/contextOnly/);
  const [action] = validate([{action:'move',workspace:'G1',tab:'T1'}],plan.input,'tabs');
  assert.equal(action.tabs[0].id,8);
  assert.equal(action.dest.id,1);
});

test('merge delta includes changed groups, compares against unchanged context and rejects unrelated pairs', () => {
  assert.deepEqual(planAnalysis(scope,'merge','same',base).input.groups, []);
  const next = structuredClone(scope);
  next.groups[0].tabs.push(page(44,1,1));
  next.groups[3].title = '单独窗口';
  const {input} = planAnalysis(next,'merge','same',base);
  assert.deepEqual([...input.changed],[1]);
  assert.equal(input.groups.length,3);
  const prompt = promptFor(input,'merge');
  assert.match(prompt,/页面-44/);
  assert.doesNotMatch(prompt,/页面-20|单独窗口/);
  const actions = validate([{source:'G2',target:'G3'},{source:'G2',target:'G1'}],input,'merge');
  assert.deepEqual(actions.map(i => i.dest.id),[1]);
});

test('incremental review preserves names and choices, discards stale cards and prevents conflicting merges', () => {
  const previous = [
    {type:'newgroup',tabs:[page(1),page(2)],name:'已修改',selected:false},
    {type:'close',tabs:[page(3,2)]},
    {type:'merge',src:group(1),dest:group(2),tabs:group(1).tabs}
  ];
  const next = {...scope,tabs:[page(1),page(2),page(6)]};
  const {retain} = planAnalysis(next,'tabs','same',base);
  const fresh = {type:'move',tabs:[page(6)],dest:group(1)};
  const result = combinePlans('tabs',[fresh],previous,retain);
  assert.deepEqual(result.items,[fresh,previous[0]]);
  assert.equal(result.rejected,1);
  assert(!planAnalysis({...next,tabs:[page(1),{...page(2),title:'new'}]},'tabs','same',base).retain(previous[0]));
});

test('new merge suggestions cannot form a chain with a retained merge', () => {
  const old = {type:'merge',src:group(2),dest:group(3),tabs:group(2).tabs};
  const fresh = {type:'merge',src:group(1),dest:group(2),tabs:group(1).tabs};
  assert.deepEqual(combinePlans('merge',[fresh],[old],()=>true).items,[fresh]);
});
