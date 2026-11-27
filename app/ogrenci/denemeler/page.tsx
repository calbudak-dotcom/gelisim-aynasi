import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { SetupRequiredCard } from "@/components/layout/SetupRequiredCard";
import { StudentMockExamsClient } from "@/components/mock-exams/StudentMockExamsClient";
import { getCurrentSessionProfile } from "@/lib/queries/daily-checkins";
import { getStudentMockExamsPageData } from "@/lib/queries/mock-exams";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default async function StudentMockExamsPage() {
  if (!getSupabaseEnv()) {
    return <SetupRequiredCard />;
  }

  const { userId, profile } = await getCurrentSessionProfile();
  if (!userId) {
    redirect("/giris");
  }

  if (!profile) {
    return (
      <SetupRequiredCard
        title="Profil Kaydınız Henüz Oluşturulmamış"
        description="Supabase auth hesabınız aktif ancak public.profiles tablosunda profil kaydınız bulunamadı. Lütfen Cüneyt Hocam ile iletişime geçin."
      />
    );
  }

  if (profile.role !== "student") {
    return (
      <div className="min-h-screen bg-[#090B10]">
        <AppHeader
          profile={profile}
          activePath={
            profile.role === "coach" ? "/koc/denemeler" : "/veli/gozlem-formu"
          }
        />
        <main className="mx-auto max-w-xl px-4 py-12">
          <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-6">
            <h1 className="text-lg font-bold text-white">
              Bu Ekran Yalnızca Öğrenci Hesapları İçindir
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              {profile.role === "coach"
                ? "Koç hesabıyla giriş yaptınız. Tüm öğrencilerin denemelerini Koç Denemeler ekranından yönetebilirsiniz."
                : "Veli hesabıyla giriş yaptınız. Haftalık gözlem formunuza dönebilirsiniz."}
            </p>
            <Link
              href={
                profile.role === "coach"
                  ? "/koc/denemeler"
                  : "/veli/gozlem-formu"
              }
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950"
            >
              {profile.role === "coach"
                ? "Koç Denemeler Paneline Git"
                : "Veli Gözlem Formuna Git"}
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const pageData = await getStudentMockExamsPageData(profile);

  return (
    <div className="min-h-screen bg-[#090B10]">
      <AppHeader profile={profile} activePath="/ogrenci/denemeler" />
      <StudentMockExamsClient initialData={pageData} />
    </div>
  );
}
