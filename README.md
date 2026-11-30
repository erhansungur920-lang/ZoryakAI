# Zoryak AI — Windows

Bu depo artık mevcut ZoryakAI arayüzünü Windows masaüstü uygulaması olarak paketler.

## Özellikler
- Windows x64 masaüstü uygulaması ve NSIS kurulum dosyası.
- Gemini API ile gerçek sohbet.
- Cloudflare Workers AI / FLUX.1 Schnell ile görsel üretimi ve dosyaya kaydetme.
- Sohbet ekranı, yeni sohbet ve AI bağlantı ayarları.
- API anahtarları Electron safeStorage ile Windows hesabında şifreli saklanır.
- Electron güvenliği: context isolation, sandbox, Node entegrasyonu kapalı ve sınırlı preload köprüsü.

## Kurulum dosyasını indir
1. GitHub deposunda **Actions** sekmesini aç.
2. **Build Zoryak AI for Windows** iş akışının son başarılı çalışmasını seç.
3. **Artifacts** bölümünden **ZoryakAI-Windows-Setup** dosyasını indir.
4. ZIP dosyasını açıp `ZoryakAI-Setup-1.0.0.exe` kurulumunu çalıştır.

## AI servislerini bağla
- Gemini API anahtarı: https://aistudio.google.com/app/apikey
- Cloudflare paneli: https://dash.cloudflare.com/

Uygulamayı açınca **Ayarlar** bölümüne Gemini API anahtarını, Cloudflare Account ID ve Workers AI erişimli API tokenını gir.

Gemini modeli: `gemini-3.5-flash-lite`.
Görsel modeli: `@cf/black-forest-labs/flux-1-schnell`.

Sağlayıcıların ücretsiz katmanları kota ve model erişimine tabidir; sınırsız değildir. Gemini ücretsiz katmanında gönderilen içerikler Google tarafından ürünlerini geliştirmek için kullanılabilir. Hassas veri göndermeden önce güncel sağlayıcı koşullarını incele.

## Geliştirme
Node.js 24 ve npm:

```powershell
npm install
npm start
npm test
npm run dist:win
```

Windows kurulum çıktısı `release/` klasörüne yazılır. GitHub Actions her ilgili değişiklikte otomatik Windows derlemesi üretir.
