(() => {
  if (window.__zoryakDesktopReady || !window.zoryakDesktop) return;
  window.__zoryakDesktopReady = true;
  const api = window.zoryakDesktop;
  let steps = [];
  let busy = false;
  let latestImage = null;

  const style = document.createElement('style');
  style.textContent = `
    #zoryak-toolbar{display:flex;gap:8px;align-items:center;padding:10px 24px 0;flex-wrap:wrap}
    #zoryak-toolbar button{border:1px solid var(--border);background:var(--surface-2);color:var(--text);border-radius:8px;padding:8px 12px;cursor:pointer}
    #zoryak-toolbar button:hover{border-color:var(--blue)}
    #zoryak-status{margin-left:auto;color:var(--muted);font-size:11px}
    #zoryak-settings-modal{display:none;position:fixed;inset:0;z-index:500;background:#000b;place-items:center;padding:20px}
    #zoryak-settings-modal.open{display:grid}
    #zoryak-settings-card{width:min(520px,100%);max-height:90vh;overflow:auto;background:var(--surface);border:1px solid var(--blue);border-radius:16px;padding:24px;color:var(--text)}
    #zoryak-settings-card h2{margin:0 0 8px}
    #zoryak-settings-card p{color:var(--muted);font-size:13px;line-height:1.5;margin-bottom:18px}
    #zoryak-settings-card label{display:block;font-size:12px;font-weight:700;margin:13px 0 6px}
    #zoryak-settings-card input{width:100%;background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:11px;color:var(--text);outline:none}
    #zoryak-settings-card input:focus{border-color:var(--blue)}
    #zoryak-settings-card .z-row{display:flex;gap:9px;margin-top:18px}
    #zoryak-settings-card button{border:1px solid var(--border);background:var(--surface-2);color:var(--text);border-radius:8px;padding:10px 14px;cursor:pointer}
    #zoryak-settings-card button.primary{background:linear-gradient(120deg,var(--pink),var(--blue));color:#081018;border:0;font-weight:800}
    #zoryak-settings-card .z-help{font-size:11px;color:var(--muted);margin-top:6px}
    #zoryak-settings-card .z-help a{color:var(--blue)}
    .z-image-result{max-width:min(620px,90%);display:block;border-radius:12px;margin-top:10px;border:1px solid var(--border)}
    .z-image-save{margin-top:8px;padding:8px 12px;border:1px solid var(--blue);border-radius:8px;background:var(--surface-2);color:var(--text);cursor:pointer}
    .z-pending{opacity:.7}
  `;
  document.head.append(style);

  const toolbar = document.createElement('div');
  toolbar.id = 'zoryak-toolbar';
  toolbar.innerHTML = '<button id="z-new-chat" type="button">＋ Yeni sohbet</button><button id="z-settings" type="button">⚙ Ayarlar</button><button id="z-image" type="button">▧ Görsel üret</button><span id="zoryak-status">Bağlantılar kontrol ediliyor...</span>';
  const panel = document.querySelector('.input-panel');
  if (panel) panel.parentNode.insertBefore(toolbar, panel);

  const modal = document.createElement('div');
  modal.id = 'zoryak-settings-modal';
  modal.innerHTML = `
    <form id="zoryak-settings-card">
      <h2>AI bağlantıları</h2>
      <p>Anahtarlar Windows güvenli depolamasında şifrelenir. Bu ekranda boş bıraktığın mevcut anahtarlar değiştirilmez.</p>
      <label for="z-gemini">Gemini API anahtarı</label>
      <input id="z-gemini" type="password" autocomplete="off" placeholder="Yeni anahtarı buraya yapıştır">
      <div class="z-help"><a href="#" data-provider="gemini">Google AI Studio'dan anahtar al</a></div>
      <label for="z-cf-account">Cloudflare Account ID</label>
      <input id="z-cf-account" type="text" autocomplete="off" placeholder="Cloudflare hesap kimliği">
      <label for="z-cf-token">Cloudflare API token</label>
      <input id="z-cf-token" type="password" autocomplete="off" placeholder="Workers AI erişimli token">
      <div class="z-help"><a href="#" data-provider="cloudflare">Cloudflare panelini aç</a></div>
      <div id="z-settings-status" class="z-help"></div>
      <div class="z-row"><button id="z-settings-close" type="button">Kapat</button><button class="primary" type="submit">Kaydet</button></div>
    </form>`;
  document.body.append(modal);

  function showSettings() {
    modal.classList.add('open');
    api.getSettings().then(updateStatus).catch((error) => setStatus(error.message, true));
  }
  function closeSettings() { modal.classList.remove('open'); }
  function setStatus(text, error = false) {
    const node = document.getElementById('zoryak-status');
    if (node) {
      node.textContent = text;
      node.style.color = error ? 'var(--danger)' : 'var(--muted)';
    }
  }
  function updateStatus(status) {
    const gemini = status.geminiConfigured ? 'Gemini bağlı' : 'Gemini ayarlanmadı';
    const image = status.imageConfigured ? 'Görsel motoru bağlı' : 'Görsel motoru ayarlanmadı';
    const text = gemini + ' · ' + image;
    setStatus(text, !status.geminiConfigured);
    const info = document.getElementById('z-settings-status');
    if (info) info.textContent = 'Durum: ' + text;
  }
  function newChat() {
    steps = [];
    const container = document.getElementById('chat-container');
    container.replaceChildren();
    appendMessage('Yeni sohbet hazır. Bir şey sorabilirsin.', 'ai');
    const history = document.querySelector('.history-list');
    if (history) {
      const row = document.createElement('button');
      row.type = 'button';
      row.textContent = 'Yeni sohbet · ' + new Date().toLocaleTimeString('tr-TR', {hour:'2-digit',minute:'2-digit'});
      row.style.cssText = 'padding:10px;text-align:left;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);color:var(--text);cursor:pointer';
      row.addEventListener('click', newChat);
      history.prepend(row);
    }
  }

  window.sendMessage = async function() {
    if (busy) return;
    const input = document.getElementById('userInput');
    const text = input?.value?.trim();
    if (!text) return;
    const current = await api.getSettings().catch(() => null);
    if (!current?.geminiConfigured) {
      setStatus('Gemini anahtarı gerekli.', true);
      showSettings();
      return;
    }
    appendMessage(text, 'user');
    input.value = '';
    const pending = appendMessage('Zoryak yanıt hazırlıyor…', 'ai');
    pending.classList.add('z-pending');
    busy = true;
    setStatus('Gemini yanıtlıyor…');
    try {
      const inputSteps = [...steps, {type:'user_input', content:text}];
      const result = await api.chat(inputSteps);
      steps = [...inputSteps, ...(result.steps || [])];
      pending.remove();
      appendMessage(result.text, 'ai');
      setStatus('Gemini bağlı');
    } catch (error) {
      pending.remove();
      appendMessage('Hata: ' + (error.message || 'İstek tamamlanamadı.'), 'ai');
      setStatus(error.message || 'Bağlantı hatası', true);
    } finally {
      busy = false;
    }
  };

  const originalAppend = window.appendMessage;
  window.appendMessage = function(text, sender) {
    originalAppend(text, sender);
    return document.getElementById('chat-container')?.lastElementChild;
  };

  async function generateImage() {
    const prompt = window.prompt('Nasıl bir görsel oluşturalım?');
    if (!prompt?.trim()) return;
    setStatus('Görsel hazırlanıyor…');
    try {
      const settings = await api.getSettings();
      if (!settings.imageConfigured) {
        setStatus('Cloudflare bağlantısı gerekli.', true);
        showSettings();
        return;
      }
      const result = await api.generateImage(prompt);
      latestImage = result.dataUrl;
      appendMessage('Görsel oluşturuldu: ' + prompt, 'ai');
      const container = document.getElementById('chat-container');
      const image = document.createElement('img');
      image.className = 'z-image-result';
      image.alt = 'Zoryak AI görsel üretimi';
      image.src = result.dataUrl;
      container.append(image);
      const save = document.createElement('button');
      save.className = 'z-image-save';
      save.textContent = 'Görseli bilgisayara kaydet';
      save.addEventListener('click', async () => {
        try {
          const answer = await api.saveImage(latestImage);
          if (answer.saved) setStatus('Görsel kaydedildi.');
        } catch (error) { setStatus(error.message, true); }
      });
      container.append(save);
      container.scrollTop = container.scrollHeight;
      setStatus('Görsel hazır');
    } catch (error) {
      appendMessage('Görsel üretim hatası: ' + (error.message || 'İstek başarısız.'), 'ai');
      setStatus(error.message || 'Görsel üretilemedi', true);
    }
  }

  document.getElementById('z-settings').addEventListener('click', showSettings);
  document.getElementById('z-settings-close').addEventListener('click', closeSettings);
  document.getElementById('z-new-chat').addEventListener('click', newChat);
  document.getElementById('z-image').addEventListener('click', generateImage);
  document.getElementById('zoryak-settings-card').addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = event.currentTarget.querySelector('button[type=submit]');
    submit.disabled = true;
    try {
      await api.saveSettings({
        geminiKey: document.getElementById('z-gemini').value,
        cloudflareAccountId: document.getElementById('z-cf-account').value,
        cloudflareToken: document.getElementById('z-cf-token').value
      });
      document.getElementById('z-gemini').value = '';
      document.getElementById('z-cf-account').value = '';
      document.getElementById('z-cf-token').value = '';
      updateStatus(await api.getSettings());
      document.getElementById('z-settings-status').textContent = 'Ayarlar güvenli biçimde kaydedildi.';
    } catch (error) {
      document.getElementById('z-settings-status').textContent = error.message;
    } finally { submit.disabled = false; }
  });
  modal.addEventListener('click', (event) => { if (event.target === modal) closeSettings(); });
  modal.querySelectorAll('[data-provider]').forEach((link) => {
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      await api.openLink(link.dataset.provider).catch((error) => setStatus(error.message, true));
    });
  });
  const input = document.getElementById('userInput');
  input?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      window.sendMessage();
    }
  });
  const securityButton = document.querySelector('.account-trigger');
  if (securityButton) securityButton.textContent = 'Zoryak';
  window.handleMode = function(mode) {
    const modal = document.getElementById('prod-modal');
    if (modal) modal.classList.remove('active');
    if (mode === 'Fotoğraf') generateImage();
    else if (mode === 'Sohbet') input?.focus();
    else appendMessage('Video üretimi için henüz video sağlayıcısı eklenmedi. Sohbet ve fotoğraf üretimi kullanılabilir.', 'ai');
  };
  api.getSettings().then(updateStatus).catch((error) => setStatus(error.message, true));
})();