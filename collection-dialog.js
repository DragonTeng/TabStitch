import { $, escapeHtml as esc, notify } from './ui.js';
import { enhancedBackup, readingMarkdown } from './reading-data.js';
import { backupOf, md, markdown, researchOf, serialize, webURL } from './skills/tabstitch/scripts/format.mjs';

export const checked = value => value ? 'checked' : '';
export const button = (action, text, style='link') =>
  `<button type="button" data-lib="${action}" class="${style}">${text}</button>`;

export function download(name, text, mime='application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type:mime+';charset=utf-8'}));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// Keep the draft and the original revision until the operation actually succeeds.
export function formDialog(title, body, label, submit, {danger=false, guard=false}={}) {
  const dialog = $('library-dialog');
  dialog.innerHTML = `<form class="stack">
    <h1 id="library-title">${esc(title)}</h1>
    ${body}
    <div class="dialog-foot stack">
      <p id="lib-error" role="alert" class="error" hidden></p>
      <div id="lib-conflict" hidden>
        <button type="button" class="link" id="lib-copy-draft">复制草稿</button>
        <button type="button" class="link" id="lib-reload">重新载入</button>
      </div>
      <div id="lib-discard" hidden>放弃未保存的修改？
        <button type="button" class="link" id="lib-continue">继续编辑</button>
        <button type="button" class="danger" id="lib-leave">放弃修改</button></div>
      <div class="row"><button type="button" id="lib-cancel" class="secondary" ${danger?'autofocus':''}>取消</button>
      <button id="lib-ok" class="${danger?'destructive':'primary'} grow">${esc(label)}</button></div>
    </div></form>`;
  const form = dialog.querySelector('form');
  let dirty = false, busy = false;
  form.oninput = () => { dirty = true; };
  function cancel() {
    if (busy) return;
    if (guard && dirty) {
      $('lib-discard').hidden = false;
      $('lib-continue').focus();
    } else dialog.close();
  }
  $('lib-cancel').onclick = cancel;
  $('lib-reload').onclick = cancel;
  $('lib-copy-draft').onclick = async e=>{
    const draft = Array.from(form.querySelectorAll('input:not([type]),textarea:not([readonly])'))
      .filter(input=>!input.disabled && input.value).map(input=>input.value);
    try {
      await navigator.clipboard.writeText(draft.join('\n'));
      e.target.textContent = '已复制草稿';
    } catch { e.target.textContent = '请手动复制草稿'; }
  };
  dialog.oncancel = e => { e.preventDefault(); cancel(); };
  // Release local previews (including unselected bookmark URLs) after closing.
  // A follow-up dialog may already have replaced this one.
  dialog.onclose = () => {
    if (dialog.open) return;
    dialog.oncancel = null;
    dialog.replaceChildren();
  };
  $('lib-continue').onclick = () => { $('lib-discard').hidden = true; form.querySelector('input,textarea')?.focus(); };
  $('lib-leave').onclick = () => { if (!busy) dialog.close(); };
  form.onsubmit = async e => {
    e.preventDefault();
    const ok = $('lib-ok'), error = $('lib-error');
    if (busy || ok.disabled) return;
    busy = true;
    error.hidden = true;
    ok.disabled = true;
    try {
      const done = await submit(new FormData(form));
      dialog.close();
      if (typeof done === 'function') await done();
    } catch (err) {
      if (!dialog.open || !form.isConnected) notify(err.message,true);
      else { error.hidden = false; error.textContent = err.message; }
    } finally { busy = false; ok.disabled = false; }
  };
  for (const limit of form.querySelectorAll('[data-limit]')) {
    const field = limit.parentElement.querySelector('input,textarea');
    const update = () => {
      const length = [...field.value].length, max = Number(limit.dataset.limit);
      limit.textContent = length + ' / ' + max;
      limit.classList.toggle('error',length>max);
      field.setCustomValidity(length>max ? '内容过长，请缩短到 '+max+' 字以内' : '');
    };
    field.addEventListener('input',update);
    update();
  }
  dialog.showModal();
  dialog.scrollTop = 0;
  return form;
}

const input = (id, label, on=false) => `<label class="row"><input type="checkbox" id="${id}" ${checked(on)}>${label}</label>`;
function sensitive(url) {
  const u = webURL(url);
  return u.search || u.hash || !u.hostname.includes('.') || /(^\d|^\[|\.(local|internal|lan)$)/i.test(u.hostname);
}

export function exportDialog(record, selected) {
  const {collection:c} = record;
  const items = selected ? record.items.filter(i => selected.has(i.id)) : record.items;
  const suffix = selected ? '所选' : '全部';
  const canShare = items.length > 0;
  let payload;
  const form = formDialog('导出资料', `
    <p>${esc(c.name)} · ${suffix} ${items.length} / ${record.items.length} 页</p>
    <select aria-label="导出格式" id="lib-format">
    ${canShare ? '<option value="research">导出给 AI · 研究文件</option><option value="markdown">Markdown 清单</option>' : ''}
    ${selected ? '' : '<option value="backup">普通 JSON 备份 · 不含 AI</option><option value="enhanced">增强 JSON 备份 · 含 AI 结果</option>'}</select>
    <div id="lib-share" class="stack">
      <p>默认提供标题、主机名和稳定编号，可关联多次导出。未附网址时只能初步分类。检查标题与敏感参数后再分享。</p>
      <div class="row wrap">${input('share-name','资料集名称')}${input('share-goal','研究目标')}</div>
      <div class="row between"><strong>逐页检查</strong>
        <button class="link" type="button" id="share-bulk">勾选普通网址</button></div>
      <div class="lib-pages">${items.map((item,i) =>
        `<div class="share-row">
          ${input('include-'+i,esc(item.title),true)}
          <small>${esc(webURL(item.url).hostname)}${sensitive(item.url)?' · 请单独检查':''}</small>
          <div class="row wrap">${input('url-'+i,'完整网址')}${item.note ? input('note-'+i,'备注') : ''}</div>
          <details><summary>核对原文</summary><small>${esc(item.url)}</small><p>${esc(item.note)}</p></details>
        </div>`).join('')}</div>
    </div>
    <div id="lib-md">${input('md-notes','包含备注')}${input('md-ai','包含 AI 摘要、要点与关键词（不含引文）')}<p>包含名称、目标和完整网址。</p></div>
    <p id="lib-backup" class="error">包含全部网址、备注和研究目标，请妥善保管，不要将备份交给 AI。</p>
    <p id="lib-enhanced">包含全部资料、AI 结果与已保存的短引文，可能涉及隐私。请妥善保管。仅 v3.6.0 及以上可恢复。</p>
    <p id="lib-export-count" role="status"></p>
    <details><summary>查看实际导出内容</summary><textarea readonly aria-label="导出预览" id="lib-output" rows="8"></textarea></details>`,
    '下载', () => {
      const mode = $('lib-format').value;
      const ext = mode === 'markdown' ? 'md' : mode+'.json';
      download('tabstitch.'+ext,payload, mode === 'markdown' ? 'text/markdown' : 'application/json');
      return () => {
        if (mode !== 'research') return notify('已发起下载，请检查下载目录');
        formDialog('研究文件已生成', `<p>已发起下载，文件尚未发送。请在 Agent 中附上研究文件，按需明确授权读取公开页面。</p>
          <textarea id="lib-prompt" readonly rows="4">$tabstitch 请按主题整理附件，先列出能核对的资料和缺失的信息，暂不联网。</textarea>`,
          '复制调用示例', async () => {
            await navigator.clipboard.writeText($('lib-prompt').value);
            return () => notify('已复制示例，不含资料');
          });
      };
    });
  function update() {
    const mode = $('lib-format').value;
    $('lib-share').hidden = mode !== 'research';
    $('lib-md').hidden = mode !== 'markdown';
    $('lib-backup').hidden = !['backup','enhanced'].includes(mode);
    $('lib-enhanced').hidden = mode !== 'enhanced';
    const include = new Set(), urls = new Set(), notes = new Set();
    items.forEach((it,i) => {
      const yes = $('include-'+i).checked;
      $('url-'+i).disabled = !yes;
      if ($('note-'+i)) $('note-'+i).disabled = !yes;
      if (!yes) return;
      include.add(it.id);
      if ($('url-'+i).checked) urls.add(it.id);
      if ($('note-'+i)?.checked) notes.add(it.id);
    });
    $('lib-export-count').textContent = mode === 'research'
      ? `选中 ${include.size} 页 · ${urls.size} 条完整网址 · ${notes.size} 条备注` : '';
    $('lib-ok').textContent = {research:'下载研究文件',markdown:'下载清单',backup:'下载备份',enhanced:'下载增强备份'}[mode];
    try {
      const notesOn=$('md-notes').checked;
      payload = mode === 'enhanced' ? serialize(enhancedBackup(record))
        : mode === 'markdown' && $('md-ai').checked
          ? ['# '+md(c.name),'',...(c.goal?[md(c.goal),'']:[]),...items.map(i=>readingMarkdown(i,record.readings?.[i.id],notesOn)),''].join('\n')
        : mode === 'markdown' ? markdown({collection:c,items},notesOn)
        : serialize(mode === 'backup' ? backupOf(record) : researchOf(record,{
          name:$('share-name').checked,goal:$('share-goal').checked,include,urls,notes,
          scope:!selected && include.size === items.length ? 'full':'selection'}));
      $('lib-output').value = payload;
      $('lib-error').hidden = true;
      $('lib-ok').disabled = false;
    } catch (e) {
      $('lib-output').value = '';
      $('lib-ok').disabled = true;
      $('lib-error').textContent = e.message;
      $('lib-error').hidden = false;
    }
  }
  $('share-bulk').onclick = () => {
    items.forEach((it,i) => { if (!sensitive(it.url) && $('include-'+i).checked) $('url-'+i).checked = true; });
    update();
  };
  form.onchange = update;
  update();
}
