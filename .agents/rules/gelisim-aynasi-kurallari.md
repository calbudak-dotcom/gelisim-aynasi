---
trigger: always_on
description: Gelişim Aynası (Next.js, TypeScript, Supabase) projesi için kalıcı mimari, puanlama ve Türkçe arayüz kuralları.
---

# Gelişim Aynası — Proje Kuralları

Bu proje, **Cüneyt Hocam** online öğrenci koçluğu kapsamında yaklaşık 30 YKS (TYT/AYT) ve LGS öğrencisinin günlük ve haftalık gelişimini takip eden **Gelişim Aynası** web uygulamasıdır.

## 1. Teknoloji Yığını ve Kod Standartları
- **Framework:** Next.js App Router (`app/` dizini). Varsayılan olarak Server Component kullan; yalnızca form etkileşimi, grafik veya tarayıcı durumu gerektiren bileşenlerde `"use client"` ekle.
- **Dil:** Katı TypeScript (`strict: true`). `any` tipi kullanma; Supabase satır tipleri ve form şemaları için açık `interface` veya `type` tanımla.
- **Veritabanı ve Oturum:** Supabase istemcisi için `@supabase/ssr` yapısını kullan. Veri mutasyonlarını Next.js Server Actions veya doğrulanmış Route Handler üzerinden yürüt.
- **Stil:** Tailwind CSS ile mobil-öncelikli (`390px` telefon ekranı öncelikli) tasarım yap. Yüksek kontrastlı, okunaklı tipografi kullan; marka vurgularında koyu zemin + sarı/amber vurgu paletine uyum sağla.
- **Eksiksiz İş Mantığı:** Puanlama hesaplamalarında, form doğrulamalarında veya veri dönüşümlerinde asla `// TODO` veya yarım bırakılmış yer tutucu kod bırakma.

## 2. 100 Puanlık Değerlendirme Modeli (4 Ana Sütun)
Tüm modüller aşağıdaki 4 sütunlu yapıya uygun veri üretir veya okur:
1. **Öğrenci Günlük Hedefleri:** 06:00 Her Sabah Motivasyon katılımı, 06:30 günlük çalışma planı ve ekran süresi bildirimi, 22:30 akşam tamamlama raporu ve çalışma süresi.
2. **Veli Haftalık Gözlemleri:** Velinin haftalık çalışma düzeni, odaklanma ve ev içi gözlem formu.
3. **Deneme ve Sınav Sonuçları:** TYT, AYT ve LGS deneme netleri, ders bazlı doğruluk ve ilerleme grafikleri.
4. **Koç Değerlendirmesi:** Cüneyt Hocam'ın haftalık nitel yorumu ve nicel koçluk puanı.

- Toplam puan her zaman `0` ile `100` arasında sınırlandırılmalı (`Math.max(0, Math.min(100, score))`) ve puan hesaplama kuralları tek merkezde (`lib/scoring.ts`) toplanmalıdır.

## 3. Roller ve Türkçe Arayüz
- Sistemde üç rol vardır: `student` (Öğrenci), `parent` (Veli) ve `coach` (Koç — Cüneyt Hocam).
- Tüm arayüz metinleri, buton etiketleri, doğrulama hata mesajları, boş durum ekranları ve tarih/saat gösterimleri (`tr-TR`) doğal ve net **Türkçe** olmalıdır.
- Butonlar genel "Gönder" yerine eylemi söylemelidir (ör. "Günlük Hedefi Kaydet", "Deneme Netini Ekle").

## 4. Ajan Çalışma Disiplini
- Çoklu dosya değişikliği yapmadan önce uygulama planı çıkar ve onay bekle.
- Kod yazdıktan sonra terminalde `npx tsc --noEmit` çalıştırarak tip hatası olmadığını doğrula.
- Arayüz değişikliği yaptıysan dahili tarayıcıyla hem mobil (`390x844`) hem masaüstü (`1280x800`) görünümünü kontrol et.
