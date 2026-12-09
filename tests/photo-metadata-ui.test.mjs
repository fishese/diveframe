import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { tsImport } from "tsx/esm/api";

const { PhotoMetadataExportDialog } = await tsImport(
  "../app/components/PhotoMetadataExportDialog.tsx",
  import.meta.url,
);
const { translateApp } = await tsImport("../lib/app-i18n.ts", import.meta.url);

const app = await readFile("app/DiveFrameApp.tsx", "utf8");
const dialog = await readFile(
  "app/components/PhotoMetadataExportDialog.tsx",
  "utf8",
);
const translations = await Promise.all(
  ["en", "zh-Hant", "ja"].map((language) =>
    readFile(`lib/app-i18n/${language}.ts`, "utf8"),
  ),
);

test("photo metadata export reuses the visible projected selection", () => {
  assert.match(
    app,
    /const photoMetadataExportDives = useMemo\([\s\S]*?visibleSelectedIds\.map\(\(id\) => visibleDivesById\.get\(id\)\)/,
  );
  assert.match(app, /dives=\{photoMetadataExportDives\}/);
  assert.match(app, /memberDives=\{dives\}/);
  const selectionBlock = app.match(
    /const photoMetadataExportDives =[\s\S]*?const selectedMergedOnly/,
  )?.[0];
  assert.ok(selectionBlock);
  assert.doesNotMatch(selectionBlock, /expandSelectionToOriginalIds/);
});

test("dialog provides all requested options and three description languages", () => {
  assert.match(dialog, /useState\(true\).*includeBuddies/s);
  assert.match(dialog, /useState\(true\).*includeMaxDepth/s);
  assert.match(dialog, /<option value="m">/);
  assert.match(dialog, /<option value="ft">/);
  for (const language of ["en", "zh-Hant", "ja"]) {
    assert.match(dialog, new RegExp(`<option value="${language}">`));
  }
  assert.match(dialog, /preview\.document\.dives\[0\]\?\.description/);
});

test("dialog owns Back handling and guards close while saving", () => {
  assert.match(
    dialog,
    /useAppBackHandler\(\(\) => \{[\s\S]*if \(!saving\) onClose\(\);[\s\S]*return true;[\s\S]*\}, true\)/,
  );
  assert.doesNotMatch(
    app,
    /useAppBackHandler\([\s\S]{0,120}setPhotoMetadataExportOpen/,
  );
});

test("export saves JSON before offering the platform share flow", () => {
  const saveIndex = dialog.indexOf("await saveExportFile(");
  const shareIndex = dialog.indexOf("await shareAfterExport(");
  assert.ok(saveIndex > 0);
  assert.ok(shareIndex > saveIndex);
  assert.match(dialog, /"application\/json"/);
  assert.match(dialog, /photoMetadataFilename\(result\.document\)/);
});

test("all supported interface languages cover the photo metadata dialog", () => {
  const requiredKeys = [
    "photoMetadataExportAction",
    "photoMetadataIncludeBuddies",
    "photoMetadataIncludeMaxDepth",
    "photoMetadataDescriptionLanguage",
    "photoMetadataDescriptionPreview",
    "photoMetadataWarningUnknownTime",
    "photoMetadataWarningUnresolvedMerge",
  ];
  for (const source of translations) {
    for (const key of requiredKeys) assert.match(source, new RegExp(`${key}:`));
  }
});

test("real dialog rendering presents verified UTC and unresolved times safely in every UI language", () => {
  const verifiedUtc = {
    id: "a-verified-utc",
    diveNumber: 0,
    diveDate: "2026-10-30 23:45:00.000",
    durationSeconds: 1800,
    site: "UTC Reef",
    gpsEntryLat: 0,
    gpsEntryLng: 0,
    userGpsLat: null,
    userGpsLng: null,
    timeProvenance: {
      version: 1,
      storedValue: "2026-10-30 23:45:00.000",
      basis: "utc",
      original: "2026-10-30T23:45:00.000Z",
      source: "synthetic-fit",
      precision: "datetime",
    },
  };
  const unresolved = {
    id: "b-unresolved",
    diveNumber: 7,
    diveDate: "2026-11-01 01:30:00",
    durationSeconds: null,
    site: "Mystery Shoal",
    gpsEntryLat: null,
    gpsEntryLng: null,
    userGpsLat: null,
    userGpsLng: null,
  };

  for (const language of ["en", "zh-Hant", "ja"]) {
    const t = (key, values) => translateApp(language, key, values);
    const html = renderToStaticMarkup(
      createElement(PhotoMetadataExportDialog, {
        dives: [verifiedUtc, unresolved],
        memberDives: [verifiedUtc, unresolved],
        t,
        onClose() {},
        onStatus() {},
      }),
    );

    assert.match(html, /UTC Reef/);
    assert.match(html, /Mystery Shoal/);
    assert.match(html, /2026-10-30T23:45:00Z/);
    assert.match(html, new RegExp(escapeRegExp(t("photoMetadataBasisUtc"))));
    assert.match(html, new RegExp(escapeRegExp(t("photoMetadataBasisLocalUnverified"))));
    assert.match(
      html,
      new RegExp(escapeRegExp(t("photoMetadataWarningAssumedLocal"))),
    );
    assert.doesNotMatch(html, /2026-11-01 01:30:00/);
    assert.match(html, new RegExp(escapeRegExp(t("photoMetadataSite"))));
  }
});

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
