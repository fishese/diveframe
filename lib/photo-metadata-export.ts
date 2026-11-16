import { splitBuddyNames } from "./buddy-names";
import { resolvePreferredDiveCoordinates, type DiveGpsInput } from "./dive-gps";
import { parseSourceDateTime, readDiveTimeProvenance, resolveDiveTime, type DiveTimeProvenance } from "./dive-time-provenance";

export type PhotoMetadataDive = Partial<DiveGpsInput> & {
  id: string;
  diveDate?: string | null;
  timeProvenance?: DiveTimeProvenance | null;
  diveNumber?: number | null;
  durationSeconds?: number | null;
  userSite?: string | null;
  site?: string | null;
  userGpsSource?: string | null;
  buddy?: string | null;
  maxDepthM?: number | null;
  depth?: string | null;
  memberDiveIds?: string[];
  mergeStale?: boolean;
};

export type PhotoMetadataWarning = "unknown_time" | "missing_start" | "date_only" |
  "missing_duration" | "missing_gps" | "missing_site" | "approximate_gps" |
  "stale_merge" | "unresolved_merge" | "assumed_local";
export type PhotoMetadataOptions = {
  includeBuddies?: boolean;
  includeMaxDepth?: boolean;
  depthUnit?: "m" | "ft";
  language?: "en" | "zh-Hant" | "ja";
  exportedAt: string;
  memberDives?: readonly PhotoMetadataDive[];
  /** Explicit user-selected display clocks, never inferred from sources. */
  assumedLocalTimes?: Readonly<Record<string, string>>;
};

const unknownStart = () => ({ basis: "unknown" as const, local: null, utc: null, utc_offset_minutes: null });
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const duration = (value: unknown) => finite(value) && value > 0 ? value : null;
const line = (value: string | null | undefined) => value?.replace(/\s+/gu, " ").trim() || null;
const compareId = (a: { id: string }, b: { id: string }) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** Pure projection. ID order provides reproducibility, never chronological meaning. */
export function buildPhotoMetadataExport(dives: readonly PhotoMetadataDive[], options: PhotoMetadataOptions) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(options.exportedAt) ||
      !parseSourceDateTime(options.exportedAt)?.utc) throw new Error("Invalid export instant");
  const exportedAt = new Date(options.exportedAt).toISOString();
  const language = options.language ?? "en";
  const warnings: Record<string, PhotoMetadataWarning[]> = Object.create(null);
  const members = new Map((options.memberDives ?? []).map((dive) => [dive.id, dive]));
  const unique = new Map(dives.map((dive) => [dive.id, dive]));
  const records = [...unique.values()].sort(compareId).map((dive) => {
    const issues: PhotoMetadataWarning[] = [];
    let start = resolveDiveTime({ diveDate: dive.diveDate ?? null, timeProvenance: dive.timeProvenance });
    let seconds = duration(dive.durationSeconds);
    if (dive.memberDiveIds?.length || dive.id.startsWith("merge:")) {
      const ids = [...new Set(dive.memberDiveIds ?? [])];
      const resolved = ids.map((id) => {
        const member = members.get(id);
        const time = member && resolveDiveTime({ diveDate: member.diveDate ?? null, timeProvenance: member.timeProvenance });
        return { time, seconds: duration(member?.durationSeconds) };
      });
      // Unverified wall clocks cannot establish a shared timeline, even when their text agrees.
      if (dive.mergeStale || ids.length < 2 || resolved.some(({ time, seconds }) =>
        !time?.utc || !["utc", "offset_aware"].includes(time.basis) || seconds === null)) {
        start = unknownStart();
        seconds = null;
        issues.push("unresolved_merge");
      } else {
        const ordered = resolved.sort((a, b) => Date.parse(a.time!.utc!) - Date.parse(b.time!.utc!));
        start = ordered[0].time!;
        const first = Date.parse(start.utc!);
        const last = Math.max(...ordered.map((item) => Date.parse(item.time!.utc!) + item.seconds! * 1000));
        seconds = duration((last - first) / 1000);
      }
      if (dive.mergeStale) issues.push("stale_merge");
    }
    if (start?.basis === "unknown" && !dive.memberDiveIds?.length && !dive.id.startsWith("merge:")) {
      const assumed = parseSourceDateTime(options.assumedLocalTimes?.[dive.id]);
      if (assumed?.precision === "datetime" && !assumed.zone) {
        start = { basis: "local_unverified", local: assumed.local, utc: null, utc_offset_minutes: null };
        issues.push("assumed_local");
      }
    }
    if (!start) issues.push(readDiveTimeProvenance({ diveDate: dive.diveDate ?? null, timeProvenance: dive.timeProvenance })?.precision === "date" ||
      parseSourceDateTime(dive.diveDate)?.precision === "date" ? "date_only" : "missing_start");
    else if (start.basis === "unknown") issues.push("unknown_time");
    if (seconds === null) issues.push("missing_duration");
    const siteName = line(dive.userSite) ?? line(dive.site);
    if (!siteName) issues.push("missing_site");
    const input = { ...dive, gpsEntryLat: dive.gpsEntryLat ?? null, gpsEntryLng: dive.gpsEntryLng ?? null,
      userGpsLat: dive.userGpsLat ?? null, userGpsLng: dive.userGpsLng ?? null };
    const selectedGps = resolvePreferredDiveCoordinates(input);
    const entry = resolvePreferredDiveCoordinates({ ...input, exportGpsPreference: "computer", gpsExitLat: null, gpsExitLng: null, userGpsLat: null, userGpsLng: null });
    const hasUserGps = resolvePreferredDiveCoordinates({ ...input, gpsEntryLat: null, gpsEntryLng: null, gpsExitLat: null, gpsExitLng: null }) !== null;
    const gps = selectedGps ? {
      latitude: Number(selectedGps.latitude.toFixed(6)),
      longitude: Number(selectedGps.longitude.toFixed(6)),
      source: selectedGps.source,
      origin: selectedGps.source === "computer" ? (entry ? "computer_entry" : "computer_exit") : (line(dive.userGpsSource) ?? null),
      ...(hasUserGps ? { user_preference_enabled: dive.exportGpsPreference === "user" } : {}),
    } : null;
    issues.push(gps ? "approximate_gps" : "missing_gps");
    const buddies = options.includeBuddies === false ? null : splitBuddyNames(dive.buddy).map((name) => line(name)!).filter(Boolean);
    const fallbackDepth = dive.depth?.trim() && /^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(dive.depth.trim()) ? Number(dive.depth) : null;
    const depth = finite(dive.maxDepthM) && dive.maxDepthM >= 0 ? dive.maxDepthM : fallbackDepth;
    const maxDepth = options.includeMaxDepth === false || !finite(depth) || depth < 0 ? null : depth;
    const number = finite(dive.diveNumber) && Number.isInteger(dive.diveNumber) && dive.diveNumber >= 0 ? dive.diveNumber : null;
    const labels = {
      en: { dive: "Dive #", buddy: "Buddy: ", depth: "Max depth: " },
      "zh-Hant": { dive: "第 ", buddy: "潛伴：", depth: "最大深度：" },
      ja: { dive: "ダイブ #", buddy: "バディ：", depth: "最大深度：" },
    }[language];
    const depthText = maxDepth === null ? null : `${labels.depth}${(maxDepth * (options.depthUnit === "ft" ? 3.280839895 : 1)).toFixed(1)} ${options.depthUnit === "ft" ? "ft" : "m"}`;
    const description = [number === null ? null : `${labels.dive}${number}${language === "zh-Hant" ? " 次潛水" : ""}`,
      siteName, buddies?.length ? labels.buddy + buddies.join(", ") : null, depthText].filter(Boolean).join(" · ");
    warnings[dive.id] = issues;
    return { id: dive.id, number,
      ...(dive.memberDiveIds ? { member_dive_ids: [...new Set(dive.memberDiveIds)].sort() } : {}),
      start, duration_seconds: seconds, site: { name: siteName, gps }, buddies,
      max_depth_m: maxDepth, description_language: language, description };
  });
  return { document: { format: "diveframe.photo-metadata" as const, version: 1 as const,
    exported_at: exportedAt, generator: { name: "DiveFrame" }, dives: records }, warnings };
}

export function photoMetadataFilename(document: ReturnType<typeof buildPhotoMetadataExport>["document"]) {
  return `diveframe-photo-metadata-${document.exported_at.slice(0, 10)}-${document.dives.length}dives.json`;
}
