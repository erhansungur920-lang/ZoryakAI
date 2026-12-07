# Gün Sayar

Türkiye odaklı özel gün ve geri sayım uygulaması. Web/PWA olarak çalışır; aynı web arayüzü Capacitor ile Android'e, Electron ile Windows masaüstüne paketlenebilir.

## Özellikler
- Yılbaşı, 23 Nisan, 19 Mayıs, 15 Temmuz, 30 Ağustos, 29 Ekim, 10 Kasım, Cadılar Bayramı, Noel ve diğer özel günler.
- Gün, saat, dakika ve saniye bazında canlı geri sayım.
- Yaklaşan etkinliği öne çıkaran sayaç.
- Arama, kategori filtreleri ve kişisel tarih ekleme.
- Açık/koyu tema, yerel saklama ve çevrimdışı PWA önbelleği.
- Mobil uyumlu tasarım.

## Başlatma
Bu klasörü bir statik web sunucusunda yayınla (GitHub Pages desteklenir). PWA kurulumu ve çevrimdışı önbellek HTTPS veya localhost gerektirir.

## Tarih doğruluğu
Miladi sabit günler yıllık hesaplanır. Anneler ve Babalar Günü hareketli pazar günleri olarak hesaplanır. Dini bayramlar her yıl değiştiği için resmî takvim doğrulaması gerekir; bu ilk sürümde dini bayram tarihleri sabitlenmemiştir. Resmî tatil/yarım gün statüsü ayrıca yayımlanan kararlara göre kontrol edilmelidir.

## Android ve Windows
Arayüz PWA tabanlıdır. Android paketi için Capacitor Android projesi, Windows masaüstü paketi için Electron sarmalayıcısı eklenebilir. Bu commit web/PWA sürümünü sağlar; APK ve EXE henüz derlenmiş değildir.
