'use strict';
// Gives the browser's own pages (forge://...) a small, fixed set of abilities.
// Ordinary websites get nothing: the check below runs in the page's own address.
const { contextBridge, ipcRenderer } = require('electron');

if (location.protocol === 'forge:') {
  const call = (c, a) => ipcRenderer.invoke('page:' + c, a);
  contextBridge.exposeInMainWorld('forge', {
    info: () => call('info'),
    stats: () => call('stats'),
    getSettings: () => call('settings:get'),
    setSettings: (patch) => call('settings:set', patch),
    getHistory: (o) => call('history:get', o),
    deleteHistory: (o) => call('history:delete', o),
    topSites: () => call('topsites'),
    shortcuts: () => call('shortcuts:get'),
    addShortcut: (o) => call('shortcuts:add', o),
    removeShortcut: (url) => call('shortcuts:remove', url),
    pickBackground: () => call('bg:pick'),
    themeGallery: () => call('theme:gallery'),
    onTheme: (cb) => ipcRenderer.on('theme', (_e, t) => cb(t)),
    getBookmarks: () => call('bookmarks:get'),
    removeBookmark: (id) => call('bookmarks:remove', id),
    clearData: (o) => call('data:clear', o),
    go: (url) => call('nav:go', url),
    openTab: (url) => call('nav:open', url),
    retry: (url) => call('nav:retry', url),
    allowHttp: (url) => call('nav:allow-http', url),
    back: () => call('nav:back'),
    askStatus: () => call('ask:has-key'),
    askSetKey: (key, provider) => call('ask:set-key', { key, provider }),
    askModels: () => call('ask:models'),
    askPage: () => call('ask:page'),
    askClose: () => call('ask:close'),
    askSend: (o) => call('ask:send', o),
    askCancel: (id) => call('ask:cancel', id),
    onAskEvent: (cb) => ipcRenderer.on('ask:event', (_e, ev) => cb(ev)),
    onAskVisible: (cb) => ipcRenderer.on('ask:visible', (_e, v) => cb(v)),
    onAskPrefill: (cb) => ipcRenderer.on('ask:prefill', (_e, v) => cb(v)),
  });
}
