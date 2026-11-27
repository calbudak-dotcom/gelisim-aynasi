---
name: gelisim-aynasi-ozellik
description: Gelişim Aynası (Next.js, TypeScript, Supabase) için 100 puanlık öğrenci takip sistemine yeni modül, veritabanı tablosu, RLS politikası, Server Action ve Türkçe mobil-öncelikli arayüz bileşeni geliştirir. Yeni özellik, form, rapor veya puanlama modülü istendiğinde kullan.
---

# Gelişim Aynası Özellik Geliştirme Prosedürü

Bu beceri tetiklendiğinde aşağıdaki 5 adımı sırasıyla uygula:

## Adım 1: Mevcut Kodu ve Şemayı İncele
- Mevcut `supabase/migrations/` dosyalarını, `lib/scoring.ts` (veya puanlama yardımcılarını) ve ilgili `app/` rotalarını oku.
- Aynı amaçlı bir tablo, tip veya bileşen zaten varsa yenisini açmak yerine mevcut yapıyı genişlet.

## Adım 2: Uygulama Planı Hazırla
Kod yazmadan önce şu başlıkları içeren kısa bir Türkçe plan sun:
- Etkilenen roller (`student`, `parent`, `coach`)
- 100 puanlık modele etkisi
- Oluşturulacak veya güncellenecek SQL, TypeScript ve Next.js dosyaları

## Adım 3: Veritabanı ve Tipleri Oluştur
- `supabase/migrations/` altına RLS politikaları, indeksler ve kısıtlamaları (ör. `CHECK (score BETWEEN 0 AND 100)`) tam olan SQL dosyasını yaz.
- `types/` veya `lib/types/` altında veritabanı satırı ve form girdisi için TypeScript arayüzlerini tanımla.

## Adım 4: İş Mantığı ve Arayüzü Kodla
- Puan hesaplama mantığını saf (pure) TypeScript fonksiyonu olarak yaz; `// TODO` bırakma.
- Next.js Server Action içinde oturum doğrulaması (`supabase.auth.getUser()`), veri doğrulaması ve `revalidatePath()` çağrısını eksiksiz kur.
- Tailwind CSS ile mobil ekranda rahat dokunulabilir (en az `44px` dokunma alanı), Türkçe etiketli arayüz bileşenini yaz.

## Adım 5: Doğrulama ve Teslim
- `npx tsc --noEmit` çalıştır ve tip hatası varsa düzelt.
- Geliştirme sunucusu çalışıyorsa dahili tarayıcı ile ilgili rotayı `390x844` mobil boyutta açıp yerleşim, Türkçe metin ve konsol hatalarını kontrol et.
- Sonuç özetinde Supabase SQL Editor'da çalıştırılacak migration dosya yolunu ve manuel test adımlarını madde madde listele.
