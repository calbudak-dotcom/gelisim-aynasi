"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HeartHandshake,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import {
  formatTurkishTime,
  formatTurkishWeekRange,
  shiftWeekIsoDate,
} from "@/lib/date";
import type { CoachParentObservationsData } from "@/lib/types/parent-observation";
import type { ExamTrack } from "@/types/database";

type CoachObsFilterKey =
  | "all"
  | "submitted"
  | "pending"
  | "support"
  | "yks"
  | "lgs";

interface CoachParentObservationsClientProps {
  initialData: CoachParentObservationsData;
}

const EXAM_TRACK_LABELS: Record<ExamTrack, string> = {
  YKS_SAY: "YKS SAY",
  YKS_EA: "YKS EA",
  YKS_SOZ: "YKS SÖZ",
  YKS_DIL: "YKS DİL",
  LGS: "LGS",
};

const FILTER_OPTIONS: ReadonlyArray<{ key: CoachObsFilterKey; label: string }> =
  [
    { key: "all", label: "Tümü" },
    { key: "submitted", label: "Gözlem Gelenler" },
    { key: "pending", label: "Bekleyenler" },
    { key: "support", label: "Destek İsteyenler" },
    { key: "yks", label: "YKS" },
    { key: "lgs", label: "LGS" },
  ];

export function CoachParentObservationsClient({
  initialData,
}: CoachParentObservationsClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeFilter, setActiveFilter] = useState<CoachObsFilterKey>("all");

  const canGoNextWeek =
    initialData.selectedWeekStart < initialData.currentWeekStart;

  function handleChangeWeek(weekStart: string) {
    if (weekStart > initialData.currentWeekStart) {
      return;
    }
    router.push(`/koc/veli-gozlemleri?hafta=${weekStart}`);
  }

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("tr-TR");

    return initialData.items.filter((item) => {
      if (query) {
        const studentMatch = item.studentName
          .toLocaleLowerCase("tr-TR")
          .includes(query);
        const parentMatch = item.linkedParentNames.some((name) =>
          name.toLocaleLowerCase("tr-TR").includes(query)
        );
        const noteMatch = item.observations.some((obs) =>
          (obs.parentNote ?? "").toLocaleLowerCase("tr-TR").includes(query)
        );
        if (!studentMatch && !parentMatch && !noteMatch) {
          return false;
        }
      }

      switch (activeFilter) {
        case "submitted":
          return item.status === "submitted";
        case "pending":
          return item.status === "pending";
        case "support":
          return item.hasSupportRequest;
        case "yks":
          return item.examTrack !== null && item.examTrack.startsWith("YKS");
        case "lgs":
          return item.examTrack === "LGS";
        case "all":
        default:
          return true;
      }
    });
  }, [initialData.items, searchQuery, activeFilter]);

  const { stats } = initialData;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Üst Başlık ve Hafta Değiştirici */}
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            100 Puanlık Model • Sütun 2 (0–15 Puan)
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Veli Haftalık Gözlemleri
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Aktif öğrencilerin ev içi çalışma düzeni, odaklanma ve veli destek
            taleplerini haftalık izleyin.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-[#262E45] bg-[#121621] p-2">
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

          <div className="min-w-[168px] px-2 text-center">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <Calendar className="h-3.5 w-3.5" />
              <span>
                {initialData.selectedWeekStart === initialData.currentWeekStart
                  ? "Bu Hafta"
                  : "Seçili Hafta"}
              </span>
            </div>
            <p className="text-xs font-semibold text-white sm:text-sm">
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

      {/* Özet İstatistik Kartları */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Gözlem Gelen</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">
            {stats.submittedStudentCount}
            <span className="text-sm font-semibold text-slate-400">
              {" "}
              / {stats.totalActiveStudents}
            </span>
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Aktif öğrenci</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Gözlem Bekleyen</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">
            {stats.pendingStudentCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Bu hafta giriş yok</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ort. Veli Puanı</span>
            <Sparkles className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-300">
            {stats.averageWeightedScore !== null
              ? `${stats.averageWeightedScore}`
              : "—"}
            <span className="text-xs font-semibold text-slate-400"> / 15</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {stats.averageRawScore !== null
              ? `Ham ortalama: ${stats.averageRawScore} / 20`
              : "Henüz veri yok"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Destek Talebi</span>
            <HeartHandshake className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">
            {stats.supportRequestCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Görüşme isteyen veli</p>
        </div>
      </section>

      {/* Arama ve Filtreler */}
      <section className="space-y-3 rounded-2xl border border-[#262E45] bg-[#121621] p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Öğrenci adı, veli adı veya gözlem notunda ara..."
            className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((option) => {
            const active = activeFilter === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setActiveFilter(option.key)}
                className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-bold transition ${
                  active
                    ? "border-amber-400 bg-amber-400 text-slate-950"
                    : "border-[#262E45] bg-[#090B10] text-slate-300 hover:border-amber-400/50 hover:text-white"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Öğrenci Gözlem Kartları */}
      {filteredItems.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#262E45] bg-[#121621]/60 p-8 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-500" />
          <h2 className="mt-3 text-base font-bold text-white">
            Bu Filtrede Kayıt Bulunamadı
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {initialData.items.length === 0
              ? "Henüz aktif öğrenci eklenmemiş. Öğrencilerim ekranından öğrenci ve veli ekleyebilirsiniz."
              : "Arama metnini veya filtre seçimini değiştirerek diğer öğrencileri görüntüleyebilirsiniz."}
          </p>
        </section>
      ) : (
        <section className="space-y-3">
          {filteredItems.map((item) => (
            <article
              key={item.studentId}
              className={`rounded-2xl border p-4 sm:p-5 ${
                item.hasSupportRequest
                  ? "border-rose-500/45 bg-[#15131E]"
                  : "border-[#262E45] bg-[#121621]"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-white">
                      {item.studentName}
                    </h2>
                    {item.examTrack && (
                      <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                        {EXAM_TRACK_LABELS[item.examTrack]}
                      </span>
                    )}
                    {item.gradeLevel && (
                      <span className="rounded-full border border-[#262E45] bg-[#090B10] px-2.5 py-0.5 text-[11px] text-slate-300">
                        {item.gradeLevel}
                      </span>
                    )}
                    {item.hasSupportRequest && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
                        <HeartHandshake className="h-3 w-3" />
                        <span>Veli Destek İstiyor</span>
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-xs text-slate-400">
                    {item.linkedParentNames.length > 0 ? (
                      <>Bağlı veli: {item.linkedParentNames.join(", ")}</>
                    ) : (
                      <span className="text-amber-300/90">
                        Henüz veli bağlı değil —{" "}
                        <Link
                          href="/koc/ogrenciler"
                          className="underline underline-offset-2 hover:text-amber-200"
                        >
                          Öğrencilerim ekranından veli bağla
                        </Link>
                      </span>
                    )}
                  </p>
                </div>

                {item.status === "submitted" &&
                item.averageRawScore !== null &&
                item.averageWeightedScore !== null ? (
                  <div className="flex items-center gap-2 self-start rounded-xl border border-amber-400/30 bg-[#090B10] px-3.5 py-2">
                    <div className="text-right">
                      <p className="font-mono text-sm font-extrabold text-amber-300">
                        {item.averageWeightedScore} / 15
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        Ham: {item.averageRawScore} / 20
                      </p>
                    </div>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#262E45] bg-[#090B10] px-3 py-1.5 text-xs font-semibold text-slate-400">
                    <AlertCircle className="h-3.5 w-3.5 text-slate-500" />
                    <span>Bu hafta gözlem girilmedi</span>
                  </span>
                )}
              </div>

              {item.observations.length > 0 && (
                <div className="mt-4 space-y-3">
                  {item.observations.map((obs) => {
                    const updatedTime = formatTurkishTime(obs.updatedAt);
                    return (
                      <div
                        key={obs.observationId}
                        className="rounded-xl border border-[#262E45] bg-[#090B10] p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-200">
                            Veli: {obs.parentName}
                          </span>
                          <span className="text-slate-400">
                            Ham {obs.rawScore}/20 • Katkı {obs.weightedScore}/15
                            {updatedTime ? ` • ${updatedTime}` : ""}
                          </span>
                        </div>

                        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <div className="rounded-lg border border-[#1E2538] bg-[#121621] px-2.5 py-1.5">
                            <p className="text-[10px] text-slate-400">
                              Çalışma Düzeni
                            </p>
                            <p className="font-mono text-xs font-bold text-white">
                              {obs.studyRoutineScore} / 5
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#1E2538] bg-[#121621] px-2.5 py-1.5">
                            <p className="text-[10px] text-slate-400">
                              Odaklanma
                            </p>
                            <p className="font-mono text-xs font-bold text-white">
                              {obs.focusAttentionScore} / 5
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#1E2538] bg-[#121621] px-2.5 py-1.5">
                            <p className="text-[10px] text-slate-400">
                              Ekran &amp; Uyku
                            </p>
                            <p className="font-mono text-xs font-bold text-white">
                              {obs.screenSleepDisciplineScore} / 5
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#1E2538] bg-[#121621] px-2.5 py-1.5">
                            <p className="text-[10px] text-slate-400">
                              Motivasyon
                            </p>
                            <p className="font-mono text-xs font-bold text-white">
                              {obs.motivationMoodScore} / 5
                            </p>
                          </div>
                        </div>

                        {obs.parentNote && (
                          <p className="mt-3 rounded-lg border-l-2 border-amber-400/60 bg-[#121621] px-3 py-2 text-xs leading-relaxed text-slate-200">
                            “{obs.parentNote}”
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
