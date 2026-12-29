import { $, icon, escapeHtml as esc, ask, notify } from './ui.js';
import { initOverview, tabs, groups, windows, windowName, scanTabs, tabRow, showOrganizedGroups } from './overview.js';
import { currentConfig, openSettings, savedTemplates, initSettings, requestSuggestions } from './settings.js';
import { scopeFor, canMerge, groupBySite, instructions, promptFor, parseSuggestions, validate, applySuggestion } from './analysis.js';
import { analysisKey, planAnalysis, combinePlans, reconcile } from './incremental.js';
import { undoBatch } from './undo.js';

let task = 'tabs';
let items = [];
let summary = '';
let showingUndo = false;
let emptyHint = '';
let activeRequest = null;
let applying = false;
let view = 'scan';
let baselines = {};
let lastBatch = null;
const undoKey = chrome.extension.inIncognitoContext ? 'tma_undo_private' : 'tma_undo';

function showView(name) {
  $('status-area').hidePopover();
  view = name;
  for (const button of document.querySelectorAll('nav button')) {
    const active = name === button.dataset.view;
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
    $('panel-' + button.dataset.view).hidden = !active;
  }
  window.scrollTo(0, 0);
}

document.addEventListener('click', async e => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-organized')) showOrganizedGroups();
  if (button.dataset.view) showView(button.dataset.view);
  if (button.dataset.jump) {
    try {
      const tab = await chrome.tabs.update(Number(button.dataset.jump), {active: true});
      await chrome.windows.update(tab.windowId, {focused: true});
    } catch { notify('无法打开此标签，请刷新列表。', true); }
  }
});

async function refresh(initial = false) {
  try {
    $('stale').hidden = true;
    await scanTabs(initial);
    const selected = $('scope').value;
    $('scope').replaceChildren(new Option('全部窗口', ''), ...windows.map(id => new Option(windowName(id), id)));
    if (windows.includes(Number(selected))) $('scope').value = selected;
    if (initial && !currentScope().tabs.length && canMerge(currentScope().groups)) task = 'merge';
    const live = reconcile(scopeFor(tabs, groups), baselines, items);
    if (live.length !== items.length) {
      const removed = items.length - live.length;
      items = live;
      summary = (applying ? summary + '。' : '') + `已移除 ${removed} 条过期建议，可重新分析。`;
      renderSuggestions();
    }
    updateOptions();
    return true;
  } catch (e) {
    $('stale').hidden = false;
    $('stats').textContent = '读取失败，请点击右上角刷新';
    notify('扫描失败，' + e.message, true);
    return false;
  }
}
$('btn-scan').onclick = async () => {
  if (await refresh() && view !== 'ai') notify('已刷新标签列表');
};
$('reload').onclick = () => $('btn-scan').click();

// Avoid replacing an open list while the user is selecting groups or reviewing a plan.
function markStale() {
  $('stale').hidden = false;
}
for (const event of [chrome.tabs.onCreated, chrome.tabs.onRemoved, chrome.tabs.onAttached,
  chrome.tabs.onDetached, chrome.tabs.onReplaced, chrome.tabGroups.onUpdated]) {
  event.addListener(markStale);
}
chrome.tabs.onUpdated.addListener((id, changes) => {
  if (['url', 'groupId', 'pinned', 'title'].some(key => key in changes)) markStale();
});

const rule = () => document.querySelector('[name="ai-rule"]:checked').value;
const localMode = () => task === 'tabs' && rule() === 'domain';
const currentScope = () => scopeFor(tabs, groups, Number($('scope').value));
const instruction = () => instructions[rule()] || $('rule-custom-text').value.trim();
const buildPrompt = scope => promptFor(scope, task, instruction(),
  $('allow-close').checked, savedTemplates[task]);

function nextAnalysis(scope) {
  const key = analysisKey(task, $('scope').value, currentConfig(), savedTemplates[task],
    instruction(), $('allow-close').checked);
  return planAnalysis(scope, task, key, baselines[task], !localMode() && $('incremental').checked);
}

function updateOptions() {
  const scope = currentScope();
  const merge = task === 'merge';
  const local = localMode();
  const config = currentConfig();
  const {input, delta} = nextAnalysis(scope);
  const available = merge ? canMerge(scope.groups) : scope.tabs.length > 0;
  const ready = merge ? canMerge(input.groups) : input.tabs.length > 0;
  const unchanged = delta && available && !ready;
  const count = merge ? (delta ? input.changed.size : input.groups.length) : input.tabs.length;
  $('delta-row').hidden = local;
  $('delta-count').textContent = delta ? `本次 ${count} / ${merge ? scope.groups.length + ' 组' : scope.tabs.length + ' 页'}`
    : ($('incremental').checked ? '首次或配置变化 · 全量' : '全量分析');
  $('show-pending').hidden = !unchanged || !pending().length;
  $('btn-undo').disabled = applying || !!activeRequest;
  for (const b of document.querySelectorAll('[data-task]')) b.setAttribute('aria-pressed', b.dataset.task === task);
  $('rules').hidden = merge;
  $('rule-custom-text').hidden = rule() !== 'custom';
  $('close-option').hidden = local;
  $('scope-info').textContent = unchanged ? '暂无变化，不会请求模型。取消勾选可全量重跑。'
    : delta && !merge && ready && count === 1 && !input.groups.length
    ? '仅 1 个变化页且无可移入的组。建议取消勾选，结合其他页面全量分析。'
    : delta && ready ? (merge ? '只比较涉及变化组的组合，其他组提供摘要。' : '仅分析新增或变化的页面，附同窗口的分组信息。')
    : merge
    ? (ready ? `检查 ${scope.groups.length} 个标签组，只合并同一窗口内的相似组。` : '同一窗口至少需要 2 个可分析的标签组。')
    : (ready ? `${scope.tabs.length} 个待整理标签 · ${scope.groups.length} 个已有组 · 不跨窗口移动` : '没有可整理的未分组网页，固定页和内部页已排除。');
  $('config-summary').hidden = local || !config;
  $('config-summary').querySelector('span').textContent = config ? '当前配置 · ' + config.alias : '';
  $('privacy').textContent = local
    ? '仅在本机匹配相同域名，优先加入已有的同站组。'
    : '页面信息只取标题、域名和组名。固定页、内部页及含这些页面的组会跳过。发送前请检查标题和自定义内容。';
  $('preview').hidden = local || !ready;
  $('preview-text').value = !local && ready && $('preview').open ? buildPrompt(input) : '';
  const button = $('btn-auto-analyze');
  button.disabled = !ready || applying || !!activeRequest;
  button.innerHTML = activeRequest ? '<span class="loader"></span>正在分析…' :
    (local ? icon('globe') + '生成本地建议' : !config ? '配置 AI 服务' + icon('right') :
      unchanged ? '暂无变化' : icon('spark') + (delta && ready ? `分析变化的 ${count} ${merge ? '组' : '页'}` : '生成整理建议'));
}

function changeOptions() {
  $('analysis-state').textContent = '';
  updateOptions();
}
$('options').oninput = changeOptions;
$('options').onchange = () => chrome.storage.local.set({
  tma_ai_rule: { type: rule(), customText: $('rule-custom-text').value.trim() }
});
$('preview').ontoggle = updateOptions;
$('config-summary').onclick = openSettings;
document.querySelectorAll('[data-task]').forEach(b => b.onclick = () => {
  task = b.dataset.task;
  changeOptions();
});
$('cancel-analysis').onclick = () => activeRequest?.abort();

function replaceSuggestions(results, filtered, origin, plan) {
  showingUndo = false;
  const combined = combinePlans(task, results, items, plan.retain);
  const {added} = combined;
  const rejected = filtered + combined.rejected;
  items = combined.items;
  if (localMode()) delete baselines[task];
  else baselines[task] = plan.baseline;
  for (const item of items) item.selected ??= item.type !== 'close';
  summary = `${origin}生成 ${added} 条建议`;
  emptyHint = localMode() ? '同一窗口内至少需要两个同域名页面，或一个可匹配的同站组。' :
    '可以更换分组方式或分析其他窗口。';
  if (rejected) summary += `，已过滤 ${rejected} 条无效或冲突建议`;
  if (items.length > added) summary += `，保留 ${items.length - added} 条待执行建议`;
  renderSuggestions();
  if (view === 'ai') showView('actions');
  else notify(summary);
}

$('btn-auto-analyze').onclick = async () => {
  if (activeRequest || applying) return;
  const config = currentConfig();
  const local = localMode();
  if (!local && !config) return openSettings();
  if (!$('stale').hidden) {
    if (await refresh()) notify('标签已更新，请确认分析范围后再次生成。');
    return;
  }
  if (!local && task === 'tabs' && rule() === 'custom' && !$('rule-custom-text').value.trim()) {
    $('rule-custom-text').focus();
    return notify('请先填写自定义分组规则', true);
  }
  const plan = nextAnalysis(currentScope());
  const scope = plan.input;
  if (task === 'merge' ? !canMerge(scope.groups) : !scope.tabs.length) return;
  const controller = new AbortController();
  activeRequest = controller;
  $('analysis-state').textContent = '';
  $('options').disabled = true;
  $('cancel-analysis').hidden = local;
  $('settings-toggle').disabled = true;
  $('btn-scan').disabled = true;
  updateOptions();
  syncSelection();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 90000);
  try {
    if (local) return replaceSuggestions(groupBySite(scope), 0, '按网站分组已', plan);
    const response = await requestSuggestions(buildPrompt(scope), config, controller.signal);
    controller.signal.throwIfAborted();
    const raw = parseSuggestions(response);
    const results = validate(raw, scope, task, $('allow-close').checked);
    if (raw.length && !results.length) throw new Error('建议均无效或存在冲突，已保留之前的结果。请检查调试信息或全量重跑。');
    replaceSuggestions(results, raw.length - results.length,
      plan.delta ? '增量分析已' : task === 'merge' ? '合并分析已' : 'AI 已', plan);
  } catch (e) {
    const message = controller.signal.aborted ? (timedOut ? '分析超时，请缩小范围或重试。' : '已停止分析，原有建议已保留。') : e.message;
    $('analysis-state').textContent = message;
    if (view !== 'ai') notify(message, true);
  } finally {
    clearTimeout(timer);
    activeRequest = null;
    $('options').disabled = false;
    $('settings-toggle').disabled = false;
    $('btn-scan').disabled = false;
    $('cancel-analysis').hidden = true;
    updateOptions();
    syncSelection();
  }
};

const pending = () => items.filter(i => !i.done);
function syncSelection() {
  const left = pending();
  const count = left.filter(i => i.selected).length;
  $('pending').hidden = !left.length;
  $('pending').textContent = left.length;
  $('action-buttons').hidden = !left.length;
  $('select-all').checked = count > 0 && count === left.length;
  $('select-all').indeterminate = count > 0 && count < left.length;
  $('btn-execute-all').textContent = applying ? '正在执行…' : '执行所选 (' + count + ')';
  $('btn-execute-all').disabled = !count || applying || !!activeRequest;
  $('action-list').querySelectorAll('[data-apply]').forEach(b => b.disabled = applying || !!activeRequest);
  $('action-list').querySelectorAll('input').forEach(el => el.disabled = applying);
  $('select-all').disabled = applying;
}

function renderSuggestions() {
  $('result-summary').textContent = showingUndo && !items.length ? '' : summary;
  const list = $('action-list');
  if (!items.length) {
    list.innerHTML = showingUndo ? `<div class="box empty">${icon('undo')}
      <h2>撤销结果</h2><p>${esc(summary)}</p>
      <button data-view="scan" class="primary">查看标签总览</button></div>` : `<div class="box empty">${icon('checklist')}
      <h2>${summary ? '暂无可执行的建议' : '还没有整理建议'}</h2>
      <p>${emptyHint || '先选择分组方式，再在这里预览和执行。'}</p>
      <button data-view="ai" class="primary">${icon('spark')}前往分析</button></div>`;
  } else {
    list.innerHTML = items.map((item, index) => {
      const {type, name, src, dest, reason, done} = item;
      const title = {close:'关闭标签', move:'移入「' + dest?.title + '」',
        merge:'合并「' + src?.title + '」 → 「' + dest?.title + '」', newgroup:'新建标签组'}[type];
      return `<article class="box suggestion ${done ? 'done' : ''}">
        <div class="row">
          ${done ? icon('check') : `<input type="checkbox" data-pick="${index}" aria-label="选择建议" ${item.selected ? 'checked' : ''}>`}
          <strong>${esc(title)}</strong>
          ${done ? '<small class="push">已完成</small>' : `<button class="${type === 'close' ? 'danger' : 'link'} push" data-apply="${index}">${item.error ? '重试' : '执行'}</button>`}
        </div>
        ${type === 'newgroup' ? (done ? `<p>${esc(name)}</p>` : `<input data-name="${index}" aria-label="新组名称" value="${esc(name)}" maxlength="80">`) : ''}
        <p>${esc(windowName(item.tabs[0].windowId))} · ${item.tabs.length} 个标签${reason ? ' · ' + esc(reason) : ''}</p>
        ${done ? '' : `<div class="review-tabs">${item.tabs.map(t => tabRow(t, false)).join('')}</div>`}
        ${dest && !done ? `<details class="target"><summary>查看目标组 · 分析时有 ${dest.tabs.length} 个标签</summary>
          <div class="review-tabs">${dest.tabs.map(t => tabRow(t, false)).join('')}</div></details>` : ''}
        ${item.error ? `<p class="error">${esc(item.error)}</p>` : ''}
      </article>`;
    }).join('');
    if (!pending().length) list.innerHTML += '<button class="primary wide" data-view="scan" data-organized>查看整理后的标签</button>';
  }
  syncSelection();
}

$('action-list').oninput = e => {
  const el = e.target;
  if ('pick' in el.dataset) items[el.dataset.pick].selected = el.checked;
  if ('name' in el.dataset) items[el.dataset.name].name = el.value;
  syncSelection();
};
$('select-all').onchange = e => {
  pending().forEach(i => { i.selected = e.target.checked; });
  renderSuggestions();
};
$('action-list').onclick = e => {
  const button = e.target.closest('[data-apply]');
  if (button) execute([items[button.dataset.apply]]);
};
$('btn-execute-all').onclick = () => execute(pending().filter(i => i.selected));

async function execute(chosen) {
  if (!chosen.length || applying || activeRequest) return;
  const closing = chosen.filter(i => i.type === 'close');
  if (closing.length && !await ask('确认关闭 ' + closing.length + ' 个标签？',
    '<p>以下页面将关闭。撤销只能重新打开网址，无法恢复表单内容，请先保存工作。</p><div class="preview-list">' +
    closing.map(i => '<p>' + esc(i.tabs[0].title || i.tabs[0].url) + '</p>').join('') + '</div>', '确认执行', true)) return;
  showingUndo = false;
  applying = true;
  syncSelection();
  updateOptions();
  const entries = [];
  try {
    await navigator.locks.request(undoKey, async () => {
      for (const item of chosen) {
        try {
          const {undo, warning} = await applySuggestion(item, chrome);
          entries.push(undo);
          item.done = true;
          item.error = warning || '';
        } catch (e) { item.error = e.message; }
      }
      if (entries.length) await saveBatch(entries);
    });
    const success = entries.length;
    summary = `已完成 ${success} 条，失败 ${chosen.length - success} 条，剩余 ${pending().length} 条`;
    notify(summary, success !== chosen.length);
  } catch (e) {
    summary = `已完成 ${entries.length} 条，操作记录异常：${e.message}`;
    notify(summary, true);
  } finally {
    await refresh();
    applying = false;
    renderSuggestions();
    updateOptions();
  }
}

function displayBatch(batch) {
  lastBatch = batch;
  $('btn-undo').hidden = !batch;
  $('btn-undo').title = batch ? `撤销上次整理（${batch.entries.length} 条）` : '';
}

async function saveBatch(entries) {
  const batch = entries.length ? {id: crypto.randomUUID(), entries} : null;
  if (batch) await chrome.storage.session.set({[undoKey]: batch});
  else await chrome.storage.session.remove(undoKey);
  displayBatch(batch);
}

function describeUndo(entry) {
  const {type, source, target, tabs, windowId} = entry;
  const label = {
    close: '重新打开网页',
    move: `从「${target?.title || '未命名'}」移回未分组`,
    newgroup: `解散「${target?.title || '未命名'}」，保留页面`,
    merge: `恢复原组「${source?.title || '未命名'}」`
  }[type];
  return `<div>${esc(label)}<small>${esc(windowName(windowId))} · ${tabs.length} 页</small>
    ${type === 'close' ? '<small>' + esc(tabs[0].url) + '</small>' : ''}</div>`;
}

$('btn-undo').onclick = async () => {
  if (!lastBatch || applying || activeRequest) return;
  $('status-area').hidePopover();
  const {id, entries} = lastBatch;
  const reopening = entries.some(e => e.type === 'close');
  const confirmed = await ask('撤销上次整理？',
    `<p>仅恢复上次执行的 ${entries.length} 条操作。已变化的页面会跳过。</p>
     <div class="preview-list undo-preview">${entries.map(describeUndo).join('')}</div>
     ${reopening ? '<p class="undo-note">关闭的页面会重新访问原网址，无法恢复表单和页面状态。</p>' : ''}`,
    '确认撤销');
  if (!confirmed) return;
  applying = true;
  syncSelection();
  updateOptions();
  try {
    await navigator.locks.request(undoKey, async () => {
      const current = (await chrome.storage.session.get(undoKey))[undoKey];
      if (current?.id !== id) throw new Error('其他窗口已更新撤销记录，请重新确认。');
      const {failures, warnings, restored} = await undoBatch(entries, chrome);
      if (restored) {
        baselines = {};
        items = pending();
        await saveBatch(failures.map(f => f.entry));
      }
      showingUndo = true;
      summary = `已撤销 ${restored} 条`;
      if (failures.length) summary += `，${failures.length} 条未恢复，可重试。${failures[0].reason}`;
      if (warnings.length) summary += '。' + [...new Set(warnings)].join('。');
      notify(summary, failures.length || warnings.length);
    });
  } catch (e) { notify(e.message, true); }
  finally {
    await refresh();
    applying = false;
    renderSuggestions();
    updateOptions();
  }
};

async function init() {
  // Loading the overview never opens the library database or loads reading tools.
  let library;
  document.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn || (!library && !btn.matches('[data-view="library"],#save-window,[data-save-page],[data-save-groups]'))) return;
    library ??= import('./collections.js').then(m => m.initLibrary(showView))
      .catch(err => { library = null; throw err; });
    library.then(dispatch => dispatch(btn)).catch(err => notify(err.message,true));
  });
  await Promise.all([initOverview(refresh), initSettings(changeOptions)]);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'session' && changes[undoKey]) displayBatch(changes[undoKey].newValue);
  });
  displayBatch((await chrome.storage.session.get(undoKey))[undoKey]);
  const {tma_ai_rule: saved} = await chrome.storage.local.get('tma_ai_rule');
  if (saved) {
    const match = [...document.querySelectorAll('[name="ai-rule"]')].find(input => input.value === saved.type);
    if (match) match.checked = true;
    $('rule-custom-text').value = saved.customText || '';
  }
  renderSuggestions();
  await refresh(true);
}

init().catch(e => notify('初始化失败，' + e.message, true));
