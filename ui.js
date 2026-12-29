export const $ = id => document.getElementById(id);
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g,
  char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

const shapes = {
  move: 'M13 5h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6M3 12h13m-5-5 5 5-5 5',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  export: 'M12 15V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  ungroup: 'M3 4h7v7H3zM14 13h7v7h-7zM15 4h5v5M4 15v5h5',
  library: 'M3 4h4v16H3zM10 4h3v16h-3zM15 5l4-1 3 15-4 1z',
  bookmark: 'M5 4q0-1 1-1h12q1 0 1 1v17l-7-5-7 5zM9 9h6m-3-3v6',
  back: 'M10 5l-7 7 7 7M3 12h18',
  plus: 'M5 12h14M12 5v14',
  undo: 'M9 5 3 11l6 6M3 11h11q6 0 7 8',
  refresh: 'M20 10a8 8 0 1 0-.6 6M20 4v6h-6',
  settings: 'M10 3h4l.6 2.3 2.3 1.3 2.3-.6 2 3.5-1.7 1.7v2.5l1.7 1.7-2 3.4-2.3-.6-2.3 1.3L14 22h-4l-.6-2.5-2.3-1.3-2.3.6-2-3.4 1.7-1.7v-2.5L2.8 9.5l2-3.5 2.3.6 2.3-1.3ZM15.3 12.5a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0',
  tabs: 'M8 7V5q0-2 2-2h9q2 0 2 2v9q0 2-2 2h-2M5 8h9q2 0 2 2v9q0 2-2 2H5q-2 0-2-2v-9q0-2 2-2M3 12h13',
  spark: 'M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4ZM19 2v6m-3-3h6',
  checklist: 'M9 5H6q-2 0-2 2v12q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-3M9 3h6v4H9zM8 14l3 3 5-6',
  check: 'M4 12l5 5L20 6',
  right: 'M9 5l7 7-7 7',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  import: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  edit: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  x: 'M6 6l12 12M6 18 18 6',
  window: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M3 9h18'
};
export const icon = key => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${shapes[key]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
document.querySelectorAll('[data-dismiss]').forEach(el => el.onclick = () => el.closest('dialog').close());

let timer;
export function notify(message, error = false) {
  const area = $('status-area');
  area.textContent = message;
  area.classList.toggle('error', error);
  area.showPopover();
  clearTimeout(timer);
  timer = setTimeout(() => area.hidePopover(), error ? 5500 : 2800);
}

export function ask(title, content, submit, danger = false) {
  const box = $('dialog');
  box.innerHTML = `<form method="dialog" class="stack">
    <h1 id="dialog-title">${escapeHtml(title)}</h1>${content}
    <div class="row">
      <button value="cancel" type="button" class="secondary grow" autofocus>取消</button>
      <button value="ok" class="${danger ? 'destructive' : 'primary'} grow">${escapeHtml(submit)}</button>
    </div></form>`;
  box.returnValue = '';
  box.querySelector('[value="cancel"]').onclick = () => box.close();
  box.showModal();
  return new Promise(resolve => {
    box.onclose = () => resolve(box.returnValue === 'ok' ? new FormData(box.querySelector('form')) : null);
  });
}
