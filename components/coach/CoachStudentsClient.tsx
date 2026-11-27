"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  createOrLinkParentAction,
  createStudentAccountAction,
  toggleStudentActiveAction,
  unlinkParentFromStudentAction,
} from "@/app/actions/coach-students";
import type { ExamTrack } from "@/types/database";
import type {
  CoachManagedStudentItem,
  CoachStudentsPageData,
  CreatedAccountCredentials,
  ManagedExamTrack,
} from "@/types/coach-students";

type ExamGroupFilter = "all" | "yks" | "lgs";
type ActiveStatusFilter = "active" | "inactive" | "all";

interface CoachStudentsClientProps {
  initialData: CoachStudentsPageData;
  adminEnvReady: boolean;
}

const EXAM_TRACK_OPTIONS: ReadonlyArray<{
  value: ManagedExamTrack;
  label: string;
  shortLabel: string;
}> = [
  { value: "YKS_SAY", label: "YKS Sayısal", shortLabel: "YKS SAY" },
  { value: "YKS_EA", label: "YKS Eşit Ağırlık", shortLabel: "YKS EA" },
  { value: "YKS_SOZ", label: "YKS Sözel", shortLabel: "YKS SÖZ" },
  { value: "LGS", label: "LGS (8. Sınıf)", shortLabel: "LGS" },
];

const EXAM_TRACK_BADGE_LABELS: Record<ExamTrack, string> = {
  YKS_SAY: "YKS SAY",
  YKS_EA: "YKS EA",
  YKS_SOZ: "YKS SÖZ",
  YKS_DIL: "YKS DİL",
  LGS: "LGS",
};

function generateReadablePassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#";
  const all = upper + lower + digits + symbols;

  const pick = (pool: string): string => {
    if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      const randomValue = buf[0] ?? 0;
      return pool[randomValue % pool.length] ?? pool[0]!;
    }
    return pool[Math.floor(Math.random() * pool.length)] ?? pool[0]!;
  };

  const chars: string[] = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(digits),
    pick(symbols),
    pick(all),
  ];

  for (let i = chars.length - 1; i > 0; i -= 1) {
    let j = 0;
    if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      j = (buf[0] ?? 0) % (i + 1);
    } else {
      j = Math.floor(Math.random() * (i + 1));
    }
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  return chars.join("");
}

function buildWhatsAppMessage(
  creds: CreatedAccountCredentials,
  origin: string
): string {
  const loginUrl = `${origin}/giris`;

  if (creds.role === "student") {
    const trackLabel = creds.examTrack
      ? EXAM_TRACK_BADGE_LABELS[creds.examTrack]
      : "YKS / LGS";
    return [
      `Merhaba ${creds.fullName}, Gelişim Aynası öğrenci hesabın hazır!`,
      `Sınav Grubu: ${trackLabel}`,
      "",
      `Giriş Adresi: ${loginUrl}`,
      `E-posta: ${creds.email}`,
      `Başlangıç Şifresi: ${creds.password ?? "(mevcut şifre)"}`,
      "",
      "06:00 Her Sabah Motivasyon, 06:30 günlük hedef ve 22:30 akşam raporunu buradan girebilirsin. Başarılar! — Cüneyt Hocam",
    ].join("\n");
  }

  if (creds.alreadyExisted) {
    return [
      `Merhaba ${creds.fullName}, mevcut Gelişim Aynası veli hesabınız ${creds.linkedStudentName ?? "öğrenciniz"} ile bağlandı.`,
      "",
      `Giriş Adresi: ${loginUrl}`,
      `E-posta: ${creds.email}`,
      "Mevcut şifrenizle giriş yapabilirsiniz. — Cüneyt Hocam",
    ].join("\n");
  }

  return [
    `Merhaba ${creds.fullName}, ${creds.linkedStudentName ?? "öğrenciniz"} için Gelişim Aynası veli hesabınız oluşturuldu.`,
    "",
    `Giriş Adresi: ${loginUrl}`,
    `E-posta: ${creds.email}`,
    `Başlangıç Şifresi: ${creds.password ?? ""}`,
    "",
    "Gelişim takibinde görüşmek üzere. — Cüneyt Hocam",
  ].join("\n");
}

export function CoachStudentsClient({
  initialData,
  adminEnvReady,
}: CoachStudentsClientProps) {
  const router = useRouter();
  const [students, setStudents] = useState<CoachManagedStudentItem[]>(
    initialData.students
  );

  // Yeni öğrenci formu
  const [studentName, setStudentName] = useState<string>("");
  const [studentEmail, setStudentEmail] = useState<string>("");
  const [studentPassword, setStudentPassword] = useState<string>("");
  const [studentExamTrack, setStudentExamTrack] =
    useState<ManagedExamTrack>("YKS_SAY");
  const [studentGradeLevel, setStudentGradeLevel] = useState<string>("");

  // Veli ekleme / bağlama satır içi formu
  const [linkingStudentId, setLinkingStudentId] = useState<string | null>(null);
  const [parentName, setParentName] = useState<string>("");
  const [parentEmail, setParentEmail] = useState<string>("");
  const [parentPassword, setParentPassword] = useState<string>("");

  // Filtreler
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [examFilter, setExamFilter] = useState<ExamGroupFilter>("all");
  const [statusFilter, setStatusFilter] =
    useState<ActiveStatusFilter>("active");

  // Geri bildirim & WhatsApp kopyalama kartı
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [latestCredentials, setLatestCredentials] =
    useState<CreatedAccountCredentials | null>(null);
  const [copiedKey, setCopiedKey] = useState<boolean>(false);

  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setStudents(initialData.students);
  }, [initialData.students]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    let yksActiveCount = 0;
    let lgsActiveCount = 0;
    const uniqueParents = new Set<string>();

    for (const s of students) {
      if (s.isActive) {
        activeCount += 1;
        if (s.examTrack === "LGS") {
          lgsActiveCount += 1;
        } else if (s.examTrack?.startsWith("YKS")) {
          yksActiveCount += 1;
        }
      } else {
        inactiveCount += 1;
      }
      for (const p of s.parents) {
        uniqueParents.add(p.parentId);
      }
    }

    return {
      totalCount: students.length,
      activeCount,
      inactiveCount,
      yksActiveCount,
      lgsActiveCount,
      linkedParentCount: uniqueParents.size,
    };
  }, [students]);

  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("tr-TR");

    return students.filter((student) => {
      if (statusFilter === "active" && !student.isActive) {
        return false;
      }
      if (statusFilter === "inactive" && student.isActive) {
        return false;
      }

      if (
        examFilter === "yks" &&
        !(student.examTrack !== null && student.examTrack.startsWith("YKS"))
      ) {
        return false;
      }
      if (examFilter === "lgs" && student.examTrack !== "LGS") {
        return false;
      }

      if (query) {
        const nameMatch = student.fullName
          .toLocaleLowerCase("tr-TR")
          .includes(query);
        const emailMatch = (student.email ?? "")
          .toLocaleLowerCase("tr-TR")
          .includes(query);
        const parentMatch = student.parents.some((p) =>
          p.fullName.toLocaleLowerCase("tr-TR").includes(query)
        );
        if (!nameMatch && !emailMatch && !parentMatch) {
          return false;
        }
      }

      return true;
    });
  }, [students, searchQuery, examFilter, statusFilter]);

  function handleGenerateStudentPassword() {
    setStudentPassword(generateReadablePassword());
  }

  function handleGenerateParentPassword() {
    setParentPassword(generateReadablePassword());
  }

  function openParentLinker(studentId: string) {
    if (linkingStudentId === studentId) {
      setLinkingStudentId(null);
      return;
    }
    setLinkingStudentId(studentId);
    setParentName("");
    setParentEmail("");
    setParentPassword(generateReadablePassword());
    setFeedback(null);
  }

  async function handleCopyWhatsApp(creds: CreatedAccountCredentials) {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:3000";
    const message = buildWhatsAppMessage(creds, origin);

    try {
      await navigator.clipboard.writeText(message);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2600);
    } catch {
      setFeedback({
        type: "error",
        text: "Panoya kopyalama tarayıcı tarafından engellendi. Bilgileri yukarıdaki karttan manuel kopyalayabilirsiniz.",
      });
    }
  }

  function handleCreateStudentSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    setCopiedKey(false);
    setPendingActionKey("create-student");

    startTransition(async () => {
      const result = await createStudentAccountAction({
        fullName: studentName,
        email: studentEmail,
        password: studentPassword,
        examTrack: studentExamTrack,
        gradeLevel: studentGradeLevel,
      });

      setPendingActionKey(null);

      if (!result.ok || !result.data) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setFeedback({ type: "success", text: result.message });
      setLatestCredentials(result.data);
      setStudentName("");
      setStudentEmail("");
      setStudentPassword("");
      setStudentGradeLevel("");
      router.refresh();
    });
  }

  function handleLinkParentSubmit(
    e: React.FormEvent<HTMLFormElement>,
    studentId: string
  ) {
    e.preventDefault();
    setFeedback(null);
    setCopiedKey(false);
    setPendingActionKey(`link-parent-${studentId}`);

    startTransition(async () => {
      const result = await createOrLinkParentAction({
        studentId,
        fullName: parentName,
        email: parentEmail,
        password: parentPassword,
      });

      setPendingActionKey(null);

      if (!result.ok || !result.data) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setFeedback({ type: "success", text: result.message });
      setLatestCredentials(result.data);
      setLinkingStudentId(null);
      setParentName("");
      setParentEmail("");
      setParentPassword("");
      router.refresh();
    });
  }

  function handleUnlinkParent(linkId: string) {
    setFeedback(null);
    setPendingActionKey(`unlink-${linkId}`);

    startTransition(async () => {
      const result = await unlinkParentFromStudentAction({ linkId });
      setPendingActionKey(null);

      if (!result.ok) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setFeedback({ type: "success", text: result.message });
      router.refresh();
    });
  }

  function handleToggleActive(student: CoachManagedStudentItem) {
    setFeedback(null);
    const nextActive = !student.isActive;
    setPendingActionKey(`toggle-${student.id}`);

    startTransition(async () => {
      const result = await toggleStudentActiveAction({
        studentId: student.id,
        isActive: nextActive,
      });

      setPendingActionKey(null);

      if (!result.ok) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setStudents((prev) =>
        prev.map((item) =>
          item.id === student.id ? { ...item, isActive: nextActive } : item
        )
      );
      setFeedback({ type: "success", text: result.message });
      router.refresh();
    });
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Üst Başlık */}
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Koç Yönetim Merkezi
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Öğrenci ve Veli Yönetimi
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Yeni öğrenci ve veli hesapları oluşturun, WhatsApp giriş bilgilerini tek
            tıkla paylaşın ve aktif listeyi yönetin.
          </p>
        </div>
      </section>

      {!adminEnvReady && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-bold text-amber-300">
              Sunucu Admin Anahtarı Bulunamadı
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
              Yeni hesap oluşturabilmek için <code>.env.local</code> dosyasında{" "}
              <code>SUPABASE_SERVICE_ROLE_KEY</code> tanımlı olmalıdır.
            </p>
          </div>
        </div>
      )}

      {/* Özet İstatistik Kartları */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Aktif Öğrenci</span>
            <Users className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">
            {stats.activeCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            Toplam {stats.totalCount} kayıt ({stats.inactiveCount} pasif)
          </p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>YKS Grubu</span>
            <ShieldCheck className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">
            {stats.yksActiveCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">SAY / EA / SÖZ / DİL</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>LGS Grubu</span>
            <ShieldCheck className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">
            {stats.lgsActiveCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Aktif 8. sınıf</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Bağlı Veli</span>
            <UserCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">
            {stats.linkedParentCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Eşleştirilmiş hesap</p>
        </div>
      </section>

      {/* Genel Geri Bildirim Mesajı */}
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

      {/* WhatsApp Giriş Bilgileri Kopyalama Kartı */}
      {latestCredentials && (
        <section className="rounded-2xl border border-amber-400/40 bg-[#151A28] p-5 shadow-lg">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {latestCredentials.role === "student"
                  ? "Yeni Öğrenci Hesabı Hazır"
                  : latestCredentials.alreadyExisted
                    ? "Mevcut Veli Hesabı Bağlandı"
                    : "Yeni Veli Hesabı Hazır"}
              </span>
              <h2 className="mt-2 text-lg font-bold text-white">
                {latestCredentials.fullName}
              </h2>
              {latestCredentials.linkedStudentName && (
                <p className="text-xs text-slate-300">
                  Bağlı Öğrenci: {latestCredentials.linkedStudentName}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setLatestCredentials(null)}
              className="inline-flex min-h-[40px] items-center justify-center self-start rounded-xl border border-[#262E45] bg-[#0E121D] px-3 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Kapat
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-[#262E45] bg-[#090B10] p-4 font-mono text-xs sm:grid-cols-2">
            <div>
              <span className="text-slate-400">E-posta:</span>
              <p className="mt-0.5 break-all text-slate-100">
                {latestCredentials.email}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Başlangıç Şifresi:</span>
              <p className="mt-0.5 break-all text-amber-300">
                {latestCredentials.password ??
                  "Mevcut şifre korundu (değiştirilmedi)"}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => handleCopyWhatsApp(latestCredentials)}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
            >
              {copiedKey ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>WhatsApp Mesajı Panoya Kopyalandı</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>WhatsApp İçin Giriş Bilgilerini Kopyala</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* Yeni Öğrenci Ekle Formu */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white sm:text-lg">
              Yeni Öğrenci Ekle
            </h2>
            <p className="text-xs text-slate-400">
              E-posta onayı beklemeden doğrudan giriş yapabilen öğrenci hesabı oluşturur.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateStudentSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-student-name"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Ad Soyad *
              </label>
              <input
                id="new-student-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Örn. Zeynep Kaya"
                className="min-h-[46px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-student-email"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                E-posta Adresi *
              </label>
              <input
                id="new-student-email"
                type="email"
                required
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                placeholder="ornek@ogrenci.com"
                autoComplete="off"
                className="min-h-[46px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-student-password"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Başlangıç Şifresi * (en az 8 karakter)
              </label>
              <div className="flex gap-2">
                <input
                  id="new-student-password"
                  type="text"
                  required
                  minLength={8}
                  maxLength={72}
                  value={studentPassword}
                  onChange={(e) => setStudentPassword(e.target.value)}
                  placeholder="Şifre girin veya üretin"
                  autoComplete="new-password"
                  className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 font-mono text-sm text-white placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleGenerateStudentPassword}
                  className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 text-xs font-bold text-amber-300 transition hover:bg-amber-400/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Rastgele Üret</span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-student-grade"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Sınıf / Seviye (İsteğe Bağlı)
              </label>
              <input
                id="new-student-grade"
                type="text"
                maxLength={40}
                value={studentGradeLevel}
                onChange={(e) => setStudentGradeLevel(e.target.value)}
                placeholder="Örn. 12. Sınıf, Mezun, 8. Sınıf"
                className="min-h-[46px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-300">
              Sınav Grubu *
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {EXAM_TRACK_OPTIONS.map((option) => {
                const selected = studentExamTrack === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setStudentExamTrack(option.value)}
                    aria-pressed={selected}
                    className={`min-h-[46px] rounded-xl border px-3 py-2 text-left transition ${
                      selected
                        ? "border-amber-400 bg-amber-400/15 text-amber-200"
                        : "border-[#262E45] bg-[#090B10] text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <p className="text-xs font-bold">{option.shortLabel}</p>
                    <p className="text-[11px] opacity-80">{option.label}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={isPending && pendingActionKey === "create-student"}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              <UserPlus className="h-4 w-4" />
              <span>
                {isPending && pendingActionKey === "create-student"
                  ? "Öğrenci Hesabı Oluşturuluyor..."
                  : "Yeni Öğrenciyi Kaydet"}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Öğrenci Listesi ve Filtreler */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Öğrenci adı, e-posta veya veli ara..."
              className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* YKS / LGS filtresi */}
            <div className="inline-flex rounded-xl border border-[#262E45] bg-[#090B10] p-1">
              {(
                [
                  { key: "all", label: "Tümü" },
                  { key: "yks", label: "YKS" },
                  { key: "lgs", label: "LGS" },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setExamFilter(item.key)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold transition ${
                    examFilter === item.key
                      ? "bg-amber-400 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Aktif / Pasif filtresi */}
            <div className="inline-flex rounded-xl border border-[#262E45] bg-[#090B10] p-1">
              {(
                [
                  { key: "active", label: `Aktif (${stats.activeCount})` },
                  { key: "inactive", label: `Pasif (${stats.inactiveCount})` },
                  { key: "all", label: "Hepsi" },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setStatusFilter(item.key)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold transition ${
                    statusFilter === item.key
                      ? "bg-[#232B42] text-amber-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Liste Kartları */}
        {filteredStudents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#262E45] bg-[#121621]/60 p-8 text-center">
            <Users className="mx-auto h-8 w-8 text-slate-500" />
            <h3 className="mt-3 text-base font-bold text-white">
              Bu Filtrede Öğrenci Bulunamadı
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              {students.length === 0
                ? "Yukarıdaki Yeni Öğrenci Ekle formundan ilk öğrencinizi kaydedebilirsiniz."
                : "Arama metnini temizleyin veya farklı bir sınav grubu / durum filtresi seçin."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredStudents.map((student) => {
              const isLinkingOpen = linkingStudentId === student.id;
              const isToggling =
                isPending && pendingActionKey === `toggle-${student.id}`;
              const isLinking =
                isPending && pendingActionKey === `link-parent-${student.id}`;

              return (
                <article
                  key={student.id}
                  className={`rounded-2xl border p-4 transition sm:p-5 ${
                    student.isActive
                      ? "border-[#262E45] bg-[#121621]"
                      : "border-slate-800 bg-[#0D1018] opacity-80"
                  }`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          {student.fullName}
                        </h3>
                        {student.examTrack && (
                          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                            {EXAM_TRACK_BADGE_LABELS[student.examTrack]}
                          </span>
                        )}
                        {student.gradeLevel && (
                          <span className="rounded-full border border-[#262E45] bg-[#090B10] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                            {student.gradeLevel}
                          </span>
                        )}
                        {!student.isActive && (
                          <span className="rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
                            Pasif (Günlük Takipte Gizli)
                          </span>
                        )}
                      </div>

                      <p className="mt-1 break-all text-xs text-slate-400">
                        {student.email ?? "E-posta bilgisi yüklenemedi"}
                      </p>

                      {/* Bağlı Veliler */}
                      <div className="mt-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Bağlı Veliler ({student.parents.length})
                        </p>
                        {student.parents.length === 0 ? (
                          <p className="mt-1 text-xs text-slate-500">
                            Henüz bağlı veli yok.
                          </p>
                        ) : (
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {student.parents.map((parent) => (
                              <div
                                key={parent.linkId}
                                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200"
                              >
                                <div>
                                  <span className="font-semibold">
                                    {parent.fullName}
                                  </span>
                                  {parent.email && (
                                    <span className="ml-1.5 text-[11px] text-emerald-300/80">
                                      ({parent.email})
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={
                                    isPending &&
                                    pendingActionKey === `unlink-${parent.linkId}`
                                  }
                                  onClick={() => handleUnlinkParent(parent.linkId)}
                                  title="Veli bağlantısını kaldır"
                                  aria-label={`${parent.fullName} veli bağlantısını kaldır`}
                                  className="rounded-md p-0.5 text-emerald-200/70 transition hover:bg-emerald-500/20 hover:text-white"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Aksiyon Butonları */}
                    <div className="flex flex-col gap-2 sm:flex-row lg:shrink-0">
                      <button
                        type="button"
                        onClick={() => openParentLinker(student.id)}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold transition ${
                          isLinkingOpen
                            ? "border-amber-400 bg-amber-400 text-slate-950"
                            : "border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
                        }`}
                      >
                        <KeyRound className="h-4 w-4" />
                        <span>
                          {isLinkingOpen
                            ? "Veli Formunu Kapat"
                            : "Veli Ekle / Bağla"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => handleToggleActive(student)}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold transition disabled:opacity-60 ${
                          student.isActive
                            ? "border-[#262E45] bg-[#090B10] text-slate-300 hover:border-rose-400/50 hover:text-rose-300"
                            : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                        }`}
                      >
                        {student.isActive ? (
                          <>
                            <UserMinus className="h-4 w-4" />
                            <span>
                              {isToggling ? "Güncelleniyor..." : "Pasife Al"}
                            </span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-4 w-4" />
                            <span>
                              {isToggling
                                ? "Güncelleniyor..."
                                : "Tekrar Aktifleştir"}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Satır İçi Veli Ekle / Bağla Formu */}
                  {isLinkingOpen && (
                    <form
                      onSubmit={(e) => handleLinkParentSubmit(e, student.id)}
                      className="mt-4 space-y-3 rounded-xl border border-amber-400/30 bg-[#090B10] p-4"
                    >
                      <div>
                        <h4 className="text-sm font-bold text-amber-300">
                          {student.fullName} için Veli Ekle veya Mevcut Veliyi Bağla
                        </h4>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Girilen e-posta zaten bir veli hesabına aitse yeni hesap
                          açmadan doğrudan bu öğrenciye bağlanır.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`parent-name-${student.id}`}
                            className="mb-1 block text-xs font-semibold text-slate-300"
                          >
                            Veli Ad Soyad *
                          </label>
                          <input
                            id={`parent-name-${student.id}`}
                            type="text"
                            required
                            minLength={2}
                            maxLength={100}
                            value={parentName}
                            onChange={(e) => setParentName(e.target.value)}
                            placeholder="Örn. Ayşe Kaya"
                            className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#121621] px-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`parent-email-${student.id}`}
                            className="mb-1 block text-xs font-semibold text-slate-300"
                          >
                            Veli E-posta Adresi *
                          </label>
                          <input
                            id={`parent-email-${student.id}`}
                            type="email"
                            required
                            value={parentEmail}
                            onChange={(e) => setParentEmail(e.target.value)}
                            placeholder="veli@ornek.com"
                            autoComplete="off"
                            className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#121621] px-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor={`parent-password-${student.id}`}
                          className="mb-1 block text-xs font-semibold text-slate-300"
                        >
                          Başlangıç Şifresi (Yeni veli için en az 8 karakter)
                        </label>
                        <div className="flex gap-2">
                          <input
                            id={`parent-password-${student.id}`}
                            type="text"
                            minLength={8}
                            maxLength={72}
                            value={parentPassword}
                            onChange={(e) => setParentPassword(e.target.value)}
                            placeholder="Şifre girin veya üretin"
                            autoComplete="new-password"
                            className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#262E45] bg-[#121621] px-3 font-mono text-sm text-white placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleGenerateParentPassword}
                            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 text-xs font-bold text-amber-300 hover:bg-amber-400/20"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Rastgele Üret</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                        <button
                          type="submit"
                          disabled={isLinking}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-xs font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
                        >
                          <UserPlus className="h-4 w-4" />
                          <span>
                            {isLinking
                              ? "Veli Kaydediliyor..."
                              : "Veliyi Kaydet ve Bağla"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLinkingStudentId(null)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#262E45] bg-[#121621] px-4 text-xs font-semibold text-slate-300 hover:text-white"
                        >
                          Vazgeç
                        </button>
                      </div>
                    </form>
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
