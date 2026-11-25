'use strict';
// Bridge for the toolbar (tab strip + address bar). Only sends plain messages to the main process.
const { contextBridge, ipcRenderer } = require('electron');
const send = (c, ...a) => ipcRenderer.send('ui:' + c, ...a);
contextBridge.exposeInMainWorld('forgeUI', {
  ready: () => send('ready'),
  newTab: (url) => send('new-tab', url),
  closeTab: (id) => send('close-tab', id),
  activate: (id) => send('activate', id),
  moveTab: (id, index) => send('move-tab', { id, index }),
  navigate: (text) => send('navigate', text),
  back: () => send('back'),
  forward: () => send('forward'),
  reload: (hard) => send('reload', !!hard),
  stop: () => send('stop'),
  toggleBookmark: () => send('toggle-bookmark'),
  toggleAsk: () => send('toggle-ask'),
  hidePopups: () => send('hide-popups'),
  suggest: (text, rect) => ipcRenderer.invoke('ui:suggest', { text, rect }),
  suggestSelect: (i) => send('suggest-select', i),
  openMenu: (rect) => send('open-menu', rect),
  openFind: (rect) => send('open-find', rect),
  openDownloads: (rect) => send('open-downloads', rect),
  tabMenu: (id) => send('tab-menu', id),
  find: (o) => send('find', o),
  on: (ch, cb) => { ipcRenderer.on('ui:' + ch, (_e, d) => cb(d)); },
});
