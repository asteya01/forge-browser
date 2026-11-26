'use strict';
(() => {
  const kind = new URLSearchParams(location.search).get('kind');
  const root = document.getElementById('root');
  const P = window.forgePopup;
  const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    tab: svg('<path d="M4 7h16v12H4z"/><path d="M4 7l2-3h5l2 3"/>'),
    win: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/>'),
    priv: svg('<path d="M4 11c1-4 3-6 8-6s7 2 8 6"/><circle cx="8" cy="15" r="2.5"/><circle cx="16" cy="15" r="2.5"/><path d="M10.5 15h3"/>'),
    star: svg('<path d="M12 3.6l2.5 5.3 5.8.8-4.2 4.1 1 5.8-5.1-2.7-5.1 2.7 1-5.8-4.2-4.1 5.8-.8z"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    dl: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
    cog: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'),
    find: svg('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.3-4.3"/>'),
    print: svg('<path d="M7 9V3h10v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>'),
    code: svg('<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>'),
    spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.1"/>'),
    out: svg('<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>'),
    globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
    search: svg('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.3-4.3"/>'),
    up: svg('<path d="M6 14l6-6 6 6"/>'), down: svg('<path d="M6 10l6 6 6-6"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    shield: svg('<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
    zoom: svg('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.3-4.3M11 8v6M8 11h6"/>'),
    minus: svg('<path d="M5 12h14"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let data = null;

  function menu(d) {
    const mod = d.mac ? '⌘' : 'Ctrl+';
    const item = (a, ic, label, key) => `<button class="mi" data-a="${a}">${I[ic]}<span>${label}</span>${key ? `<span class="k">${key}</span>` : ''}</button>`;
    const n = (x) => Number(x || 0).toLocaleString();
    root.innerHTML = `<div class="menu" role="menu">
      <div class="shieldcard"><div class="ico">${I.shield}</div><div><b>${d.page ? n(d.page) + ' tracker' + (d.page === 1 ? '' : 's') + ' blocked here' : 'Protection is on'}</b><span>${n(d.blocked)} blocked in total, ${n(d.upgraded)} upgraded to HTTPS</span></div></div>
      ${item('new-tab', 'tab', 'New tab', mod + 'T')}
      ${item('new-window', 'win', 'New window', mod + 'N')}
      ${item('private-window', 'priv', 'New private window', mod + 'Shift+N')}
      <div class="sep"></div>
      ${item('ask', 'spark', 'Ask about this page', mod + 'Shift+A')}
      ${item('bookmarks', 'star', 'Bookmarks', '')}
      ${item('history', 'clock', 'History', mod + 'H')}
      ${item('downloads', 'dl', 'Downloads', mod + 'J')}
      <div class="sep"></div>
      <div class="zoom"><span class="l">${I.zoom}Zoom</span><button class="zbtn" data-a="zoom-out" aria-label="Zoom out">${I.minus}</button><button class="zbtn v" data-a="zoom-reset" title="Reset zoom">${d.zoom}%</button><button class="zbtn" data-a="zoom-in" aria-label="Zoom in">${I.plus}</button></div>
      ${item('find', 'find', 'Find in page', mod + 'F')}
      ${item('print', 'print', 'Print', mod + 'P')}
      ${item('devtools', 'code', 'Developer tools', 'F12')}
      <div class="sep"></div>
      ${item('settings', 'cog', 'Settings', mod + ',')}
      ${item('about', 'info', 'About Forge Browser', '')}
      ${d.isPrivate ? '<div class="priv">Private window: history and cookies are discarded when you close it.</div>' : ''}
    </div>`;
    root.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => P.action('menu', b.dataset.a)));
    const first = root.querySelector('.mi'); if (first) first.focus();
  }
  document.addEventListener('keydown', (e) => {
    if (kind !== 'menu') return;
    const items = [...root.querySelectorAll('.mi')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (items[i + 1] || items[0]).focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (items[i - 1] || items[items.length - 1]).focus(); }
  });

  let sel = -1; let list = [];
  const hi = (t, q) => {
    const e = esc(t); const w = (q || '').trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length)[0];
    if (!w) return e;
    const i = t.toLowerCase().indexOf(w.toLowerCase()); if (i < 0) return e;
    return esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + w.length)) + '</mark>' + esc(t.slice(i + w.length));
  };
  function suggest(d) {
    list = d.list; sel = d.selected ?? -1;
    root.innerHTML = '<div class="sug" role="listbox"></div>';
    const box = root.firstChild;
    list.forEach((s, i) => {
      const ic = s.kind === 'search' ? I.search : (s.kind === 'bookmark' ? I.star : (s.kind === 'history' ? I.clock : I.globe));
      const tile = s.icon ? `<img src="${esc(s.icon)}" alt="">` : ic;
      const tag = { bookmark: 'Bookmark', history: 'History', search: 'Search', go: 'Open' }[s.kind] || '';
      const n = document.createElement('div');
      n.className = 'si'; n.setAttribute('role', 'option'); n.dataset.i = i;
      n.innerHTML = `<span class="tile">${tile}</span><span class="t">${s.kind === 'search' || s.kind === 'go' ? esc(s.title) : hi(s.title, d.q)}</span>${s.kind === 'search' || s.kind === 'go' ? '' : `<span class="u">${esc(s.url.replace(/^https?:\/\//, ''))}</span>`}<span class="tag">${tag}</span>`;
      n.addEventListener('mousedown', (e) => { e.preventDefault(); P.action('suggest', 'go', { url: s.url }); });
      const im = n.querySelector('img'); if (im) im.addEventListener('error', () => { im.parentNode.innerHTML = ic; });
      box.appendChild(n);
    });
    paintSel();
  }
  function paintSel() { root.querySelectorAll('.si').forEach((n, i) => n.classList.toggle('sel', i === sel)); }
  P.onSelect((i) => { sel = i; paintSel(); });

  function find() {
    root.innerHTML = `<div class="find"><input type="text" placeholder="Find in page" aria-label="Find in page" spellcheck="false"><span class="n"></span>
      <button class="ib" data-d="prev" aria-label="Previous match">${I.up}</button><button class="ib" data-d="next" aria-label="Next match">${I.down}</button><button class="ib" data-d="close" aria-label="Close">${I.x}</button></div>`;
    const inp = root.querySelector('input'); const n = root.querySelector('.n');
    inp.focus();
    let last = '';
    inp.addEventListener('input', () => { last = inp.value; P.action('find', 'find', { text: inp.value, forward: true, findNext: false }); if (!inp.value) n.textContent = ''; });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); P.action('find', 'find', { text: inp.value, forward: !e.shiftKey, findNext: true }); }
      if (e.key === 'Escape') P.action('find', 'close');
    });
    root.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => {
      const d = b.dataset.d;
      if (d === 'close') return P.action('find', 'close');
      if (inp.value) P.action('find', 'find', { text: inp.value, forward: d === 'next', findNext: true });
    }));
    P.onFindResult((r) => { n.textContent = inp.value ? (r.matches ? `${r.ordinal}/${r.matches}` : 'No results') : ''; });
  }

  const fmt = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : b > 1e3 ? Math.round(b / 1e3) + ' KB' : b + ' B');
  function downloads(list) {
    const rows = list.length ? list.map((d) => {
      const pct = d.total > 0 ? Math.round(d.received / d.total * 100) : 0;
      const st = d.state === 'progressing' ? `${fmt(d.received)}${d.total > 0 ? ' of ' + fmt(d.total) : ''}` : d.state === 'completed' ? fmt(d.received) : d.state === 'cancelled' ? 'Cancelled' : 'Failed';
      const acts = d.state === 'completed' ? `<button data-a="open" data-id="${d.id}">Open</button><button data-a="show" data-id="${d.id}">Show in folder</button>`
        : d.state === 'progressing' ? `<button data-a="cancel" data-id="${d.id}">Cancel</button>` : '';
      return `<div class="di"><div class="row"><span class="nm">${esc(d.name)}</span><span class="st">${st}</span></div>${d.state === 'progressing' ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}<div class="acts">${acts}</div></div>`;
    }).join('') : '<div class="empty">Files you download appear here.</div>';
    root.innerHTML = `<div class="dl"><h2>Downloads<button data-a="clear">Clear list</button></h2><div class="list">${rows}</div></div>`;
    root.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => P.action('downloads', b.dataset.a, { id: b.dataset.id })));
  }

  const applyTheme = (t) => {
    if (!t) return; const r = document.documentElement;
    for (const [k, v] of Object.entries(t.vars)) r.style.setProperty(k, v);
    r.style.colorScheme = t.colorScheme; r.dataset.fx = t.fx;
  };
  P.onData((m) => {
    if (m.kind !== kind) return;
    applyTheme(m.theme);
    data = m.data;
    if (kind === 'menu') menu(data);
    else if (kind === 'suggest') suggest(data);
    else if (kind === 'find') find();
    else if (kind === 'downloads') downloads(data);
  });
})();
