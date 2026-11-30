# Zoryak AI — Windows Desktop

Zoryak AI'nin Windows masaüstü uygulaması. Sohbet, kod laboratuvarı, görsel üretimi ve ZARVIS gerçek zamanlı sesli asistanını içerir.

## Özellikler

- ChatGPT tarzı sohbet ana menüsü, sohbet geçmişi ve yeni sohbet.
- Kod laboratuvarı: Gemini ile programlama yardımı ve kod üretimi.
- `+` araç menüsü: fotoğraf üretimi, kod modu, metin yazma; video ve dosya seçenekleri arayüzde yer alır.
- ZARVIS: çift yönlü gerçek zamanlı mikrofon/ses sohbeti, konuşma metni ve ses duyulduğunda tepki veren HUD çekirdeği.
- ZARVIS'in 12 seçilebilir Gemini Live ses profili; varsayılan Orus.
- Sol panelde canlı saat, gün, ay ve yıl.
- Açık/koyu tema ve yerel sohbet geçmişi.
- Gemini, Cloudflare ve Gemini Live bağlantıları.
- API anahtarları Electron safeStorage ile Windows'ta şifreli saklanır.
- Renderer tarafında Node erişimi kapalı, context isolation ve sandbox açık.

## AI sağlayıcıları

- Yazılı sohbet ve kod: Google Gemini API, `gemini-3.5-flash-lite`.
- ZARVIS gerçek zamanlı ses: Gemini Live API, `gemini-3.1-flash-live-preview`.
- Fotoğraf: Cloudflare Workers AI, `@cf/black-forest-labs/flux-1-schnell`.

Gemini API anahtarı: https://aistudio.google.com/app/apikey
Cloudflare Account ID ve Workers AI API tokenı: https://dash.cloudflare.com/

Uygulamayı açınca **Ayarlar** bölümüne anahtarları gir. ZARVIS ilk açılışında mikrofon izni ister. Ses profili seçimi bir sonraki ses oturumunda uygulanır.

Google Gemini ücretsiz katmanında Live API kullanımı ücretsiz kota kapsamında sunulabilir; limitler ve model erişimi hesaba göre değişebilir. Ücretsiz katmandaki içerikler Google tarafından ürün geliştirme için kullanılabilir. Hassas veri göndermeden önce güncel koşulları incele. Cloudflare ücretsiz kullanım kotası da hesap ve model şartlarına bağlıdır.

Video üretim düğmesi arayüzde bulunur ancak bu sürümde video sağlayıcısı bağlanmadığı için henüz üretim yapmaz.

## Geliştirme

Node.js 24 ve npm gerekir:

```powershell
npm install
npm start
npm test
npm run dist:win
```

Windows x64 kurulum dosyası `release/ZoryakAI-Setup-1.1.0.exe` konumuna çıkar.

## GitHub Actions

`main` dalına ilgili kaynak kodu gönderildiğinde **Build Zoryak AI for Windows** iş akışı otomatik çalışır. **Actions → Build Zoryak AI for Windows → Artifacts → ZoryakAI-Windows-Setup** bölümünden kurulum ZIP'ini indir.
