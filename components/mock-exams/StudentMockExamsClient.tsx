"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Edit3,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { deleteMockExamResultAction } from "@/app/actions/mock-exams";
import { MockExamFormCard } from "@/components/mock-exams/MockExamFormCard";
import { formatTurkishShortDay } from "@/lib/date";
import {
  MOCK_EXAM_TEMPLATES,
  type MockExamListItem,
  type StudentMockExamsPageData,
} from "@/lib/types/mock-exam";
import type { MockExamType } from "@/types/database";

type ExamTypeFilter = "ALL" | MockExamType;

interface StudentMockExamsClientProps {
  initialData: StudentMockExamsPageData;
}

export function StudentMockExamsClient({
  initialData,
}: StudentMockExamsClientProps) {
  const router = useRouter();
  const [typeFilter, setTypeFilter] = useState<ExamTypeFilter>("ALL");
  const [editingExam, setEditingExam] = useState<MockExamListItem | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredExams = useMemo(() => {
    if (typeFilter === "ALL") {
      return initialData.exams;
    }
    return initialData.exams.filter((exam) => exam.examType === typeFilter);
  }, [initialData.exams, typeFilter]);

  // Grafik için son 8 deneme (soldan sağa eskiden yeniye)
  const chartPoints = useMemo(() => {
    return [...filteredExams].slice(0, 8).reverse();
  }, [filteredExams]);

  function handleSaved(message: string) {
    setFeedback({ type: "success", text: message });
    setEditingExam(null);
    router.refresh();
  }

  function handleDelete(exam: MockExamListItem) {
    setFeedback(null);
    setDeletingId(exam.id);

    startTransition(async () => {
      const res = await deleteMockExamResultAction({ examId: exam.id });
      setDeletingId(null);

      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      if (editingExam?.id === exam.id) {
        setEditingExam(null);
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    });
  }

  const { stats } = initialData;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-5 pb-12 sm:px-6 sm:py-8">
      {/* Başlık */}
      <section>
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
          100 Puanlık Model • Sütun 3 (0–25 Puan)
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Deneme ve Sınav Sonuçlarım
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          TYT, AYT ve LGS denemelerini gir, ders bazlı netlerini ve yükseliş
          grafiğini takip et.
        </p>
      </section>

      {/* Özet Kartları */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Toplam Deneme</span>
            <BarChart3 className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-white">
            {stats.totalExams}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Kayıtlı sınav</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Son Deneme Neti</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-white">
            {stats.latestNet !== null ? stats.latestNet : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {stats.latestWeightedScore !== null
              ? `Katkı: ${stats.latestWeightedScore}/25`
              : "Henüz giriş yok"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ort. Model Katkısı</span>
            <Sparkles className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-amber-300">
            {stats.averageWeightedScore !== null
              ? stats.averageWeightedScore
              : "—"}
            <span className="text-xs text-slate-400"> / 25</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Genel ortalama</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>En Yüksek Net</span>
            <Award className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-lg font-extrabold text-white">
            {Object.keys(stats.bestNetByType).length === 0
              ? "—"
              : Object.entries(stats.bestNetByType)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(" • ")}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Sınav rekorun</p>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/10 text-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Deneme Giriş / Düzenleme Formu */}
      <MockExamFormCard
        mode="student"
        todayIsoDate={initialData.todayIsoDate}
        fixedStudentId={initialData.profile.id}
        fixedStudentExamTrack={initialData.profile.exam_track}
        editingExam={editingExam}
        onCancelEdit={() => setEditingExam(null)}
        onSaved={handleSaved}
      />

      {/* İlerleme Grafiği ve Geçmiş Denemeler */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white">
            Net İlerleme Grafiği ve Geçmiş Denemeler
          </h2>

          <div className="inline-flex rounded-xl border border-[#262E45] bg-[#121621] p-1">
            {(["ALL", "TYT", "AYT", "LGS"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-bold transition ${
                  typeFilter === key
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {key === "ALL" ? "Tümü" : key}
              </button>
            ))}
          </div>
        </div>

        {/* Görsel İlerleme Çubuk Grafiği */}
        {chartPoints.length > 0 && (
          <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
            <p className="text-xs font-semibold text-slate-400">
              Son {chartPoints.length} Deneme — 100 Puanlık Model Katkısı (0–25)
            </p>
            <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-8">
              {chartPoints.map((point) => {
                const heightPct = Math.max(
                  10,
                  Math.round((point.weightedScore / 25) * 100)
                );
                return (
                  <div
                    key={point.id}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span className="font-mono text-[11px] font-bold text-amber-300">
                      {point.totalNet}
                    </span>
                    <div className="flex h-28 w-full items-end rounded-lg bg-[#090B10] p-1">
                      <div
                        className="w-full rounded-md bg-gradient-to-t from-amber-500 to-amber-300 transition-all"
                        style={{ height: `${heightPct}%` }}
                        title={`${point.examName}: ${point.totalNet} net (${point.weightedScore}/25)`}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-slate-300">
                      {point.examType}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {formatTurkishShortDay(point.examDate)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Deneme Listesi */}
        {filteredExams.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#262E45] bg-[#121621]/60 p-8 text-center">
            <BarChart3 className="mx-auto h-8 w-8 text-slate-500" />
            <h3 className="mt-3 text-base font-bold text-white">
              Henüz Deneme Kaydı Yok
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Yukarıdaki formdan ilk deneme sonucunu ekleyerek net grafiğini
              başlatabilirsin.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredExams.map((exam) => {
              const canEditOrDelete =
                exam.enteredBy === initialData.profile.id;
              return (
                <article
                  key={exam.id}
                  className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                          {MOCK_EXAM_TEMPLATES[exam.examTemplate].shortLabel}
                        </span>
                        <h3 className="text-base font-bold text-white">
                          {exam.examName}
                        </h3>
                        {exam.netDelta !== null && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                              exam.netDelta >= 0
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {exam.netDelta >= 0 ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : (
                              <TrendingDown className="h-3 w-3" />
                            )}
                            {exam.netDelta >= 0 ? `+${exam.netDelta}` : exam.netDelta}{" "}
                            net
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {formatTurkishShortDay(exam.examDate)} • {exam.totalCorrect} D /{" "}
                        {exam.totalWrong} Y / {exam.totalBlank} B
                        {exam.enteredByRole === "coach"
                          ? " • Cüneyt Hocam tarafından girildi"
                          : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="rounded-xl border border-amber-400/30 bg-[#090B10] px-3 py-1.5 text-right">
                        <p className="font-mono text-sm font-extrabold text-white">
                          {exam.totalNet}{" "}
                          <span className="text-[11px] text-slate-400">
                            / {exam.maxQuestions} net
                          </span>
                        </p>
                        <p className="font-mono text-xs font-bold text-amber-400">
                          {exam.weightedScore} / 25 puan
                        </p>
                      </div>

                      {canEditOrDelete && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExam(exam);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            aria-label={`${exam.examName} kaydını düzenle`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#262E45] bg-[#090B10] text-slate-300 hover:border-amber-400/50 hover:text-amber-300"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isPending && deletingId === exam.id}
                            onClick={() => handleDelete(exam)}
                            aria-label={`${exam.examName} kaydını sil`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#262E45] bg-[#090B10] text-slate-400 hover:border-rose-400/50 hover:text-rose-300 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Ders Bazlı Net Rozetleri */}
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {exam.subjectScores.map((subj) => (
                      <div
                        key={subj.key}
                        className="rounded-lg border border-[#1E2538] bg-[#090B10] px-2.5 py-2"
                      >
                        <p className="truncate text-[11px] text-slate-400">
                          {subj.label}
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-white">
                          {subj.net} net{" "}
                          <span className="font-normal text-slate-400">
                            ({subj.correct}D {subj.wrong}Y)
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>

                  {exam.notes && (
                    <p className="mt-3 rounded-lg border-l-2 border-amber-400/60 bg-[#090B10] px-3 py-2 text-xs text-slate-200">
                      {exam.notes}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
