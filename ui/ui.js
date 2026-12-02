'use strict';
(() => {
  const api = window.forgeUI;
  const $ = (s) => document.querySelector(s);
  const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    forward: svg('<path d="M9 5l7 7-7 7"/>'),
    reload: svg('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>'),
    stop: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    star: svg('<path d="M12 3.6l2.5 5.3 5.8.8-4.2 4.1 1 5.8-5.1-2.7-5.1 2.7 1-5.8-4.2-4.1 5.8-.8z"/>'),
    menu: svg('<circle cx="12" cy="5.5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="18.5" r="1.2"/>'),
    download: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
    spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    warn: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.1"/>'),
    globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
    doc: svg('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>'),
    shield: svg('<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/>'),
    sound: svg('<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 9a4 4 0 0 1 0 6"/>'),
    mute: svg('<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9l4 6M21 9l-4 6"/>'),
    file: svg('<path d="M6 3h8l4 4v14H6z"/>'),
  };

  const state = { tabs: [], activeId: null, askOpen: false, isPrivate: false, bookmarked: false, hasKey: false, downloads: { active: 0, total: 0 } };
  const el = {
    tabs: $('#tabs'), newtab: $('#newtab'), back: $('#back'), forward: $('#forward'), reload: $('#reload'),
    omni: $('#omni'), url: $('#url'), secure: $('#secure'), shield: $('#shield'), star: $('#star'), ask: $('#ask'),
    downloads: $('#downloads'), menu: $('#menu'), progress: $('#progress'),
  };
  el.newtab.innerHTML = ICON.plus;
  el.back.innerHTML = ICON.back; el.forward.innerHTML = ICON.forward; el.reload.innerHTML = ICON.reload;
  el.star.innerHTML = ICON.star; el.menu.innerHTML = ICON.menu; el.downloads.innerHTML = ICON.download + '<span class="dot"></span>';
  el.ask.querySelector('.ic').innerHTML = ICON.spark;

  const rectOf = (node) => { const r = node.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
  const active = () => state.tabs.find((t) => t.id === state.activeId);
  let editing = false;
  let sugg = { list: [], sel: -1 };

  // ------------------------------------------------------------ tabs
  const tabNodes = new Map();
  function makeTab(t) {
    const n = document.createElement('div');
    n.className = 'tab'; n.setAttribute('role', 'tab'); n.tabIndex = 0; n.draggable = true;
    n.innerHTML = '<span class="fav"></span><span class="title"></span><span class="snd"></span><button class="x" tabindex="-1" aria-label="Close tab"></button>';
    n.querySelector('.x').innerHTML = ICON.close;
    n.addEventListener('mousedown', (e) => {
      if (e.button === 1) { e.preventDefault(); api.closeTab(n._id); }
      else if (e.button === 0 && !e.target.closest('.x')) api.activate(n._id);
    });
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); api.activate(n._id); } });
    n.querySelector('.x').addEventListener('click', (e) => { e.stopPropagation(); api.closeTab(n._id); });
    n.addEventListener('contextmenu', (e) => { e.preventDefault(); api.tabMenu(n._id); });
    n.addEventListener('dragstart', (e) => { n.classList.add('dragging'); e.dataTransfer.setData('text/plain', String(n._id)); e.dataTransfer.effectAllowed = 'move'; });
    n.addEventListener('dragend', () => { n.classList.remove('dragging'); document.querySelectorAll('.dropbefore').forEach((x) => x.classList.remove('dropbefore')); });
    n.addEventListener('dragover', (e) => { e.preventDefault(); n.classList.add('dropbefore'); });
    n.addEventListener('dragleave', () => n.classList.remove('dropbefore'));
    n.addEventListener('drop', (e) => {
      e.preventDefault(); n.classList.remove('dropbefore');
      const id = Number(e.dataTransfer.getData('text/plain'));
      const to = state.tabs.findIndex((x) => x.id === n._id);
      const from = state.tabs.findIndex((x) => x.id === id);
      if (id && to >= 0 && from !== to) api.moveTab(id, from < to ? to - 1 : to);
    });
    return n;
  }
  function paintTab(n, t) {
    n._id = t.id;
    n.classList.toggle('active', t.id === state.activeId);
    n.setAttribute('aria-selected', String(t.id === state.activeId));
    n.title = t.title;
    const fav = n.querySelector('.fav');
    const key = t.loading ? 'spin' : (t.favicon || (t.internal ? 'forge' : 'doc'));
    if (fav._key !== key) {
      fav._key = key;
      if (t.loading) fav.innerHTML = '<span class="spin"></span>';
      else if (t.favicon) { fav.innerHTML = ''; const img = new Image(); img.src = t.favicon; img.alt = ''; img.onerror = () => { fav.innerHTML = ICON.doc; }; fav.appendChild(img); }
      else fav.innerHTML = t.internal ? '<img src="../assets/logo.svg" alt="">' : ICON.doc;
    }
    n.querySelector('.title').textContent = t.title;
    const snd = n.querySelector('.snd');
    snd.innerHTML = t.muted ? ICON.mute : (t.audible ? ICON.sound : '');
  }
  function renderTabs() {
    const seen = new Set();
    let prev = null;
    for (const t of state.tabs) {
      let n = tabNodes.get(t.id);
      if (!n) { n = makeTab(t); tabNodes.set(t.id, n); }
      paintTab(n, t);
      seen.add(t.id);
      const want = prev ? prev.nextSibling : el.tabs.firstChild;
      if (n !== want) el.tabs.insertBefore(n, want);
      prev = n;
    }
    for (const [id, n] of tabNodes) if (!seen.has(id)) { n.remove(); tabNodes.delete(id); }
  }

  // ------------------------------------------------------------ toolbar
  const view = $('#urlview');
  function paintView(u) {
    el.url.classList.toggle('hasview', !!u);
    if (!u) { view.innerHTML = ''; return; }
    let host = ''; let rest = '';
    try {
      const x = new URL(u);
      if (/^https?:$/.test(x.protocol)) {
        host = x.host.replace(/^www\./, '');
        rest = (x.protocol === 'http:' ? ' · http' : '') + (x.pathname === '/' ? '' : x.pathname) + x.search;
      } else { host = u; }
    } catch (_) { host = u; }
    view.innerHTML = '<span class="host"></span><span class="rest"></span>';
    view.firstChild.textContent = host; view.lastChild.textContent = rest;
  }
  function prettyUrl(u) {
    if (!u || /^forge:\/\/newtab\/?$/.test(u)) return '';
    return u.replace(/^forge:\/\/([a-z]+)\/$/, 'forge://$1');
  }
  function renderToolbar() {
    const t = active();
    document.body.classList.toggle('private', state.isPrivate);
    el.back.disabled = !(t && t.canGoBack); el.forward.disabled = !(t && t.canGoForward);
    el.reload.innerHTML = t && t.loading ? ICON.stop : ICON.reload;
    el.reload.title = t && t.loading ? 'Stop loading (Esc)' : 'Reload (Ctrl+R)';
    el.reload.setAttribute('aria-label', t && t.loading ? 'Stop loading' : 'Reload');
    el.progress.classList.toggle('on', !!(t && t.loading));
    if (!editing && document.activeElement !== el.url) el.url.value = prettyUrl(t ? t.url : '');
    paintView(prettyUrl(t ? t.url : ''));
    const u = t ? t.url : '';
    let ic = ICON.globe; let cls = ''; let tip = '';
    if (/^https:/i.test(u)) { ic = ICON.lock; cls = 'good'; tip = 'Connection is secure'; }
    else if (/^http:/i.test(u)) { ic = ICON.warn; cls = 'bad'; tip = 'Not secure: this page is not encrypted'; }
    else if (/^forge:/i.test(u) || !u) { ic = '<img src="../assets/logo.svg" width="16" height="16" alt="">'; tip = 'Forge Browser page'; }
    else if (/^file:/i.test(u)) { ic = ICON.file; tip = 'Local file'; }
    el.secure.className = 'secure ' + cls; el.secure.innerHTML = ic; el.secure.title = tip;
    el.star.classList.toggle('on', state.bookmarked);
    el.star.title = state.bookmarked ? 'Remove bookmark (Ctrl+D)' : 'Bookmark this page (Ctrl+D)';
    el.star.hidden = !u || /^forge:/i.test(u);
    const b = t ? t.blocked : 0;
    el.shield.hidden = !b;
    if (b) { const changed = el.shield.dataset.n !== String(b); el.shield.dataset.n = String(b); if (changed) { el.shield.classList.remove('bump'); void el.shield.offsetWidth; el.shield.classList.add('bump'); } el.shield.innerHTML = ICON.shield + '<span>' + b + '</span>'; el.shield.title = b + ' tracker' + (b === 1 ? '' : 's') + ' blocked on this page'; }
    el.ask.classList.toggle('on', state.askOpen);
    el.downloads.hidden = !state.downloads.total;
    el.downloads.querySelector('.dot').style.display = state.downloads.active ? 'block' : 'none';
    document.body.classList.toggle('fullscreen', !!state.fullscreen);
  }

  function applyTheme(t) {
    const key = JSON.stringify(t); if (key === applyTheme.last) return; applyTheme.last = key;
    const r = document.documentElement;
    for (const [k, v] of Object.entries(t.vars)) r.style.setProperty(k, v);
    r.style.colorScheme = t.colorScheme; r.dataset.fx = t.fx; r.dataset.font = t.serif ? 'serif' : 'sans';
  }
  api.on('state', (s) => {
    Object.assign(state, s);
    document.body.classList.add(s.platform === 'darwin' ? 'mac' : (s.platform === 'win32' ? 'win' : 'linux'));
    document.body.classList.toggle('sysbar', !!s.systemBar);
    document.body.classList.toggle('compact', s.layout === 'compact');
    if (s.theme) applyTheme(s.theme);
    el.url.placeholder = `Search ${s.engine} or enter address`;
    renderTabs(); renderToolbar();
  });
  api.on('focus-omnibox', () => { el.url.focus(); el.url.select(); });
  api.on('escape', () => { if (document.activeElement === el.url) { el.url.blur(); editing = false; renderToolbar(); } });
  api.on('blur-omnibox', () => { editing = false; el.url.blur(); renderToolbar(); });
  api.on('open-find', () => api.openFind(rectOf(el.omni.parentElement)));
  api.on('open-downloads', () => api.openDownloads(rectOf(el.omni.parentElement)));

  // ------------------------------------------------------------ address bar
  let suggestTimer;
  const closeSuggest = () => { sugg = { list: [], sel: -1 }; el.url.setAttribute('aria-expanded', 'false'); api.hidePopups(); };
  let justFocused = false;
  el.url.addEventListener('focus', () => { editing = true; justFocused = true; el.url.select(); });
  el.url.addEventListener('mouseup', (e) => { if (justFocused) { e.preventDefault(); justFocused = false; } });
  el.url.addEventListener('blur', () => { setTimeout(() => { if (document.activeElement === el.url) return; editing = false; renderToolbar(); }, 120); });
  el.url.addEventListener('input', () => {
    clearTimeout(suggestTimer);
    const text = el.url.value;
    if (!text.trim()) { closeSuggest(); return; }
    suggestTimer = setTimeout(async () => {
      const list = await api.suggest(text, rectOf(el.omni));
      sugg = { list, sel: -1 };
      el.url.setAttribute('aria-expanded', list.length ? 'true' : 'false');
    }, 30);
  });
  el.url.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!sugg.list.length) return;
      e.preventDefault();
      const n = sugg.list.length;
      sugg.sel = e.key === 'ArrowDown' ? (sugg.sel + 1) % n : (sugg.sel - 1 + n) % n;
      api.suggestSelect(sugg.sel);
    } else if (e.key === 'Escape') {
      closeSuggest(); el.url.blur(); editing = false; renderToolbar();
    }
  });
  el.omni.addEventListener('submit', (e) => {
    e.preventDefault();
    const pick = sugg.sel >= 0 ? sugg.list[sugg.sel] : null;
    const text = pick ? pick.url : el.url.value;
    clearTimeout(suggestTimer);
    closeSuggest(); api.navigate(text);
    el.url.blur(); editing = false;
  });

  // ------------------------------------------------------------ buttons
  el.newtab.addEventListener('click', () => { api.newTab(); el.url.focus(); });
  el.back.addEventListener('click', () => api.back());
  el.forward.addEventListener('click', () => api.forward());
  el.reload.addEventListener('click', (e) => { const t = active(); if (t && t.loading) api.stop(); else api.reload(e.shiftKey); });
  el.star.addEventListener('click', () => api.toggleBookmark());
  el.ask.addEventListener('click', () => api.toggleAsk());
  el.menu.addEventListener('click', () => api.openMenu(rectOf(el.menu)));
  el.downloads.addEventListener('click', () => api.openDownloads(rectOf(el.downloads)));
  el.tabs.addEventListener('dblclick', () => {});
  document.querySelector('.strip-fill').addEventListener('dblclick', () => api.newTab());
  // a click anywhere else on the toolbar closes open popups (menu, suggestions, find)
  document.addEventListener('mousedown', (e) => { if (!e.target.closest('#omni, #menu, #downloads')) api.hidePopups(); }, true);
  api.ready();
})();
