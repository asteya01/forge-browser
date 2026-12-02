'use strict';
const path = require('path');
const {
  BrowserWindow, WebContentsView, Menu, clipboard, shell, dialog, nativeTheme, app,
} = require('electron');
const { resolveInput, hostOf, ENGINES } = require('./urls');

const TAB_H = 42;           // height of the tab strip (also the height of the window buttons)
const TOOLBAR_H = 48;
const CHROME_H = TAB_H + TOOLBAR_H;
const ASK_W = 380;
const isMac = process.platform === 'darwin';
const PRELOAD_PAGE = path.join(__dirname, '..', 'preload', 'page.js');
const PRELOAD_UI = path.join(__dirname, '..', 'preload', 'ui.js');
const PRELOAD_POPUP = path.join(__dirname, '..', 'preload', 'popup.js');

const overlayColors = (t) => ({ color: t.vars['--bg0'], symbolColor: t.vars['--text'] });

let nextTabId = 1;

class Tab {
  constructor(win, url, ctx) {
    this.id = nextTabId++;
    this.win = win;
    this.ctx = ctx;
    this.url = url;
    this.errorUrl = null;      // set while an error page is showing
    this.title = '';
    this.favicon = '';
    this.loading = false;
    this.blocked = 0;
    this.upgraded = new Set();
    this.view = new WebContentsView({
      webPreferences: {
        session: win.session, preload: PRELOAD_PAGE, contextIsolation: true, sandbox: true,
        nodeIntegration: false, spellcheck: true, backgroundThrottling: true,
      },
    });
    this.view.setBackgroundColor('#ffffff');
    this.wc = this.view.webContents;
    this.bind();
  }

  get internal() { return /^forge:\/\//.test(this.url || ''); }

  snapshot() {
    const wc = this.wc;
    const nav = wc.navigationHistory;
    return {
      id: this.id, title: this.title || this.defaultTitle(), url: this.errorUrl || this.url, favicon: this.favicon,
      loading: this.loading, canGoBack: nav.canGoBack(), canGoForward: nav.canGoForward(),
      audible: wc.isCurrentlyAudible(), muted: wc.audioMuted, zoom: wc.getZoomFactor(), blocked: this.ctx.blockedFor(this.wc.id),
      internal: this.internal && !this.errorUrl,
    };
  }

  defaultTitle() {
    if (this.url === 'forge://newtab') return 'New tab';
    return this.url ? (hostOf(this.url) || this.url) : 'New tab';
  }

  bind() {
    const wc = this.wc;
    const changed = () => this.win.queueState();
    wc.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) { this.ctx.blockedFor(wc.id, true); this.favicon = ''; } });
    wc.on('did-start-loading', () => { this.loading = true; changed(); });
    wc.on('did-stop-loading', () => { this.loading = false; changed(); });
    wc.on('page-title-updated', (_e, title) => {
      this.title = title;
      if (!this.win.isPrivate && !this.internal && !this.errorUrl) this.ctx.history.setTitle(this.url, title);
      changed();
    });
    wc.on('page-favicon-updated', (_e, icons) => { this.favicon = /^forge:/.test(wc.getURL()) ? '' : (icons[0] || ''); if (this.favicon && !this.win.isPrivate && this.ctx.history.setIcon) this.ctx.history.setIcon(wc.getURL(), this.favicon); changed(); });
    const nav = (_e, url, _a, _b, isMain) => {
      if (isMain === false) return;
      if (/^forge:\/\/error/.test(url)) return;
      this.errorUrl = null;
      this.url = url;
      if (!/^forge:\/\//.test(url) && !this.win.isPrivate && /^https?:/.test(url)) this.ctx.history.visit(url, this.title);
      this.win.onNavigated(this);
      changed();
    };
    wc.on('did-navigate', nav);
    wc.on('did-navigate-in-page', (e, url, isMain) => { if (isMain) nav(e, url, 0, 0, true); });
    wc.on('did-fail-load', (_e, code, desc, failedUrl, isMain) => {
      if (!isMain || code === -3 || /^forge:/.test(failedUrl)) return;
      this.errorUrl = failedUrl;
      const wasUpgrade = this.upgraded.has(failedUrl);
      const q = new URLSearchParams({ code: String(code), desc, url: failedUrl, kind: wasUpgrade ? 'https' : 'net' });
      wc.loadURL('forge://error?' + q.toString()).catch(() => {});
      changed();
    });
    wc.on('render-process-gone', (_e, d) => {
      this.errorUrl = this.url;
      const q = new URLSearchParams({ code: '0', desc: 'The page crashed (' + d.reason + ').', url: this.url, kind: 'crash' });
      wc.loadURL('forge://error?' + q.toString()).catch(() => {});
    });
    wc.on('audio-state-changed', changed);
    wc.on('zoom-changed', changed);
    wc.on('enter-html-full-screen', () => this.win.setHtmlFullscreen(true));
    wc.on('leave-html-full-screen', () => this.win.setHtmlFullscreen(false));
    wc.on('focus', () => this.win.hidePopups());
    wc.on('before-input-event', (e, input) => { if (this.win.handleKey(input)) e.preventDefault(); });
    wc.on('found-in-page', (_e, r) => this.win.sendFindResult(r));
    wc.on('context-menu', (_e, params) => this.win.contextMenu(this, params));
    wc.setWindowOpenHandler(({ url, disposition, features }) => {
      if (/^forge:/i.test(url) && !this.internal) return { action: 'deny' };
      if (disposition === 'background-tab' || disposition === 'foreground-tab' || (disposition === 'new-window' && !features)) {
        this.win.openTab(url, { background: disposition === 'background-tab' });
        return { action: 'deny' };
      }
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#ffffff' } };
    });
    // Websites may not send people to the browser's own pages (forge://), which can change settings.
    const guard = (e, url) => { if (/^forge:/i.test(url) && !this.internal) e.preventDefault(); };
    wc.on('will-navigate', guard);
    wc.on('will-redirect', guard);
    wc.on('page-title-updated', () => this.win.updateWindowTitle());
  }

  load(url) {
    this.errorUrl = null;
    this.url = url;
    if (/^https?:\/\//.test(url)) this.upgraded.delete(url);
    this.wc.loadURL(url).catch((e) => { if (!/ERR_ABORTED/.test(String(e))) console.error('load failed', e.message); });
  }

  destroy() {
    try { this.win.win.contentView.removeChildView(this.view); } catch (_) { /* already gone */ }
    try { this.wc.close(); } catch (_) { /* ignore */ }
  }
}

class BrowserWindowManager {
  constructor(ctx, { isPrivate = false, firstUrl } = {}) {
    this.ctx = ctx;
    this.isPrivate = isPrivate;
    this.tabs = [];
    this.activeId = null;
    this.closed = [];            // recently closed tabs
    this.askOpen = false;
    this.htmlFullscreen = false;
    this.popups = new Map();     // kind -> popup view
    this.lastHidden = {};
    this.activePopup = null;
    this.stateTimer = null;
    this.session = ctx.getSession(isPrivate);
    this.systemBar = process.platform === 'linux' && ctx.settings().systemTitleBar !== false;
    this.win = new BrowserWindow({
      icon: path.join(__dirname, '..', 'assets', 'icon.png'),
      width: 1280, height: 820, minWidth: 560, minHeight: 420,
      show: false, backgroundColor: ctx.themeInfo().vars['--bg0'], title: 'Forge Browser',
      icon: path.join(__dirname, '..', 'assets', 'icon.png'),
      // Linux: use the desktop's own title bar by default so its window buttons and theme are respected.
      ...(this.systemBar ? {} : { titleBarStyle: 'hidden' }),
      ...(this.systemBar ? {} : (isMac ? { trafficLightPosition: { x: 14, y: 13 } } : { titleBarOverlay: { ...overlayColors(ctx.themeInfo()), height: TAB_H } })),
      webPreferences: { preload: PRELOAD_UI, contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    this.wc = this.win.webContents;
    this.wc.on('before-input-event', (e, input) => { if (this.handleKey(input)) e.preventDefault(); });
    this.ask = new WebContentsView({
      webPreferences: { session: this.session, preload: PRELOAD_PAGE, contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    this.ask.webContents.on('before-input-event', (e, input) => { if (this.handleKey(input)) e.preventDefault(); });
    this.ask.setVisible(false);
    this.win.contentView.addChildView(this.ask);
    this.ask.webContents.loadURL('forge://ask');

    this.win.on('resize', () => { this.layout(); this.hidePopups(); });
    this.win.on('move', () => this.hidePopups());
    this.win.on('blur', () => this.hidePopups());
    this.win.on('closed', () => this.dispose());
    this.win.once('ready-to-show', () => this.win.show());
    this.win.on('enter-full-screen', () => this.queueState());
    this.win.on('leave-full-screen', () => this.queueState());
    this.win.on('maximize', () => this.queueState());
    this.win.on('unmaximize', () => this.queueState());
    this.wc.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));
    this.wc.once('did-finish-load', () => {
      this.getPopup('suggest');   // created early so it can show without disturbing typing
      this.openTab(firstUrl || this.ctx.homepage(), { select: true });
    });
  }

  // ---------------------------------------------------------------- tabs
  get active() { return this.tabs.find((t) => t.id === this.activeId) || null; }

  openTab(url, { background = false, select = !background, index } = {}) {
    const tab = new Tab(this, url, this.ctx);
    if (typeof index === 'number') this.tabs.splice(index, 0, tab); else this.tabs.push(tab);
    this.win.contentView.addChildView(tab.view);
    this.raisePopups();
    tab.view.setVisible(false);
    tab.load(url);
    if (select) this.activate(tab.id);
    this.queueState();
    return tab;
  }

  activate(id) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    this.hidePopups();
    this.activeId = id;
    for (const t of this.tabs) t.view.setVisible(t.id === id);
    // keep the Ask panel above the page
    this.win.contentView.addChildView(this.ask);
    this.layout();
    if (!this.askOpen && tab.url !== 'forge://newtab') tab.wc.focus();
    this.updateWindowTitle();
    this.queueState();
  }

  closeTab(id) {
    const i = this.tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    const tab = this.tabs[i];
    if (!tab.internal && tab.url && !this.isPrivate) this.closed.push({ url: tab.errorUrl || tab.url, index: i });
    if (this.closed.length > 20) this.closed.shift();
    this.tabs.splice(i, 1);
    this.ctx.dropBlocked(tab.wc.id);
    tab.destroy();
    if (!this.tabs.length) { this.win.close(); return; }
    if (this.activeId === id) this.activate(this.tabs[Math.min(i, this.tabs.length - 1)].id);
    else this.queueState();
  }

  reopenClosed() {
    const c = this.closed.pop();
    if (c) this.openTab(c.url, { index: Math.min(c.index, this.tabs.length) });
  }

  moveTab(id, toIndex) {
    const i = this.tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    const [t] = this.tabs.splice(i, 1);
    this.tabs.splice(Math.max(0, Math.min(toIndex, this.tabs.length)), 0, t);
    this.queueState();
  }

  nextTab(dir) {
    if (this.tabs.length < 2) return;
    const i = this.tabs.findIndex((t) => t.id === this.activeId);
    this.activate(this.tabs[(i + dir + this.tabs.length) % this.tabs.length].id);
  }

  navigate(text) {
    const tab = this.active;
    if (!tab) return;
    const { url } = resolveInput(text, this.ctx.settings().searchEngine);
    this.ctx.allowHttpOnce(url);
    tab.load(url);
    if (tab.internal) tab.wc.focus();
  }

  // ---------------------------------------------------------------- layout
  layout() {
    const b = this.win.getContentBounds();
    const W = b.width; const H = b.height;
    const top = this.htmlFullscreen ? 0 : CHROME_H;
    const askW = this.askOpen && !this.htmlFullscreen ? Math.min(ASK_W, Math.floor(W * 0.6)) : 0;
    const tab = this.active;
    for (const t of this.tabs) {
      if (t === tab) t.view.setBounds({ x: 0, y: top, width: W - askW, height: Math.max(0, H - top) });
    }
    this.ask.setVisible(askW > 0);
    this.ask.setBounds({ x: W - askW, y: top, width: askW, height: Math.max(0, H - top) });
  }

  setHtmlFullscreen(on) {
    this.htmlFullscreen = on;
    this.win.setFullScreen(on);
    this.layout();
  }

  toggleAsk(force) {
    this.askOpen = typeof force === 'boolean' ? force : !this.askOpen;
    this.layout();
    if (this.askOpen) this.ask.webContents.focus(); else this.active?.wc.focus();
    this.ask.webContents.send('ask:visible', this.askOpen);
    this.queueState();
  }

  // ---------------------------------------------------------------- state for the toolbar
  queueState() {
    clearTimeout(this.stateTimer);
    this.stateTimer = setTimeout(() => this.sendState(), 16);
  }

  sendState() {
    if (this.win.isDestroyed()) return;
    const tab = this.active;
    const snap = this.tabs.map((t) => t.snapshot());
    const url = tab ? (tab.errorUrl || tab.url) : '';
    this.wc.send('ui:state', {
      tabs: snap, activeId: this.activeId, askOpen: this.askOpen, isPrivate: this.isPrivate,
      bookmarked: !!this.ctx.bookmarkFor(url), fullscreen: this.win.isFullScreen(),
      downloads: this.ctx.downloadSummary(), platform: process.platform, systemBar: this.systemBar,
      engine: ENGINES[this.ctx.settings().searchEngine]?.name || 'DuckDuckGo',
      theme: this.ctx.themeInfo(),
      blockedTotal: this.ctx.settings().trackersBlockedTotal, layout: this.ctx.settings().layout,
      hasKey: this.ctx.hasAskKey(),
    });
  }

  onNavigated(tab) {
    if (tab.id === this.activeId) this.updateWindowTitle();
    this.hidePopups('suggest');
  }

  updateWindowTitle() {
    const t = this.active;
    this.win.setTitle((t && t.title ? t.title + ' - ' : '') + 'Forge Browser' + (this.isPrivate ? ' (Private)' : ''));
  }

  // live theme updates for open forge:// pages (new tab, settings, Ask panel...)
  pushThemeToPages(t) {
    const targets = [this.ask.webContents, ...this.tabs.map((x) => x.wc)];
    for (const wc of targets) { try { if (!wc.isDestroyed() && /^forge:\/\//.test(wc.getURL())) wc.send('theme', t); } catch (_) { /* gone */ } }
  }

  applyTheme() {
    const ti = this.ctx.themeInfo();
    this.win.setBackgroundColor(ti.vars['--bg0']);
    if (!isMac && !this.systemBar && this.win.setTitleBarOverlay) this.win.setTitleBarOverlay({ ...overlayColors(ti), height: TAB_H });
  }

  // ---------------------------------------------------------------- popups (menus, suggestions, find)
  // Popups are views inside this window (not separate windows), so they never steal keyboard focus from the
  // address bar, never flash, and work the same on every desktop and window manager.
  getPopup(kind) {
    let p = this.popups.get(kind);
    if (p && !p.isDestroyed()) return p;
    const view = new WebContentsView({ webPreferences: { preload: PRELOAD_POPUP, contextIsolation: true, sandbox: true, nodeIntegration: false } });
    view.setBackgroundColor('#00000000');
    if (view.setBorderRadius) view.setBorderRadius(10);
    view.setVisible(false);
    this.win.contentView.addChildView(view);
    const wc = view.webContents;
    wc.loadFile(path.join(__dirname, '..', 'ui', 'popup.html'), { search: new URLSearchParams({ kind }).toString() });
    const mgr = this;
    p = {
      kind, view, webContents: wc, visible: false,
      ready: new Promise((res) => wc.once('did-finish-load', res)),
      isDestroyed: () => wc.isDestroyed(),
      isVisible() { return this.visible; },
      hide() {
        if (!this.visible) return;
        const hadFocus = wc.isFocused();
        this.visible = false; view.setVisible(false); mgr.lastHidden[kind] = Date.now();
        // keyboard shortcuts must keep working after a popup closes
        if (hadFocus && !mgr.win.isDestroyed()) { if (mgr.active) mgr.active.wc.focus(); else mgr.wc.focus(); }
      },
    };
    wc.on('blur', () => { if (kind === 'menu' || kind === 'downloads') this.hidePopups(); });
    wc.on('before-input-event', (e, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape') { this.hidePopups(); this.active?.wc.focus(); e.preventDefault(); }
    });
    this.popups.set(kind, p);
    return p;
  }

  // Keeps popup views above the page views (a view added later is drawn on top).
  raisePopups() {
    for (const p of this.popups.values()) if (!p.isDestroyed()) this.win.contentView.addChildView(p.view);
  }

  // True when a click on a popup's own button should only close it (it was open, or just closed by losing focus).
  togglesClosed(kind) {
    const p = this.popups.get(kind);
    if (p && !p.isDestroyed() && p.isVisible()) { this.hidePopups(); return true; }
    return Date.now() - (this.lastHidden[kind] || 0) < 250;
  }

  async showPopup(kind, { x, y, width, height, data, focus = true }) {
    this.hidePopups(kind);
    const p = this.getPopup(kind);
    await p.ready;
    if (p.isDestroyed()) return;
    const cb = this.win.getContentBounds();
    width = Math.round(Math.min(width, cb.width - 16));
    x = Math.round(Math.max(8, Math.min(x, cb.width - width - 8)));
    height = Math.round(Math.max(40, Math.min(height, cb.height - y - 8)));
    p.view.setBounds({ x, y: Math.round(y), width, height });
    p.webContents.send('popup:data', { kind, data, theme: this.ctx.themeInfo() });
    p.view.setVisible(true);
    p.visible = true;
    // a popup that shows while you type must not take the keyboard away from the address bar
    if (kind !== 'suggest' && focus) p.webContents.focus(); else this.wc.focus();
    this.activePopup = kind;
  }

  updatePopup(kind, { height, data }) {
    const p = this.popups.get(kind);
    if (!p || p.isDestroyed() || !p.isVisible()) return;
    if (height) { const b = p.view.getBounds(); p.view.setBounds({ ...b, height: Math.round(height) }); }
    if (data !== undefined) p.webContents.send('popup:data', { kind, data, theme: this.ctx.themeInfo() });
  }

  hidePopups(except) {
    for (const [k, p] of this.popups) {
      if (k === except || p.isDestroyed()) continue;
      p.hide();
    }
    if (!except) this.activePopup = null;
  }

  // ---------------------------------------------------------------- find in page
  find(text, opts = {}) {
    const t = this.active;
    if (!t) return;
    if (!text) { t.wc.stopFindInPage('clearSelection'); this.sendFindResult({ matches: 0, activeMatchOrdinal: 0 }); return; }
    t.wc.findInPage(text, { forward: opts.forward !== false, findNext: !!opts.findNext, matchCase: false });
  }

  sendFindResult(r) {
    const p = this.popups.get('find');
    if (p && !p.isDestroyed()) p.webContents.send('popup:find-result', { matches: r.matches, ordinal: r.activeMatchOrdinal });
  }

  stopFind() {
    this.active?.wc.stopFindInPage('clearSelection');
  }

  // ---------------------------------------------------------------- keyboard shortcuts
  handleKey(input) {
    if (input.type !== 'keyDown') return false;
    const mod = isMac ? input.meta : input.control;
    const k = input.key;
    const lower = k.length === 1 ? k.toLowerCase() : k;
    const shift = input.shift; const alt = input.alt;
    const tab = this.active;
    if (k === 'F12' || (mod && shift && lower === 'i' && !isMac) || (isMac && input.meta && alt && lower === 'i')) { tab?.wc.toggleDevTools(); return true; }
    if (k === 'F5' || (mod && lower === 'r' && !shift)) { this.reload(false); return true; }
    if ((mod && shift && lower === 'r') || (mod && k === 'F5')) { this.reload(true); return true; }
    if (k === 'Escape') {
      if (this.activePopup) { this.hidePopups(); this.wc.send('ui:escape'); return true; }
      if (tab && tab.loading) { tab.wc.stop(); return true; }
      return false;
    }
    if (!mod && !(alt && (k === 'ArrowLeft' || k === 'ArrowRight'))) return false;
    if (alt && k === 'ArrowLeft') { this.goBack(); return true; }
    if (alt && k === 'ArrowRight') { this.goForward(); return true; }
    if (mod && !shift && !alt) {
      switch (lower) {
        case 't': this.openTab('forge://newtab'); this.wc.focus(); this.wc.send('ui:focus-omnibox'); return true;
        case 'w': if (tab) this.closeTab(tab.id); return true;
        case 'l': case 'k': this.wc.focus(); this.wc.send('ui:focus-omnibox'); return true;
        case 'd': this.toggleBookmark(); return true;
        case 'f': this.wc.send('ui:open-find'); return true;
        case 'h': this.openInternal('forge://history'); return true;
        case 'j': this.wc.send('ui:open-downloads'); return true;
        case 'p': tab?.wc.print(); return true;
        case ',': this.openInternal('forge://settings'); return true;
        case 'n': this.ctx.openWindow({ private: false }); return true;
        case '=': case '+': this.zoom(1); return true;
        case '-': case '_': this.zoom(-1); return true;
        case '0': this.zoom(0); return true;
        case '[': this.goBack(); return true;
        case ']': this.goForward(); return true;
        case 'Tab': this.nextTab(1); return true;
        case 'PageDown': this.nextTab(1); return true;
        case 'PageUp': this.nextTab(-1); return true;
        default: break;
      }
      if (/^[1-9]$/.test(lower)) {
        const n = Number(lower);
        const target = n === 9 ? this.tabs[this.tabs.length - 1] : this.tabs[n - 1];
        if (target) this.activate(target.id);
        return true;
      }
    }
    if (mod && shift && !alt) {
      switch (lower) {
        case 't': this.reopenClosed(); return true;
        case 'n': this.ctx.openWindow({ private: true }); return true;
        case 'a': this.toggleAsk(); return true;
        case 'delete': case 'Delete': this.openInternal('forge://settings#data'); return true;
        case 'tab': case 'Tab': this.nextTab(-1); return true;
        default: break;
      }
    }
    if (input.control && !isMac && k === 'Tab') { this.nextTab(shift ? -1 : 1); return true; }
    return false;
  }

  // ---------------------------------------------------------------- actions
  openInternal(url) {
    const t = this.active;
    if (t && t.url === 'forge://newtab' && !t.errorUrl) t.load(url); else this.openTab(url);
  }
  goBack() { const t = this.active; if (t && t.wc.navigationHistory.canGoBack()) t.wc.navigationHistory.goBack(); }
  goForward() { const t = this.active; if (t && t.wc.navigationHistory.canGoForward()) t.wc.navigationHistory.goForward(); }
  reload(hard) {
    const t = this.active;
    if (!t) return;
    if (t.errorUrl) { t.load(t.errorUrl); return; }
    if (hard) t.wc.reloadIgnoringCache(); else t.wc.reload();
  }
  zoom(dir) {
    const t = this.active;
    if (!t) return;
    const steps = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
    const cur = t.wc.getZoomFactor();
    if (dir === 0) t.wc.setZoomFactor(1);
    else {
      let i = steps.findIndex((s) => s >= cur - 0.001);
      if (i < 0) i = steps.length - 1;
      i = Math.max(0, Math.min(steps.length - 1, i + dir));
      t.wc.setZoomFactor(steps[i]);
    }
    this.queueState();
  }
  toggleBookmark() {
    const t = this.active;
    if (!t) return;
    const url = t.errorUrl || t.url;
    if (/^forge:/.test(url)) return;
    const existing = this.ctx.bookmarkFor(url);
    if (existing) this.ctx.removeBookmark(existing.id); else this.ctx.addBookmark({ url, title: t.title || url });
    this.queueState();
  }

  async pageContext() {
    const t = this.active;
    if (!t || t.internal) return { title: '', url: '', text: '' };
    let text = ''; let selection = '';
    try {
      text = await t.wc.executeJavaScript('document.body ? document.body.innerText : ""', true);
      selection = await t.wc.executeJavaScript('String(window.getSelection())', true);
    } catch (_) { /* page not ready */ }
    return { title: t.title, url: t.errorUrl || t.url, text: String(text).replace(/\n{3,}/g, '\n\n').slice(0, 24000), selection: String(selection).slice(0, 2000) };
  }

  // ---------------------------------------------------------------- right-click menu on pages
  contextMenu(tab, p) {
    const items = [];
    const wc = tab.wc;
    const sel = (p.selectionText || '').trim();
    if (p.linkURL) {
      items.push({ label: 'Open link in new tab', click: () => this.openTab(p.linkURL, { background: true }) });
      items.push({ label: 'Open link in new private window', click: () => this.ctx.openWindow({ private: true, url: p.linkURL }) });
      items.push({ label: 'Copy link address', click: () => clipboard.writeText(p.linkURL) });
      items.push({ type: 'separator' });
    }
    if (p.mediaType === 'image' && p.srcURL) {
      items.push({ label: 'Open image in new tab', click: () => this.openTab(p.srcURL) });
      items.push({ label: 'Copy image address', click: () => clipboard.writeText(p.srcURL) });
      items.push({ label: 'Save image as...', click: () => wc.downloadURL(p.srcURL) });
      items.push({ type: 'separator' });
    }
    if (p.isEditable) {
      items.push({ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
      if (p.misspelledWord && p.dictionarySuggestions.length) {
        items.unshift({ type: 'separator' });
        for (const s of p.dictionarySuggestions.slice(0, 4).reverse()) items.unshift({ label: s, click: () => wc.replaceMisspelling(s) });
      }
    } else if (sel) {
      items.push({ role: 'copy' });
      const short = sel.length > 28 ? sel.slice(0, 28) + '...' : sel;
      const engine = ENGINES[this.ctx.settings().searchEngine]?.name || 'the web';
      items.push({ label: `Search ${engine} for "${short}"`, click: () => this.openTab(resolveInput('? ' + sel, this.ctx.settings().searchEngine).url) });
      items.push({ label: 'Ask Forge about this', click: () => { this.toggleAsk(true); this.ask.webContents.send('ask:prefill', { text: 'Explain this: ' + sel.slice(0, 600) }); } });
      items.push({ type: 'separator' });
    }
    if (!p.isEditable && !sel && !p.linkURL) {
      items.push({ label: 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => this.goBack() });
      items.push({ label: 'Forward', enabled: wc.navigationHistory.canGoForward(), click: () => this.goForward() });
      items.push({ label: 'Reload', click: () => this.reload(false) });
      items.push({ type: 'separator' });
      items.push({ label: 'Ask Forge about this page', enabled: !tab.internal, click: () => { this.toggleAsk(true); } });
      items.push({ label: 'Save page as...', enabled: !tab.internal, click: () => wc.savePage(path.join(app.getPath('downloads'), (tab.title || 'page').replace(/[\\/:*?"<>|]/g, '_') + '.html'), 'HTMLComplete').catch(() => {}) });
      items.push({ label: 'Print...', click: () => wc.print() });
    }
    items.push({ type: 'separator' });
    items.push({ label: 'Inspect', click: () => { wc.inspectElement(p.x, p.y); if (wc.isDevToolsOpened()) wc.devToolsWebContents?.focus(); } });
    const clean = items.filter((it, i, a) => !(it.type === 'separator' && (i === 0 || a[i - 1].type === 'separator' || i === a.length - 1)));
    Menu.buildFromTemplate(clean).popup({ window: this.win });
  }

  dispose() {
    clearTimeout(this.stateTimer);
    for (const p of this.popups.values()) if (!p.isDestroyed()) p.webContents.close();
    for (const t of this.tabs) this.ctx.dropBlocked(t.wc.id);
    this.ctx.windowClosed(this);
  }
}

module.exports = { BrowserWindowManager, CHROME_H, TAB_H, TOOLBAR_H, ASK_W };
