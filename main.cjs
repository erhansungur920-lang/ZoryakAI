'use strict';

const { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const secretsPath = () => path.join(app.getPath('userData'), 'zoryak-secrets.json');
let win;

function ensureEncryption() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Windows güvenli anahtar deposu açılamadı. Normal Windows oturumunda tekrar başlat.');
  }
}

async function readSecrets() {
  ensureEncryption();
  try {
    const stored = JSON.parse(await fs.readFile(secretsPath(), 'utf8'));
    const values = {};
    for (const key of ['geminiKey', 'cloudflareAccountId', 'cloudflareToken']) {
      if (typeof stored[key] === 'string') {
        values[key] = safeStorage.decryptString(Buffer.from(stored[key], 'base64'));
      }
    }
    return values;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new Error('Kayıtlı ayarlar okunamadı. Anahtarları yeniden kaydet.');
  }
}

async function saveSecrets(input) {
  ensureEncryption();
  const current = await readSecrets();
  const next = { ...current };
  for (const key of ['geminiKey', 'cloudflareAccountId', 'cloudflareToken']) {
    const value = typeof input?.[key] === 'string' ? input[key].trim() : '';
    if (value) next[key] = value;
  }
  const encrypted = {};
  for (const [key, value] of Object.entries(next)) {
    encrypted[key] = safeStorage.encryptString(value).toString('base64');
  }
  await fs.mkdir(path.dirname(secretsPath()), { recursive: true });
  await fs.writeFile(secretsPath(), JSON.stringify(encrypted), { mode: 0o600 });
  return statusOf(next);
}

function statusOf(secrets) {
  return {
    geminiConfigured: Boolean(secrets.geminiKey),
    imageConfigured: Boolean(secrets.cloudflareAccountId && secrets.cloudflareToken),
    model: GEMINI_MODEL,
    imageModel: IMAGE_MODEL
  };
}

function providerError(provider, response, payload) {
  const detail = payload?.error?.message
    || payload?.errors?.map((item) => item.message).filter(Boolean).join(' ');
  if (response.status === 401 || response.status === 403) return provider + ' anahtarı veya yetkisi geçersiz.';
  if (response.status === 429) return provider + ' kullanım kotası doldu. Biraz sonra tekrar dene.';
  if (response.status >= 500) return provider + ' şu anda yanıt vermiyor.';
  return detail ? provider + ': ' + detail : provider + ' isteği başarısız (' + response.status + ').';
}

function readOutput(payload) {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) return payload.output_text.trim();
  const texts = [];
  for (const step of payload.steps || []) {
    if (step.type !== 'model_output') continue;
    for (const item of step.content || []) {
      if (item.type === 'text' && typeof item.text === 'string') texts.push(item.text);
    }
  }
  return texts.join('\n').trim();
}

ipcMain.handle('settings:get', async () => statusOf(await readSecrets()));
ipcMain.handle('settings:save', async (_event, values) => saveSecrets(values || {}));

ipcMain.handle('gemini:chat', async (_event, steps) => {
  const secrets = await readSecrets();
  if (!secrets.geminiKey) throw new Error('Önce Ayarlar bölümüne Gemini API anahtarını gir.');
  if (!Array.isArray(steps) || !steps.length || steps.length > 240) throw new Error('Sohbet çok uzun. Yeni sohbet başlatıp tekrar dene.');
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': secrets.geminiKey },
    body: JSON.stringify({ model: GEMINI_MODEL, input: steps, store: false }),
    signal: AbortSignal.timeout(90000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(providerError('Gemini', response, payload));
  const text = readOutput(payload);
  if (!text) throw new Error('Gemini okunabilir bir yanıt döndürmedi.');
  return { text, steps: payload.steps || [], model: GEMINI_MODEL };
});

ipcMain.handle('image:generate', async (_event, prompt) => {
  const secrets = await readSecrets();
  if (!secrets.cloudflareAccountId || !secrets.cloudflareToken) {
    throw new Error('Görsel üretmek için Cloudflare Account ID ve API tokenını Ayarlara gir.');
  }
  const description = String(prompt || '').trim();
  if (!description || description.length > 1800) throw new Error('Görsel açıklaması 1–1800 karakter olmalı.');
  if (!/^[a-f0-9]{32}$/i.test(secrets.cloudflareAccountId)) throw new Error('Cloudflare Account ID 32 karakterlik bir kimlik olmalı.');
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + secrets.cloudflareAccountId
    + '/ai/run/' + IMAGE_MODEL;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + secrets.cloudflareToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: description, steps: 4 }),
    signal: AbortSignal.timeout(120000)
  });
  const type = response.headers.get('content-type') || '';
  if (!response.ok) {
    const payload = type.includes('json') ? await response.json().catch(() => ({})) : {};
    throw new Error(providerError('Cloudflare', response, payload));
  }
  if (type.startsWith('image/')) {
    const bytes = Buffer.from(await response.arrayBuffer());
    return { dataUrl: 'data:' + type + ';base64,' + bytes.toString('base64') };
  }
  const payload = await response.json().catch(() => ({}));
  const image = payload?.result?.image || payload?.result?.data;
  if (typeof image !== 'string' || !image) throw new Error('Cloudflare yanıtında görsel bulunamadı.');
  return { dataUrl: 'data:image/jpeg;base64,' + image };
});

ipcMain.handle('image:save', async (_event, dataUrl) => {
  const match = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error('Görsel verisi geçersiz.');
  const extension = match[1] === 'image/png' ? 'png' : match[1] === 'image/webp' ? 'webp' : 'jpg';
  const result = await dialog.showSaveDialog(win, {
    title: 'Zoryak AI görselini kaydet',
    defaultPath: 'ZoryakAI.' + extension,
    filters: [{ name: 'Görsel', extensions: [extension] }]
  });
  if (result.canceled || !result.filePath) return { saved: false };
  await fs.writeFile(result.filePath, Buffer.from(match[2], 'base64'));
  return { saved: true, filePath: result.filePath };
});

ipcMain.handle('app:open-link', async (_event, kind) => {
  const urls = {
    gemini: 'https://aistudio.google.com/app/apikey',
    cloudflare: 'https://dash.cloudflare.com/'
  };
  if (!urls[kind]) throw new Error('Bu bağlantıya izin verilmiyor.');
  await shell.openExternal(urls[kind]);
});

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1000,
    minHeight: 680,
    title: 'Zoryak AI',
    backgroundColor: '#070910',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('did-finish-load', async () => {
    try {
      const bridge = await fs.readFile(path.join(__dirname, 'desktop-bridge.js'), 'utf8');
      await win.webContents.executeJavaScript(bridge);
    } catch (error) {
      console.error('Zoryak bridge yüklenemedi:', error);
    }
  });
  win.loadFile(path.join(__dirname, 'zoryakaı'));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
