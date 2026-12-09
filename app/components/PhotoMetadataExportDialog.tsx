"use client";

import { Download, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppBackHandler } from "../AppBackProvider";
import type { AppTranslate } from "@/lib/app-i18n";
import { saveExportFile, savedFileNotice, shareAfterExport } from "@/lib/file-export";
import { displayedDiveTime } from "@/lib/display-dive-time";
import {
  buildPhotoMetadataExport,
  photoMetadataFilename,
  type PhotoMetadataDive,
} from "@/lib/photo-metadata-export";

type DescriptionLanguage = "en" | "zh-Hant" | "ja";
type DepthUnit = "m" | "ft";

export function PhotoMetadataExportDialog({
  dives,
  memberDives,
  t,
  onClose,
  onStatus,
}: {
  dives: readonly PhotoMetadataDive[];
  memberDives: readonly PhotoMetadataDive[];
  t: AppTranslate;
  onClose: () => void;
  onStatus: (message: string) => void;
}) {
  const [includeBuddies, setIncludeBuddies] = useState(true);
  const [includeMaxDepth, setIncludeMaxDepth] = useState(true);
  const [assumeLocal, setAssumeLocal] = useState(true);
  const [depthUnit, setDepthUnit] = useState<DepthUnit>("m");
  const [descriptionLanguage, setDescriptionLanguage] =
    useState<DescriptionLanguage>("en");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const openedAt = useMemo(() => new Date().toISOString(), []);

  const assumedLocalTimes = useMemo(() => assumeLocal ? Object.fromEntries(dives.flatMap((dive) => {
    const displayed = displayedDiveTime(dive.diveDate);
    return displayed ? [[dive.id, displayed]] : [];
  })) : undefined, [assumeLocal, dives]);
  const options = useMemo(() => ({
    includeBuddies,
    includeMaxDepth,
    depthUnit,
    language: descriptionLanguage,
    exportedAt: openedAt,
    memberDives,
    assumedLocalTimes,
  }), [includeBuddies, includeMaxDepth, depthUnit, descriptionLanguage, openedAt, memberDives, assumedLocalTimes]);
  const preview = useMemo(() => buildPhotoMetadataExport(dives, options), [dives, options]);

  useEffect(() => {
    const previous = document.activeElement;
    panelRef.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  useAppBackHandler(() => {
    if (!saving) onClose();
    return true;
  }, true);

  async function exportFile() {
    if (!dives.length || saving) return;
    setSaveError(null);
    setSaving(true);
    onStatus(t("photoMetadataExportSaving"));
    try {
      const result = buildPhotoMetadataExport(dives, {
        ...options,
        exportedAt: new Date().toISOString(),
      });
      const text = `${JSON.stringify(result.document, null, 2)}\n`;
      const blob = new Blob([text], { type: "application/json;charset=utf-8" });
      const fileName = photoMetadataFilename(result.document);
      const saved = await saveExportFile(blob, fileName, "application/json");
      await shareAfterExport(
        saved,
        blob,
        fileName,
        "application/json",
        t("photoMetadataExportShareTitle"),
      );
      const notice = savedFileNotice(saved, t);
      onStatus(notice ?? t("photoMetadataExportSaved", { fileName: saved.fileName }));
      onClose();
    } catch (error) {
      const message = error instanceof Error && error.message
        ? `${t("photoMetadataExportFailed")} ${error.message}`
        : t("photoMetadataExportFailed");
      setSaveError(message);
      onStatus(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="photo-location-help-backdrop"
      role="presentation"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <section
        ref={panelRef}
        className="photo-location-help-panel photo-metadata-export-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-metadata-export-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !saving) {
            event.preventDefault();
            onClose();
          }
          if (event.key !== "Tab") return;
          const panel = event.currentTarget;
          const controls = panel.querySelectorAll<HTMLElement>("button:enabled, input:enabled, select:enabled");
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (!first || !last) {
            event.preventDefault();
          } else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <header className="photo-location-help-header">
          <div>
            <span className="eyebrow">{t("selectedDiveActions")}</span>
            <h2 id="photo-metadata-export-title">{t("photoMetadataExportTitle")}</h2>
          </div>
          <button
            type="button"
            className="button button-quiet"
            disabled={saving}
            onClick={onClose}
            aria-label={t("cancel")}
            title={t("cancel")}
          >
            <X size={16} />
          </button>
        </header>

        <p className="photo-metadata-export-intro">
          {t("photoMetadataSelectedCount", { count: dives.length })}
        </p>

        <div className="photo-metadata-export-options">
          <label className="photo-metadata-checkbox">
            <input type="checkbox" checked={assumeLocal} onChange={(event) => setAssumeLocal(event.target.checked)} />
            <span>{t("photoMetadataAssumeLocal")}</span>
          </label>
          <label className="photo-metadata-checkbox">
            <input
              type="checkbox"
              checked={includeBuddies}
              onChange={(event) => setIncludeBuddies(event.target.checked)}
            />
            <span>{t("photoMetadataIncludeBuddies")}</span>
          </label>
          <label className="photo-metadata-checkbox">
            <input
              type="checkbox"
              checked={includeMaxDepth}
              onChange={(event) => setIncludeMaxDepth(event.target.checked)}
            />
            <span>{t("photoMetadataIncludeMaxDepth")}</span>
          </label>
          <label className="filter-panel-field">
            <span>{t("photoMetadataDepthUnit")}</span>
            <select value={depthUnit} onChange={(event) => setDepthUnit(event.target.value as DepthUnit)}>
              <option value="m">{t("photoMetadataMetres")}</option>
              <option value="ft">{t("photoMetadataFeet")}</option>
            </select>
          </label>
          <label className="filter-panel-field">
            <span>{t("photoMetadataDescriptionLanguage")}</span>
            <select
              value={descriptionLanguage}
              onChange={(event) =>
                setDescriptionLanguage(event.target.value as DescriptionLanguage)
              }
            >
              <option value="en">{t("english")}</option>
              <option value="zh-Hant">{t("traditionalChineseHK")}</option>
              <option value="ja">{t("japanese")}</option>
            </select>
          </label>
        </div>

        <section className="photo-metadata-preview" aria-live="polite">
          <span className="eyebrow">{t("photoMetadataDescriptionPreview")}</span>
          <p>{preview.document.dives[0]?.description || "—"}</p>
        </section>

        <div className="photo-metadata-dive-list">
          {preview.document.dives.map((dive) => {
            const warnings = preview.warnings[dive.id] ?? [];
            return (
              <article className="photo-metadata-dive-summary" key={dive.id}>
                <strong>
                  {dive.number === null
                    ? dive.site.name || t("photoMetadataDiveWithoutNumber")
                    : t("photoMetadataDiveNumber", { number: dive.number })}
                </strong>
                <dl>
                  <div>
                    <dt>{t("photoMetadataTime")}</dt>
                    <dd>{formatStart(dive.start, t)}</dd>
                  </div>
                  <div>
                    <dt>{t("photoMetadataDuration")}</dt>
                    <dd>{formatDuration(dive.duration_seconds)}</dd>
                  </div>
                  <div>
                    <dt>{t("photoMetadataGps")}</dt>
                    <dd>{formatGps(dive.site.gps, t)}</dd>
                  </div>
                  <div>
                    <dt>{t("photoMetadataSite")}</dt>
                    <dd>{dive.site.name || t("photoMetadataMissing")}</dd>
                  </div>
                </dl>
                {warnings.length ? (
                  <ul className="photo-metadata-warnings">
                    {warnings.map((warning, index) => (
                      <li key={`${String(warning)}-${index}`}>
                        {warningText(String(warning), t)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>

        {saveError ? <p role="alert">{saveError}</p> : null}
        <div className="details-editor-actions">
          <button type="button" className="button button-quiet" disabled={saving} onClick={onClose}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={saving || !dives.length}
            onClick={() => void exportFile()}
          >
            <Download size={16} />
            {saving ? t("photoMetadataExportSaving") : t("photoMetadataExportButton")}
          </button>
        </div>
      </section>
    </div>
  );
}

function formatStart(
  start: {
    basis: string;
    local: string | null;
    utc: string | null;
    utc_offset_minutes: number | null;
  } | null,
  t: AppTranslate,
) {
  if (!start) return t("photoMetadataMissing");
  const basis = t(
    start.basis === "utc"
      ? "photoMetadataBasisUtc"
      : start.basis === "offset_aware"
        ? "photoMetadataBasisOffsetAware"
        : start.basis === "local_unverified"
          ? "photoMetadataBasisLocalUnverified"
          : "photoMetadataBasisUnknown",
  );
  if (start.basis === "offset_aware" && start.local) {
    const offset = formatUtcOffset(start.utc_offset_minutes);
    return `${start.local}${offset ? ` ${offset}` : ""} · ${start.utc ?? ""} · ${basis}`;
  }
  const value = start.utc ?? start.local;
  return value ? `${value} · ${basis}` : basis;
}

function formatDuration(seconds: number | null) {
  if (seconds === null) return "—";
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const remainder = rounded % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function formatGps(
  gps: { source: string; origin: string | null } | null,
  t: AppTranslate,
) {
  if (!gps) return t("photoMetadataMissing");
  const source =
    gps.source === "computer"
      ? t("photoMetadataGpsComputer")
      : gps.source === "user"
        ? t("photoMetadataGpsUser")
        : t("photoMetadataGpsCatalog");
  return gps.origin ? `${source} · ${gpsOriginText(gps.origin, t)}` : source;
}

function formatUtcOffset(minutes: number | null) {
  if (minutes === null || !Number.isFinite(minutes)) return "";
  const sign = minutes >= 0 ? "+" : "−";
  const absolute = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(absolute / 60)).padStart(2, "0")}:${String(absolute % 60).padStart(2, "0")}`;
}

function gpsOriginText(origin: string, t: AppTranslate) {
  const keys = {
    computer_entry: "photoMetadataGpsOriginEntry",
    computer_exit: "photoMetadataGpsOriginExit",
    manual: "photoMetadataGpsOriginManual",
    "photo-exif": "photoMetadataGpsOriginPhotoExif",
    memo: "photoMetadataGpsOriginMemo",
    catalog: "photoMetadataGpsOriginCatalog",
    "site-selection": "photoMetadataGpsOriginSiteSelection",
  } as const;
  const key = keys[origin as keyof typeof keys];
  return key ? t(key) : origin.replaceAll("_", " ").replaceAll("-", " ");
}

function warningText(code: string, t: AppTranslate) {
  const keys = {
    unknown_time: "photoMetadataWarningUnknownTime",
    missing_start: "photoMetadataWarningMissingStart",
    date_only: "photoMetadataWarningDateOnly",
    missing_duration: "photoMetadataWarningMissingDuration",
    missing_gps: "photoMetadataWarningMissingGps",
    missing_site: "photoMetadataWarningMissingSite",
    approximate_gps: "photoMetadataWarningApproximateGps",
    stale_merge: "photoMetadataWarningStaleMerge",
    unresolved_merge: "photoMetadataWarningUnresolvedMerge",
    assumed_local: "photoMetadataWarningAssumedLocal",
  } as const;
  return t(keys[code as keyof typeof keys] ?? "photoMetadataWarningUnknownTime");
}
