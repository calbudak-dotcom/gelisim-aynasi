"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  HeartHandshake,
  Save,
  Search,
  Sparkles,
  Target,
  Users,
  X,
} from "lucide-react";
import { saveCoachWeeklyEvaluationAction } from "@/app/actions/coach-evaluations";
import { formatTurkishWeekRange, shiftWeekIsoDate } from "@/lib/date";
import {
  combineFourPillarReportCard,
  REPORT_CARD_MAX_SCORES,
} from "@/lib/report-card-scoring";
import type {
  CoachReportCardsPageData,
  ReportCardGradeBand,
  WeeklyReportCard,
} from "@/lib/types/report-card";
import type { ExamTrack } from "@/types/database";

type ReportFilterKey =
  | "all"
  | "pending"
  | "evaluated"
  | "low_score"
  | "yks"
  | "lgs";

type ReportSortKey = "score_desc" | "score_asc" | "name_asc";

interface CoachReportCardsClientProps {
  initialData: CoachReportCardsPageData;
}

const EXAM_TRACK_LABELS: Record<ExamTrack, string> = {
  YKS_SAY: "YKS SAY",
  YKS_EA: "YKS EA",
  YKS_SOZ: "YKS SÖZ",
  YKS_DIL: "YKS DİL",
  LGS: "LGS",
};

const QUICK_COACH_SCORES: readonly number[] = [20, 18, 15, 12, 8, 5];

function getGradeBandBadgeClasses(band: ReportCardGradeBand): string {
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

export function CoachReportCardsClient({
  initialData,
}: CoachReportCardsClientProps) {
  const router = useRouter();
  const [cards, setCards] = useState<WeeklyReportCard[]>(
    initialData.reportCards
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeFilter, setActiveFilter] = useState<ReportFilterKey>("all");
  const [sortBy, setSortBy] = useState<ReportSortKey>("score_desc");

  // Satır içi koç değerlendirme formu durumu
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [coachScore, setCoachScore] = useState<number>(16);
  const [qualitativeComment, setQualitativeComment] = useState<string>("");
  const [nextWeekFocus, setNextWeekFocus] = useState<string>("");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setCards(initialData.reportCards);
  }, [initialData.reportCards]);

  const canGoNextWeek =
    initialData.selectedWeekStart < initialData.currentWeekStart;

  function handleChangeWeek(weekStart: string) {
    if (weekStart > initialData.currentWeekStart) {
      return;
    }
    router.push(`/koc/degerlendirme?hafta=${weekStart}`);
  }

  const stats = useMemo(() => {
    let evaluatedCount = 0;
    let totalSum = 0;
    let highAchieverCount = 0;
    let needsFollowUpCount = 0;

    for (const card of cards) {
      totalSum += card.totalScore;
      if (card.coachEvaluation.evaluated) {
        evaluatedCount += 1;
      }
      if (card.totalScore >= 85) {
        highAchieverCount += 1;
      }
      if (card.totalScore < 50) {
        needsFollowUpCount += 1;
      }
    }

    return {
      totalActiveStudents: cards.length,
      evaluatedCount,
      pendingEvaluationCount: Math.max(0, cards.length - evaluatedCount),
      averageTotalScore:
        cards.length > 0 ? Number((totalSum / cards.length).toFixed(1)) : 0,
      highAchieverCount,
      needsFollowUpCount,
    };
  }, [cards]);

  const filteredCards = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("tr-TR");

    const filtered = cards.filter((card) => {
      if (
        query &&
        !card.studentName.toLocaleLowerCase("tr-TR").includes(query)
      ) {
        return false;
      }

      switch (activeFilter) {
        case "pending":
          return !card.coachEvaluation.evaluated;
        case "evaluated":
          return card.coachEvaluation.evaluated;
        case "low_score":
          return card.totalScore < 50;
        case "yks":
          return card.examTrack !== null && card.examTrack.startsWith("YKS");
        case "lgs":
          return card.examTrack === "LGS";
        case "all":
        default:
          return true;
      }
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "score_desc") {
        return (
          b.totalScore - a.totalScore ||
          a.studentName.localeCompare(b.studentName, "tr-TR")
        );
      }
      if (sortBy === "score_asc") {
        return (
          a.totalScore - b.totalScore ||
          a.studentName.localeCompare(b.studentName, "tr-TR")
        );
      }
      return a.studentName.localeCompare(b.studentName, "tr-TR");
    });
  }, [cards, searchQuery, activeFilter, sortBy]);

  function openEvaluationEditor(card: WeeklyReportCard) {
    if (editingStudentId === card.studentId) {
      setEditingStudentId(null);
      return;
    }
    setEditingStudentId(card.studentId);
    setCoachScore(
      card.coachEvaluation.evaluated ? card.coachEvaluation.score : 16
    );
    setQualitativeComment(card.coachEvaluation.qualitativeComment ?? "");
    setNextWeekFocus(card.coachEvaluation.nextWeekFocus ?? "");
    setFeedback(null);
  }

  function handleSaveEvaluation(
    e: React.FormEvent<HTMLFormElement>,
    card: WeeklyReportCard
  ) {
    e.preventDefault();
    setFeedback(null);
    setSavingStudentId(card.studentId);

    startTransition(async () => {
      const result = await saveCoachWeeklyEvaluationAction({
        studentId: card.studentId,
        weekStartDate: initialData.selectedWeekStart,
        coachScore,
        qualitativeComment,
        nextWeekFocus,
      });

      setSavingStudentId(null);

      if (!result.ok) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      if (result.data) {
        const updatedCard = result.data;
        setCards((prev) =>
          prev.map((item) =>
            item.studentId === updatedCard.studentId ? updatedCard : item
          )
        );
      }
      setEditingStudentId(null);
      setFeedback({ type: "success", text: result.message });
      router.refresh();
    });
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Başlık ve Hafta Seçici */}
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            100 Puanlık Model • Sütun 4 (Koç 0–20) &amp; Haftalık Karne
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Koç Değerlendirmesi ve 100 Puanlık Karne
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Günlük Hedef (40) + Veli Gözlemi (15) + Deneme Neti (25) + Koç
            Değerlendirmesi (20) = 100 puan.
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

      {/* Sınıf Özet KPI Kartları */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Sınıf Ortalaması</span>
            <Award className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-amber-300">
            {stats.averageTotalScore}
            <span className="text-xs font-semibold text-slate-400"> / 100</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {stats.totalActiveStudents} aktif öğrenci
          </p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Değerlendirilen</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-white">
            {stats.evaluatedCount}
            <span className="text-sm font-semibold text-slate-400">
              {" "}
              / {stats.totalActiveStudents}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {stats.pendingEvaluationCount} öğrenci bekliyor
          </p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Üstün Başarı (85+)</span>
            <Sparkles className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-300">
            {stats.highAchieverCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Zirve bandında</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Yakın Takip (&lt;50)</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-rose-300">
            {stats.needsFollowUpCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Öncelikli görüşme</p>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/10 text-rose-200"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Bildirimi kapat"
            className="rounded-lg p-1 text-current opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Arama, Filtre ve Sıralama */}
      <section className="space-y-3 rounded-2xl border border-[#262E45] bg-[#121621] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Öğrenci adı ara..."
              className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <select
            aria-label="Karne sıralama ölçütü"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ReportSortKey)}
            className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 text-sm text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="score_desc">Toplam Puan: Yüksekten Düşüğe</option>
            <option value="score_asc">Toplam Puan: Düşükten Yükseğe</option>
            <option value="name_asc">İsme Göre (A–Z)</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "all", label: "Tümü" },
              { key: "pending", label: "Değerlendirme Bekleyen" },
              { key: "evaluated", label: "Değerlendirilen" },
              { key: "low_score", label: "Yakın Takip (<50)" },
              { key: "yks", label: "YKS" },
              { key: "lgs", label: "LGS" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setActiveFilter(opt.key)}
              className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-bold transition ${
                activeFilter === opt.key
                  ? "border-amber-400 bg-amber-400 text-slate-950"
                  : "border-[#262E45] bg-[#090B10] text-slate-300 hover:border-amber-400/50 hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* 100 Puanlık Karne Tablosu / Kartları */}
      {filteredCards.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#262E45] bg-[#121621]/60 p-8 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-500" />
          <h2 className="mt-3 text-base font-bold text-white">
            Bu Filtrede Öğrenci Bulunamadı
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Farklı bir filtre veya hafta seçerek tüm öğrencilerin 100 puanlık
            karnelerini görüntüleyebilirsiniz.
          </p>
        </section>
      ) : (
        <section className="space-y-3">
          {filteredCards.map((card) => {
            const isEditing = editingStudentId === card.studentId;
            const isSaving = isPending && savingStudentId === card.studentId;

            const previewSummary = isEditing
              ? combineFourPillarReportCard({
                  dailyGoalsScore: card.dailyGoals.score,
                  parentObservationScore: card.parentObservation.score,
                  mockExamScore: card.mockExam.score,
                  coachEvaluationScore: coachScore,
                })
              : null;

            return (
              <article
                key={card.studentId}
                className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Öğrenci Kimliği ve Toplam Puan */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-white">
                        {card.studentName}
                      </h2>
                      {card.examTrack && (
                        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                          {EXAM_TRACK_LABELS[card.examTrack]}
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getGradeBandBadgeClasses(
                          card.gradeBand
                        )}`}
                      >
                        {card.gradeBand}
                      </span>
                      {card.parentObservation.hasSupportRequest && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
                          <HeartHandshake className="h-3 w-3" />
                          <span>Veli Destek İstiyor</span>
                        </span>
                      )}
                    </div>

                    {/* 4 Sütunlu Puan Şeridi */}
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-xl border border-[#1E2538] bg-[#090B10] px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          1. Günlük Hedef
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-extrabold text-white">
                          {card.dailyGoals.score}
                          <span className="text-xs font-normal text-slate-400">
                            {" "}
                            / 40
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {card.dailyGoals.loggedDaysCount} gün • Ort.{" "}
                          {card.dailyGoals.averageDailyScore}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#1E2538] bg-[#090B10] px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          2. Veli Gözlemi
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-extrabold text-white">
                          {card.parentObservation.score}
                          <span className="text-xs font-normal text-slate-400">
                            {" "}
                            / 15
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {card.parentObservation.rawScore !== null
                            ? `Ham ${card.parentObservation.rawScore}/20`
                            : "Gözlem yok"}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#1E2538] bg-[#090B10] px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          3. Deneme Neti
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-extrabold text-white">
                          {card.mockExam.score}
                          <span className="text-xs font-normal text-slate-400">
                            {" "}
                            / 25
                          </span>
                        </p>
                        <p className="truncate text-[10px] text-slate-500">
                          {card.mockExam.latestExamNet !== null
                            ? `${card.mockExam.latestExamType} ${card.mockExam.latestExamNet} net${card.mockExam.usedFallbackRecentExam ? " (son 14g)" : ""}`
                            : "Deneme yok"}
                        </p>
                      </div>

                      <div className="rounded-xl border border-amber-400/25 bg-[#090B10] px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                          4. Koç Puanı
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-extrabold text-amber-300">
                          {card.coachEvaluation.score}
                          <span className="text-xs font-normal text-slate-400">
                            {" "}
                            / 20
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {card.coachEvaluation.evaluated
                            ? "Değerlendirildi"
                            : "Bekliyor"}
                        </p>
                      </div>
                    </div>

                    {card.coachEvaluation.qualitativeComment && !isEditing && (
                      <div className="mt-3 rounded-xl border-l-2 border-amber-400/70 bg-[#090B10] px-3.5 py-2.5 text-xs text-slate-200">
                        <p className="font-semibold text-amber-300">
                          Cüneyt Hocam Notu:
                        </p>
                        <p className="mt-0.5 leading-relaxed">
                          {card.coachEvaluation.qualitativeComment}
                        </p>
                        {card.coachEvaluation.nextWeekFocus && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                            <Target className="h-3 w-3" />
                            <span>
                              Gelecek hafta odağı:{" "}
                              {card.coachEvaluation.nextWeekFocus}
                            </span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Sağ Taraf: 100 Puanlık Karne Skoru + Değerlendir Butonu */}
                  <div className="flex flex-row items-center justify-between gap-3 border-t border-[#1E2538] pt-3 lg:flex-col lg:items-end lg:border-t-0 lg:pt-0">
                    <div className="rounded-2xl border border-amber-400/35 bg-[#090B10] px-4 py-2.5 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Toplam Karne
                      </p>
                      <p className="font-mono text-2xl font-extrabold text-amber-400">
                        {card.totalScore}
                        <span className="text-xs text-slate-400"> / 100</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEvaluationEditor(card)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold transition ${
                        isEditing
                          ? "border-amber-400 bg-amber-400 text-slate-950"
                          : "border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
                      }`}
                    >
                      <Edit3 className="h-4 w-4" />
                      <span>
                        {isEditing
                          ? "Formu Kapat"
                          : card.coachEvaluation.evaluated
                            ? "Değerlendirmeyi Düzenle"
                            : "Koç Değerlendirmesi Gir"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Satır İçi Koç Değerlendirme Formu */}
                {isEditing && previewSummary && (
                  <form
                    onSubmit={(e) => handleSaveEvaluation(e, card)}
                    className="mt-4 space-y-4 rounded-2xl border border-amber-400/35 bg-[#090B10] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-amber-300">
                          {card.studentName} — Haftalık Koç Değerlendirmesi (0–20)
                        </h3>
                        <p className="text-xs text-slate-400">
                          Puanı değiştirdikçe 100 puanlık karne önizlemesi anlık
                          hesaplanır.
                        </p>
                      </div>
                      <div className="rounded-xl border border-amber-400/30 bg-[#121621] px-3 py-1.5 font-mono text-xs font-bold text-white">
                        Yeni Toplam:{" "}
                        <span className="text-amber-400">
                          {previewSummary.totalScore} / 100
                        </span>{" "}
                        ({previewSummary.gradeBand})
                      </div>
                    </div>

                    {/* 0..20 Puan Seçici */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor={`coach-score-${card.studentId}`}
                          className="text-xs font-semibold text-slate-300"
                        >
                          Koçluk Puanı (0–{REPORT_CARD_MAX_SCORES.coachEvaluation})
                        </label>
                        <span className="font-mono text-base font-extrabold text-amber-400">
                          {coachScore} / 20
                        </span>
                      </div>

                      <input
                        id={`coach-score-${card.studentId}`}
                        type="range"
                        min={0}
                        max={20}
                        step={1}
                        value={coachScore}
                        onChange={(e) => setCoachScore(Number(e.target.value))}
                        className="h-2.5 w-full cursor-pointer accent-amber-400"
                      />

                      <div className="flex flex-wrap gap-2">
                        {QUICK_COACH_SCORES.map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setCoachScore(val)}
                            className={`min-h-[38px] min-w-[48px] rounded-lg border px-2.5 font-mono text-xs font-bold transition ${
                              coachScore === val
                                ? "border-amber-400 bg-amber-400 text-slate-950"
                                : "border-[#262E45] bg-[#121621] text-slate-300 hover:border-amber-400/50"
                            }`}
                          >
                            {val}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Nitel Yorum */}
                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor={`coach-comment-${card.studentId}`}
                          className="text-xs font-semibold text-slate-300"
                        >
                          Cüneyt Hocam Haftalık Nitel Değerlendirme Yorumu *
                        </label>
                        <span className="text-[11px] text-slate-500">
                          {qualitativeComment.length}/1500
                        </span>
                      </div>
                      <textarea
                        id={`coach-comment-${card.studentId}`}
                        required
                        minLength={5}
                        maxLength={1500}
                        rows={3}
                        value={qualitativeComment}
                        onChange={(e) => setQualitativeComment(e.target.value)}
                        placeholder="Örn. Bu hafta 06:00 sabah motivasyon istikrarın harikaydı. AYT Matematik netindeki yükseliş düzenli tekrarın sonucu; önümüzdeki hafta paragraf hızına odaklanalım."
                        className="mt-1.5 w-full rounded-xl border border-[#262E45] bg-[#121621] p-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    {/* Gelecek Hafta Odak Hedefi */}
                    <div>
                      <label
                        htmlFor={`coach-focus-${card.studentId}`}
                        className="mb-1.5 block text-xs font-semibold text-slate-300"
                      >
                        Gelecek Hafta Öncelikli Odak Hedefi (İsteğe Bağlı)
                      </label>
                      <input
                        id={`coach-focus-${card.studentId}`}
                        type="text"
                        maxLength={500}
                        value={nextWeekFocus}
                        onChange={(e) => setNextWeekFocus(e.target.value)}
                        placeholder="Örn. Ekran süresini 2 saatin altında tut ve günde 30 paragraf sorusu çöz."
                        className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#121621] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
                      >
                        <Save className="h-4 w-4" />
                        <span>
                          {isSaving
                            ? "Değerlendirme Kaydediliyor..."
                            : "Koç Değerlendirmesini Kaydet"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingStudentId(null)}
                        className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#262E45] bg-[#121621] px-4 text-xs font-semibold text-slate-300 hover:text-white"
                      >
                        Vazgeç
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
