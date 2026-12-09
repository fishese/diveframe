import { parseSourceDateTime } from "./dive-time-provenance";
import type { AppLanguage } from "./app-i18n";

function displayClock(parsed: NonNullable<ReturnType<typeof parseSourceDateTime>>) {
  if (!parsed.utc) return parsed.local;
  const date = new Date(parsed.utc);
  if (!Number.isFinite(date.getTime())) return null;
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${String(date.getFullYear()).padStart(4, "0")}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${day}T${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

export function displayedDiveTime(value: string | null | undefined): string | null {
  const parsed = parseSourceDateTime(value);
  return parsed?.precision === "datetime" ? displayClock(parsed)?.slice(0, 19) ?? null : null;
}

const formatters = new Map<AppLanguage, { day: Intl.DateTimeFormat; clock: Intl.DateTimeFormat }>();

export function formatLogbookDiveDate(value: string | null, language: AppLanguage, fallback: string) {
  if (!value) return fallback;
  const parsed = parseSourceDateTime(value);
  const clock = parsed && displayClock(parsed);
  if (!clock) return value;
  // Format wall-clock components without applying the device's DST rules again.
  const date = new Date(clock.length === 10 ? `${clock}T00:00:00Z` : `${clock}Z`);
  if (!Number.isFinite(date.getTime())) return value;
  let formatter = formatters.get(language);
  if (!formatter) {
    const locale = language === "zh-Hant" ? "zh-HK" : language === "ja" ? "ja-JP" : "en";
    formatter = {
      day: new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }),
      clock: new Intl.DateTimeFormat(locale, { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    };
    formatters.set(language, formatter);
  }
  const day = formatter.day.format(date);
  return parsed.precision === "date" ? day : `${day}, ${formatter.clock.format(date)}`;
}
