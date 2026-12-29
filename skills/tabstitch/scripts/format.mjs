// Shared by the offline extension and the standalone Skill. No browser or Node imports.
export const FORMAT = 'tabstitch.collection';
export const LIMIT = 10 * 1024 * 1024;
export const newId = prefix => prefix + '_' + crypto.randomUUID().replaceAll('-', '');
export const nameKey = name => name.trim().normalize('NFC').toLowerCase();
export const serialize = value => JSON.stringify(value, null, 2);
export const timestamp = () => new Date().toISOString();

export function webURL(input) {
  if (typeof input !== 'string' || input.length > 8192 || !/^https?:\/\/[^/\\\s]/i.test(input.trim())
      || /[\u0000-\u001f\u007f\\]/.test(input.trim()) || /@/.test(input.trim().split(/[/?#]/)[2])) return null;
  try {
    const url = new URL(input.trim());
    return !url.username && !url.password && url.hostname ? url : null;
  } catch { return null; }
}

function check(ok, path, message = '无效') {
  if (!ok) throw new Error(`${path} · ${message}`);
}
function fields(obj, path, allowed) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj), path, '应为对象');
  for (const key of Object.keys(obj)) check(allowed.includes(key), path + '.' + key, '不允许此字段');
}
function string(val, path, max, required = false) {
  check(typeof val === 'string' && (!required || val.trim()) && [...val].length <= max &&
    !val.includes('\0'), path, `${required ? '请填写，' : ''}最多 ${max} 字`);
}
function dates(obj, path, first) {
  for (const key of [first, 'updatedAt']) {
    const s = obj[key];
    check(typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(s)
      && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,19) === s.slice(0,19), path + '.' + key, '时间无效');
  }
  check(Date.parse(obj[first]) <= Date.parse(obj.updatedAt), path, '更新时间过早');
}
export function validateFile(file, purpose) {
  fields(file, 'file', ['format','schemaVersion','purpose','scope','exportedAt','collection','items']);
  check(file.format === FORMAT && file.schemaVersion === 1, 'format / schemaVersion', '不支持此文件或版本');
  check(['backup','research'].includes(file.purpose) && file.purpose === purpose, 'purpose',
    purpose === 'backup' ? '仅可恢复完整 JSON 备份，研究文件不能用于恢复' : '请改用「导出给 AI」，请勿提交完整备份');
  const backup = purpose === 'backup', c = file.collection;
  check(file.scope === 'full' || (!backup && file.scope === 'selection'), 'scope');
  dates({createdAt:file.exportedAt, updatedAt:file.exportedAt}, 'exportedAt', 'createdAt');
  fields(c, 'collection', ['id','name','goal', ...(backup ? ['createdAt','updatedAt'] : [])]);
  check(typeof c.id === 'string' && /^c_[a-f0-9]{32}$/.test(c.id), 'collection.id');
  if (backup || 'name' in c) string(c.name, 'collection.name', 80, true);
  if (backup || 'goal' in c) string(c.goal, 'collection.goal', 500);
  if (backup) dates(c, 'collection', 'createdAt');
  check(Array.isArray(file.items) && (backup || file.items.length) && file.items.length <= 2000, 'items', '单集最多 2000 页，研究文件不能为空');
  const ids = new Set(), urls = new Set();
  for (const [i, item] of file.items.entries()) {
    const path = `items[${i}]`;
    fields(item, path, ['id','title','url','note', ...(backup ? ['addedAt','updatedAt'] : ['host'])]);
    check(typeof item.id === 'string' && /^i_[a-f0-9]{32}$/.test(item.id) && !ids.has(item.id), path+'.id', '编号无效或重复');
    ids.add(item.id);
    string(item.title, path+'.title', 300, true);
    if (backup || 'note' in item) string(item.note, path+'.note', 2000);
    if (backup) dates(item, path, 'addedAt');
    else {
      string(item.host, path+'.host', 255, true);
      check(webURL('https://' + item.host)?.hostname === item.host, path+'.host');
    }
    if (backup || 'url' in item) {
      const u = webURL(item.url);
      check(u && item.url === item.url.trim(), path+'.url', '仅支持不含账号密码的 HTTP(S) 完整网址');
      check(backup || item.host === u.hostname, path+'.host', '主机名不一致');
      check(!urls.has(u.href), path+'.url', '重复网址');
      urls.add(u.href);
    }
  }
  check(new TextEncoder().encode(serialize(file)).length <= LIMIT, 'file', '文件超过 10 MiB，请分集');
  return file;
}

export function backupOf({collection,items}) {
  return validateFile({format:FORMAT,schemaVersion:1,purpose:'backup',scope:'full',exportedAt:timestamp(),collection,items}, 'backup');
}

// Construct a fresh projection. Never spread a saved record into an AI export.
export function researchOf({collection:c, items}, {scope='selection', name, goal, include, urls, notes}) {
  return validateFile({
    format:FORMAT, schemaVersion:1, purpose:'research', scope, exportedAt:timestamp(),
    collection:{id:c.id, ...(name && {name:c.name}), ...(goal && {goal:c.goal})},
    items:items.filter(i => include.has(i.id)).map(i => ({
      id:i.id, title:urls.has(i.id) ? i.title : i.title.replace(/https?:\/\/\S+/gi,webURL(i.url).hostname),
      host:webURL(i.url).hostname,
      ...(urls.has(i.id) && {url:i.url}), ...(notes.has(i.id) && i.note && {note:i.note})
    }))
  }, 'research');
}

export function md(value) {
  return value.replace(/\s+/g,' ').replace(/([\\`*_{}\[\]<>()#+.!|~\-])/g,'\\$1');
}
export function link(title, url) {
  const u = webURL(url);
  return u ? `[${md(title)}](<${u.href.replace(/[<>]/g,encodeURIComponent)}>)` : md(title);
}
export function markdown({collection:c,items}, notes=false) {
  return ['# ' + md(c.name), '', ...(c.goal ? [md(c.goal),''] : []),
    ...items.map(i => '- ' + link(i.title,i.url) + (notes && i.note ? ' — ' + md(i.note) : '')), ''].join('\n');
}
