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
    const req = indexedDB.open('tabstitch-collections', 2);
    req.onupgradeneeded = event => {
      if (event.oldVersion < 1) req.result.createObjectStore('collections',{keyPath:'collection.id'}).createIndex('name','key',{unique:true});
      req.result.createObjectStore('readings');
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

export async function listCollections(withReadings=false) {
  const db = await open();
  return new Promise((resolve,reject) => {
    const tx = db.transaction(withReadings ? ['collections','readings'] : 'collections');
    const req = tx.objectStore('collections').getAll();
    const results = withReadings && tx.objectStore('readings').getAll();
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      if (results) {
        const byId = new Map(req.result.map(r=>[r.collection.id,r]));
        for (const {collectionId,itemId,result} of results.result) {
          const record = byId.get(collectionId);
          if (record) (record.readings ??= {})[itemId] = result;
        }
      }
      resolve(req.result.sort((a,b) => Date.parse(b.collection.updatedAt) - Date.parse(a.collection.updatedAt)));
    };
  });
}

// Avoid reloading unrelated collections and their summaries for each queued page.
export async function checkReading(id,item,version) {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['collections','readings']);
    const source=tx.objectStore('collections').get(id);
    const old=tx.objectStore('readings').get([id,item.id]);
    tx.onabort=()=>reject(tx.error);
    tx.oncomplete=()=>{
      if (!source.result?.items.some(i=>i.id===item.id && i.url===item.url) ||
          old.result?.result.version!==version) reject(new Error('资料已更新或被删除，请返回后重新检查。'));
      else resolve();
    };
  });
}

// Compare only the targeted results: unrelated note edits must not discard an AI response.
export async function updateReadings(record, items, result=null) {
  const db = await open(), id = record.collection.id;
  return new Promise((resolve,reject) => {
    const tx = db.transaction(['collections','readings'],'readwrite');
    const store = tx.objectStore('readings'), read = tx.objectStore('collections').get(id);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(new Error(tx.error ? '本机写入失败，请检查可用空间后重试。' : '另一窗口已修改或删除资料，未覆盖。请返回后重新检查。'));
    read.onsuccess = () => {
      const urls = new Map(read.result?.items.map(i=>[i.id,i.url]));
      if (items.some(i=>urls.get(i.id)!==i.url)) return tx.abort();
      for (const item of items) {
        const key = [id,item.id], old = store.get(key);
        old.onsuccess = () => {
          if (old.result?.result.version !== record.readings?.[item.id]?.version) return tx.abort();
          if (result) store.put({collectionId:id,itemId:item.id,result},key);
          else store.delete(key);
        };
      }
    };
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
    const tx = db.transaction(['collections','readings'],'readwrite');
    const readings = tx.objectStore('readings');
    const store = tx.objectStore('collections');
    const write = () => {
      for (const record of records) {
        const id = record.collection.id;
        const read = store.get(id);
        read.onsuccess = () => {
          if ((read.result?.revision ?? 0) !== record.revision) return tx.abort();
          const kept = new Map(remove ? [] : record.items.map(i=>[i.id,i.url]));
          for (const item of read.result?.items || []) {
            if (kept.get(item.id)!==item.url) readings.delete([id,item.id]);
          }
          if (remove) store.delete(id);
          else {
            const {collection,items} = record;
            store.put({collection,items, revision:record.revision+1, key:nameKey(collection.name)});
            // Only a new collection may install results from an enhanced backup.
            if (!read.result) for (const [itemId,result] of Object.entries(record.readings || {})) {
              if (!kept.has(itemId)) return tx.abort();
              readings.add({collectionId:id,itemId,result},[id,itemId]);
            }
          }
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
