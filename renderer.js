'use strict';

const api = window.zoryakDesktop;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const state = {
  view: 'chat', mode: 'chat', chats: loadChats(), currentChatId: null, busy: false,
  settings: { voiceName: 'Orus' }, micStream: null, audioContext: null,
  micSource: null, processor: null, silentGain: null, nextPlayTime: 0,
  speakingTimer: null, listeningTimer: null, voiceConnected: false, removeVoiceListener: null
};

function loadChats() {
  try {
    const value = JSON.parse(localStorage.getItem('zoryak.chats') || '[]');
    return Array.isArray(value) ? value.slice(0, 40) : [];
  } catch { return []; }
}
function saveChats() {
  try { localStorage.setItem('zoryak.chats', JSON.stringify(state.chats.slice(0, 40))); }
  catch { showToast('Sohbet geçmişi saklanamadı.'); }
}
function makeId() { return 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function currentChat() { return state.chats.find((chat) => chat.id === state.currentChatId) || null; }

function startNewChat(mode = 'chat') {
  state.mode = mode;
  const chat = { id: makeId(), title: mode === 'code' ? 'Yeni kod çalışması' : 'Yeni sohbet', mode, steps: [], messages: [], updatedAt: Date.now() };
  state.chats.unshift(chat);
  state.currentChatId = chat.id;
  saveChats();
  renderHistory();
  renderMessages();
  updateModeUI();
  $('#welcome').classList.toggle('hidden', false);
  $('#messageList').replaceChildren();
  $('#codeMessageList').replaceChildren();
  $('#messageInput').value = '';
  $('#codeInput').value = '';
}
function ensureChat(mode) {
  let chat = currentChat();
  if (!chat || chat.mode !== mode) { startNewChat(mode); chat = currentChat(); }
  return chat;
}
function renderHistory() {
  const list = $('#historyList');
  list.replaceChildren();
  const chats = [...state.chats].sort((a, b) => b.updatedAt - a.updatedAt);
  if (!chats.length) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = 'Henüz sohbet yok.';
    list.append(empty);
    return;
  }
  for (const chat of chats.slice(0, 18)) {
    const button = document.createElement('button');
    button.className = 'history-item' + (chat.id === state.currentChatId ? ' active' : '');
    button.textContent = (chat.mode === 'code' ? '{ }  ' : '◦  ') + (chat.title || 'Sohbet');
    button.title = chat.title || 'Sohbet';
    button.addEventListener('click', () => {
      state.currentChatId = chat.id;
      state.mode = chat.mode;
      state.view = chat.mode === 'code' ? 'code' : 'chat';
      showView(state.view);
      updateModeUI();
      renderMessages();
      renderHistory();
    });
    list.append(button);
  }
}
function updateModeUI() {
  const isCode = state.view === 'code' || state.mode === 'code';
  $('#modeChip').textContent = isCode ? '{ } Kod laboratuvarı' : '✦ Genel sohbet';
  $('#pageTitle').textContent = state.view === 'code' ? 'Kod laboratuvarı' : state.view === 'zarvis' ? 'ZARVIS sesli sohbet' : 'Bugün ne yapmak istersin?';
  $('#pageEyebrow').innerHTML = state.view === 'zarvis'
    ? 'ZORYAK AI <span>·</span> REALTIME VOICE INTERFACE'
    : isCode ? 'ZORYAK AI <span>·</span> DEVELOPER MODE' : 'ZORYAK AI <span>·</span> AKILLI ASİSTAN';
  $$('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.view === state.view));
}
function showView(view) {
  state.view = view;
  $$('.page-view').forEach((node) => node.classList.remove('active'));
  const target = view === 'zarvis' ? '#zarvisView' : view === 'code' ? '#codeView' : '#chatView';
  $(target).classList.add('active');
  updateModeUI();
  if (view === 'chat' || view === 'code') renderMessages();
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function formatMessage(text) {
  let source = escapeHtml(text);
  const blocks = [];
  source = source.replace(/\x60{3}([a-zA-Z0-9_+#.-]*)\n?([\s\S]*?)\x60{3}/g, (_match, lang, code) => {
    const id = blocks.length;
    blocks.push('<pre data-lang="' + escapeHtml(lang || 'code') + '"><code>' + code.replace(/\n$/, '') + '</code></pre>');
    return '\u0000' + id + '\u0000';
  });
  source = source.replace(/\x60([^\x60]+)\x60/g, '<code class="inline-code">$1</code>');
  source = source.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  source = source.replace(/\n/g, '<br>');
  source = source.replace(/\u0000(\d+)\u0000/g, (_match, id) => blocks[Number(id)]);
  return source;
}
function createMessageElement(message) {
  const row = document.createElement('div');
  row.className = 'message-row ' + (message.role === 'user' ? 'user' : 'ai');
  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = message.role === 'user' ? 'S' : 'Z';
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  bubble.innerHTML = formatMessage(message.text || '');
  if (message.imageUrl) {
    const image = document.createElement('img');
    image.className = 'image-result';
    image.alt = 'Zoryak AI tarafından oluşturulan görsel';
    image.src = message.imageUrl;
    bubble.append(image);
    const actions = document.createElement('div');
    actions.className = 'message-actions';
    const save = document.createElement('button');
    save.textContent = 'Görseli bilgisayara kaydet';
    save.addEventListener('click', async () => {
      try {
        const result = await api.saveImage(message.imageUrl);
        if (result.saved) showToast('Görsel kaydedildi.');
      } catch (error) { showToast(error.message); }
    });
    actions.append(save);
    bubble.append(actions);
  }
  row.append(avatar, bubble);
  return row;
}
function renderMessages() {
  const chat = currentChat();
  const list = state.mode === 'code' ? $('#codeMessageList') : $('#messageList');
  list.replaceChildren();
  if (!chat || !chat.messages.length) {
    $('#welcome').classList.toggle('hidden', state.mode === 'code');
    return;
  }
  $('#welcome').classList.add('hidden');
  for (const message of chat.messages) list.append(createMessageElement(message));
  const scroll = state.mode === 'code' ? $('#codeMessageList') : $('#chatScroll');
  scroll.scrollTop = scroll.scrollHeight;
}
function addMessage(role, text, extras = {}) {
  const chat = ensureChat(state.mode);
  const message = { role, text: String(text || ''), ...extras };
  chat.messages.push(message);
  chat.updatedAt = Date.now();
  if (role === 'user' && chat.messages.filter((item) => item.role === 'user').length === 1) {
    chat.title = String(text).trim().slice(0, 32) || chat.title;
  }
  saveChats();
  renderHistory();
  const list = state.mode === 'code' ? $('#codeMessageList') : $('#messageList');
  $('#welcome').classList.add('hidden');
  list.append(createMessageElement(message));
  const scroll = state.mode === 'code' ? $('#codeMessageList') : $('#chatScroll');
  scroll.scrollTop = scroll.scrollHeight;
  return message;
}
function showTyping(show) { $('#typingRow').classList.toggle('hidden', !show); }
function showToast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.remove('hidden');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => node.classList.add('hidden'), 3400);
}
function updateConnection(settings) {
  const pill = $('#connectionPill');
  const connected = Boolean(settings?.geminiConfigured);
  pill.classList.toggle('connected', connected);
  pill.querySelector('b').textContent = connected ? 'Gemini hazır' : 'Gemini anahtarı gerekli';
}
function updateClock() {
  const now = new Date();
  const time = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now);
  const dayMonth = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const year = new Intl.DateTimeFormat('tr-TR', { year: 'numeric' }).format(now);
  $('#clockTime').textContent = time;
  $('#clockDate').textContent = dayMonth;
  $('#clockYear').textContent = year;
  $('#voiceClock').textContent = time.slice(0, 5);
  $('#voiceDate').textContent = dayMonth + ' ' + year;
}
function showSettings() {
  $('#settingsModal').classList.remove('hidden');
  api.getSettings().then((settings) => {
    state.settings = { ...state.settings, ...settings };
    updateConnection(settings);
    $('#voiceName').value = settings.voiceName || 'Orus';
    $('#voiceNameQuick').value = settings.voiceName || 'Orus';
    $('#settingsStatus').textContent = (settings.geminiConfigured ? 'Gemini bağlı' : 'Gemini anahtarı girilmedi')
      + ' · ' + (settings.imageConfigured ? 'Görsel motoru bağlı' : 'Görsel motoru ayarlanmadı');
  }).catch((error) => $('#settingsStatus').textContent = error.message);
}
function closeModal(id) { $('#' + id).classList.add('hidden'); }
function openImageModal() {
  $('#plusMenu').classList.add('hidden');
  $('#imageModal').classList.remove('hidden');
  $('#imagePrompt').focus();
}
async function sendChat(text, mode = 'chat') {
  const content = String(text || '').trim();
  if (!content || state.busy) return;
  const settings = await api.getSettings().catch(() => null);
  if (!settings?.geminiConfigured) {
    showToast('Önce Ayarlar bölümüne Gemini API anahtarını gir.');
    showSettings();
    return;
  }
  state.mode = mode;
  if (state.view !== (mode === 'code' ? 'code' : 'chat')) showView(mode === 'code' ? 'code' : 'chat');
  const chat = ensureChat(mode);
  addMessage('user', content);
  const steps = [...chat.steps, { type: 'user_input', content }];
  chat.steps = steps;
  state.busy = true;
  showTyping(true);
  $('#sendButton').disabled = true;
  $('#codeSend').disabled = true;
  try {
    const result = await api.chat(steps, mode);
    chat.steps = [...steps, ...(result.steps || [])];
    chat.updatedAt = Date.now();
    addMessage('ai', result.text);
    saveChats();
  } catch (error) {
    addMessage('ai', 'Bağlantı hatası: ' + (error.message || 'Yanıt alınamadı.'));
  } finally {
    state.busy = false;
    showTyping(false);
    $('#sendButton').disabled = false;
    $('#codeSend').disabled = false;
  }
}
async function generateImage() {
  const prompt = $('#imagePrompt').value.trim();
  if (!prompt) { $('#imageStatus').textContent = 'Önce bir görsel açıklaması yaz.'; return; }
  const settings = await api.getSettings().catch(() => null);
  if (!settings?.imageConfigured) {
    $('#imageStatus').textContent = 'Cloudflare Account ID ve API tokenı Ayarlara girilmeli.';
    return;
  }
  const button = $('#generateImage');
  button.disabled = true;
  button.textContent = 'Üretiliyor…';
  $('#imageStatus').textContent = 'Görsel hazırlanıyor. Bu işlem biraz sürebilir.';
  try {
    const result = await api.generateImage(prompt);
    closeModal('imageModal');
    state.mode = 'chat';
    showView('chat');
    const chat = ensureChat('chat');
    const message = { role: 'ai', text: 'İşte istediğin görsel.', imageUrl: result.dataUrl };
    chat.messages.push(message);
    chat.updatedAt = Date.now();
    saveChats();
    renderMessages();
    showToast('Görsel hazır.');
    $('#imagePrompt').value = '';
  } catch (error) {
    $('#imageStatus').textContent = error.message || 'Görsel üretilemedi.';
  } finally {
    button.disabled = false;
    button.textContent = 'Görsel oluştur';
  }
}
function useAction(action) {
  $('#plusMenu').classList.add('hidden');
  if (action === 'image') { openImageModal(); return; }
  if (action === 'video') {
    showToast('Video üretim servisi henüz bağlanmadı. Fotoğraf üretimi şu anda kullanılabilir.');
    return;
  }
  if (action === 'code') {
    showView('code');
    state.mode = 'code';
    if (!currentChat() || currentChat().mode !== 'code') startNewChat('code');
    updateModeUI();
    $('#codeInput').focus();
    return;
  }
  if (action === 'write') {
    showView('chat');
    state.mode = 'chat';
    $('#messageInput').value = 'Benim için şu konuda bir metin yaz: ';
    $('#messageInput').focus();
    return;
  }
  if (action === 'file') showToast('Dosya analizi aracı henüz eklenmedi.');
}
function appendTranscript(role, text) {
  const container = $('#voiceTranscript');
  if (container.querySelector('.transcript-placeholder')) container.replaceChildren();
  const line = document.createElement('div');
  line.className = 'transcript-line ' + (role === 'user' ? 'user' : '');
  const label = document.createElement('b');
  label.textContent = role === 'user' ? 'SEN' : 'ZARVIS';
  const content = document.createElement('span');
  content.textContent = text;
  line.append(label, content);
  container.append(line);
  container.scrollTop = container.scrollHeight;
}
function setVoiceStatus(stateName, message) {
  $('#zarvisOrb').dataset.state = stateName;
  const labels = {
    idle: 'SİSTEM BEKLEMEDE', connecting: 'GÜVENLİ BAĞLANTI KURULUYOR',
    connected: 'ZARVIS DİNLİYOR', listening: 'SESİNİ ALGILIYORUM',
    speaking: 'ZARVIS KONUŞUYOR', disconnected: 'BAĞLANTI KAPALI', error: 'BAĞLANTI HATASI'
  };
  $('#zarvisStatus').textContent = labels[stateName] || 'ZARVIS';
  $('#zarvisSubstatus').textContent = message || (
    stateName === 'connected' ? 'Konuşabilirsin. Sözünü kestiğinde seni dinlemeye geçerim.'
      : stateName === 'connecting' ? 'Gemini Live bağlantısı hazırlanıyor…'
      : stateName === 'speaking' ? 'Yanıt veriyorum…'
      : stateName === 'listening' ? 'Seni dinliyorum…'
      : 'Sesli sohbeti başlatmak için mikrofon düğmesine bas.'
  );
}
function downsample(input, sourceRate, targetRate) {
  if (sourceRate === targetRate) return input;
  const ratio = sourceRate / targetRate;
  const length = Math.floor(input.length / ratio);
  const output = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), input.length);
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    output[i] = sum / Math.max(1, end - start);
  }
  return output;
}
function floatToBase64(samples) {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
async function startMicrophone() {
  state.micStream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  });
  const Context = window.AudioContext || window.webkitAudioContext;
  state.audioContext = new Context({ latencyHint: 'interactive' });
  await state.audioContext.resume();
  state.micSource = state.audioContext.createMediaStreamSource(state.micStream);
  state.processor = state.audioContext.createScriptProcessor(2048, 1, 1);
  state.silentGain = state.audioContext.createGain();
  state.silentGain.gain.value = 0;
  state.processor.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    let power = 0;
    for (let i = 0; i < input.length; i++) power += input[i] * input[i];
    const rms = Math.sqrt(power / input.length);
    if (rms > 0.013 && state.voiceConnected) {
      setVoiceStatus('listening');
      clearTimeout(state.listeningTimer);
      state.listeningTimer = setTimeout(() => {
        if (state.voiceConnected && $('#zarvisOrb').dataset.state === 'listening') setVoiceStatus('connected');
      }, 700);
    }
    if (state.voiceConnected) {
      const pcm = downsample(input, state.audioContext.sampleRate, 16000);
      if (pcm.length) api.sendZarvisAudio(floatToBase64(pcm));
    }
  };
  state.micSource.connect(state.processor);
  state.processor.connect(state.silentGain);
  state.silentGain.connect(state.audioContext.destination);
}
function playPcm(base64) {
  if (!state.audioContext) return;
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const usableLength = bytes.length - (bytes.length % 2);
    const view = new DataView(bytes.buffer, bytes.byteOffset, usableLength);
    const samples = usableLength / 2;
    const buffer = state.audioContext.createBuffer(1, samples, 24000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples; i++) channel[i] = view.getInt16(i * 2, true) / 32768;
    const source = state.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(state.audioContext.destination);
    const startAt = Math.max(state.nextPlayTime, state.audioContext.currentTime + 0.035);
    source.start(startAt);
    state.nextPlayTime = startAt + buffer.duration;
    setVoiceStatus('speaking');
    clearTimeout(state.speakingTimer);
    state.speakingTimer = setTimeout(() => {
      if (state.voiceConnected) setVoiceStatus('connected');
    }, Math.max(250, (state.nextPlayTime - state.audioContext.currentTime) * 1000 + 120));
  } catch (error) {
    console.error('ZARVIS audio playback failed:', error);
  }
}
async function stopVoice() {
  state.voiceConnected = false;
  clearTimeout(state.speakingTimer);
  clearTimeout(state.listeningTimer);
  try { if (state.processor) state.processor.onaudioprocess = null; } catch {}
  for (const track of state.micStream?.getTracks?.() || []) track.stop();
  try { state.micSource?.disconnect(); } catch {}
  try { state.processor?.disconnect(); } catch {}
  try { state.silentGain?.disconnect(); } catch {}
  try { await state.audioContext?.close(); } catch {}
  state.micStream = null;
  state.audioContext = null;
  state.micSource = null;
  state.processor = null;
  state.silentGain = null;
  state.nextPlayTime = 0;
  try { await api.stopZarvis(); } catch {}
  $('#voiceStart').classList.remove('hidden');
  $('#voiceStop').classList.add('hidden');
  setVoiceStatus('idle');
}
async function startVoice() {
  const settings = await api.getSettings().catch(() => null);
  if (!settings?.geminiConfigured) {
    showToast('ZARVIS için önce Gemini API anahtarını Ayarlara gir.');
    showSettings();
    return;
  }
  $('#voiceStart').disabled = true;
  $('#voiceStart').textContent = 'Bağlanıyor…';
  $('#voiceTranscript').innerHTML = '<div class="transcript-placeholder">ZARVIS bağlantısı kuruluyor…</div>';
  setVoiceStatus('connecting');
  try {
    await startMicrophone();
    const chosenVoice = $('#voiceNameQuick').value || $('#voiceName').value || settings.voiceName || 'Orus';
    await api.startZarvis({ voiceName: chosenVoice });
    state.voiceConnected = true;
    $('#voiceStart').classList.add('hidden');
    $('#voiceStop').classList.remove('hidden');
    setVoiceStatus('connected');
    appendTranscript('zarvis', 'ZARVIS çevrimiçi. Seni dinliyorum.');
  } catch (error) {
    await stopVoice();
    setVoiceStatus('error', error.message || 'Mikrofon veya Gemini bağlantısı kurulamadı.');
    showToast(error.message || 'Sesli sohbet başlatılamadı.');
  } finally {
    $('#voiceStart').disabled = false;
    $('#voiceStart').innerHTML = '<span>◉</span> Sesli sohbeti başlat';
  }
}
function bindVoiceEvents() {
  state.removeVoiceListener = api.onZarvisEvent((event) => {
    if (!event) return;
    if (event.type === 'status') {
      if (event.state === 'connected') {
        state.voiceConnected = true;
        setVoiceStatus('connected');
      } else if (event.state === 'connecting') setVoiceStatus('connecting');
      else if (event.state === 'disconnected' || event.state === 'stopped') {
        state.voiceConnected = false;
        setVoiceStatus('idle', event.message || 'Sesli sohbet kapatıldı.');
        $('#voiceStart').classList.remove('hidden');
        $('#voiceStop').classList.add('hidden');
      } else if (event.state === 'error') setVoiceStatus('error', event.message);
    } else if (event.type === 'transcript' && event.text) {
      appendTranscript(event.role, event.text);
    } else if (event.type === 'audio' && event.data) {
      playPcm(event.data);
    } else if (event.type === 'interrupt') {
      state.nextPlayTime = state.audioContext?.currentTime || 0;
      setVoiceStatus('listening');
    } else if (event.type === 'error') {
      setVoiceStatus('error', event.message || 'Ses bağlantısında hata oluştu.');
      showToast(event.message || 'ZARVIS bağlantı hatası.');
    } else if (event.type === 'turn-complete') {
      if (state.voiceConnected && (!state.audioContext || state.nextPlayTime <= state.audioContext.currentTime)) {
        setVoiceStatus('connected');
      }
    }
  });
}
function updateTheme() {
  const theme = localStorage.getItem('zoryak.theme') || 'dark';
  document.documentElement.dataset.theme = theme;
}
function setTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('zoryak.theme', next);
}
function bindEvents() {
  $('#newChat').addEventListener('click', () => startNewChat(state.view === 'code' ? 'code' : 'chat'));
  $$('.nav-item').forEach((button) => button.addEventListener('click', () => {
    const view = button.dataset.view;
    if (view === 'code' && (!currentChat() || currentChat().mode !== 'code')) startNewChat('code');
    if (view === 'chat' && (!currentChat() || currentChat().mode !== 'chat')) startNewChat('chat');
    showView(view);
  }));
  $$('.suggestion[data-prompt]').forEach((button) => button.addEventListener('click', () => {
    $('#messageInput').value = button.dataset.prompt;
    $('#messageInput').focus();
  }));
  $$('[data-view="zarvis"]').forEach((button) => button.addEventListener('click', () => showView('zarvis')));
  $$('[data-action]').forEach((button) => button.addEventListener('click', () => useAction(button.dataset.action)));
  $('#plusButton').addEventListener('click', (event) => {
    event.stopPropagation();
    $('#plusMenu').classList.toggle('hidden');
  });
  $('#codePlus').addEventListener('click', () => showToast('Araç menüsü için ana sohbet ekranındaki + düğmesini kullan.'));
  document.addEventListener('click', (event) => {
    if (!event.target.closest('#plusMenu') && !event.target.closest('#plusButton')) $('#plusMenu').classList.add('hidden');
    if (event.target.matches('[data-close]')) closeModal(event.target.dataset.close);
    if (event.target.classList.contains('modal-backdrop')) event.target.classList.add('hidden');
  });
  $('#sendButton').addEventListener('click', () => {
    const value = $('#messageInput').value;
    $('#messageInput').value = '';
    sendChat(value, 'chat');
  });
  $('#codeSend').addEventListener('click', () => {
    const value = $('#codeInput').value;
    $('#codeInput').value = '';
    sendChat(value, 'code');
  });
  $('#messageInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('#sendButton').click(); }
  });
  $('#codeInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('#codeSend').click(); }
  });
  $('#settingsOpen').addEventListener('click', showSettings);
  $('#topSettings').addEventListener('click', showSettings);
  $('#themeToggle').addEventListener('click', setTheme);
  $('#saveSettings').addEventListener('click', async () => {
    const button = $('#saveSettings');
    button.disabled = true;
    try {
      const result = await api.saveSettings({
        geminiKey: $('#geminiKey').value,
        cloudflareAccountId: $('#cloudflareAccount').value,
        cloudflareToken: $('#cloudflareToken').value,
        voiceName: $('#voiceName').value
      });
      state.settings = { ...state.settings, ...result };
      $('#voiceNameQuick').value = result.voiceName;
      $('#geminiKey').value = '';
      $('#cloudflareAccount').value = '';
      $('#cloudflareToken').value = '';
      updateConnection(result);
      $('#settingsStatus').textContent = 'Ayarlar Windows güvenli deposuna kaydedildi.';
      showToast('Ayarlar kaydedildi.');
    } catch (error) {
      $('#settingsStatus').textContent = error.message || 'Ayarlar kaydedilemedi.';
    } finally { button.disabled = false; }
  });
  $$('.provider-link').forEach((link) => link.addEventListener('click', async (event) => {
    event.preventDefault();
    try { await api.openLink(link.dataset.provider); }
    catch (error) { showToast(error.message); }
  }));
  $('#generateImage').addEventListener('click', generateImage);
  $('#composerVoice').addEventListener('click', () => showView('zarvis'));
  $('#voiceStart').addEventListener('click', startVoice);
  $('#voiceStop').addEventListener('click', stopVoice);
  $('#voiceSettings').addEventListener('click', () => {
    $('#voiceNameQuick').value = $('#voiceName').value || state.settings.voiceName || 'Orus';
    $('#voiceSettingsModal').classList.remove('hidden');
  });
  $('#saveVoiceQuick').addEventListener('click', async () => {
    const voiceName = $('#voiceNameQuick').value;
    $('#voiceName').value = voiceName;
    try {
      const result = await api.saveSettings({ voiceName });
      state.settings = { ...state.settings, ...result };
      closeModal('voiceSettingsModal');
      showToast('ZARVIS ses tonu ' + voiceName + ' olarak kaydedildi.');
    } catch (error) { showToast(error.message); }
  });
  window.addEventListener('beforeunload', () => {
    try { state.removeVoiceListener?.(); } catch {}
    try { api.stopZarvis(); } catch {}
  });
}
async function initialize() {
  updateTheme();
  updateClock();
  setInterval(updateClock, 1000);
  bindEvents();
  bindVoiceEvents();
  renderHistory();
  if (!state.chats.length) startNewChat('chat');
  else {
    state.currentChatId = state.chats[0].id;
    state.mode = state.chats[0].mode || 'chat';
    renderMessages();
  }
  updateModeUI();
  try {
    state.settings = { ...state.settings, ...(await api.getSettings()) };
    updateConnection(state.settings);
    $('#voiceName').value = state.settings.voiceName || 'Orus';
    $('#voiceNameQuick').value = state.settings.voiceName || 'Orus';
  } catch (error) {
    updateConnection(null);
    showToast(error.message || 'Ayarlar okunamadı.');
  }
}
initialize();
