'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('forgePopup', {
  action: (kind, action, payload) => ipcRenderer.send('popup:action', { kind, action, payload }),
  resize: (kind, height) => ipcRenderer.send('popup:resize', { kind, height }),
  onData: (cb) => ipcRenderer.on('popup:data', (_e, d) => cb(d)),
  onSelect: (cb) => ipcRenderer.on('popup:select', (_e, i) => cb(i)),
  onFindResult: (cb) => ipcRenderer.on('popup:find-result', (_e, r) => cb(r)),
});
