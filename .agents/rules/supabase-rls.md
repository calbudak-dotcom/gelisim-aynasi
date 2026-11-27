---
trigger: glob
globs: "**/*.sql, **/supabase/**, **/lib/supabase/**"
description: Gelişim Aynası Supabase SQL migration, indeks ve Row Level Security (RLS) güvenlik kuralları.
---

# Supabase SQL ve RLS Güvenlik Kuralları

1. **Zorunlu RLS:** Oluşturulan her yeni tabloda mutlaka `ALTER TABLE public.<tablo_adi> ENABLE ROW LEVEL SECURITY;` satırı bulunmalıdır.
2. **Rol Bazlı Erişim Matrisi:**
   - `student`: Yalnızca `student_id = auth.uid()` olan kendi satırlarını okuyabilir ve kendi günlük hedef/deneme kayıtlarını ekleyip güncelleyebilir.
   - `parent`: Yalnızca velisi olduğu öğrencinin kayıtlarını (`parent_student_links` veya `parent_id = auth.uid()` ilişkisiyle) okuyabilir ve haftalık veli gözlemi girebilir.
   - `coach` (Cüneyt Hocam): Profil rolü `'coach'` olan kullanıcı tüm öğrencilerin kayıtlarını okuyabilir, koç değerlendirmesi yazabilir ve tüm verileri yönetebilir.
3. **Yabancı Anahtar ve İndeksler:**
   - Her ilişkisel tabloda `student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` tanımla.
   - Tarih bazlı sorgular için `(student_id, created_at DESC)` veya `(student_id, target_date DESC)` bileşik indeksi ekle.
4. **Gizli Anahtar Güvenliği:** `SUPABASE_SERVICE_ROLE_KEY` asla `"use client"` bileşenlerinde, `NEXT_PUBLIC_*` değişkenlerinde veya tarayıcıya giden kodlarda kullanılamaz.
5. **Migration Adlandırması:** Yeni SQL dosyalarını `supabase/migrations/YYYYMMDDHHMMSS_aciklama.sql` biçiminde ve tekrar çalıştırılabilir (`IF NOT EXISTS`) olacak şekilde yaz.
