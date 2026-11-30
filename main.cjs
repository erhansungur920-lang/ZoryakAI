'use strict';

const { app, BrowserWindow, dialog, ipcMain, safeStorage, shell, session } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const WebSocket = require('ws');

const CHAT_MODEL = 'gemini-3.5-flash-lite';
const LIVE_MODEL = 'gemini-3.1-flash-live-preview';
const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const VOICES = new Set([
  'Orus', 'Charon', 'Alnilam', 'Algenib', 'Gacrux', 'Achird',
  'Fenrir', 'Sulafat', 'Puck', 'Kore', 'Zephyr', 'Schedar'
]);
const DEFAULT_VOICE = 'Orus';
const secretsPath = () => path.join(app.getPath('userData'), 'zoryak-secrets.json');

let win = null;
let voiceSession = null;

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
    values.voiceName = VOICES.has(stored.voiceName) ? stored.voiceName : DEFAULT_VOICE;
    return values;
  } catch (error) {
    if (error.code === 'ENOENT') return { voiceName: DEFAULT_VOICE };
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
  if (VOICES.has(input?.voiceName)) next.voiceName = input.voiceName;

  const encrypted = { voiceName: next.voiceName || DEFAULT_VOICE };
  for (const key of ['geminiKey', 'cloudflareAccountId', 'cloudflareToken']) {
    if (next[key]) encrypted[key] = safeStorage.encryptString(next[key]).toString('base64');
  }
  await fs.mkdir(path.dirname(secretsPath()), { recursive: true });
  const target = secretsPath();
  const temporary = target + '.tmp';
  await fs.writeFile(temporary, JSON.stringify(encrypted), { mode: 0o600 });
  await fs.rename(temporary, target);
  return statusOf(next);
}

function statusOf(secrets) {
  return {
    geminiConfigured: Boolean(secrets.geminiKey),
    imageConfigured: Boolean(secrets.cloudflareAccountId && secrets.cloudflareToken),
    voiceName: secrets.voiceName || DEFAULT_VOICE,
    chatModel: CHAT_MODEL,
    voiceModel: LIVE_MODEL,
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

ipcMain.handle('gemini:chat', async (_event, request) => {
  const secrets = await readSecrets();
  if (!secrets.geminiKey) throw new Error('Önce Ayarlar bölümüne Gemini API anahtarını gir.');
  const steps = Array.isArray(request) ? request : request?.steps;
  const mode = request?.mode === 'code' ? 'code' : 'chat';
  if (!Array.isArray(steps) || !steps.length || steps.length > 240) {
    throw new Error('Sohbet çok uzun. Yeni sohbet başlatıp tekrar dene.');
  }

  const preparedSteps = steps.map((step) => ({ ...step }));
  if (mode === 'code') {
    const last = preparedSteps[preparedSteps.length - 1];
    if (last?.type === 'user_input' && typeof last.content === 'string') {
      last.content = 'Kod laboratuvarı yönergesi: Bir kıdemli yazılım mühendisi gibi davran. İstenen kodu eksiksiz, çalıştırılabilir, güvenli ve açıklamalı üret. Gerekirse dosya ağacını ve çalıştırma komutlarını belirt.\\n\\n' + last.content;
    }
  }

  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': secrets.geminiKey },
    body: JSON.stringify({ model: CHAT_MODEL, input: preparedSteps, store: false }),
    signal: AbortSignal.timeout(90000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(providerError('Gemini', response, payload));
  const text = readOutput(payload);
  if (!text) throw new Error('Gemini okunabilir bir yanıt döndürmedi.');
  return { text, steps: payload.steps || [], model: CHAT_MODEL };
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

function sendVoiceEvent(payload) {
  if (win && !win.isDestroyed()) win.webContents.send('zarvis:event', payload);
}

function sendVoiceError(message) {
  sendVoiceEvent({ type: 'error', message });
}

async function stopVoiceSession(reason = 'stopped') {
  const current = voiceSession;
  voiceSession = null;
  if (!current) return;
  current.ready = false;
  try {
    if (current.socket && current.socket.readyState === WebSocket.OPEN) {
      current.socket.close(1000, 'Zarvis session ended');
    } else if (current.socket) {
      current.socket.terminate();
    }
  } catch {}
  sendVoiceEvent({ type: 'status', state: reason });
}

ipcMain.handle('zarvis:start', async (_event, options = {}) => {
  const secrets = await readSecrets();
  if (!secrets.geminiKey) throw new Error('ZARVIS için önce Gemini API anahtarını Ayarlara gir.');
  await stopVoiceSession('restarting');

  const voiceName = VOICES.has(options.voiceName) ? options.voiceName
    : VOICES.has(secrets.voiceName) ? secrets.voiceName : DEFAULT_VOICE;
  const endpoint = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key='
    + encodeURIComponent(secrets.geminiKey);
  const socket = new WebSocket(endpoint, { handshakeTimeout: 20000, maxPayload: 16 * 1024 * 1024 });
  const current = { socket, ready: false, setupTimer: null };
  voiceSession = current;
  sendVoiceEvent({ type: 'status', state: 'connecting', voiceName });

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(current.setupTimer);
      if (error) reject(error);
      else resolve({ connected: true, model: LIVE_MODEL, voiceName });
    };

    current.setupTimer = setTimeout(() => {
      sendVoiceError('Gemini Live bağlantısı zaman aşımına uğradı.');
      finish(new Error('ZARVIS bağlantısı zaman aşımına uğradı.'));
      stopVoiceSession('error');
    }, 25000);

    socket.on('open', () => {
      const setup = {
        setup: {
          model: 'models/' + LIVE_MODEL,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              languageCode: 'tr-TR',
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName }
              }
            }
          },
          systemInstruction: {
            parts: [{
              text: 'Senin adın ZARVIS. Türkçe konuş. Kullanıcıya sakin, zeki, ölçülü, güven veren ve son derece yetkin bir bilim kurgu asistanı gibi yardımcı ol. Zarif, net ve kısa cümleler kur; gerektiğinde hafif kuru mizah kullan. Kendini gerçek bir insan, Tony Stark veya Marvel karakteri olarak tanıtma. Kullanıcı sözünü kestiğinde hemen dur ve dinle. Soruyu duyduktan sonra doğal bir konuşma ritminde yanıt ver. Ses tonu olgun, dengeli, tok ve profesyonel olsun. Kullanıcı uzun açıklama istemedikçe doğrudan sonuca git.'
            }]
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          realtimeInputConfig: {
            automaticActivityDetection: {
              disabled: false,
              silenceDurationMs: 650,
              prefixPaddingMs: 300
            }
          }
        }
      };
      socket.send(JSON.stringify(setup));
    });

    socket.on('message', (raw) => {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }

      if (message.error) {
        const detail = message.error.message || 'Gemini Live bağlantı hatası.';
        sendVoiceError(detail);
        finish(new Error(detail));
        return;
      }

      if (message.setupComplete) {
        current.ready = true;
        sendVoiceEvent({ type: 'status', state: 'connected', voiceName });
        finish(null);
        return;
      }

      const server = message.serverContent;
      if (!server) return;

      if (server.inputTranscription?.text) {
        sendVoiceEvent({ type: 'transcript', role: 'user', text: server.inputTranscription.text });
      }
      if (server.outputTranscription?.text) {
        sendVoiceEvent({ type: 'transcript', role: 'zarvis', text: server.outputTranscription.text });
      }

      const parts = server.modelTurn?.parts || [];
      for (const part of parts) {
        const inline = part.inlineData || part.inline_data;
        if (inline?.data) {
          sendVoiceEvent({
            type: 'audio',
            data: inline.data,
            mimeType: inline.mimeType || inline.mime_type || 'audio/pcm;rate=24000'
          });
        }
        if (typeof part.text === 'string' && part.text.trim()) {
          sendVoiceEvent({ type: 'transcript', role: 'zarvis', text: part.text });
        }
      }

      if (server.interrupted) sendVoiceEvent({ type: 'interrupt' });
      if (server.turnComplete) sendVoiceEvent({ type: 'turn-complete' });
    });

    socket.on('error', () => {
      const message = 'Gemini Live bağlantısı kurulamadı. API anahtarını, ağı ve model erişimini kontrol et.';
      sendVoiceError(message);
      finish(new Error(message));
    });

    socket.on('close', (code) => {
      if (voiceSession === current) voiceSession = null;
      current.ready = false;
      const message = code === 1000 ? 'ZARVIS bağlantısı kapatıldı.' : 'ZARVIS bağlantısı beklenmedik biçimde kapandı (' + code + ').';
      sendVoiceEvent({ type: 'status', state: 'disconnected', message });
      finish(code === 1000 ? null : new Error(message));
    });
  });
});

ipcMain.on('zarvis:audio', (_event, data) => {
  const current = voiceSession;
  if (!current?.ready || current.socket.readyState !== WebSocket.OPEN) return;
  if (typeof data !== 'string' || data.length > 100000) return;
  current.socket.send(JSON.stringify({
    realtimeInput: {
      audio: {
        mimeType: 'audio/pcm;rate=16000',
        data
      }
    }
  }));
});

ipcMain.on('zarvis:text', (_event, text) => {
  const current = voiceSession;
  if (!current?.ready || current.socket.readyState !== WebSocket.OPEN) return;
  const value = String(text || '').trim().slice(0, 4000);
  if (!value) return;
  current.socket.send(JSON.stringify({ realtimeInput: { text: value } }));
});

ipcMain.handle('zarvis:stop', async () => {
  await stopVoiceSession('stopped');
  return { stopped: true };
});

function createWindow() {
  win = new BrowserWindow({
    width: 1480,
    height: 960,
    minWidth: 1060,
    minHeight: 720,
    title: 'Zoryak AI',
    backgroundColor: '#090d17',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadFile(path.join(__dirname, 'index.html'));
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media');
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => permission === 'media');
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  if (voiceSession?.socket) {
    try { voiceSession.socket.close(1000, 'Application closing'); } catch {}
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
