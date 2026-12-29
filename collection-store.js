import { backupOf, nameKey, newId, timestamp, webURL } from './skills/tabstitch/scripts/format.mjs';

export function fresh(name, goal='', source=null) {
  const now = timestamp(), saved = source?.collection;
  return {
    collection:{id:newId('c'), name:name.trim(), goal,
      createdAt:saved?.createdAt ?? now, updatedAt:saved?.name === name.trim() ? saved.updatedAt : now},
    items:source?.items.map(item => ({...item,id:newId('i')})) ?? [], revision:0
  };
}

export function classify(items, candidates) {
  const saved = new Set(items.map(i => webURL(i.url).href)), seen = new Set();
  return candidates.map(page => {
    const url = webURL(page.url);
    const reason = page.incognito ? '隐私窗口' : !url ? '不支持' : seen.has(url.href) ? '本批重复'
      : saved.has(url.href) ? '已有' : '';
    if (url && !page.incognito) seen.add(url.href);
    return {page,reason};
  });
}

export function appendPages(record, pages) {
  const now = timestamp();
  for (const {page,reason} of classify(record.items,pages)) {
    if (reason) continue;
    record.items.push({id:newId('i'),title:page.title?.trim() || webURL(page.url).hostname,
      url:page.url.trim(),note:'',addedAt:now,updatedAt:now});
  }
  record.collection.updatedAt = now;
}

// One record per bounded collection keeps its metadata, ordered items and revision atomic.
let connection;
function open() {
  if (!connection) connection = new Promise((resolve,reject) => {
    const req = indexedDB.open('tabstitch-collections', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('collections',{keyPath:'collection.id'}).createIndex('name','key',{unique:true});
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); connection = null; };
      db.onclose = () => { connection = null; };
      resolve(db);
    };
    req.onerror = () => { connection = null; reject(req.error); };
  });
  return connection;
}

export async function listCollections() {
  const db = await open();
  return new Promise((resolve,reject) => {
    const req = db.transaction('collections').objectStore('collections').getAll();
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result.sort((a,b) => Date.parse(b.collection.updatedAt) - Date.parse(a.collection.updatedAt)));
  });
}

export async function save(record, remove=false) {
  await saveBatch([record],{remove});
  return record.collection.id;
}

// Imported folders share one transaction. A stale destination aborts every write.
export async function saveBatch(records,{remove=false,snapshot}={}) {
  if (!records.length) return;
  if (!remove) for (const record of records) backupOf(record);
  const db = await open();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('collections','readwrite');
    const store = tx.objectStore('collections');
    const write = () => {
      for (const record of records) {
        const id = record.collection.id;
        const read = store.get(id);
        read.onsuccess = () => {
          if ((read.result?.revision ?? 0) !== record.revision) return tx.abort();
          if (remove) store.delete(id);
          else store.put({...record, revision:record.revision+1, key:nameKey(record.collection.name)});
        };
      }
    };
    if (snapshot) {
      const revisions = new Map(snapshot.map(r=>[r.collection.id,r.revision]));
      const all = store.getAll();
      all.onsuccess = () => {
        if (all.result.length !== revisions.size ||
          all.result.some(r=>revisions.get(r.collection.id)!==r.revision)) return tx.abort();
        write();
      };
    } else write();
    tx.oncomplete = () => resolve();
    tx.onabort = () => {
      const messages = {ConstraintError:'资料集名称已存在，请换一个名称或追加到已有资料集。',
        QuotaExceededError:'本机空间不足，请先备份资料并释放空间。'};
      reject(new Error(tx.error ? messages[tx.error.name] || '写入失败，请重试。' : '另一窗口已更新或删除资料集，请重新载入后检查。'));
    };
  });
}
