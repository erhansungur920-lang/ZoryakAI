'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zoryakDesktop', Object.freeze({
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (values) => ipcRenderer.invoke('settings:save', values),
  chat: (steps, mode = 'chat') => ipcRenderer.invoke('gemini:chat', { steps, mode }),
  generateImage: (prompt) => ipcRenderer.invoke('image:generate', prompt),
  saveImage: (dataUrl) => ipcRenderer.invoke('image:save', dataUrl),
  openLink: (kind) => ipcRenderer.invoke('app:open-link', kind),
  startZarvis: (options) => ipcRenderer.invoke('zarvis:start', options),
  stopZarvis: () => ipcRenderer.invoke('zarvis:stop'),
  sendZarvisAudio: (base64) => ipcRenderer.send('zarvis:audio', base64),
  sendZarvisText: (text) => ipcRenderer.send('zarvis:text', text),
  onZarvisEvent: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('zarvis:event', listener);
    return () => ipcRenderer.removeListener('zarvis:event', listener);
  }
}));
