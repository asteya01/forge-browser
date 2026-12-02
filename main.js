'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const {
  app, BrowserWindow, Menu, protocol, net, session, ipcMain, nativeTheme, dialog, shell, safeStorage,
} = require('electron');

app.setName('Forge Browser');
if (process.platform === 'linux') app.setDesktopName('forge-browser.desktop');
if (process.platform === 'win32') app.setAppUserModelId('com.forgeline.browser');
if (process.env.FORGE_DEBUG_PORT) app.commandLine.appendSwitch('remote-debugging-port', process.env.FORGE_DEBUG_PORT);
if (process.env.FORGE_USER_DATA) app.setPath('userData', process.env.FORGE_USER_DATA);
if (process.env.FORGE_NO_GPU) app.disableHardwareAcceleration();
// smoother rendering: rasterize on the GPU when there is one, and use Wayland natively when the desktop runs it
app.commandLine.appendSwitch('enable-gpu-rasterization');
if (process.platform === 'linux') app.commandLine.appendSwitch('ozone-platform-hint', 'auto');

protocol.registerSchemesAsPrivileged([
  { scheme: 'forge', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

const { Stores } = require('./lib/store');
const { ENGINES, resolveInput, siteOf, hostOf, isPrivateHost } = require('./lib/urls');
const { isTrackerHost, count: BLOCKLIST_COUNT } = require('./lib/blocklist');
const { streamAnswer, listOllamaModels, PROVIDERS } = require('./lib/ask');
const { BrowserWindowManager } = require('./lib/window');
const THEMES = require('./lib/theme');

const isMac = process.platform === 'darwin';
const ROOT = __dirname;
let stores;
const windows = new Set();
function dayKey(t = Date.now()) { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function countToday() {
  const days = (stores.settings.data.trackerDays = stores.settings.data.trackerDays || {});
  const k = dayKey(); days[k] = (days[k] || 0) + 1;
  const keep = new Set(Array.from({ length: 14 }, (_, i) => dayKey(Date.now() - i * 864e5)));
  for (const d of Object.keys(days)) if (!keep.has(d)) delete days[d];
}
function blockedThisWeek() { const days = stores.settings.data.trackerDays || {}; let n = 0; for (let i = 0; i < 7; i++) n += days[dayKey(Date.now() - i * 864e5)] || 0; return n; }
const blocked = new Map();            // webContents id -> trackers blocked on the current page
const typedHttp = new Set();          // http:// addresses the user typed on purpose (not upgraded)
const allowedHttpHosts = new Set();   // hosts the user chose to open over http
const downloads = [];
let privateCount = 0;
let persistentSes = null;
const memKeys = {};                   // API keys kept in memory when the system keychain is unavailable
const asks = new Map();               // request id -> AbortController

// ------------------------------------------------------------------ Linux: make Forge a proper app
// Without a desktop entry the dock shows a generic gear. On every start we make sure the user has one that points at
// this copy of Forge, with its icon, so it can be found in the app menu and pinned to the dock.
function registerLinuxApp() {
  if (process.platform !== 'linux' || process.env.FORGE_NO_REGISTER) return;
  try {
    const os = require('os');
    const exe = process.execPath;
    if (/^\/(usr|opt)\//.test(exe) && fs.existsSync('/usr/share/applications/forge-browser.desktop')) return; // installed from the .deb
    const home = os.homedir();
    const appsDir = path.join(home, '.local/share/applications');
    const file = path.join(appsDir, 'forge-browser.desktop');
    const flags = process.argv.includes('--no-sandbox') ? ' --no-sandbox' : '';
    const q = (s) => `"${s.replace(/(["\\$`])/g, '\\$1')}"`;
    const exec = q(exe) + flags;
    const version = app.getVersion();
    const body = `[Desktop Entry]
Type=Application
Version=1.0
Name=Forge Browser
GenericName=Web Browser
Comment=Forge ahead. A fast, private browser with Ask built in.
Exec=${exec} %U
Icon=forge-browser
Terminal=false
StartupNotify=true
StartupWMClass=forge-browser
Categories=Network;WebBrowser;
MimeType=text/html;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
Actions=new-window;private-window;
X-Forge-Version=${version}
X-Forge-Exec=${exe}

[Desktop Action new-window]
Name=New Window
Exec=${exec} --new-window

[Desktop Action private-window]
Name=New Private Window
Exec=${exec} --private
`;
    let current = ''; try { current = fs.readFileSync(file, 'utf8'); } catch (_) { /* none yet */ }
    const iconFile = path.join(home, '.local/share/icons/hicolor/512x512/apps/forge-browser.png');
    if (current && !current.includes('X-Forge-Version') && fs.existsSync(iconFile)) return;   // made by install.sh: leave it
    if (current === body && fs.existsSync(iconFile)) return;
    fs.mkdirSync(appsDir, { recursive: true });
    fs.writeFileSync(file, body, { mode: 0o755 });
    const iconDir = path.join(ROOT, 'assets', 'icons');
    let sizes = []; try { sizes = fs.readdirSync(iconDir).map((f) => parseInt(f, 10)).filter((n) => n && n <= 512); } catch (_) { /* packaged without sizes */ }
    if (!sizes.length) sizes = [512];
    for (const size of sizes) {
      const d = path.join(home, `.local/share/icons/hicolor/${size}x${size}/apps`);
      fs.mkdirSync(d, { recursive: true });
      fs.copyFileSync(size === 512 && !fs.existsSync(path.join(iconDir, '512.png')) ? path.join(ROOT, 'assets', 'icon.png') : path.join(iconDir, size + '.png'), path.join(d, 'forge-browser.png'));
    }
    const { execFile } = require('child_process');
    execFile('update-desktop-database', ['-q', appsDir], { timeout: 8000 }, () => {});
    execFile('gtk-update-icon-cache', ['-q', '-t', '-f', path.join(home, '.local/share/icons/hicolor')], { timeout: 8000 }, () => {});
  } catch (e) { console.error('could not register the app entry:', e.message); }
}

// ------------------------------------------------------------------ theme
function migrateSettings() {
  const s = stores.settings.data;
  if (s.themePreset === undefined) {
    s.themePreset = s.theme === 'light' ? 'daylight' : (s.theme === 'system' ? 'auto' : 'forge');
    const map = { violet: '#8f7cff', azure: '#2f9bff', mint: '#22c997', rose: '#ff5c93', gold: '#f5b21a' };
    if (map[s.accent]) s.themeAccent = map[s.accent];
    stores.settings.save();
  }
}
function themeInfo() {
  const s = stores.settings.data;
  const sysDark = s.themePreset === 'auto' ? nativeTheme.shouldUseDarkColors : true;
  return THEMES.resolve(s, sysDark);
}
function themeStyleAttr(t) { return `data-fx="${t.fx}" data-font="${t.serif ? 'serif' : 'sans'}" style="color-scheme:${t.colorScheme};${Object.entries(t.vars).map(([k, v]) => `${k}:${v}`).join(';')}"`; }
function applyThemeEverywhere() {
  const t = themeInfo();
  nativeTheme.themeSource = stores.settings.data.themePreset === 'auto' ? 'system' : t.mode;
  for (const w of windows) { w.applyTheme(); w.queueState(); w.pushThemeToPages(t); }
}

// ------------------------------------------------------------------ helpers the window code uses
const ctx = {
  settings: () => stores.settings.data,
  theme: () => themeInfo().mode,
  themeInfo: () => themeInfo(),
  homepage: () => stores.settings.data.homepage || 'forge://newtab',
  history: {
    visit(url, title) {
      const h = stores.history.data;
      const i = h.findIndex((r) => r.url === url);
      if (i >= 0) { const [r] = h.splice(i, 1); r.time = Date.now(); r.visits = (r.visits || 1) + 1; if (title) r.title = title; h.unshift(r); }
      else h.unshift({ url, title: title || '', time: Date.now(), visits: 1 });
      if (h.length > 5000) h.length = 5000;
      stores.history.save();
    },
    setIcon(url, icon) {
      let o; try { o = new URL(url).origin; } catch (_) { return; }
      const h = stores.history.data;
      let changed = false;
      for (const r of h.slice(0, 40)) { if (r.url.startsWith(o) && r.icon !== icon) { r.icon = icon; changed = true; } }
      if (changed) stores.history.save();
    },
    setTitle(url, title) {
      const r = stores.history.data.find((x) => x.url === url);
      if (r && title) { r.title = title; stores.history.save(); }
    },
  },
  blockedFor(id, reset) { if (reset) blocked.set(id, 0); return blocked.get(id) || 0; },
  dropBlocked(id) { blocked.delete(id); },
  getSession(isPrivate) {
    if (!isPrivate) {
      if (!persistentSes) { persistentSes = session.fromPartition('persist:forge'); setupSession(persistentSes, false); }
      return persistentSes;
    }
    const ses = session.fromPartition('forge-private-' + (++privateCount) + '-' + Date.now());
    setupSession(ses, true);
    return ses;
  },
  allowHttpOnce(url) { if (/^http:/i.test(url)) typedHttp.add(url); },
  bookmarkFor(url) { return stores.bookmarks.data.find((b) => b.url === url) || null; },
  addBookmark({ url, title }) {
    stores.bookmarks.data.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), url, title: title || url, added: Date.now() });
    stores.bookmarks.save();
    refreshAll();
  },
  removeBookmark(id) {
    stores.bookmarks.data = stores.bookmarks.data.filter((b) => b.id !== id);
    stores.bookmarks.save();
    refreshAll();
  },
  downloadSummary() {
    const active = downloads.filter((d) => d.state === 'progressing').length;
    return { active, total: downloads.length };
  },
  hasAskKey: () => { const st = askStatus(); return !st.needsKey || st.hasKey; },
  openWindow({ private: priv = false, url } = {}) {
    const w = new BrowserWindowManager(ctx, { isPrivate: priv, firstUrl: url });
    windows.add(w);
    return w;
  },
  windowClosed(w) { windows.delete(w); },
};

function refreshAll() { for (const w of windows) w.queueState(); }
function managerFor(sender) {
  for (const w of windows) {
    if (w.wc.id === sender.id || w.ask.webContents.id === sender.id) return w;
    if (w.tabs.some((t) => t.wc.id === sender.id)) return w;
    for (const p of w.popups.values()) if (!p.isDestroyed() && p.webContents.id === sender.id) return w;
  }
  return null;
}
function fromUI(e) { const w = [...windows].find((x) => x.wc.id === e.sender.id); return w || null; }
function fromPopup(e) {
  for (const w of windows) for (const p of w.popups.values()) if (!p.isDestroyed() && p.webContents.id === e.sender.id) return w;
  return null;
}
function fromInternalPage(e) {
  const url = e.senderFrame ? e.senderFrame.url : '';
  if (!/^forge:\/\//.test(url)) return null;
  return managerFor(e.sender);
}

// ------------------------------------------------------------------ API key (kept encrypted when possible)
function provider() { const p = stores.settings.data.askProvider; return PROVIDERS[p] ? p : 'ollama'; }
function getAskKey(p = provider()) {
  if (process.env.FORGE_ASK_API_KEY) return process.env.FORGE_ASK_API_KEY;
  if (memKeys[p]) return memKeys[p];
  const enc = stores.secrets.data['askKey_' + p] || (p === 'anthropic' ? stores.secrets.data.askKey : null);
  if (enc && safeStorage.isEncryptionAvailable()) {
    try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch (_) { return null; }
  }
  return null;
}
function setAskKey(key, p = provider()) {
  key = String(key || '').trim();
  const slot = 'askKey_' + p;
  if (!key) { delete memKeys[p]; delete stores.secrets.data[slot]; if (p === 'anthropic') delete stores.secrets.data.askKey; stores.secrets.save(); return { stored: 'none' }; }
  if (safeStorage.isEncryptionAvailable()) {
    stores.secrets.data[slot] = safeStorage.encryptString(key).toString('base64');
    stores.secrets.save(); delete memKeys[p];
    return { stored: 'keychain' };
  }
  memKeys[p] = key;                   // never written to disk unencrypted
  return { stored: 'session' };
}
function askConfig() {
  const S = stores.settings.data; const p = provider();
  const cfg = {
    ollama: { baseUrl: S.askOllamaUrl, model: S.askOllamaModel },
    anthropic: { baseUrl: S.askBaseUrl, model: S.askModel },
    openai: { baseUrl: S.askOpenaiUrl, model: S.askOpenaiModel },
  }[p];
  return { provider: p, apiKey: getAskKey(p), ...cfg };
}
function askStatus() {
  const p = provider(); const cfg = askConfig();
  return { provider: p, label: PROVIDERS[p].label, model: cfg.model || (p === 'ollama' ? 'first installed model' : ''), needsKey: PROVIDERS[p].needsKey, hasKey: !!cfg.apiKey, storage: safeStorage.isEncryptionAvailable() ? 'keychain' : 'session' };
}

// ------------------------------------------------------------------ sessions: privacy rules, downloads, permissions
function internalFile(u) {
  const host = u.hostname;
  let base; let rel;
  if (host === 'assets') { base = path.join(ROOT, 'assets'); rel = decodeURIComponent(u.pathname); }
  else if (host === 'pages') { base = path.join(ROOT, 'pages'); rel = decodeURIComponent(u.pathname); }
  else if (/^[a-z]+$/.test(host)) { base = path.join(ROOT, 'pages'); rel = '/' + host + '.html'; }
  else return null;
  const file = path.normalize(path.join(base, rel));
  return file.startsWith(base + path.sep) ? file : null;
}

function uniquePath(dir, name) {
  const ext = path.extname(name); const stem = path.basename(name, ext);
  let p = path.join(dir, name); let n = 1;
  while (fs.existsSync(p)) p = path.join(dir, `${stem} (${n++})${ext}`);
  return p;
}

function setupSession(ses, isPrivate) {
  ses.setUserAgent(ses.getUserAgent().replace(/\sElectron\/\S+/, '').replace(/\sForge-?Browser\/\S+/i, ''));
  ses.protocol.handle('forge', (req) => {
    const reqUrl = new URL(req.url);
    if (reqUrl.hostname === 'userbg') {                     // the picture the user chose for the new tab
      const f = stores.settings.data.newtabBgFile;
      const full = f && /^newtab-bg\.(png|jpe?g|webp|gif|avif)$/i.test(f) ? path.join(app.getPath('userData'), f) : null;
      if (!full || !fs.existsSync(full)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(full).toString());
    }
    const file = internalFile(reqUrl);
    if (!file || !fs.existsSync(file)) return new Response('Not found', { status: 404 });
    if (file.endsWith('.html')) {
      // hand the page its theme before it paints, so there is no colour flash
      const html = fs.readFileSync(file, 'utf8').replace('<html ', `<html ${themeStyleAttr(themeInfo())} `);
      return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    return net.fetch(pathToFileURL(file).toString());
  });
  const S = () => stores.settings.data;
  const topUrl = (d) => { try { return d.webContents ? d.webContents.getURL() : (d.referrer || ''); } catch (_) { return ''; } };
  const thirdParty = (d) => {
    const top = hostOf(topUrl(d));
    if (!top) return false;
    return siteOf(hostOf(d.url)) !== siteOf(top);
  };

  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => {
    let u; try { u = new URL(d.url); } catch (_) { return cb({}); }
    if (S().httpsUpgrade && d.resourceType === 'mainFrame' && u.protocol === 'http:' && !isPrivateHost(u.hostname)
        && !typedHttp.has(d.url) && !allowedHttpHosts.has(u.hostname)) {
      u.protocol = 'https:';
      const target = u.toString();
      S().httpsUpgradedTotal = (S().httpsUpgradedTotal || 0) + 1; stores.settings.save();
      const mgr = d.webContents ? managerFor(d.webContents) : null;
      const tab = mgr && mgr.tabs.find((t) => t.wc.id === d.webContents.id);
      if (tab) tab.upgraded.add(target);
      return cb({ redirectURL: target });
    }
    if (S().blockTrackers && d.resourceType !== 'mainFrame' && isTrackerHost(u.hostname) && thirdParty(d)) {
      if (d.webContents) {
        blocked.set(d.webContents.id, (blocked.get(d.webContents.id) || 0) + 1);
        S().trackersBlockedTotal = (S().trackersBlockedTotal || 0) + 1;
        countToday();
        stores.settings.save();
        const mgr = managerFor(d.webContents); if (mgr) mgr.queueState();
      }
      return cb({ cancel: true });
    }
    return cb({});
  });

  ses.webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    const h = { ...d.requestHeaders };
    if (S().sendGpc) { h['Sec-GPC'] = '1'; h.DNT = '1'; }
    if (S().blockThirdPartyCookies && d.resourceType !== 'mainFrame' && thirdParty(d)) { delete h.Cookie; delete h.cookie; }
    cb({ requestHeaders: h });
  });

  ses.webRequest.onHeadersReceived({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    if (S().blockThirdPartyCookies && d.resourceType !== 'mainFrame' && thirdParty(d)) {
      const h = { ...d.responseHeaders };
      for (const k of Object.keys(h)) if (k.toLowerCase() === 'set-cookie') delete h[k];
      return cb({ responseHeaders: h });
    }
    return cb({});
  });

  const ALWAYS = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock', 'window-management', 'speaker-selection']);
  ses.setPermissionCheckHandler((_wc, permission) => ALWAYS.has(permission));
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    if (ALWAYS.has(permission)) return cb(true);
    if (!['media', 'geolocation', 'notifications', 'clipboard-read', 'display-capture'].includes(permission)) return cb(false);
    const mgr = managerFor(wc);
    const host = hostOf(details.requestingUrl || '') || 'This site';
    const what = { media: 'use your camera or microphone', geolocation: 'know your location', notifications: 'show notifications', 'clipboard-read': 'read your clipboard', 'display-capture': 'share your screen' }[permission];
    dialog.showMessageBox(mgr ? mgr.win : undefined, {
      type: 'question', buttons: ['Allow', 'Block'], defaultId: 1, cancelId: 1, title: 'Permission request',
      message: `${host} wants to ${what}.`, detail: 'You can change this later by reloading the page.',
    }).then((r) => cb(r.response === 0)).catch(() => cb(false));
  });

  ses.on('will-download', (_e, item) => {
    const dir = app.getPath('downloads');
    const target = uniquePath(dir, item.getFilename() || 'download');
    item.setSavePath(target);
    const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: path.basename(target), path: target, url: item.getURL(), total: item.getTotalBytes(), received: 0, state: 'progressing', time: Date.now(), item };
    downloads.unshift(rec);
    const push = () => { refreshAll(); for (const w of windows) w.updatePopup('downloads', { data: downloadList() }); };
    item.on('updated', (_ev, state) => { rec.received = item.getReceivedBytes(); rec.total = item.getTotalBytes(); if (state === 'interrupted') rec.state = 'interrupted'; push(); });
    item.once('done', (_ev, state) => { rec.state = state; rec.received = item.getReceivedBytes(); push(); });
    push();
  });
}

function downloadList() {
  return downloads.slice(0, 30).map((d) => ({ id: d.id, name: d.name, path: d.path, total: d.total, received: d.received, state: d.state }));
}

// ------------------------------------------------------------------ suggestions for the address bar
function suggestions(text) {
  const q = String(text || '').trim().toLowerCase();
  if (!q) return [];
  const toks = q.split(/\s+/);
  const out = [];
  const seen = new Set();
  const score = (title, url) => {
    const hay = (title + ' ' + url).toLowerCase();
    if (!toks.every((t) => hay.includes(t))) return -1;
    let s = 1;
    if (url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').startsWith(q)) s += 4;
    if ((title || '').toLowerCase().startsWith(q)) s += 2;
    return s;
  };
  for (const b of stores.bookmarks.data) {
    const s = score(b.title || '', b.url); if (s < 0 || seen.has(b.url)) continue;
    seen.add(b.url); out.push({ kind: 'bookmark', title: b.title || b.url, url: b.url, s: s + 3 });
  }
  for (const h of stores.history.data.slice(0, 1500)) {
    const s = score(h.title || '', h.url); if (s < 0 || seen.has(h.url)) continue;
    seen.add(h.url); out.push({ kind: 'history', title: h.title || h.url, url: h.url, s: s + Math.min(3, (h.visits || 1) / 4) });
  }
  out.sort((a, b) => b.s - a.s);
  const engine = ENGINES[stores.settings.data.searchEngine] || ENGINES.duckduckgo;
  const direct = resolveInput(text, stores.settings.data.searchEngine);
  const list = [];
  if (!direct.isSearch) list.push({ kind: 'go', title: 'Go to ' + text.trim(), url: direct.url });
  list.push({ kind: 'search', title: `Search ${engine.name} for "${text.trim()}"`, url: resolveInput('? ' + text.trim(), stores.settings.data.searchEngine).url });
  const iconFor = (u) => { let o; try { o = new URL(u).origin; } catch (_) { return ''; } const r = stores.history.data.find((x) => x.icon && x.url.startsWith(o)); return r ? r.icon : ''; };
  for (const o of out.slice(0, 6)) list.push({ kind: o.kind, title: o.title, url: o.url, icon: iconFor(o.url) });
  return list.slice(0, 8);
}

// ------------------------------------------------------------------ IPC: toolbar
function onUI(channel, fn) { ipcMain.on('ui:' + channel, (e, ...a) => { const w = fromUI(e); if (w) fn(w, ...a); }); }
onUI('ready', (w) => w.sendState());
onUI('new-tab', (w, url) => w.openTab(url || 'forge://newtab'));
onUI('close-tab', (w, id) => w.closeTab(id));
onUI('activate', (w, id) => w.activate(id));
onUI('move-tab', (w, { id, index }) => w.moveTab(id, index));
onUI('navigate', (w, text) => w.navigate(String(text || '')));
onUI('back', (w) => w.goBack());
onUI('forward', (w) => w.goForward());
onUI('reload', (w, hard) => w.reload(!!hard));
onUI('stop', (w) => w.active && w.active.wc.stop());
onUI('toggle-bookmark', (w) => w.toggleBookmark());
onUI('toggle-ask', (w) => w.toggleAsk());
onUI('hide-popups', (w) => w.hidePopups());
onUI('suggest-select', (w, i) => { const p = w.popups.get('suggest'); if (p && !p.isDestroyed()) p.webContents.send('popup:select', i); });
onUI('open-menu', (w, rect) => {
  if (w.togglesClosed('menu')) return;
  const t = w.active;
  w.showPopup('menu', { x: rect.right - 300, y: rect.bottom + 6, width: 300, height: 600, data: { zoom: t ? Math.round(t.wc.getZoomFactor() * 100) : 100, isPrivate: w.isPrivate, mac: isMac, blocked: stores.settings.data.trackersBlockedTotal || 0, upgraded: stores.settings.data.httpsUpgradedTotal || 0, page: t ? ctx.blockedFor(t.wc.id) : 0 } });
});
onUI('open-find', (w, rect) => {
  w.showPopup('find', { x: rect.right - 360, y: rect.bottom + 6, width: 352, height: 48, data: {} });
});
onUI('open-downloads', (w, rect) => {
  if (w.togglesClosed('downloads')) return;
  w.showPopup('downloads', { x: rect.right - 380, y: rect.bottom + 6, width: 380, height: Math.min(460, 96 + Math.max(1, downloads.length) * 64), data: downloadList() });
});
onUI('tab-menu', (w, id) => {
  const t = w.tabs.find((x) => x.id === id); if (!t) return;
  const i = w.tabs.indexOf(t);
  Menu.buildFromTemplate([
    { label: 'Reload', click: () => t.wc.reload() },
    { label: 'Duplicate tab', click: () => w.openTab(t.errorUrl || t.url, { index: i + 1 }) },
    { label: t.wc.audioMuted ? 'Unmute site' : 'Mute site', click: () => { t.wc.audioMuted = !t.wc.audioMuted; w.queueState(); } },
    { type: 'separator' },
    { label: 'Close tab', click: () => w.closeTab(id) },
    { label: 'Close other tabs', enabled: w.tabs.length > 1, click: () => w.tabs.filter((x) => x.id !== id).forEach((x) => w.closeTab(x.id)) },
    { label: 'Close tabs to the right', enabled: i < w.tabs.length - 1, click: () => w.tabs.slice(i + 1).forEach((x) => w.closeTab(x.id)) },
  ]).popup({ window: w.win });
});
ipcMain.handle('ui:suggest', async (e, { text, rect }) => {
  const w = fromUI(e); if (!w) return [];
  const list = suggestions(text);
  if (!list.length) { w.hidePopups('find'); const p = w.popups.get('suggest'); if (p && !p.isDestroyed()) p.hide(); return []; }
  const h = Math.min(8, list.length) * 40 + 12;
  const p = w.popups.get('suggest');
  if (p && !p.isDestroyed() && p.isVisible()) w.updatePopup('suggest', { height: h, data: { list, selected: -1, q: text } });
  else await w.showPopup('suggest', { x: rect.x, y: rect.y + rect.h + 4, width: rect.w, height: h, data: { list, selected: -1, q: text }, focus: false });
  return list;
});
onUI('find', (w, { text, forward, findNext }) => w.find(text, { forward, findNext }));
onUI('find-close', (w) => { w.stopFind(); w.hidePopups(); w.active?.wc.focus(); });

// ------------------------------------------------------------------ IPC: popups (menu, suggestions, find, downloads)
ipcMain.on('popup:action', (e, { kind, action, payload }) => {
  const w = fromPopup(e); if (!w) return;
  const t = w.active;
  if (kind === 'suggest' && action === 'go') { w.hidePopups(); w.wc.send('ui:blur-omnibox'); w.navigate(payload.url); return; }
  if (kind === 'find') {
    if (action === 'find') w.find(payload.text, { forward: payload.forward, findNext: payload.findNext });
    if (action === 'close') { w.stopFind(); w.hidePopups(); t?.wc.focus(); }
    return;
  }
  if (kind === 'downloads') {
    const d = downloads.find((x) => x.id === payload?.id);
    if (action === 'open' && d && d.state === 'completed') shell.openPath(d.path);
    if (action === 'show' && d) shell.showItemInFolder(d.path);
    if (action === 'cancel' && d && d.state === 'progressing') d.item.cancel();
    if (action === 'clear') { for (let i = downloads.length - 1; i >= 0; i--) if (downloads[i].state !== 'progressing') downloads.splice(i, 1); refreshAll(); w.updatePopup('downloads', { data: downloadList() }); }
    return;
  }
  if (kind === 'menu') {
    w.hidePopups();
    switch (action) {
      case 'new-tab': w.openTab('forge://newtab'); w.wc.focus(); w.wc.send('ui:focus-omnibox'); break;
      case 'new-window': ctx.openWindow({ private: false }); break;
      case 'private-window': ctx.openWindow({ private: true }); break;
      case 'bookmarks': w.openInternal('forge://bookmarks'); break;
      case 'history': w.openInternal('forge://history'); break;
      case 'downloads': w.wc.send('ui:open-downloads'); break;
      case 'settings': w.openInternal('forge://settings'); break;
      case 'about': w.openInternal('forge://about'); break;
      case 'ask': w.toggleAsk(); break;
      case 'find': w.wc.send('ui:open-find'); break;
      case 'print': t?.wc.print(); break;
      case 'devtools': t?.wc.toggleDevTools(); break;
      case 'zoom-in': w.zoom(1); break;
      case 'zoom-out': w.zoom(-1); break;
      case 'zoom-reset': w.zoom(0); break;
      case 'quit': app.quit(); break;
      default: break;
    }
  }
});
ipcMain.on('popup:resize', (e, { kind, height }) => { const w = fromPopup(e); if (w) w.updatePopup(kind, { height }); });

// ------------------------------------------------------------------ IPC: internal pages (forge://...)
function onPage(channel, fn) {
  ipcMain.handle('page:' + channel, async (e, arg) => {
    const w = fromInternalPage(e);
    if (!w) throw new Error('Not allowed');
    return fn(w, arg, e);
  });
}
function urlSetting(v, allowPrivate) {
  try { const u = new URL(v); const local = ['localhost', '127.0.0.1'].includes(u.hostname) || (allowPrivate && isPrivateHost(u.hostname)); return (u.protocol === 'https:' || (local && u.protocol === 'http:')) ? u.origin : null; } catch (_) { return null; }
}
const SETTING_KEYS = {
  searchEngine: (v) => (ENGINES[v] ? v : null),
  homepage: (v) => (/^(https?:\/\/|forge:\/\/newtab$)/.test(v) ? v : null),
  themePreset: (v) => (v === 'auto' || THEMES.PRESETS.some((p) => p.id === v) ? v : null),
  themeAccent: (v) => (v === '' || /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null),
  themeTint: (v) => (v === '' ? '' : (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 360 ? Math.round(Number(v)) : null)),
  layout: (v) => (['classic', 'compact'].includes(v) ? v : null),
  newtabCards: (v) => (typeof v === 'boolean' ? v : null),
  effects: (v) => (['full', 'lite', 'off'].includes(v) ? v : null),
  newtabBg: (v) => (v === 'image' || /^[a-z0-9-]{1,24}$/.test(v) ? v : null),
  newtabBgDim: (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 85 ? Math.round(Number(v)) : null),
  fontStyle: (v) => (['serif', 'sans'].includes(v) ? v : null),
  shortcuts: (v) => (Array.isArray(v) && v.length <= 24 && v.every((x) => x && /^https?:\/\//.test(x.url) && String(x.url).length < 500) ? v.map((x) => ({ url: String(x.url), title: String(x.title || '').slice(0, 60) })) : null),
  hiddenSites: (v) => (Array.isArray(v) && v.length <= 200 && v.every((x) => typeof x === 'string' && x.length < 300) ? v : null),
  systemTitleBar: (v) => (typeof v === 'boolean' ? v : null),
  blockTrackers: (v) => (typeof v === 'boolean' ? v : null),
  httpsUpgrade: (v) => (typeof v === 'boolean' ? v : null),
  blockThirdPartyCookies: (v) => (typeof v === 'boolean' ? v : null),
  sendGpc: (v) => (typeof v === 'boolean' ? v : null),
  askProvider: (v) => (PROVIDERS[v] ? v : null),
  askOllamaUrl: (v) => urlSetting(v, true),
  askOllamaModel: (v) => (v === '' || /^[\w.:/-]{1,100}$/.test(v) ? v : null),
  askOpenaiUrl: (v) => urlSetting(v, true),
  askOpenaiModel: (v) => (v === '' || /^[\w.:/-]{1,100}$/.test(v) ? v : null),
  askBaseUrl: (v) => { try { const u = new URL(v); const local = ['localhost', '127.0.0.1'].includes(u.hostname); return (u.protocol === 'https:' || (local && u.protocol === 'http:')) ? u.origin : null; } catch (_) { return null; } },
  askModel: (v) => (/^[\w.:-]{2,80}$/.test(v) ? v : null),
};
onPage('settings:get', () => ({ ...stores.settings.data, engines: Object.fromEntries(Object.entries(ENGINES).map(([k, v]) => [k, v.name])) }));
onPage('settings:set', (w, patch) => {
  for (const [k, v] of Object.entries(patch || {})) {
    if (!SETTING_KEYS[k]) continue;
    const ok = SETTING_KEYS[k](v);
    if (ok !== null) stores.settings.data[k] = ok;
  }
  stores.settings.save();
  if (['themePreset', 'themeAccent', 'themeTint', 'effects', 'fontStyle', 'newtabBg', 'newtabBgDim'].some((k) => k in (patch || {}))) applyThemeEverywhere();
  refreshAll();
  return stores.settings.data;
});
onPage('bg:pick', async (w) => {
  const parent = w ? w.win : undefined;
  const r = await dialog.showOpenDialog(parent, { title: 'Choose a background picture', properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const src = r.filePaths[0];
  const ext = path.extname(src).toLowerCase();
  if (!/^\.(png|jpe?g|webp|gif|avif)$/.test(ext)) return { ok: false, error: 'Pick a PNG, JPG, WebP, GIF or AVIF picture.' };
  if (fs.statSync(src).size > 25 * 1024 * 1024) return { ok: false, error: 'That picture is larger than 25 MB.' };
  const S = stores.settings.data;
  if (S.newtabBgFile) { try { fs.unlinkSync(path.join(app.getPath('userData'), S.newtabBgFile)); } catch (_) { /* old one gone */ } }
  const name = 'newtab-bg' + ext;
  fs.copyFileSync(src, path.join(app.getPath('userData'), name));
  S.newtabBgFile = name; S.newtabBg = 'image'; S.newtabBgVersion = Date.now();
  stores.settings.save(); applyThemeEverywhere();
  return { ok: true };
});
onPage('theme:gallery', () => ({ ...THEMES.gallery(), current: themeInfo() }));
onPage('stats', () => ({ week: blockedThisWeek(), blocked: stores.settings.data.trackersBlockedTotal || 0, upgraded: stores.settings.data.httpsUpgradedTotal || 0, bookmarks: stores.bookmarks.data.length, history: stores.history.data.length }));
onPage('info', () => ({ version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, platform: process.platform, trackerHosts: BLOCKLIST_COUNT, blockedTotal: stores.settings.data.trackersBlockedTotal, keyStorage: safeStorage.isEncryptionAvailable() ? 'keychain' : 'session' }));
onPage('history:get', (w, { q = '', limit = 300 } = {}) => {
  const s = String(q).toLowerCase();
  return stores.history.data.filter((h) => !s || (h.title + ' ' + h.url).toLowerCase().includes(s)).slice(0, Math.min(1000, limit));
});
onPage('history:delete', (w, { urls, all } = {}) => {
  if (all) stores.history.data = [];
  else if (Array.isArray(urls)) { const set = new Set(urls); stores.history.data = stores.history.data.filter((h) => !set.has(h.url)); }
  stores.history.save();
  return true;
});
const nice = (u) => {
  const h = hostOf(u).replace(/^www\./, ''); const p = h.split('.');
  let n = p.length >= 2 ? p[p.length - 2] : p[0];
  if (p.length > 2 && n.length <= 3) n = p[p.length - 3];
  return n ? n[0].toUpperCase() + n.slice(1) : h;
};
const originOf = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin : ''; } catch (_) { return ''; } };
function shortcutList() {
  const S = stores.settings.data; const hidden = new Set(S.hiddenSites || []);
  const icons = new Map(); const visits = new Map();
  for (const h of stores.history.data) {
    const o = originOf(h.url); if (!o) continue;
    if (h.icon && !icons.has(o)) icons.set(o, h.icon);
    visits.set(o, (visits.get(o) || 0) + (h.visits || 1));
  }
  const out = []; const seen = new Set();
  for (const s of S.shortcuts || []) { const o = originOf(s.url); if (!o || seen.has(o)) continue; seen.add(o); out.push({ url: s.url, label: s.title || nice(s.url), icon: icons.get(o) || '', pinned: true }); }
  const auto = [...visits.entries()].filter(([o]) => !seen.has(o) && !hidden.has(o) && !/^https?:\/\/(localhost|127\.|0\.0\.0\.0)/.test(o)).sort((a, b) => b[1] - a[1]);
  for (const [o] of auto) { if (out.length >= 9) break; out.push({ url: o + '/', label: nice(o), icon: icons.get(o) || '', pinned: false }); }
  return out;
}
onPage('shortcuts:get', () => shortcutList());
onPage('shortcuts:add', (w, { url, title } = {}) => {
  let u = String(url || '').trim(); if (!u) return shortcutList();
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  const o = originOf(u); if (!o) return shortcutList();
  const S = stores.settings.data;
  S.shortcuts = [...(S.shortcuts || []).filter((x) => originOf(x.url) !== o), { url: u, title: String(title || '').slice(0, 40) }].slice(-24);
  S.hiddenSites = (S.hiddenSites || []).filter((x) => x !== o);
  stores.settings.save(); return shortcutList();
});
onPage('shortcuts:remove', (w, url) => {
  const o = originOf(url); const S = stores.settings.data;
  S.shortcuts = (S.shortcuts || []).filter((x) => originOf(x.url) !== o);
  if (o && !(S.hiddenSites || []).includes(o)) S.hiddenSites = [...(S.hiddenSites || []), o].slice(-200);
  stores.settings.save(); return shortcutList();
});
onPage('topsites', () => shortcutList());
onPage('bookmarks:get', () => stores.bookmarks.data);
onPage('bookmarks:remove', (w, id) => { ctx.removeBookmark(id); return true; });
onPage('data:clear', async (w, o = {}) => {
  const ses = w.session;
  if (o.history) { stores.history.data = []; stores.history.save(); }
  if (o.cache) await ses.clearCache();
  if (o.cookies) await ses.clearStorageData();
  if (o.downloads) { for (let i = downloads.length - 1; i >= 0; i--) if (downloads[i].state !== 'progressing') downloads.splice(i, 1); }
  if (o.counter) { stores.settings.data.trackersBlockedTotal = 0; stores.settings.data.trackerDays = {}; stores.settings.save(); }
  refreshAll();
  return true;
});
onPage('nav:go', (w, url) => { w.navigate(String(url)); return true; });
onPage('nav:open', (w, url) => { w.openTab(String(url)); return true; });
onPage('nav:retry', (w, url) => { const t = w.active; if (t) t.load(String(url)); return true; });
onPage('nav:allow-http', (w, url) => {
  const u = new URL(url); allowedHttpHosts.add(u.hostname); typedHttp.add(url);
  const t = w.active; if (t) t.load(url); return true;
});
onPage('nav:back', (w) => { w.goBack(); return true; });
onPage('ask:has-key', () => askStatus());
onPage('ask:set-key', (w, arg) => { const key = typeof arg === 'string' ? arg : arg && arg.key; const p = (arg && arg.provider && PROVIDERS[arg.provider]) ? arg.provider : provider(); const r = setAskKey(key, p); refreshAll(); return { ...askStatus(), hasKey: !!getAskKey(p), ...r }; });
onPage('ask:models', async () => {
  const S = stores.settings.data;
  try { return { ok: true, models: await listOllamaModels(S.askOllamaUrl, getAskKey('ollama')) }; }
  catch (e) { return { ok: false, error: e.message, models: [] }; }
});
onPage('ask:page', async (w) => { const c = await w.pageContext(); return { title: c.title, url: c.url, hasText: !!c.text, selection: !!c.selection }; });
onPage('ask:close', (w) => { w.toggleAsk(false); return true; });
onPage('ask:send', async (w, { id, messages, includePage }, e) => {
  const send = (ev) => { if (!e.sender.isDestroyed()) e.sender.send('ask:event', { id, ...ev }); };
  const ac = new AbortController(); asks.set(id, ac);
  try {
    const page = includePage ? await w.pageContext() : null;
    await streamAnswer({
      cfg: askConfig(), messages, page, signal: ac.signal, onText: (text) => send({ type: 'text', text }),
    });
    send({ type: 'done' });
  } catch (err) {
    if (ac.signal.aborted) send({ type: 'done', aborted: true });
    else send({ type: 'error', message: err && err.message ? err.message : 'Something went wrong.' });
  } finally { asks.delete(id); }
  return true;
});
onPage('ask:cancel', (w, id) => { const ac = asks.get(id); if (ac) ac.abort(); return true; });

// ------------------------------------------------------------------ app lifecycle
function buildAppMenu() {
  if (!isMac) { Menu.setApplicationMenu(null); return; }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' },
  ]));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); } else {
  app.on('second-instance', (_e, argv) => {
    const url = argv.slice(1).find((a) => /^(https?:\/\/|file:\/\/)/i.test(a));
    const w = [...windows][0];
    if (argv.includes('--private')) { ctx.openWindow({ private: true, url }); return; }
    if (w) { if (w.win.isMinimized()) w.win.restore(); w.win.focus(); if (url) w.openTab(url); else if (argv.includes('--new-window')) ctx.openWindow({}); } else ctx.openWindow({ url });
  });

  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', (ev) => ev.preventDefault());
  });

  app.whenReady().then(() => {
    stores = new Stores();
    migrateSettings();
    registerLinuxApp();
    nativeTheme.themeSource = stores.settings.data.themePreset === 'auto' ? 'system' : themeInfo().mode;
    if (isMac && app.dock && !app.isPackaged) app.dock.setIcon(path.join(ROOT, 'assets', 'icon.png'));
    buildAppMenu();
    const url = process.argv.slice(1).find((a) => /^(https?:\/\/|file:\/\/)/i.test(a));
    ctx.openWindow({ url, private: process.argv.includes('--private') });
    app.on('activate', () => { if (!windows.size) ctx.openWindow({}); });
    nativeTheme.on('updated', () => { for (const w of windows) w.applyTheme(); });
  });

  app.on('window-all-closed', () => { if (!isMac) app.quit(); });
  app.on('before-quit', () => { if (stores) stores.flushAll(); });
}

module.exports = { ctx };
