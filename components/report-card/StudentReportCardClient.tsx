"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Eye,
  MessageSquareQuote,
  Sparkles,
  Target,
} from "lucide-react";
import {
  formatTurkishShortDay,
  formatTurkishWeekRange,
  shiftWeekIsoDate,
} from "@/lib/date";
import type {
  ReportCardGradeBand,
  StudentReportCardPageData,
} from "@/lib/types/report-card";

interface StudentReportCardClientProps {
  initialData: StudentReportCardPageData;
}

function getGradeBandClasses(band: ReportCardGradeBand): string {
  switch (band) {
    case "Üstün Başarı":
      return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
    case "Güçlü İlerleme":
      return "border-amber-400/40 bg-amber-400/15 text-amber-300";
    case "Gelişime Açık":
      return "border-sky-400/40 bg-sky-400/15 text-sky-300";
    case "Yakın Takip Gerekli":
      return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  }
}

export function StudentReportCardClient({
  initialData,
}: StudentReportCardClientProps) {
  const router = useRouter();
  const { reportCard, history } = initialData;
  const canGoNextWeek =
    initialData.selectedWeekStart < initialData.currentWeekStart;

  function handleChangeWeek(weekStart: string) {
    if (weekStart > initialData.currentWeekStart) {
      return;
    }
    router.push(`/ogrenci/karne?hafta=${weekStart}`);
  }

  const pillars = [
    {
      key: "daily",
      title: "1. Günlük Hedeflerim",
      score: reportCard.dailyGoals.score,
      maxScore: reportCard.dailyGoals.maxScore,
      barClass: "bg-amber-400",
      subtitle: `${reportCard.dailyGoals.loggedDaysCount} gün kayıt • ${reportCard.dailyGoals.morningAttendanceCount} sabah 06:00 katılımı`,
      href: "/ogrenci/gunluk-takip",
      linkLabel: "Günlük Takibe Git",
      icon: ClipboardCheck,
    },
    {
      key: "parent",
      title: "2. Veli Haftalık Gözlemi",
      score: reportCard.parentObservation.score,
      maxScore: reportCard.parentObservation.maxScore,
      barClass: "bg-emerald-400",
      subtitle:
        reportCard.parentObservation.rawScore !== null
          ? `Veli ham puanı: ${reportCard.parentObservation.rawScore}/20`
          : "Bu hafta veli gözlemi henüz girilmedi",
      href: null,
      linkLabel: null,
      icon: Eye,
    },
    {
      key: "exam",
      title: "3. Deneme ve Sınavlarım",
      score: reportCard.mockExam.score,
      maxScore: reportCard.mockExam.maxScore,
      barClass: "bg-sky-400",
      subtitle:
        reportCard.mockExam.latestExamName &&
        reportCard.mockExam.latestExamNet !== null
          ? `${reportCard.mockExam.latestExamName} (${reportCard.mockExam.latestExamNet}/${reportCard.mockExam.latestExamMaxQuestions} net)${reportCard.mockExam.usedFallbackRecentExam ? " • Son 14 gün" : ""}`
          : "Bu dönem için kayıtlı deneme bulunamadı",
      href: "/ogrenci/denemeler",
      linkLabel: "Deneme Neti Ekle",
      icon: BarChart3,
    },
    {
      key: "coach",
      title: "4. Cüneyt Hocam Değerlendirmesi",
      score: reportCard.coachEvaluation.score,
      maxScore: reportCard.coachEvaluation.maxScore,
      barClass: "bg-violet-400",
      subtitle: reportCard.coachEvaluation.evaluated
        ? "Haftalık koçluk puanı kaydedildi"
        : "Cüneyt Hocam değerlendirmesi bekleniyor",
      href: null,
      linkLabel: null,
      icon: Award,
    },
  ] as const;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-5 pb-12 sm:px-6 sm:py-8">
      {/* Başlık ve Hafta Değiştirici */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Gelişim Aynası • Haftalık 100 Puanlık Karne
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Haftalık Gelişim Karnem
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            4 ana sütundaki toplam performansını ve Cüneyt Hocam&apos;ın sana
            özel haftalık notunu incele.
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#262E45] bg-[#121621] p-2">
          <button
            type="button"
            onClick={() =>
              handleChangeWeek(shiftWeekIsoDate(initialData.selectedWeekStart, -1))
            }
            aria-label="Önceki hafta"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#262E45] bg-[#090B10] text-slate-200 transition hover:border-amber-400/50 hover:text-amber-300"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="min-w-[160px] px-2 text-center">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <Calendar className="h-3.5 w-3.5" />
              <span>
                {initialData.selectedWeekStart === initialData.currentWeekStart
                  ? "Bu Hafta"
                  : "Geçmiş Hafta"}
              </span>
            </div>
            <p className="text-xs font-semibold text-white">
              {formatTurkishWeekRange(initialData.selectedWeekStart)}
            </p>
          </div>

          <button
            type="button"
            disabled={!canGoNextWeek}
            onClick={() =>
              handleChangeWeek(shiftWeekIsoDate(initialData.selectedWeekStart, 1))
            }
            aria-label="Sonraki hafta"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#262E45] bg-[#090B10] text-slate-200 transition hover:border-amber-400/50 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </section>

      {/* Hero 100 Puanlık Karne Kartı */}
      <section className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#181E30] via-[#121724] to-[#0D1019] p-5 shadow-xl sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Toplam Gelişim Aynası Puanın</span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-5xl font-extrabold tracking-tight text-white">
                {reportCard.totalScore}
              </span>
              <span className="font-mono text-lg font-bold text-slate-400">
                / 100
              </span>
            </div>
            <span
              className={`mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-bold ${getGradeBandClasses(
                reportCard.gradeBand
              )}`}
            >
              {reportCard.gradeBand}
            </span>
          </div>

          {/* 4 Sütun Mini Özet */}
          <div className="grid grid-cols-2 gap-2.5 sm:w-80">
            {pillars.map((pillar) => (
              <div
                key={pillar.key}
                className="rounded-xl border border-[#262E45] bg-[#090B10]/80 p-3"
              >
                <p className="truncate text-[11px] text-slate-400">
                  {pillar.title.replace(/^\d+\.\s*/, "")}
                </p>
                <p className="mt-1 font-mono text-base font-extrabold text-white">
                  {pillar.score}
                  <span className="text-xs font-normal text-slate-400">
                    /{pillar.maxScore}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Genel İlerleme Çubuğu */}
        <div className="mt-5">
          <div className="h-3 w-full overflow-hidden rounded-full bg-[#090B10]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-500"
              style={{
                width: `${Math.max(4, Math.min(100, reportCard.totalScore))}%`,
              }}
            />
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-400">
            <span>0</span>
            <span>50 Gelişime Açık</span>
            <span>70 Güçlü</span>
            <span>85+ Üstün</span>
            <span>100</span>
          </div>
        </div>
      </section>

      {/* Cüneyt Hocam'ın Haftalık Değerlendirme Notu */}
      <section className="rounded-2xl border border-amber-400/30 bg-[#121621] p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
            <MessageSquareQuote className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Cüneyt Hocam&apos;ın Haftalık Değerlendirmesi
            </h2>
            <p className="text-xs text-slate-400">
              {reportCard.coachEvaluation.evaluated
                ? `Koçluk Puanı: ${reportCard.coachEvaluation.score} / 20`
                : "Bu hafta için koç yorumu henüz girilmedi."}
            </p>
          </div>
        </div>

        {reportCard.coachEvaluation.evaluated &&
        reportCard.coachEvaluation.qualitativeComment ? (
          <div className="mt-4 space-y-3">
            <blockquote className="rounded-xl border-l-4 border-amber-400 bg-[#090B10] p-4 text-sm leading-relaxed text-slate-100">
              {reportCard.coachEvaluation.qualitativeComment}
            </blockquote>

            {reportCard.coachEvaluation.nextWeekFocus && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                <Target className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-bold text-emerald-300">
                    Gelecek Hafta Öncelikli Odak Hedefin
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {reportCard.coachEvaluation.nextWeekFocus}
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-[#262E45] bg-[#090B10] p-4 text-xs text-slate-400">
            Cüneyt Hocam haftalık değerlendirmeni ve koçluk puanını kaydettiğinde
            notun burada görünecek.
          </p>
        )}
      </section>

      {/* 4 Sütun Ayrıntılı Döküm Kartları */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {pillars.map((pillar) => {
          const Icon = pillar.icon;
          const pct = Math.round((pillar.score / pillar.maxScore) * 100);
          return (
            <div
              key={pillar.key}
              className="flex flex-col justify-between rounded-2xl border border-[#262E45] bg-[#121621] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">
                      {pillar.title}
                    </h3>
                  </div>
                  <span className="font-mono text-sm font-extrabold text-amber-300">
                    {pillar.score}/{pillar.maxScore}
                  </span>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#090B10]">
                  <div
                    className={`h-full rounded-full ${pillar.barClass} transition-all`}
                    style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                  />
                </div>

                <p className="mt-2.5 text-xs text-slate-400">{pillar.subtitle}</p>
              </div>

              {pillar.href && pillar.linkLabel && (
                <Link
                  href={pillar.href}
                  className="mt-3 inline-flex min-h-[40px] w-fit items-center gap-1.5 text-xs font-bold text-amber-300 hover:text-amber-200"
                >
                  <span>{pillar.linkLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          );
        })}
      </section>

      {/* Son 6 Hafta Karne Trend Grafiği */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <h2 className="text-sm font-bold text-white">
          Son 6 Hafta 100 Puanlık Karne Gelişimin
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">
          Herhangi bir haftaya dokunarak o haftanın karnesini açabilirsin.
        </p>

        <div className="mt-4 grid grid-cols-6 gap-2">
          {history.map((point) => {
            const selected =
              point.weekStartDate === initialData.selectedWeekStart;
            const heightPct = Math.max(8, Math.min(100, Math.round(point.totalScore)));
            return (
              <button
                key={point.weekStartDate}
                type="button"
                onClick={() => handleChangeWeek(point.weekStartDate)}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-1.5 transition ${
                  selected
                    ? "border-amber-400 bg-amber-400/10"
                    : "border-transparent hover:border-[#262E45] hover:bg-[#090B10]"
                }`}
              >
                <span className="font-mono text-xs font-bold text-amber-300">
                  {Math.round(point.totalScore)}
                </span>
                <div className="flex h-24 w-full items-end rounded-lg bg-[#090B10] p-1">
                  <div
                    className={`w-full rounded-md transition-all ${
                      selected
                        ? "bg-amber-400"
                        : "bg-gradient-to-t from-amber-500/80 to-amber-300/80"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-slate-300">
                  {formatTurkishShortDay(point.weekStartDate)}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
