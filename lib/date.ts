const ISTANBUL_TIMEZONE = "Europe/Istanbul";
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Türkiye saat dilimine (Europe/Istanbul) göre YYYY-MM-DD tarih dizesi döndürür.
 */
export function getIstanbulDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: ISTANBUL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * YYYY-MM-DD biçiminde geçerli bir takvim tarihi olup olmadığını doğrular.
 */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Seçili tarih dizesinden geriye doğru N günün (en eski → en yeni) YYYY-MM-DD listesini üretir.
 */
export function getLastNDaysDates(anchorIsoDate: string, count: number): string[] {
  const safeAnchor = isValidIsoDate(anchorIsoDate)
    ? anchorIsoDate
    : getIstanbulDateString();
  const [yearText, monthText, dayText] = safeAnchor.split("-");
  const anchorUtc = new Date(
    Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText))
  );

  const dates: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const current = new Date(anchorUtc);
    current.setUTCDate(anchorUtc.getUTCDate() - offset);
    dates.push(current.toISOString().slice(0, 10));
  }
  return dates;
}

/**
 * Örn: "27 Kasım 2026 Cuma"
 */
export function formatTurkishLongDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }
  const [yearText, monthText, dayText] = isoDate.split("-");
  const date = new Date(
    Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText), 12, 0, 0)
  );
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: ISTANBUL_TIMEZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
  }).format(date);
}

/**
 * Örn: "27 Kas"
 */
export function formatTurkishShortDay(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }
  const [yearText, monthText, dayText] = isoDate.split("-");
  const date = new Date(
    Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText), 12, 0, 0)
  );
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: ISTANBUL_TIMEZONE,
    day: "numeric",
    month: "short",
  }).format(date);
}

/**
 * ISO zaman damgasını tr-TR saat biçiminde (ör. "06:12") gösterir.
 */
export function formatTurkishTime(isoTimestamp: string | null): string | null {
  if (!isoTimestamp) {
    return null;
  }
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: ISTANBUL_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

/**
 * Verilen YYYY-MM-DD tarihinin bulunduğu haftanın Pazartesi gününü (YYYY-MM-DD) döndürür.
 */
export function getWeekStartMonday(anchorIsoDate?: string): string {
  const safeAnchor =
    anchorIsoDate && isValidIsoDate(anchorIsoDate)
      ? anchorIsoDate
      : getIstanbulDateString();
  const [yearText, monthText, dayText] = safeAnchor.split("-");
  const utcDate = new Date(
    Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText))
  );
  const utcDay = utcDate.getUTCDay(); // 0=Pazar, 1=Pazartesi, ..., 6=Cumartesi
  const daysFromMonday = utcDay === 0 ? 6 : utcDay - 1;
  utcDate.setUTCDate(utcDate.getUTCDate() - daysFromMonday);
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Hafta başlangıç tarihini (YYYY-MM-DD) belirtilen hafta sayısı kadar kaydırır.
 */
export function shiftWeekIsoDate(
  weekStartIsoDate: string,
  deltaWeeks: number
): string {
  const monday = getWeekStartMonday(weekStartIsoDate);
  const [yearText, monthText, dayText] = monday.split("-");
  const utcDate = new Date(
    Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText))
  );
  utcDate.setUTCDate(utcDate.getUTCDate() + deltaWeeks * 7);
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Örn: "23 Kas – 29 Kas 2026"
 */
export function formatTurkishWeekRange(weekStartIsoDate: string): string {
  const monday = getWeekStartMonday(weekStartIsoDate);
  const [yearText, monthText, dayText] = monday.split("-");
  const startUtc = new Date(
    Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText), 12, 0, 0)
  );
  const endUtc = new Date(startUtc);
  endUtc.setUTCDate(startUtc.getUTCDate() + 6);

  const startLabel = new Intl.DateTimeFormat("tr-TR", {
    timeZone: ISTANBUL_TIMEZONE,
    day: "numeric",
    month: "short",
  }).format(startUtc);

  const endLabel = new Intl.DateTimeFormat("tr-TR", {
    timeZone: ISTANBUL_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(endUtc);

  return `${startLabel} – ${endLabel}`;
}

/**
 * Dakika değerini Türkçe okunaklı süreye çevirir (ör. 135 -> "2 sa 15 dk").
 */
export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return "Girilmedi";
  }
  const safeMinutes = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safeMinutes / 60);
  const remainder = safeMinutes % 60;

  if (hours === 0) {
    return `${remainder} dk`;
  }
  if (remainder === 0) {
    return `${hours} sa`;
  }
  return `${hours} sa ${remainder} dk`;
}
