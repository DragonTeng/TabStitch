// Real tab and group APIs, disposable profiles and synthetic pages only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const root=process.env.EXTENSION_DIR||process.cwd(), dir=mkdtempSync(join(tmpdir(),'tabstitch-groups-'));
const channel=process.env.BROWSER_CHANNEL||'msedge';
console.log(channel,dir);
const ctx=await chromium.launchPersistentContext('',{channel,headless:true,viewport:{width:375,height:810},
  args:['--disable-extensions-except='+root,'--load-extension='+root,'--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding','--disable-background-timer-throttling']});
const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
const page=ctx.pages()[0]||await ctx.newPage(), errors=[];
const $=s=>page.locator(s).first();
const click=s=>$(s).click(), wait=s=>$(s).waitFor();
const search=s=>$('#search').fill(s);
const shot=async name=>{
  await page.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+name);
};
const ok=()=>click('#dialog [value=ok]'), cancel=()=>click('#dialog [value=cancel]');
const refresh=async()=>{
  const old=await $('.tree-group').elementHandle();
  await click('#btn-scan');
  await page.waitForFunction(el=>!el.isConnected,old);
};
const menu=id=>click('[data-group-menu="'+id+'"]');
const expand=id=>click('[data-expand-group="'+id+'"]');
const details=id=>worker.evaluate(id=>chrome.tabGroups.get(id),id);
const tab=id=>worker.evaluate(id=>chrome.tabs.get(id),id);
const getTabs=()=>worker.evaluate(()=>chrome.tabs.query({}));
const data=[
  ['TabStitch · 插件开发与版本发布',['项目首页','界面设计稿','扩展加载指南','测试日志','发布清单','增强备份兼容性说明'],'purple'],
  ['技术调研',['模型选择','文档目录'],'blue'],
  ['待阅读',['长文一','长文二','长文三'],'green'],
  ['',['独立开发者社区'],'orange'],
  ['本周产品会议',['会议纪要'],'red']
];
const groups=[];
page.setDefaultTimeout(7000);
page.on('pageerror',e=>errors.push(e.message));
try {
  await ctx.route(/^https?:/,route=>route.fulfill({contentType:'text/html;charset=utf-8',
    body:'<title>'+decodeURIComponent(new URL(route.request().url()).pathname.slice(1))+'</title>'}));
  for (const [name,titles,color] of data) {
    const ids=[];
    for (const title of titles) {
      const t=await ctx.newPage();
      await t.goto('https://notes.test/'+encodeURIComponent(title)+(title==='文档目录'?'?find=by-url':''));
      ids.push(await worker.evaluate(async title=>(await chrome.tabs.query({})).find(t=>t.title===title).id,title));
    }
    const id=await worker.evaluate(async({ids,name,color})=>{
      const id=await chrome.tabs.group({tabIds:ids});
      await chrome.tabGroups.update(id,{title:name,color});
      return id;
    },{ids,name,color});
    groups.push({id,ids});
  }
  const [dev,tech,read,blank,meeting]=groups;
  await page.goto(worker.url().replace('background.js','sidepanel.html'));
  await page.bringToFront();
  await click('[data-list=groups]');
  await wait('.tree-group');
  assert.equal(await page.locator('.tree-group').count(),5);
  assert.equal(await page.locator('[data-group]').count(),0);
  if (await $('.group-title[aria-expanded=true]').count()) await click('.group-title[aria-expanded=true]');
  assert.equal(await page.locator('.group-pages .tab').count(),0);
  assert(await page.locator('.tree-group').last().evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  assert((await $('#list').innerText()).includes('独立开发者社区'));
  await shot('groups');
  await expand(dev.id);await expand(tech.id);
  assert.equal(await page.locator('.group-pages .tab').count(),8);
  await refresh();
  assert.equal(await page.locator('.group-title[aria-expanded=true]').count(),2);
  assert.equal((await details(dev.id)).collapsed,false);
  await page.locator('#status-area').waitFor({state:'hidden'});
  await search('增强备份');
  assert.equal(await page.locator('.group-pages .tab').count(),1);
  assert.equal(await $('.group-pages mark').innerText(),'增强备份');
  assert.equal(await $('[data-jump]').getAttribute('data-jump'),String(dev.ids[5]));
  await shot('group-search');
  await click('[data-reveal]');
  assert.equal(await page.locator('.group-pages .tab').count(),6);
  await click('[data-reveal]');
  await click('[data-select-mode]');await click('#select-groups');
  assert.equal(await $('#selection').innerText(),'已选 1 组 · 共 6 页');
  await shot('group-selection');
  // Intercept clipboard output so the user's clipboard is never changed by this test.
  await page.evaluate(()=>{navigator.clipboard.writeText=async text=>{window.exported=JSON.parse(text);};});
  await click('#batch [data-export]');
  await page.waitForFunction(()=>window.exported?.[0]?.urls.length===6);
  await click('#batch [data-save-groups]');
  await wait('#lib-count');
  assert.match(await $('#lib-count').innerText(),/新增 6 页/);
  await click('#lib-cancel');
  await menu('');await click('#group-menu [data-delete]');
  await wait('#dialog[open]');
  assert.match(await $('#dialog-title').innerText(),/关闭 6 个标签/);
  await cancel();
  assert.equal((await getTabs()).filter(t=>t.groupId===dev.id).length,6);
  await search('by-url');
  assert.equal(await $('.group-pages mark').innerText(),'by-url');
  assert.equal(await $('#batch').count(),0);
  await search('技术调研');
  assert.equal(await $('.group-title mark').innerText(),'技术调研');
  await expand(tech.id);
  assert.equal(await page.locator('.group-pages .tab').count(),2);
  await click('[data-clear]');
  assert.equal(await page.locator('.group-title[aria-expanded=true]').count(),2);
  await expand(dev.id);await expand(tech.id);
  console.log('PASS tree density, independent expansion, refresh, name/title/URL search and full-group scope');

  await menu(dev.id);await wait('#group-menu:popover-open');
  await shot('group-menu');await click('[data-edit-group]');
  await wait('#dialog[open]');await shot('group-edit');
  await $('#dialog input[name=title]').fill('研发 <示例> & 兼容性检查');
  await click('.palette label:has([value=cyan])');await ok();
  await page.getByText('研发 <示例> & 兼容性检查',{exact:true}).first().waitFor();
  assert.equal((await details(dev.id)).color,'cyan');
  assert.equal((await details(dev.id)).title,'研发 <示例> & 兼容性检查');
  await menu(dev.id);await click('[data-edit-group]');
  await $('#dialog input[name=title]').fill('不应覆盖');
  await worker.evaluate(id=>chrome.tabGroups.update(id,{title:'另一窗口已改名'}),dev.id);
  await ok();
  await page.locator('#status-area').filter({hasText:'标签或分组已变化'}).waitFor();
  assert.equal((await details(dev.id)).title,'另一窗口已改名');
  await refresh();
  const other=await worker.evaluate(async()=>{
    const win=await chrome.windows.create({url:'about:blank',focused:false});
    const id=await chrome.tabs.group({tabIds:win.tabs[0].id,createProperties:{windowId:win.id}});
    await chrome.tabGroups.update(id,{title:'其他窗口专属组'});
    return id;
  });
  await refresh();
  assert.equal(await page.locator('.tree-window').count(),2);
  assert.equal(await $('.window-row .here').innerText(),'当前');
  assert.equal(await $('.tree-window').locator('.tree-group').count(),5);
  await click('[data-select-mode]');await click('[data-pick-window]');
  assert.equal(await $('#selection').innerText(),'已选 5 组 · 共 13 页');
  assert(await $('#select-groups').evaluate(el=>el.indeterminate));
  await click('#select-groups');
  assert.equal(await $('#selection').innerText(),'已选 6 组 · 共 14 页');
  await click('[data-group="'+dev.id+'"]');
  await refresh();
  assert.equal(await $('#selection').innerText(),'已选 5 组 · 共 8 页');
  await click('#batch [data-select-mode]');
  await page.locator('#status-area').waitFor({state:'hidden'});
  await expand(blank.id);await click('[data-move="'+blank.ids[0]+'"]');
  await wait('#dialog[open]');
  assert((await $('#dialog').innerText()).includes('原组最后一页'));
  const options=await page.locator('#dialog option').evaluateAll(nodes=>nodes.map(o=>o.value));
  assert(!options.includes(String(other))&&!options.includes(String(blank.id)));
  await $('#dialog select').selectOption(String(tech.id));
  await shot('group-move');await ok();
  await page.waitForFunction(id=>!document.querySelector('[data-node="'+id+'"]'),blank.id);
  assert.equal((await tab(blank.ids[0])).groupId,tech.id);
  console.log('PASS rename, color, stale name, current window first, bulk selection and same-window movement');

  await page.setViewportSize({width:280,height:680});
  await page.emulateMedia({colorScheme:'dark'});
  await worker.evaluate(id=>chrome.tabs.update(id,{active:true}),dev.ids[5]);
  await wait('[data-jump="'+dev.ids[5]+'"][aria-current=page]');
  await page.locator('#status-area').waitFor({state:'hidden'});
  await shot('group-dark');
  await page.bringToFront();
  await click('[data-select-mode]');await click('#select-groups');
  await shot('group-batch-dark');
  assert(await $('#batch').evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<2));
  await click('#batch [data-select-mode]');
  await page.setViewportSize({width:375,height:810});
  await menu(read.id);await click('[data-ungroup]');await ok();
  await page.waitForFunction(id=>!document.querySelector('[data-node="'+id+'"]'),read.id);
  for(const id of read.ids) assert.equal((await tab(id)).groupId,-1);
  await click('[data-list=loose]');
  await click('[data-move="'+read.ids[0]+'"]');
  await $('#dialog select').selectOption(String(dev.id));await ok();
  await page.waitForFunction(id=>!document.querySelector('[data-move="'+id+'"]'),read.ids[0]);
  assert.equal((await tab(read.ids[0])).groupId,dev.id);
  await click('[data-list=groups]');
  await menu(meeting.id);await click('[data-delete]');await wait('#dialog[open]');
  await worker.evaluate(({groupId,tabIds})=>chrome.tabs.group({groupId,tabIds}),{groupId:meeting.id,tabIds:[read.ids[1]]});
  await ok();
  await page.locator('#status-area').filter({hasText:'标签或分组已变化'}).waitFor();
  assert.equal((await tab(meeting.ids[0])).groupId,meeting.id);
  await refresh();
  await menu(meeting.id);await click('[data-delete]');await ok();
  await page.waitForFunction(id=>!document.querySelector('[data-node="'+id+'"]'),meeting.id);
  assert(!(await getTabs()).some(t=>t.id===meeting.ids[0]||t.id===read.ids[1]));
  assert.equal((await tab(read.ids[2])).groupId,-1);
  assert.deepEqual(errors,[]);
  console.log('PASS active highlight, narrow dark, ungroup, loose tab movement, membership guard and close');
} catch(e) {
  await page.screenshot({path:join(dir,'failure.png')});
  console.log((await page.locator('body').ariaSnapshot()).slice(-1100));
  throw e;
} finally {await ctx.close();}
