import { escapeHtml as esc } from './ui.js';
import { checked } from './collection-dialog.js';
import { coverage, MAX_CHARS } from './reading-data.js';
import { requestBody, selection } from './reading-ai.js';

const num=n=>n.toLocaleString('en-US');
const time=value=>new Date(value).toLocaleString('zh-CN');
const btn=(action,label,style='link',disabled=false)=>`<button class="${style}" data-r="${action}" ${disabled?'disabled':''}>${esc(label)}</button>`;
const box=html=>`<div class="box read-box stack">${html}</div>`;
const check=(name,text,on,disabled=false)=>`<label class="row"><input type="checkbox" data-check="${name}" ${checked(on)} ${disabled?'disabled':''}>${esc(text)}</label>`;
const url=row=>`<details><summary>${esc(new URL(row.item.url).hostname)}</summary><small>${esc(row.item.url)}</small></details>`;
const heading=row=>`<div><h1>${esc(row.item.title)}</h1>${url(row)}</div>`;
const error=text=>text?`<p role="alert" class="error">${esc(text)}</p>`:'';

function controls(s,rows,disabled=false) {
  const chosen=rows.map(selection), total=chosen.reduce((n,x)=>n+x.chars,0);
  const conf=s.config;
  const label=s.batch?'为 '+rows.length+' 页生成摘要和关键词':chosen[0]?.mode==='page'?'生成摘要和关键词':'生成节选摘要';
  return `<div class="stack read-controls">
    ${box(`<div class="row between"><strong>${conf?esc(conf.model):'尚未配置 AI 服务'}</strong>${btn('settings',conf?'更改设置':'去配置')}</div>
      ${conf?`<small>${esc(conf.provider)} · ${esc(conf.url)}</small>`:'<p>可直接查看或复制正文。配置后再确认发送。</p>'}
      <details><summary>检查发送内容 · ${num(total)} 字 · ${rows.length} 次请求</summary>
      <small>正文中可能含有个人信息和链接，请检查后再发送。</small>
      ${chosen.map((x,i)=>`<strong>${esc(rows[i].item.title)}</strong><pre>${esc(JSON.stringify(requestBody(x,s.language,conf?.model||''),null,2))}</pre>`).join('')}</details>
      <label class="row">输出语言<select class="grow" id="read-language"><option>简体中文</option><option ${s.language==='跟随原文'?'selected':''}>跟随原文</option></select></label>
      ${check('quotes','保存核对用短引文（每条最多 80 字）',s.quotes)}`)}
    <div class="read-submit stack">
    <small>${conf?esc(new URL(conf.url).host)+' · '+num(total)+' 字 · '+rows.length+' 次请求':'请先配置服务，或仅复制正文'}</small>
    ${btn('send',label,'primary',disabled||!conf||!rows.length||chosen.some(x=>x.error))}
    <small>发送所选内容并在本机保存结果。替换旧摘要前需确认。</small></div></div>`;
}

function entry(row) {
  if (row.choose) return `<p>检测到文字选区，请确认提取范围。</p>${btn('selection','使用选中文字','primary')}${btn('page','提取整页正文','secondary')}`;
  if (row.matches?.length && !row.tab) return `<p>请确认使用哪个网页</p>${row.matches.map(t=>
    btn('tab-'+t.id,'窗口 '+t.windowId+' · '+t.title+' · 标签 '+(t.index+1),'secondary')).join('')}`;
  return row.tab?btn('extract','重新提取','secondary'):'';
}

function preview(s,row) {
  const input=selection(row);
  const long=input.chars>MAX_CHARS;
  return `${heading(row)}
    <div class="lib-summary">${row.source==='manual'?'手动摘录':'已在本机提取'} · 尚未发送
      <small>${time(row.extracted)} · ${input.paragraphs.length} / ${row.paragraphs.length} 段 · ${num(input.chars)} 字 · ${coverage[input.mode]}</small></div>
    ${row.partial?'<p>页面可能不完整，将按节选处理。</p>':''}
    ${input.mode==='excerpt' ? '<p>仅处理节选或短文，请核对是否遗漏重要信息。</p>':''}
    ${error(input.error)}${row.failed && row.source!=='manual'?btn('again','重新提取','secondary'):''}
    ${long?btn('trim','使用前 12,000 字以内的完整段落','secondary'):''}
    <div class="row between wrap">${btn('reset','全选')}${btn('undo','撤销选择','link',!row.undo)}${btn('manual','改用手动摘录')}${btn('copy','仅复制正文','link',!input.text)}</div>
    <div class="read-text">${row.paragraphs.map(p=>`<label><span><input type="checkbox" data-p="${p.id}" ${checked(p.on)}>${p.id}</span><span>${esc(p.text)}</span></label>`).join('')}</div>
    ${row.old?`<p>${row.same?'正文与设置相同，可直接复用。再次生成可能计费。':'正文、提取范围或生成设置已变化，原摘要会保留到确认替换。'}</p>${btn('result','查看已保存摘要','secondary')}`:''}
    ${s.batch?btn('include','确认并加入发送清单','primary',!!input.error):controls(s,[row])}`;
}

function result(s,row) {
  const r=row.candidate||row.old;
  const live=row.live?.version===r.version;
  const points=live?row.live.points:r.points;
  return `${heading(row)}
    ${row.candidate?`<div class="lib-summary">新结果尚未保存</div>${row.old?box(`<strong>原摘要</strong><p>${esc(row.old.summary)}</p><small>${esc(row.old.keywords.join(' · '))}</small>`):''}`:''}
    <details><summary>AI 生成 · ${coverage[r.mode]} · ${time(r.generated)}</summary>
      <small>${esc(r.model)} · ${num(r.chars)} 字 · ${r.language} · 提取于 ${time(r.extracted)}</small></details>
    ${box(`<div class="row between"><strong>摘要</strong>${btn('summary','复制摘要')}</div><div>${esc(r.summary)}</div>`)}
    ${box(`<strong>要点与原文</strong>${points.map((p,i)=>`<details class="read-point"><summary><span>${p.paragraph}</span> ${esc(p.text)}</summary>
      ${p.quote?`<blockquote>${live?'本次原文':'上次摘录'} · ${esc(p.quote)}</blockquote>`:'<p>未保存引文，临时原文已清除。</p>'}
      ${live?btn('locate-'+i,'查看整段'):btn('original','打开原文核对')}</details>`).join('')}`)}
    ${r.keywords.length?`<strong>关键词</strong><div class="row wrap">${r.keywords.map((k,i)=>btn('keyword-'+i,k,'read-tag',!!row.candidate)).join('')}</div>`:''}
    ${box(`<div class="row between"><strong>我的备注</strong>${btn('note','编辑')}</div><p class="lib-note">${esc(row.item.note)||'暂无备注'}</p>`)}
    <div class="row wrap">${btn('md','复制 Markdown','secondary')}
    ${row.candidate?btn('save',row.old?'替换旧摘要':'重试保存','primary')+btn('discard',row.old?'保留旧摘要':'丢弃结果'):
      btn('again','重新提取','secondary')+btn('delete','删除 AI 结果','danger')}</div>`;
}

function checklist(s) {
  const {rows,batch,done}=s;
  const ready=rows.filter(r=>r.paragraphs && !r.saved && !r.candidate);
  const chosen=ready.filter(r=>r.send);
  const closed=rows.filter(r=>!r.tab && !r.matches?.length && !r.paragraphs && !r.candidate && !r.saved);
  const open=closed.filter(r=>r.open);
  const failed=rows.filter(r=>r.failed);
  const counts=new Map();
  for (const r of rows) {
    const k=r.saved?'已保存':r.candidate?'待保存':r.failed?'生成失败':r.same?'复用':r.error?'提取失败':closed.includes(r)?'未打开':'未发送';
    counts.set(k,(counts.get(k)||0)+1);
  }
  return `<h1>${done?'本次处理结果':batch?'发送前检查':'提取正文'}</h1>
    ${done ? `<div class="lib-summary" role="status">${Array.from(counts,([k,n])=>k+' '+n).join(' · ')}</div>`
      : batch?`<div class="lib-summary">已选 ${rows.length} 页 · 将发送 ${chosen.length} 页 · 共 ${num(chosen.reduce((n,r)=>n+selection(r).chars,0))} 字</div>`:''}
    ${closed.length?'<p>打开网页会访问原网站。请核对地址，提取后先在本机预览。</p>':''}
    ${rows.map((r,i)=>{
      const input=r.paragraphs && selection(r);
      return `<div data-index="${i}" class="box read-box stack"><div class="row between"><strong>${esc(r.item.title)}</strong>
        ${closed.includes(r)?check('open','打开',r.open):ready.includes(r)&&!done?check('send','发送',r.send,!!input.error):''}</div>
        ${url(r)}${error(r.error)}
        ${r.saved||r.candidate?btn('result',r.candidate?'核对并保存':'已保存 · 查看摘要','secondary'):
          `${input?`<small>${r.same?'可复用 · ':r.old?'需确认更新 · ':''}${coverage[input.mode]} · ${num(input.chars)} 字</small>
            ${error(input.error)}${btn('preview','核对正文','secondary')}`:entry(r)}
          <div class="row wrap">${r.old?btn('result','查看摘要'):''}${btn('manual','粘贴摘录')}</div>`}
      </div>`;
    }).join('')}
    ${closed.length?btn('open','打开 '+open.length+' 页并提取',ready.length?'secondary':'primary',!open.length):''}
    ${done?(failed.length?btn('retry','仅重试生成失败的 '+failed.length+' 页','primary'):'')+
      (ready.length?btn('list','返回发送清单','secondary'):''):ready.length?controls(s,chosen):''}`;
}

export function view(s) {
  const r=s.row;
  const back=s.screen==='manual'?'取消摘录':s.screen==='context'?'返回要点':
    s.batch && ['preview','result'].includes(s.screen)?'返回清单':'返回资料集';
  if (s.busy) return box(`<strong role="status">${esc(s.busy)}</strong><p>停止后不再继续。服务已收到的请求仍可能计费。</p>${btn('stop','停止','secondary')}`);
  let content;
  switch (s.screen) {
    case 'permission':
      content=box(`<h1>允许提取网页正文？</h1><p>仅提取这次选中的网页。内容先在本机预览，点生成后才发送给你配置的 AI 服务。</p>
        <small>浏览器授权会保留，随时可在扩展设置里撤销。未打开网页需要另行确认访问。</small>
        ${btn('allow','允许并提取','primary')}${btn('skip',s.batch?'逐页粘贴摘录':'粘贴摘录','secondary')}`);
      break;
    case 'manual':
      content=heading(r)+box(`<label>手动摘录<textarea rows="10" id="read-paste" placeholder="仅粘贴允许使用的文字">${esc(r.paragraphs?selection(r).text:'')}</textarea></label>
        <small>将明确标记为手动摘录。不会自动发送。</small>${btn('paste','预览摘录','primary')}`);
      break;
    case 'preview':content=preview(s,r);break;
    case 'result':content=result(s,r);break;
    case 'context':
      content=heading(r)+box(`<strong>本次提取 · ${s.focus}</strong>${r.paragraphs.filter(p=>p.on).map(p=>
        `<div class="lib-note ${p.id===s.focus?'lib-summary':''}" id="ctx-${p.id}">${p.id}　${esc(p.text)}</div>`).join('')}${btn('back','返回要点','secondary')}`);
      break;
    default:content=checklist(s);
  }
  return `<div class="row between">${btn('back','‹ '+back)}<small class="truncate">${esc(s.record.collection.name)}</small></div>${error(s.message)}${content}`;
}
