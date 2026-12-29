// Uses only empty, isolated Playwright profiles. Never reads a personal bookmark store.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync, readFileSync, writeFileSync, mkdirSync, copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const root=process.env.EXTENSION_DIR || process.cwd();
const output=mkdtempSync(join(tmpdir(),'tabstitch-bookmarks-'));
const channel=process.env.BROWSER_CHANNEL || 'msedge';
console.log(channel,output);
const html=`<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
  <DT><H3 ADD_DATE="1234" PERSONAL_TOOLBAR_FOLDER="true">收藏夹栏</H3>
  <DL><p>
    <DT><H3>开发工具</H3>
    <DL><p>
      <DT><H3>项目文档</H3>
      <DL><p>
        <DT><A HREF="https://docs.test/a?x=1&amp;y=2" ICON="data:image/png;base64,AA">开发 &amp; 设计</A>
        <DT><A HREF="https://docs.test/a?x=1&amp;y=2">同一网址</A>
        <DT><A HREF="https://docs.test/a#demo">入门示例</A>
      </DL><p>
      <DT><H3>代码仓库</H3><DL><p>
        <DT><A HREF="https://code.test/">代码示例</A>
      </DL><p>
    </DL><p>
    <DT><H3>设计灵感</H3>
    <DL><p><DT><A HREF="https://design.test/">设计规范</A>
      <DT><A HREF="javascript:alert(1)">不支持的脚本</A>
    </DL><p>
  </DL><p>
</DL><p>
<img src="https://resource.test/pixel"><script>window.badImport=true</script>`;
const manifest=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8'));
assert.deepEqual(manifest.optional_permissions,['bookmarks','scripting']);
assert(!manifest.permissions.includes('bookmarks'));

async function exercise(dir,scenario) {
  const ctx=await chromium.launchPersistentContext('',{channel,headless:true,viewport:{width:375,height:810},
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  let page;
  try {
    const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:8000});
    const errors=[], requests=[];
    await ctx.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort();});
    page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(worker.url().replace('background.js','sidepanel.html'));
    const click=sel=>page.locator(sel).first().click();
    const text=sel=>page.locator(sel).innerText();
    const count=()=>page.evaluate(async()=> (await chrome.tabs.query({})).length);
    const list=()=>page.evaluate(async()=> (await import('./collection-store.js')).listCollections());
    const start=await count();
    const menu=()=>click('[data-lib=import]');
    const cancel=()=>click('#lib-cancel');
    const ok=()=>click('#lib-ok');
    const file=async(data=html)=>{
      await page.setInputFiles('#bm-file',{name:'bookmarks.html',mimeType:'text/html',buffer:Buffer.from(data)});
    };
    const shot=async name=>{
      await page.mouse.move(1,1);
      await page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
      assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth ||
        document.querySelector('#library-dialog').scrollWidth>document.querySelector('#library-dialog').clientWidth+1));
    };
    await click('#step4');
    await menu();
    if (scenario==='file') {
      assert(!await page.evaluate(()=>chrome.permissions.contains({permissions:['bookmarks']})));
      await shot('menu');
      // Stub only the declined prompt. The file path has no bookmarks permission.
      await page.evaluate(()=>{chrome.permissions.request=async()=>false;});
      await click('#bm-browser');
      await page.getByText(/未获书签权限/).waitFor();
      await file('<html><a href="https://bad.test">Not a bookmarks export</a></html>');
      await page.getByText(/未找到书签/).waitFor();
      await file();
      await page.locator('#bm-tree').waitFor();
      assert.match(await text('#bm-stats'),/已选 6 · 新增 4 · 本批重复 1 · 已有 0 · 不支持 1/);
      if (await page.locator('[data-expand]').first().getAttribute('aria-expanded')==='false') await click('[data-expand]');
      await click('[title="收藏夹栏 / 开发工具"]');
      const art=page.getByRole('checkbox',{name:'选择目录 收藏夹栏 / 设计灵感',exact:true});
      await art.uncheck();
      assert(await page.locator('#bm-all').evaluate(e=>e.indeterminate));
      assert.match(await text('#bm-stats'),/已选 4 · 新增 3/);
      await shot('tree');
      await page.selectOption('#bm-mode','top');
      assert.match(await text('#bm-stats'),/新建 1 集/);
      await click('#bm-path');
      assert.match(await text('#bm-destinations'),/收藏夹栏 \/ 开发工具/);
      await click('#bm-path');
      await page.selectOption('#bm-mode','single');
      await page.fill('#bm-name','临时项目');
      await cancel();
      assert.equal((await list()).length,0);
      await menu();await file();
      await page.locator('#bm-tree').waitFor();
      await ok();
      await page.getByText('导入完成').waitFor();
      await shot('result');
      await ok();
      const initial=await list();
      const docs=initial.find(x=>x.collection.name==='项目文档');
      assert.equal(initial.length,3);
      assert.equal(docs.items[0].title,'开发 & 设计');
      assert.equal(docs.items[0].url,'https://docs.test/a?x=1&y=2');
      await menu();await file();
      await page.locator('#bm-tree').waitFor();
      assert(await page.isDisabled('#lib-ok'));
      assert.match(await text('#bm-stats'),/新增 0 · 本批重复 1 · 已有 4/);
      await page.selectOption('#bm-mode','single');
      await page.selectOption('#bm-dest',docs.collection.id);
      await click('#bm-global');
      assert(await page.isDisabled('#lib-ok'));
      await click('#bm-global');
      await click('#bm-titles');
      await ok();await page.getByText('导入完成').waitFor();await ok();
      const updated=(await list()).find(x=>x.collection.id===docs.collection.id);
      assert.equal(updated.items.length,4);
      assert.equal(updated.items[2].title,'code.test');
      assert.equal(updated.items[0].title,'开发 & 设计');
      console.log('PASS HTML, tree, mappings, partial selection, re-import, append, permission denial');
      await menu();await click('#bm-text');
      await page.fill('[name=links]','https://example.test/one\nhttps://example.test/one\nfile:///bad');
      await ok();
      assert.match(await text('#bm-stats'),/已选 3 · 新增 1/);
      await page.setViewportSize({width:280,height:680});
      await page.emulateMedia({colorScheme:'dark'});
      await shot('narrow');
      await ok();await page.getByText('导入完成').waitFor();await ok();
      const before=await list();
      await menu();
      await file(html.replace('https://code.test/','https://code.test/new').replace('https://design.test/','https://design.test/new'));
      await page.locator('#bm-tree').waitFor();
      await page.evaluate(async()=>{
        const {listCollections,save}=await import('./collection-store.js');
        const record=(await listCollections()).find(r=>r.collection.name==='设计灵感');
        record.collection.goal='保留此编辑';
        await save(record);
      });
      await ok();
      await page.getByText(/另一窗口已更新或删除/).waitFor();
      const after=await list();
      assert.equal(after.find(r=>r.collection.name==='代码仓库').items.length,before.find(r=>r.collection.name==='代码仓库').items.length);
      await click('#bm-recheck');await ok();
      await page.getByText('导入完成').waitFor();await ok();
      assert.equal((await list()).find(r=>r.collection.name==='设计灵感').collection.goal,'保留此编辑');
      assert(!await page.evaluate(()=>chrome.permissions.contains({permissions:['bookmarks']})));
      assert(!await page.evaluate(()=>window.badImport));
      await menu();
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('#bm-backup')]);
      const backup=await page.evaluate(async()=>{
        const {backupOf}=await import('./skills/tabstitch/scripts/format.mjs');
        const {listCollections}=await import('./collection-store.js');
        return backupOf((await listCollections())[0]);
      });
      await chooser.setFiles({name:'collection.backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
      await page.getByText('恢复为新资料集').waitFor();
      await cancel();
      console.log('PASS paste, narrow view, atomic rollback and retry');
    } else {
      // The separate fixture profile has a pre-granted manifest for the real getTree API.
      const snapshot=await page.evaluate(async()=>{
        const [root]=await chrome.bookmarks.getTree();
        const bar=root.children.find(c=>c.folderType==='bookmarks-bar')||root.children[0];
        const project=await chrome.bookmarks.create({parentId:bar.id,title:'开发工具'});
        for (const title of ['文档','教程']) {
          const sub=await chrome.bookmarks.create({parentId:project.id,title});
          await chrome.bookmarks.create({parentId:sub.id,title,url:'https://docs.test/'+sub.id});
        }
        return JSON.stringify(await chrome.bookmarks.getTree());
      });
      await click('#bm-browser');
      await page.locator('#bm-tree').waitFor();
      await page.uncheck('#bm-all');
      if (await page.locator('[data-expand]').first().getAttribute('aria-expanded')==='false') await click('[data-expand]');
      await page.getByRole('checkbox',{name:/选择目录 .*开发工具$/}).check();
      await page.selectOption('#bm-mode','top');
      assert.match(await text('#bm-stats'),/已选 2 · 新增 2/);
      await ok();await page.getByText('导入完成').waitFor();
      const [r]=await list();
      assert.equal(r.collection.name,'开发工具');
      assert.equal(r.items.length,2);
      assert.equal(await page.evaluate(async()=>JSON.stringify(await chrome.bookmarks.getTree())),snapshot);
      console.log('PASS real bookmarks API, top-level merge, no source mutation');
    }
    assert.equal(await count(),start);
    assert.deepEqual(requests,[]);
    assert.deepEqual(errors,[]);
  } catch(e) {
    if(page) console.error((await page.locator('body').ariaSnapshot()).slice(-1250));
    throw e;
  } finally {await ctx.close();}
}
await exercise(root,'file');
// Only test copies receive this permission, never the packaged extension.
const fixture=join(output,'granted');
const files=['icon.png','sidepanel.js','sidepanel.html','sidepanel.css','ui.js','overview.js','background.js',
  'analysis.js','settings.js','incremental.js','undo.js','group-actions.js','collection-store.js','collection-dialog.js','collection-open.js',
  'collections.js','collections.css','bookmarks.js','bookmark-import.js','reading-data.js','skills/tabstitch/scripts/format.mjs'];
for(const file of files) {
  const dest=join(fixture,file);
  mkdirSync(dirname(dest),{recursive:true});
  copyFileSync(join(root,file),dest);
}
manifest.permissions.push('bookmarks');
manifest.optional_permissions=['scripting'];
writeFileSync(join(fixture,'manifest.json'),JSON.stringify(manifest));
await exercise(fixture,'browser');
console.log('PASS',channel);
