import { AlertTriangle } from "lucide-react";

interface SetupRequiredCardProps {
  title?: string;
  description?: string;
}

export function SetupRequiredCard({
  title = "Supabase Bağlantısı Yapılandırılmadı",
  description = "Uygulamayı canlı veritabanı ile kullanmak için proje kök dizininde .env.local dosyasını oluşturup Supabase bilgilerinizi girin.",
}: SetupRequiredCardProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-4 py-10">
      <section className="w-full rounded-2xl border border-amber-400/30 bg-[#121621] p-6 shadow-xl">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-white">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">{description}</p>
        <div className="mt-5 rounded-xl border border-[#262E45] bg-[#090B10] p-4 font-mono text-xs text-amber-300">
          <p>NEXT_PUBLIC_SUPABASE_URL=https://PROJE-ID.supabase.co</p>
          <p className="mt-1">NEXT_PUBLIC_SUPABASE_ANON_KEY=SUPABASE-ANON-KEY</p>
        </div>
        <p className="mt-4 text-xs text-slate-400">
          Ardından <span className="text-slate-200">supabase/migrations/</span> altındaki
          SQL dosyalarını Supabase SQL Editor üzerinde sırayla çalıştırın.
        </p>
      </section>
    </main>
  );
}
