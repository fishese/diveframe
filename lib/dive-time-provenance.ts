/** Evidence attached to the particular value chosen as a canonical dive's date.
 * Optional on existing v12 saves and format-5 backups; never infer it from sources[].
 */
export type DiveTimeBasis = "utc" | "offset_aware" | "local_unverified" | "unknown";
export type DiveTimeProvenance = {
  version: 1;
  storedValue: string | null;
  basis: DiveTimeBasis;
  original: string | null;
  source: string;
  precision: "datetime" | "date";
};

export type DiveTimeStart = {
  basis: DiveTimeBasis;
  local: string | null;
  utc: string | null;
  utc_offset_minutes: number | null;
};

type TimeRecord = { diveDate: string | null; timeProvenance?: DiveTimeProvenance | null };

/** Parse source components without applying the running device's timezone. */
export function parseSourceDateTime(value: string | null | undefined) {
  if (typeof value !== "string") return null;
  const match = value.trim().match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/,
  );
  if (!match) return null;
  const [, y, mo, d, h, mi, s, fraction, zone] = match;
  const [year, month, day, hour, minute, second] = [y, mo, d, h ?? "0", mi ?? "0", s ?? "0"].map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > days[month - 1] ||
      hour > 23 || minute > 59 || second > 59) return null;
  const precision = h === undefined ? "date" as const : "datetime" as const;
  const date = `${y}-${mo}-${d}`;
  const milliseconds = Number((fraction?.slice(1) ?? "").padEnd(3, "0").slice(0, 3));
  const suffix = milliseconds ? `.${String(milliseconds).padStart(3, "0")}` : "";
  const local = precision === "date" ? date : `${date}T${h}:${mi}:${s ?? "00"}${suffix}`;
  let offsetMinutes: number | null = null;
  if (zone === "Z") offsetMinutes = 0;
  else if (zone) {
    const compact = zone.replace(":", "");
    const hours = Number(compact.slice(1, 3));
    const minutes = Number(compact.slice(3, 5));
    // -00:00 means an unknown offset, not a verified UTC/local offset.
    if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0) || compact === "-0000") return null;
    offsetMinutes = (hours * 60 + minutes) * (compact[0] === "-" ? -1 : 1);
  }
  let utc: string | null = null;
  if (offsetMinutes !== null) {
    const clock = new Date(0);
    clock.setUTCFullYear(year, month - 1, day);
    clock.setUTCHours(hour, minute, second, milliseconds);
    const instant = new Date(clock.getTime() - offsetMinutes * 60_000);
    if (instant.getUTCFullYear() < 1 || instant.getUTCFullYear() > 9999) return null;
    utc = instant.toISOString().replace(/\.000Z$/, "Z");
  }
  return { precision, local, utc, offsetMinutes, zone: zone ?? null };
}

export function sourceTimeProvenance(
  source: string,
  original: string | null,
  storedValue: string | null,
  naiveBasis: "local_unverified" | "unknown" = "local_unverified",
): DiveTimeProvenance {
  const parsed = parseSourceDateTime(original);
  return {
    version: 1,
    storedValue,
    original,
    source,
    precision: parsed?.precision ?? "datetime",
    basis: !parsed || parsed.precision === "date" ? "unknown" :
      parsed.zone === "Z" ? "utc" : parsed.zone ? "offset_aware" : naiveBasis,
  };
}

/** Validate shape and binding; restored malformed/stale evidence is untrusted. */
export function readDiveTimeProvenance(dive: TimeRecord): DiveTimeProvenance | null {
  const p = dive.timeProvenance;
  if (!p || typeof p !== "object" || p.version !== 1 || p.storedValue !== dive.diveDate ||
      (p.storedValue !== null && typeof p.storedValue !== "string") ||
      (p.original !== null && typeof p.original !== "string") ||
      typeof p.source !== "string" || !p.source.trim() ||
      !["utc", "offset_aware", "local_unverified", "unknown"].includes(p.basis) ||
      !["datetime", "date"].includes(p.precision)) return null;
  return p;
}

export function resolveDiveTime(dive: TimeRecord): DiveTimeStart | null {
  if (!dive.diveDate?.trim()) return null;
  const proof = readDiveTimeProvenance(dive);
  const stored = parseSourceDateTime(dive.diveDate);
  if (proof?.precision === "date" || stored?.precision === "date") return null;
  const unknown: DiveTimeStart = { basis: "unknown", local: null, utc: null, utc_offset_minutes: null };
  if (!proof || proof.basis === "unknown" || !stored) return unknown;
  const original = parseSourceDateTime(proof.original);
  if (!original || original.precision !== "datetime" || stored.local !== original.local) return unknown;
  if (proof.basis === "utc" && original.zone === "Z") {
    return { basis: "utc", local: null, utc: original.utc, utc_offset_minutes: null };
  }
  if (proof.basis === "offset_aware" && original.zone && original.zone !== "Z") {
    return { basis: "offset_aware", local: original.local, utc: original.utc, utc_offset_minutes: original.offsetMinutes };
  }
  if (proof.basis === "local_unverified" && original.zone === null) {
    return { basis: "local_unverified", local: original.local, utc: null, utc_offset_minutes: null };
  }
  return unknown;
}
