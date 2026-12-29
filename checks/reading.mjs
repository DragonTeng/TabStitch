// Isolated profiles, synthetic pages, real chrome.scripting, intercepted model traffic.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync,readFileSync,writeFileSync,copyFileSync,mkdirSync,readdirSync } from 'node:fs';
import {createServer} from 'node:http';
import { tmpdir } from 'node:os';
import { join,dirname } from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const root=process.env.EXTENSION_DIR||process.cwd();
const out=mkdtempSync(join(tmpdir(),'tabstitch-reading-')), dir=join(out,'fixture');
const channel=process.env.BROWSER_CHANNEL||'msedge';
console.log(channel,out);
const files=readdirSync(root).filter(f=>/\.(js|html|css|png)$/.test(f)).concat('skills/tabstitch/scripts/format.mjs');
for(const file of files) {
  mkdirSync(dirname(join(dir,file)),{recursive:true});
  copyFileSync(join(root,file),join(dir,file));
}
const manifest=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8'));
assert(manifest.optional_permissions.includes('scripting') && !manifest.permissions.includes('scripting'));
// Pregrant only in the isolated copy. Platform consent prompts need manual verification.
manifest.permissions.push('scripting');
manifest.optional_permissions=['bookmarks'];
// Browser-initiated first navigations can run before Playwright attaches routing.
const loopback=createServer((req,res)=>{
  sites.push('closed.test');
  res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});
  res.end('<article><p>'+article+'</p></article>');
});
await new Promise(resolve=>loopback.listen(0,'127.0.0.1',resolve));
const closedUrl='http://127.0.0.1:'+loopback.address().port+'/';
manifest.host_permissions.push('http://127.0.0.1/*');
writeFileSync(join(dir,'manifest.json'),JSON.stringify(manifest));
const ctx=await chromium.launchPersistentContext(join(out,'profile'),{channel,headless:true,viewport:{width:375,height:820},
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-extensions-except='+dir,'--load-extension='+dir]});
const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
const url=worker.url().replace('background.js','sidepanel.html');
const requests=[],sites=[],errors=[];
let fail='',pause=false,release;
const pending=new Promise(resolve=>{release=resolve;});
const article='联网后先打开文档并等待同步，离线修改冲突时应保留副本并核对。'.repeat(5);
await ctx.route(/^https?:/,async route=>{
  const req=route.request(), host=new URL(req.url()).hostname;
  if (host==='model.test') {
    const body=req.postDataJSON(), input=JSON.parse(body.messages[1].content);
    requests.push(body);
    if (fail && input[0].text.includes(fail)) return route.fulfill({status:503});
    if (pause) await pending;
    const answer={summary:'可离线编辑，冲突需要核对。',points:[{text:'先同步文档',paragraph:input[0].id,quote:input[0].text.slice(0,15)}],
      keywords:['冲突副本','离线编辑','多设备']};
    return route.fulfill({json:{choices:[{message:{content:JSON.stringify(answer)}}]}}).catch(()=>{});
  }
  if(host==='127.0.0.1')return route.continue();
  if(!host.endsWith('.test')) return route.abort();
  if(req.isNavigationRequest()) sites.push(host);
  const body=host==='login.test'?'<input type="password">登录后查看':
    `<nav>HIDDEN_MENU</nav><article><h1>${host.split('.')[0]} 说明</h1><p>${article}</p>
    <p>EXCLUDE_PARAGRAPH</p><p hidden>HIDDEN_ONE</p><p style="display:none">HIDDEN_TWO</p>
    <form><textarea>HIDDEN_THREE</textarea><input value="HIDDEN_FOUR"></form>
    <div contenteditable="true">HIDDEN_FIVE</div><footer>HIDDEN_FOOTER</footer></article>`;
  return route.fulfill({contentType:'text/html;charset=utf-8',body:'<title>测试文章</title>'+body});
});
const page=await ctx.newPage();
page.setDefaultTimeout(5000);
page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
const $=sel=>page.locator(sel).first();
const click=sel=>$(sel).click(), act=id=>click('[data-lib="'+id+'"]'), read=id=>click('[data-r="'+id+'"]');
const wait=sel=>$(sel).waitFor(), ok=()=>click('#lib-ok');
const shot=async name=>{
  await page.screenshot({path:join(out,name+'.png')});
  assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),'overflow '+name);
};
const load=async()=>{
  await page.goto(url);
  await page.waitForFunction(()=>document.querySelector('#total').textContent!=='–');
  assert(!await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>/collections\.js|reading-/.test(e.name))));
};
const rows=()=>page.evaluate(async()=>(await import('./collection-store.js')).listCollections(true));
const leave=async()=>{ await read('back');await click('#dialog [value=ok]');await wait('[data-read],[data-pick]'); };
try {
  await load();
  const first=await ctx.newPage();
  await first.goto('https://guide.test/?PRIVATE_KEY');
  for(const host of ['sync','login','updates']) await (await ctx.newPage()).goto('https://'+host+'.test/');
  await page.bringToFront();
  // Create a genuine old-version database before the first library visit.
  await page.evaluate(async closedUrl=>{
    const m=await import('./collection-store.js');
    const r=m.fresh('离线笔记选型','PRIVATE_GOAL');
    m.appendPages(r,['guide','sync','updates','closed','login','other'].map((v,i)=>({
      title:['离线编辑指南','同步与冲突','旧版更新记录','帐号与权限','价格说明','团队讨论'][i],
      url:v==='closed'?closedUrl:'https://'+v+'.test/'+(i===0?'?PRIVATE_KEY':'')})));
    r.items[0].note='PRIVATE_NOTE';
    await new Promise(resolve=>{
      const db=indexedDB.open('tabstitch-collections',1);
      db.onupgradeneeded=()=>db.result.createObjectStore('collections',{keyPath:'collection.id'}).createIndex('name','key',{unique:true});
      db.onsuccess=()=>{
        const tx=db.result.transaction('collections','readwrite');
        tx.objectStore('collections').put({...r,key:r.collection.name,revision:1});
        tx.oncomplete=()=>{db.result.close();resolve();};
      };
    });
  },closedUrl);
  await click('#step4'); await click('[data-enter]');await wait('[data-read]');
  await shot('library');
  await click('[data-read]');
  await wait('[data-p]');
  assert(await $('[data-r=send]').isDisabled());
  assert(!/HIDDEN/.test(await $('.read-text').innerText()));
  assert.equal(requests.length,0);
  await read('settings');
  await $('#ai-provider').selectOption('custom');
  await $('#ai-custom-url').fill('https://model.test');
  await $('#ai-api-key').fill('fake-token');
  await $('#ai-custom-model').fill('test-model');
  await click('#config-form button.primary');
  await click('[data-p=P03]');
  await shot('preview');
  await read('send'); await wait('.read-point');
  assert.equal(requests.length,1);
  assert(!/EXCLUDE|HIDDEN|PRIVATE|guide.test|fake-token/.test(JSON.stringify(requests[0])));
  assert.equal(await $('#debug-prompt').inputValue(),'');
  await click('.read-point summary'); await shot('summary');
  await read('locate-0');await wait('#ctx-P01');await read('back');
  const [saved]=await rows();
  const stored=JSON.stringify(saved.readings);
  assert(!stored.includes('quote')&&!stored.includes(article)&&!stored.includes('model.test')&&!stored.includes('fake-token'));
  await read('keyword-0');await click('#dialog [value=ok]');await wait('[data-lib=unfilter]');
  assert.equal(await page.locator('[data-item]').count(),1);
  await act('clear');
  console.log('PASS lazy start, migration, live extraction, no key, redaction, citations and keyword filter');

  await act('select');await click('#lib-all');await act('read');await ok();
  await wait('[data-check=send]');
  assert(!sites.includes('closed.test')&&!sites.includes('other.test'));
  assert.equal(await page.locator('[data-check=send]:checked').count(),2);
  await click('[data-check=quotes]');
  await shot('checklist');
  fail='sync';
  await read('send');await wait('[data-r=retry]');
  assert.equal(requests.length,3);
  await read('retry');fail='';await read('send');await wait('[data-r=list],.reader [role=status]');
  await page.waitForFunction(()=>document.querySelector('.reader')?.innerText.includes('已保存 2'));
  assert.equal(requests.length,4);
  await shot('batch');
  await leave();
  await act('select');
  const [batch]=await rows();
  assert.equal(Object.keys(batch.readings).length,3);
  assert(Object.values(batch.readings).some(r=>r.points[0].quote));
  await act('export');
  assert(!/冲突副本|PRIVATE/.test(await $('#lib-output').inputValue()));
  const mode=$('#lib-format');
  await mode.selectOption('markdown');
  assert(!(await $('#lib-output').inputValue()).includes('冲突副本'));
  await click('#md-ai');assert((await $('#lib-output').inputValue()).includes('冲突副本'));
  await mode.selectOption('backup');
  assert(!/readings|冲突副本/.test(await $('#lib-output').inputValue()));
  await mode.selectOption('enhanced');
  const backup=await $('#lib-output').inputValue();
  assert.equal(JSON.parse(backup).readings.length,3);
  await click('#lib-cancel');await act('back');
  await $('#backup-picker').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(backup)});
  await ok();await wait('[data-read]');
  const restored=(await rows()).find(r=>r.collection.id!==batch.collection.id);
  assert.equal(restored.readings[restored.items[1].id].points[0].quote,batch.readings[batch.items[1].id].points[0].quote);
  assert.notEqual(restored.items[0].id,batch.items[0].id);
  console.log('PASS 5-page limit, selective retry, opt-in quotes, isolated exports and enhanced restore');

  await page.setViewportSize({width:280,height:660});await page.emulateMedia({colorScheme:'dark'});
  await shot('narrow');
  await page.locator('[data-read]').nth(1).click();
  await read('again');await wait('[data-p]');
  assert((await $('.reader').innerText()).includes('可直接复用'));
  await shot('dark');
  await read('result');await read('delete');await click('#dialog [value=ok]');
  await wait('[data-read]');
  assert.equal(Object.keys((await rows()).find(r=>r.collection.id===restored.collection.id).readings).length,2);
  await page.locator('[data-read]').nth(3).click();
  await read('manual');await $('#read-paste').fill(article);
  await read('paste');pause=true;
  await read('send');await wait('[data-r=stop]');
  for(let i=0;i<100 && requests.length<5;i++) await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(requests.length,5);
  await read('stop');release();pause=false;
  await wait('[data-r=send]');await leave();
  assert(!sites.includes('closed.test'));
  await page.locator('[data-read]').nth(3).click();
  await read('open');await wait('[data-p]');
  assert(sites.includes('closed.test'));await leave();
  await first.evaluate(()=>{
    const range=document.createRange();range.selectNodeContents(document.querySelector('article p'));
    getSelection().removeAllRanges();getSelection().addRange(range);
  });
  await click('[data-read]');await read('again');await read('selection');await wait('[data-p]');
  assert.equal(await page.locator('[data-p]').count(),1);
  await first.reload();
  const before=requests.length;
  await read('send');
  await wait('.reader [role=alert]');
  assert.equal(requests.length,before);
  await leave();
  const beforeUpdate=(await rows()).find(r=>r.collection.id===restored.collection.id).readings[restored.items[0].id].version;
  await click('[data-read]');await read('again');await wait('[data-p]');
  await read('send');await wait('[data-r=discard]');
  await read('discard');await leave();
  assert.equal((await rows()).find(r=>r.collection.id===restored.collection.id).readings[restored.items[0].id].version,beforeUpdate);
  await click('[data-read]');await read('again');await wait('[data-p]');
  await read('send');await read('save');await wait('[data-r=again]');await leave();
  assert.notEqual((await rows()).find(r=>r.collection.id===restored.collection.id).readings[restored.items[0].id].version,beforeUpdate);
  await page.locator('[data-read]').nth(5).click();await read('manual');
  await $('#read-paste').fill([article.repeat(50),article.repeat(50)].join('\n'));
  await read('paste');await wait('[data-r=trim]');
  assert(await $('[data-r=send]').isDisabled());
  await read('trim');
  assert.equal(await page.locator('[data-p]:checked').count(),1);
  await leave();
  assert(!sites.includes('other.test'));
  console.log('PASS replace/discard regenerated results and long-text limit');
  await act('edit');await act('clear-ai');await ok();await wait('[data-read]');
  assert(!(await rows()).find(r=>r.collection.id===restored.collection.id).readings);
  assert.equal(Object.keys((await rows()).find(r=>r.collection.id===batch.collection.id).readings).length,3);
  await page.evaluate(async id=>{
    const {listCollections,save,updateReadings,checkReading}=await import('./collection-store.js');
    const record=(await listCollections(true)).find(r=>r.collection.id===id);
    const item=record.items[0], result=record.readings[item.id];
    const stale=structuredClone(record);
    record.items[0].note='EDITED';
    await save(record);
    await checkReading(id,item,result.version);
    await updateReadings(record,[item],{...result,version:crypto.randomUUID()});
    const expectConflict=async promise=>{
      try {await promise;}catch(e){if(/更新|修改/.test(e.message))return;throw e;}
      throw new Error('Stale write accepted');
    };
    await expectConflict(updateReadings(stale,[item],result));
    const latest=(await listCollections(true)).find(r=>r.collection.id===id);
    if(latest.items[0].note!=='EDITED')throw new Error('Note was overwritten');
    latest.items.shift();
    await save(latest);
    await expectConflict(updateReadings(latest,[item],result));
    if((await listCollections(true)).find(r=>r.collection.id===id).readings[item.id]) throw new Error('Dangling result');
  },batch.collection.id);
  console.log('PASS concurrent edits and atomic result cleanup');
  assert.deepEqual(errors,[]);
  console.log('PASS narrow dark, reuse, delete, manual, stop, open, selection, reload guard and collection isolation');
} catch (err) {
  console.log(sites,ctx.pages().map(p=>p.url()));
  console.log((await page.locator('body').ariaSnapshot()).slice(-1500));
  await page.screenshot({path:join(out,'failure.png')});
  throw err;
} finally {release();loopback.close();await ctx.close();}
