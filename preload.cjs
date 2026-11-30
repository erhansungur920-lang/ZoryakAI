'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zoryakDesktop', Object.freeze({
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (values) => ipcRenderer.invoke('settings:save', values),
  chat: (steps) => ipcRenderer.invoke('gemini:chat', steps),
  generateImage: (prompt) => ipcRenderer.invoke('image:generate', prompt),
  saveImage: (dataUrl) => ipcRenderer.invoke('image:save', dataUrl),
  openLink: (kind) => ipcRenderer.invoke('app:open-link', kind)
}));
