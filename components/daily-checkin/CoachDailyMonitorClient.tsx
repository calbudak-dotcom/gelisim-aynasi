"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Search,
  Smartphone,
  Sun,
  Users,
  XCircle,
} from "lucide-react";
import { reviewStudentDailyCheckinAction } from "@/app/actions/daily-checkins";
import {
  formatDurationMinutes,
  formatTurkishLongDate,
  isValidIsoDate,
} from "@/lib/date";
import { clampScore, DAILY_GOAL_SCORE_RULES } from "@/lib/scoring";
import type { ExamTrack } from "@/types/database";
import type {
  CoachDailyDashboardData,
  CoachStudentDailyItem,
} from "@/types/daily-checkin";

type CoachFilterKey =
  | "all"
  | "missing"
  | "no_morning"
  | "high_screen"
  | "pending_review"
  | "yks"
  | "lgs";

interface CoachDailyMonitorClientProps {
  initialData: CoachDailyDashboardData;
}

interface ReviewDraft {
  scoreText: string;
  note: string;
}

const EXAM_TRACK_LABELS: Record<ExamTrack, string> = {
  YKS_SAY: "YKS SAY",
  YKS_EA: "YKS EA",
  YKS_SOZ: "YKS SÖZ",
  YKS_DIL: "YKS DİL",
  LGS: "LGS",
};

const FILTER_OPTIONS: ReadonlyArray<{ key: CoachFilterKey; label: string }> = [
  { key: "all", label: "Tümü" },
  { key: "missing", label: "Giriş Yapmayanlar" },
  { key: "no_morning", label: "Sabah Katılmayanlar" },
  { key: "high_screen", label: "Yüksek Ekran (>3 sa)" },
  { key: "pending_review", label: "Onay Bekleyenler" },
  { key: "yks", label: "YKS" },
  { key: "lgs", label: "LGS" },
];

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }
  const [y, m, d] = isoDate.split("-");
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

export function CoachDailyMonitorClient({
  initialData,
}: CoachDailyMonitorClientProps) {
  const router = useRouter();
  const [students, setStudents] = useState<CoachStudentDailyItem[]>(
    initialData.students
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeFilter, setActiveFilter] = useState<CoachFilterKey>("all");
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ReviewDraft>>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [pendingStudentId, setPendingStudentId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("tr-TR");
    const highThreshold = DAILY_GOAL_SCORE_RULES.screenTimeThresholds.goodMaxMinutes;

    return students.filter((item) => {
      if (query && !item.fullName.toLocaleLowerCase("tr-TR").includes(query)) {
        return false;
      }

      switch (activeFilter) {
        case "missing":
          return item.status === "missing";
        case "no_morning":
          return !(item.checkin?.morning_motivation_attended ?? false);
        case "high_screen":
          return (
            item.checkin?.screen_time_minutes !== null &&
            item.checkin?.screen_time_minutes !== undefined &&
            item.checkin.screen_time_minutes > highThreshold
          );
        case "pending_review":
          return item.checkin?.coach_reviewed_at === null || item.checkin === null;
        case "yks":
          return item.examTrack !== null && item.examTrack.startsWith("YKS");
        case "lgs":
          return item.examTrack === "LGS";
        case "all":
        default:
          return true;
      }
    });
  }, [students, searchQuery, activeFilter]);

  function navigateToDate(nextDate: string) {
    if (!nextDate) {
      return;
    }
    router.push(`/koc/gunluk-takip?tarih=${nextDate}`);
  }

  function openCustomEditor(item: CoachStudentDailyItem) {
    setEditingStudentId((current) =>
      current === item.studentId ? null : item.studentId
    );
    setDrafts((prev) => ({
      ...prev,
      [item.studentId]: prev[item.studentId] ?? {
        scoreText: String(item.effectiveScore),
        note: item.checkin?.coach_note ?? "",
      },
    }));
  }

  function updateDraft(studentId: string, patch: Partial<ReviewDraft>) {
    setDrafts((prev) => {
      const current = prev[studentId] ?? { scoreText: "0", note: "" };
      return {
        ...prev,
        [studentId]: { ...current, ...patch },
      };
    });
  }

  function handleQuickApprove(item: CoachStudentDailyItem) {
    setFeedback(null);
    setPendingStudentId(item.studentId);

    startTransition(async () => {
      const result = await reviewStudentDailyCheckinAction({
        studentId: item.studentId,
        targetDate: initialData.targetDate,
        mode: "approve_auto",
        coachAdjustedScore: null,
        coachNote: item.checkin?.coach_note ?? "",
      });

      setPendingStudentId(null);

      if (!result.ok || !result.data) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      const updatedRow = result.data;
      setStudents((prev) =>
        prev.map((s) =>
          s.studentId === item.studentId
            ? {
                ...s,
                checkin: updatedRow,
                effectiveScore: updatedRow.auto_daily_score,
              }
            : s
        )
      );
      setFeedback({
        type: "success",
        text: `${item.fullName}: ${result.message}`,
      });
      router.refresh();
    });
  }

  function handleSaveCustomScore(item: CoachStudentDailyItem) {
    setFeedback(null);
    const draft = drafts[item.studentId] ?? {
      scoreText: String(item.effectiveScore),
      note: "",
    };
    const parsedScore = Number.parseInt(draft.scoreText, 10);

    if (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      setFeedback({
        type: "error",
        text: "Koç puanı 0 ile 100 arasında tam sayı olmalıdır.",
      });
      return;
    }

    setPendingStudentId(item.studentId);

    startTransition(async () => {
      const result = await reviewStudentDailyCheckinAction({
        studentId: item.studentId,
        targetDate: initialData.targetDate,
        mode: "custom_score",
        coachAdjustedScore: parsedScore,
        coachNote: draft.note,
      });

      setPendingStudentId(null);

      if (!result.ok || !result.data) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      const updatedRow = result.data;
      setStudents((prev) =>
        prev.map((s) =>
          s.studentId === item.studentId
            ? {
                ...s,
                checkin: updatedRow,
                effectiveScore:
                  updatedRow.coach_adjusted_score ?? updatedRow.auto_daily_score,
              }
            : s
        )
      );
      setEditingStudentId(null);
      setFeedback({
        type: "success",
        text: `${item.fullName}: ${result.message}`,
      });
      router.refresh();
    });
  }

  const stats = useMemo(() => {
    const totalStudents = students.length;
    let morningAttendedCount = 0;
    let planSubmittedCount = 0;
    let eveningSubmittedCount = 0;
    let reviewedCount = 0;
    let highScreenTimeCount = 0;
    let totalScoreSum = 0;
    let screenTimeSum = 0;
    let screenTimeEntries = 0;

    for (const item of students) {
      totalScoreSum += item.effectiveScore;
      const row = item.checkin;
      if (!row) {
        continue;
      }
      if (row.morning_motivation_attended) {
        morningAttendedCount += 1;
      }
      if (
        (row.daily_goal_text?.trim().length ?? 0) >=
        DAILY_GOAL_SCORE_RULES.minGoalTextLength
      ) {
        planSubmittedCount += 1;
      }
      if (row.completion_percent !== null) {
        eveningSubmittedCount += 1;
      }
      if (row.coach_reviewed_at !== null) {
        reviewedCount += 1;
      }
      if (row.screen_time_minutes !== null) {
        screenTimeSum += row.screen_time_minutes;
        screenTimeEntries += 1;
        if (
          row.screen_time_minutes >
          DAILY_GOAL_SCORE_RULES.screenTimeThresholds.goodMaxMinutes
        ) {
          highScreenTimeCount += 1;
        }
      }
    }

    return {
      totalStudents,
      morningAttendedCount,
      planSubmittedCount,
      eveningSubmittedCount,
      reviewedCount,
      highScreenTimeCount,
      averageEffectiveScore:
        totalStudents > 0 ? clampScore(totalScoreSum / totalStudents) : 0,
      averageScreenTimeMinutes:
        screenTimeEntries > 0 ? Math.round(screenTimeSum / screenTimeEntries) : null,
    };
  }, [students]);

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 pb-16 pt-5 sm:px-6">
      {/* Üst Başlık ve Tarih Gezgini */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Koç Günlük Kontrol Paneli
            </p>
            <h1 className="mt-1 text-xl font-bold text-white sm:text-2xl">
              {formatTurkishLongDate(initialData.targetDate)}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigateToDate(shiftIsoDate(initialData.targetDate, -1))}
              aria-label="Önceki Gün"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#262E45] bg-[#090B10] text-slate-200 transition hover:border-amber-400"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <label className="flex min-h-[44px] flex-1 items-center gap-2 rounded-xl border border-[#262E45] bg-[#090B10] px-3 sm:flex-none">
              <Calendar className="h-4 w-4 text-amber-400" />
              <input
                type="date"
                value={initialData.targetDate}
                onChange={(e) => navigateToDate(e.target.value)}
                className="w-full bg-transparent text-sm font-medium text-white outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() => navigateToDate(shiftIsoDate(initialData.targetDate, 1))}
              aria-label="Sonraki Gün"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#262E45] bg-[#090B10] text-slate-200 transition hover:border-amber-400"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Özet KPI Kartları */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[#262E45] bg-[#171C2B] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>06:00 Katılım</span>
              <Sun className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-white">
              {stats.morningAttendedCount}
              <span className="text-sm font-medium text-slate-400">
                {" "}
                / {stats.totalStudents}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-[#262E45] bg-[#171C2B] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Hedef / Akşam</span>
              <Users className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-white">
              {stats.planSubmittedCount}
              <span className="text-sm font-medium text-slate-400">
                {" "}
                / {stats.eveningSubmittedCount}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-[#262E45] bg-[#171C2B] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Ort. Ekran Süresi</span>
              <Smartphone className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-1.5 text-xl font-extrabold text-white">
              {formatDurationMinutes(stats.averageScreenTimeMinutes)}
            </p>
            {stats.highScreenTimeCount > 0 && (
              <p className="mt-0.5 text-[11px] text-rose-300">
                {stats.highScreenTimeCount} öğrenci 3 saat üzeri
              </p>
            )}
          </div>

          <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3.5">
            <div className="flex items-center justify-between text-xs text-amber-200">
              <span>Ortalama Puan</span>
              <CheckCircle2 className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-amber-400">
              {stats.averageEffectiveScore}
              <span className="text-sm font-medium text-amber-200/80"> / 100</span>
            </p>
            <p className="mt-0.5 text-[11px] text-amber-200/80">
              Onaylanan: {stats.reviewedCount}/{stats.totalStudents}
            </p>
          </div>
        </div>
      </section>

      {/* Arama ve Hızlı Filtreler */}
      <section className="space-y-3 rounded-2xl border border-[#262E45] bg-[#121621] p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Öğrenci adı ile ara..."
            className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setActiveFilter(opt.key)}
              className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-semibold transition ${
                activeFilter === opt.key
                  ? "border-amber-400 bg-amber-400 text-slate-950"
                  : "border-[#262E45] bg-[#171C2B] text-slate-200 hover:border-slate-500"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Geri Bildirim Bandı */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/15 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Öğrenci Listesi */}
      {filteredStudents.length === 0 ? (
        <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-8 text-center">
          <p className="text-base font-semibold text-white">
            Seçili filtreye uygun öğrenci bulunamadı.
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Arama metnini temizleyin veya farklı bir filtre seçin.
          </p>
        </section>
      ) : (
        <section className="space-y-3">
          {filteredStudents.map((item) => {
            const row = item.checkin;
            const isEditing = editingStudentId === item.studentId;
            const isRowBusy = isPending && pendingStudentId === item.studentId;
            const draft = drafts[item.studentId] ?? {
              scoreText: String(item.effectiveScore),
              note: row?.coach_note ?? "",
            };
            const highScreen =
              row?.screen_time_minutes !== null &&
              row?.screen_time_minutes !== undefined &&
              row.screen_time_minutes >
                DAILY_GOAL_SCORE_RULES.screenTimeThresholds.goodMaxMinutes;

            return (
              <article
                key={item.studentId}
                className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 transition hover:border-[#364161]"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Öğrenci Kimliği ve Durumu */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-white">
                        {item.fullName}
                      </h2>
                      {item.examTrack && (
                        <span className="rounded-md border border-[#262E45] bg-[#171C2B] px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                          {EXAM_TRACK_LABELS[item.examTrack]}
                        </span>
                      )}
                      {row?.coach_reviewed_at ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          <Check className="h-3 w-3" />
                          Onaylandı
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                          Onay Bekliyor
                        </span>
                      )}
                    </div>

                    {/* 3 Zaman Dilimi Durumu */}
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                          row?.morning_motivation_attended
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {row?.morning_motivation_attended ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        06:00 Sabah
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                          highScreen
                            ? "bg-rose-500/15 text-rose-300"
                            : row?.screen_time_minutes !== null &&
                                row?.screen_time_minutes !== undefined
                              ? "bg-slate-800 text-slate-200"
                              : "bg-slate-800/60 text-slate-500"
                        }`}
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Ekran: {formatDurationMinutes(row?.screen_time_minutes)}
                      </span>

                      <span className="inline-flex items-center rounded-lg bg-slate-800 px-2.5 py-1 font-medium text-slate-200">
                        22:30 Tamamlanma:{" "}
                        {row?.completion_percent !== null &&
                        row?.completion_percent !== undefined
                          ? `%${row.completion_percent}`
                          : "Girilmedi"}
                      </span>

                      <span className="inline-flex items-center rounded-lg bg-slate-800/70 px-2.5 py-1 text-slate-300">
                        7G Ort: {item.weeklyAverageScore}
                      </span>
                    </div>

                    {row?.daily_goal_text ? (
                      <p className="text-sm text-slate-300">
                        <span className="font-semibold text-slate-200">Hedef: </span>
                        {row.daily_goal_text}
                      </p>
                    ) : (
                      <p className="text-xs italic text-slate-500">
                        Bugün için henüz hedef girişi yapılmadı.
                      </p>
                    )}

                    {row?.coach_note && !isEditing && (
                      <p className="text-xs text-emerald-300">
                        Koç Notu: {row.coach_note}
                      </p>
                    )}
                  </div>

                  {/* Puan ve Hızlı Aksiyonlar */}
                  <div className="flex flex-wrap items-center gap-2.5 lg:flex-nowrap">
                    <div className="min-w-[84px] rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-center">
                      <p className="text-[10px] font-semibold uppercase text-amber-200">
                        Günlük Puan
                      </p>
                      <p className="text-xl font-extrabold text-amber-400">
                        {item.effectiveScore}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() => handleQuickApprove(item)}
                      className="min-h-[44px] flex-1 rounded-xl bg-amber-400 px-3.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60 lg:flex-none"
                    >
                      {isRowBusy ? "Kaydediliyor..." : "Otomatik Puanı Onayla"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openCustomEditor(item)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#262E45] bg-[#171C2B] px-3.5 text-xs font-semibold text-slate-200 transition hover:border-amber-400/60"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Puan / Not Gir</span>
                    </button>
                  </div>
                </div>

                {/* Genişleyen Koç Puanlama ve Not Alanı */}
                {isEditing && (
                  <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#262E45] pt-4 sm:grid-cols-12">
                    <label className="sm:col-span-3">
                      <span className="text-xs font-semibold text-slate-300">
                        Koç Puanı (0-100)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        inputMode="numeric"
                        value={draft.scoreText}
                        onChange={(e) =>
                          updateDraft(item.studentId, { scoreText: e.target.value })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                      />
                    </label>

                    <label className="sm:col-span-6">
                      <span className="text-xs font-semibold text-slate-300">
                        Cüneyt Hocam Kısa Notu
                      </span>
                      <input
                        type="text"
                        maxLength={600}
                        value={draft.note}
                        onChange={(e) =>
                          updateDraft(item.studentId, { note: e.target.value })
                        }
                        placeholder="Örn: Ekran süresini yarın 2 saatin altına çekelim."
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </label>

                    <div className="flex items-end sm:col-span-3">
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => handleSaveCustomScore(item)}
                        className="min-h-[44px] w-full rounded-xl bg-emerald-400 px-3.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-300 disabled:opacity-60"
                      >
                        {isRowBusy ? "Kaydediliyor..." : "Koç Puanını Kaydet"}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
