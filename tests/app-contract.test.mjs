import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("ships the DiveFrame import, map, photo, and composer workflow", async () => {
  const [app, settings, about, composer, chart, imageComposer, templates, composerSettings, composerPresets, backup, fonts, i18n, gasCalculations, shearwater, subsurface, subsurfaceExport, uddf, fit, matching, storage, storeManifest, hosting, manifest, serviceWorker, pwaInstall, catalog, userGuide, license] = await Promise.all([
    readFile("app/DiveFrameApp.tsx", "utf8"),
    readFile("app/settings/SettingsApp.tsx", "utf8"),
    readFile("app/about/AboutApp.tsx", "utf8"),
    readFile("app/compose/ComposerApp.tsx", "utf8"),
    readFile("lib/chart-renderer.ts", "utf8"),
    readFile("lib/image-composer.ts", "utf8"),
    readFile("lib/templates.ts", "utf8"),
    readFile("lib/composer-settings.ts", "utf8"),
    readFile("lib/composer-presets.ts", "utf8"),
    readFile("lib/app-backup.ts", "utf8"),
    readFile("lib/composer-fonts.ts", "utf8"),
    readFile("lib/i18n.ts", "utf8"),
    readFile("lib/gas-calculations.ts", "utf8"),
    readFile("lib/parsers/shearwater.ts", "utf8"),
    readFile("lib/parsers/subsurface.ts", "utf8"),
    readFile("lib/subsurface-site-export.ts", "utf8"),
    readFile("lib/parsers/uddf.ts", "utf8"),
    readFile("lib/parsers/fit.ts", "utf8"),
    readFile("lib/dive-matching.ts", "utf8"),
    readFile("lib/indexed-db.ts", "utf8"),
    readFile("lib/store-manifest.ts", "utf8"),
    readFile(".openai/hosting.json", "utf8"),
    readFile("public/manifest.webmanifest", "utf8"),
    readFile("public/sw.js", "utf8"),
    readFile("app/PwaInstall.tsx", "utf8"),
    readFile("data/dive-sites.json", "utf8"),
    readFile("docs/USER-GUIDE.md", "utf8"),
    readFile("LICENSE", "utf8"),
  ]);
  const [appI18nEn, appI18nJa, appI18nBarrel, catalogTools, catalogPrompt, assetLicenses] = await Promise.all([
    readFile("lib/app-i18n/en.ts", "utf8"),
    readFile("lib/app-i18n/ja.ts", "utf8"),
    readFile("lib/app-i18n.ts", "utf8"),
    readFile("lib/dive-site-catalog.ts", "utf8"),
    readFile("public/examples/dive-site-catalog-ai-prompt.md", "utf8"),
    readFile("ASSET-LICENSES.md", "utf8"),
  ]);
  const appI18n = `${appI18nBarrel}\n${appI18nEn}\n${appI18nJa}`;
  const settingsPage = await readFile("app/settings/page.tsx", "utf8");
  const betaNotice = await readFile("app/BetaNotice.tsx", "utf8");
  const importGuide = await readFile("app/components/ImportGuide.tsx", "utf8");
  const diveSiteSuggestions = await readFile(
    "app/components/DiveSiteSuggestions.tsx",
    "utf8",
  );
  const androidPage = await readFile("app/android/AndroidAppPage.tsx", "utf8");
  const updateChannel = await readFile("lib/update-channel.ts", "utf8");
  const androidLink = await readFile("app/components/AndroidAppLink.tsx", "utf8");
  const [catalogPage, deviceCatalogPage, supplementCatalogPage, catalogBrowser, memoMatchHints, rootLayout] =
    await Promise.all([
      readFile("app/catalog/page.tsx", "utf8"),
      readFile("app/catalog/device-additions/page.tsx", "utf8"),
      readFile("app/catalog/supplement/page.tsx", "utf8"),
      readFile("app/catalog/CatalogApp.tsx", "utf8"),
      readFile("app/components/MemoDiveMatchHints.tsx", "utf8"),
      readFile("app/layout.tsx", "utf8"),
    ]);

  assert.match(shearwater, /GnssEntryLocation/);
  assert.match(shearwater, /StoredDiveComputer/);
  assert.match(shearwater, /DeviceName/);
  assert.match(shearwater, /serialLookupKeys/);
  assert.match(app, /readShearwaterDatabase/);
  assert.match(app, /readSubsurfaceLog/);
  assert.match(app, /readUddfLog/);
  assert.match(app, /readFitDive/);
  assert.match(app, /setImportGuideOpen/);
  assert.match(importGuide, /importGuidePreferredLabel/);
  assert.match(importGuide, /importGuideSubsurfaceName/);
  assert.match(importGuide, /importGuideCombineBullet/);
  assert.match(importGuide, /importGuideSubsurfaceLabel/);
  assert.match(importGuide, /appRouteHref\("\/settings#backup-transfer"\)/);
  assert.match(importGuide, /import Link from "next\/link"/);
  assert.match(importGuide, /importGuideBackupPrompt/);
  assert.match(importGuide, /importGuideMemosPrompt/);
  assert.match(importGuide, /appRouteHref\("\/memos"\)/);
  assert.match(settings, /id="backup-transfer"/);
  assert.match(settings, /window\.location\.hash !== "#backup-transfer"/);
  assert.match(settings, /eraseDivePhotosAction/);
  assert.match(settings, /eraseAllDataAction/);
  assert.match(appI18n, /Erase dive photos only/);
  assert.match(appI18n, /Erase all local DiveFrame data/);
  assert.match(appI18n, /Perdix 3/);
  assert.match(importGuide, /supported-dive-computers/);
  assert.match(app, /AppTopbar/);
  {
    const topbar = await readFile("app/components/AppTopbar.tsx", "utf8");
    assert.match(topbar, /appRouteHref\("\/memos"\)/);
    assert.match(topbar, /NotebookPen/);
    assert.match(topbar, /appRouteHref\("\/about"\)/);
    assert.match(topbar, /Info/);
    assert.match(topbar, /appRouteHref\("\/map"\)/);
    assert.match(topbar, /MapPinned/);
    assert.match(topbar, /showImportCluster/);
    assert.match(topbar, /refreshSafeAreaInsets/);
    assert.match(topbar, /visibilitychange/);
    assert.match(topbar, /appRouteHref\("\/settings"\)/);
  }
  assert.match(app, /status !== t\("importDiveLog"\)/);
  assert.match(about, /AppTopbar/);
  assert.match(about, /t\("aboutImportsTitle"\)/);
  assert.match(about, /t\("aboutSourceStepFilter"\)/);
  assert.match(about, /t\("aboutLicenseTitle"\)/);
  assert.match(about, /t\("aboutCatalogTitle"\)/);
  assert.match(about, /t\("aboutAssetLicense"\)/);
  assert.match(appI18nEn, /aboutAssetLicense:.*OFL|Open Font License|bundled overlay fonts/i);
  const appI18nZhHant = await readFile("lib/app-i18n/zh-Hant.ts", "utf8");
  assert.match(appI18nEn, /Open Font License|OFL/);
  assert.match(appI18nZhHant, /Open Font License|OFL|開放字型|開源字型/);
  assert.match(appI18nJa, /Open Font License|OFL|オープン/);
  assert.match(about, /source:shearwater-only/);
  assert.match(about, /source:subsurface-only/);
  assert.match(userGuide, /\*\*Edited here\*\*/);
  assert.match(license, /GPL-3\.0-or-later/);
  assert.match(app, /\.uddf/);
  assert.match(app, /\.fit/);
  assert.match(uddf, /source: "uddf"/);
  assert.match(uddf, /kelvinToCelsius/);
  assert.match(uddf, /stablePortableSourceId/);
  assert.doesNotMatch(uddf, /index \+ 1/);
  assert.match(fit, /source: "fit"/);
  assert.match(fit, /fitDepthMetres/);
  assert.match(fit, /stablePortableSourceId/);
  assert.doesNotMatch(fit, /file\.name/);
  assert.match(subsurface, /querySelectorAll\("sample"\)/);
  assert.match(app, /\.ssrf/);
  assert.match(subsurface, /sourceId/);
  assert.match(storage, /sourceMappings/);
  assert.match(storage, /canonicalDiveId/);
  assert.match(storage, /shouldPromoteCanonicalSource/);
  assert.match(storage, /rekeyDive/);
  assert.match(storage, /clearLocalDivePhotos/);
  assert.match(storage, /getLocalBackupSizeEstimate/);
  assert.match(storage, /collectStoreRecords/);
  assert.match(storage, /buildBackupSizeEstimate/);
  assert.doesNotMatch(
    storage.match(
      /export async function getLocalBackupSizeEstimate\(\)[\s\S]+?(?=export async function optimizeLocalStoredPhotos)/,
    )?.[0] ?? "",
    /exportLocalBackupSnapshot/,
  );
  assert.match(storage, /optimizeLocalStoredPhotos/);
  assert.match(storage, /assertLocalDataRevision/);
  assert.match(storage, /notifyLocalDataChanged/);
  assert.match(app, /subscribeLocalDataChanges/);
  assert.match(settings, /subscribeLocalDataChanges/);
  assert.match(settings, /LocalDataConflictError/);
  assert.match(storage, /bundledBackgroundHidden/);
  assert.match(storage, /mergeLocalDuplicateDives/);
  assert.match(backup, /SHA-256/);
  assert.match(backup, /encryptBackupText/);
  assert.match(settings, /unlockEncryptedBackup/);
  assert.match(backup, /previewLocalAppBackup/);
  assert.match(backup, /restorePreparedAppBackup/);
  assert.match(settings, /restoreAppData\("merge"\)/);
  assert.match(settings, /restoreAppData\("replace"\)/);
  assert.match(settings, /restoreAppData\("replace-dives"\)/);
  assert.match(storage, /BackupImportMode = "merge" \| "replace" \| "replace-dives"/);
  assert.match(storage, /storeNamesForErase\("dive-data-only"\)/);
  assert.match(storage, /attachmentsStore\.put\(\{ \.\.\.attachment, diveId: nextId \}\)/);
  assert.match(matching, /normalizeSerial/);
  assert.match(matching, /secondsApart > 300/);
  assert.match(matching, /sameOrAdjacentCalendarDay/);
  assert.match(storage, /preferRicherSamples/);
  assert.match(storage, /indexedDB\.open/);
  assert.match(storage, /attachmentStore\.createIndex\("diveId"/);
  assert.match(storage, /blob: file\.slice/);
  assert.match(storage, /export async function deleteLocalAttachment/);
  assert.match(storage, /BACKGROUNDS_STORE/);
  assert.match(storage, /BRANDING_ASSETS_STORE/);
  assert.match(storage, /saveLocalOverlayLogo/);
  assert.match(storage, /exportLocalBackupSnapshot/);
  assert.match(storage, /getLocalStoragePersistenceStatus/);
  assert.match(settings, /resolveManualDuplicate/);
  assert.match(storage, /importLocalBackupSnapshot/);
  assert.match(storage, /clearLocalDiveData/);
  const diveOnlyReset = storage.match(
    /export async function clearLocalDiveData\(\)[\s\S]+?(?=async function updateDive)/,
  )?.[0] ?? "";
  assert.match(diveOnlyReset, /storeNamesForErase\("dive-data-only"\)/);
  assert.doesNotMatch(diveOnlyReset, /ATTACHMENTS_STORE/);
  assert.doesNotMatch(diveOnlyReset, /COMPOSER_SETTINGS_STORE/);
  assert.match(backup, /diveframe-local-backup/);
  assert.match(backup, /blobBase64/);
  assert.match(app, /deleteLocalAttachment/);
  assert.match(app, /deleteLocalDive/);
  assert.match(app, /deleteLocalDives/);
  assert.match(app, /deleteLocalDiveBySource/);
  assert.match(storage, /export async function deleteLocalDives/);
  assert.match(storage, /deleteLocalDives\(\[\s*id\s*\]\)/);
  assert.match(app, /loadSampleLog/);
  assert.match(app, /deleteDiveConfirmOpen/);
  assert.match(app, /onDeletePhoto/);
  assert.match(app, /t\("addPhotos"\)/);
  assert.match(app, /show-mobile-detail/);
  assert.match(app, /formatLogbookDiveDate\(dive\.diveDate, language, t\("dateUnknown"\)\)/);
  assert.match(app, /getElementById\("dive-gallery"\)/);
  assert.match(app, /href=\{appRouteHref\(`\/compose\?dive=\$\{encodeURIComponent\(composeDiveId\)\}`\)\}/);
  assert.doesNotMatch(app, /href="#dive-gallery"/);
  assert.match(app, /\/compose\?dive=/);
  assert.match(app, /openstreetmap\.org/);
  assert.match(app, /api\/geocode/);
  assert.match(diveSiteSuggestions, /api\/nearby-sites/);
  assert.match(app, /t\("siteNamed"\)/);
  assert.match(app, /t\("gpsData"\)/);
  assert.match(app, /t\("setInApp"\)/);
  assert.match(app, /t\("clearFilter"\)/);
  assert.match(app, /sitePickerOpen/);
  assert.match(app, /saveSiteAndCollapse/);
  assert.match(app, /sourceDiveNumber/);
  assert.match(app, /dive\.computerModel \|\| t\("unknown"\)/);
  assert.match(app, /updateLocalDiveDetails/);
  assert.match(app, /details-editor/);
  assert.match(app, /dive-delete-action/);
  assert.match(app, /buddy-suggestions/);
  assert.match(app, /collectBuddyNames/);
  assert.match(app, /completeBuddyToken/);
  assert.match(app, /DiveProfilePanel/);
  assert.match(app, /showPressure/);
  assert.match(app, /showTemperature/);
  assert.match(app, /depth-pressure-temperature/);
  assert.match(app, /averageSampleTemperatureC/);
  assert.match(app, /calculateSacLitresPerMinute/);
  assert.doesNotMatch(settings, /diveframe-added-sites\.json/);
  assert.doesNotMatch(settings, /t\("downloadMergedCatalog"\)/);
  assert.match(settings, /deviceSiteCatalogFromContributions/);
  assert.match(settings, /createSubsurfaceLogbook/);
  assert.match(settings, /partitionSubsurfaceLogbookDives/);
  assert.match(settings, /sourceLogStatus/);
  assert.match(settings, /setSourceLogStatus/);
  assert.match(settings, /subsurface-export-status/);
  assert.match(settings, /t\("reusableBackgrounds"\)/);
  assert.match(settings, /updateLocalBackgroundName/);
  assert.match(settings, /t\("backgroundName"\)/);
  assert.match(composer, /TEMPLATES/);
  assert.match(composer, /exportComposition/);
  assert.match(composer, /settingsRef/);
  assert.match(composer, /outputPreferencesRef/);
  const fileExport = await readFile("lib/file-export.ts", "utf8");
  assert.match(fileExport, /shareAfterExport/);
  const exporter = await readFile("lib/exporter.ts", "utf8");
  assert.match(exporter, /shareAfterExport/);
  const memosApp = await readFile("app/memos/MemosApp.tsx", "utf8");
  assert.match(memosApp, /listOrCreateLocalDiveMemos/);
  assert.match(memosApp, /listLocalDives/);
  assert.match(memosApp, /MemoDiveMatchHints/);
  assert.match(memosApp, /mode="on-memo"/);
  assert.match(memosApp, /onMemoDeleted/);
  assert.match(memosApp, /placeholder=\{t\("diveMemoNotesPlaceholder"\)\}/);
  assert.match(memosApp, /readPhotoExifGps/);
  assert.match(memosApp, /subscribeLocalDataChanges/);
  assert.doesNotMatch(memosApp, /saveLocalDivePhoto|addLocalDivePhoto/);
  assert.doesNotMatch(memosApp, /diveNeedsPlaceNameHint/);
  const memosPage = await readFile("app/memos/page.tsx", "utf8");
  const memoPage = await readFile("app/memo/page.tsx", "utf8");
  assert.match(memosPage, /MemosApp/);
  assert.match(memoPage, /MemosApp/);
  assert.match(memosApp, /DiveSiteSuggestions/);
  assert.match(memosApp, /memoLocalDateTimeFields/);
  assert.match(memosApp, /memoHour24/);
  assert.match(memosApp, /saveChainRef/);
  assert.match(memosApp, /pendingSave/);
  assert.match(memosApp, /discardOnUnmountRef/);
  assert.match(memosApp, /deleteMemoSafely/);
  assert.match(memosApp, /onDeleteMemo/);
  const [
    diveMapPage,
    diveMapApp,
    diveMapLogic,
    diveMapAudit,
    diveMapAsset,
    diveMapLightAsset,
    diveMapDetailAsset,
    diveMapDetailLightAsset,
    diveMapDocs,
    diveMapGenerator,
    diveMapSource,
    diveMapDetailSource,
  ] =
    await Promise.all([
      readFile("app/map/page.tsx", "utf8"),
      readFile("app/map/DiveMapApp.tsx", "utf8"),
      readFile("lib/dive-map.ts", "utf8"),
      readFile("lib/dive-map-site-audit.ts", "utf8"),
      readFile("public/maps/world-dive-map.svg", "utf8"),
      readFile("public/maps/world-dive-map-light.svg", "utf8"),
      readFile("public/maps/world-dive-map-detail.svg", "utf8"),
      readFile("public/maps/world-dive-map-detail-light.svg", "utf8"),
      readFile("docs/dive-map.md", "utf8"),
      readFile("scripts/generate-dive-map-svg.mjs", "utf8"),
      readFile("scripts/map-data/countries-110m.json", "utf8"),
      readFile("scripts/map-data/countries-50m.json", "utf8"),
    ]);
  assert.match(diveMapPage, /DiveMapApp/);
  assert.match(diveMapApp, /buildDiveMapData/);
  assert.match(diveMapApp, /buildDiveSiteCoordinateAudit/);
  assert.match(diveMapApp, /applyCatalogSiteCoordinatesToLocalDives/);
  assert.match(diveMapApp, /groupDivesBySite/);
  assert.match(diveMapApp, /refreshGenerationRef/);
  assert.match(diveMapApp, /siteAuditGenerationRef/);
  assert.match(diveMapApp, /applyInFlightRef/);
  assert.match(diveMapApp, /activePointersRef/);
  assert.match(diveMapApp, /pinchRef/);
  assert.match(diveMapApp, /siteAuditExpanded/);
  assert.match(diveMapApp, /listLocalSiteContributions/);
  assert.match(diveMapApp, /deviceSiteCatalogFromContributions/);
  assert.match(diveMapApp, /createFrequentSitesSupplement/);
  assert.match(diveMapApp, /appRouteHref\(\s*"\/settings#dive-site-catalog"/);
  assert.match(settings, /id="dive-site-catalog"/);
  assert.ok(
    settings.indexOf('className="settings-card background-settings"') <
      settings.indexOf('id="dive-site-catalog"'),
    "catalog settings should follow reusable backgrounds",
  );
  assert.match(
    settings,
    /className="settings-card background-settings"[\s\S]*?<\/section>\s*<\/div>\s*<section[\s\S]*?id="dive-site-catalog"[\s\S]*?<\/section>\s*<details className="settings-advanced">/,
    "catalog settings should be a separate section after backgrounds and before Advanced",
  );
  const settingsStyles = await readFile("app/globals.css", "utf8");
  assert.match(settingsStyles, /\.catalog-settings\s*\{[^}]*order:\s*7/);
  assert.match(settingsStyles, /\.catalog-settings\s*\{[^}]*margin-top:\s*14px/);
  assert.match(settingsStyles, /\.settings-advanced\s*\{[^}]*order:\s*8/);
  assert.match(diveMapApp, /clusterOverlappingDiveMapMarkers/);
  assert.match(diveMapApp, /DIVE_MAP_DRAG_START_PX = 8/);
  assert.match(diveMapApp, /MARKER_FOCUS_MAX_ZOOM = DETAIL_MAP_ZOOM/);
  assert.match(diveMapApp, /MARKER_FOCUS_ZOOM_STEP = 1\.35/);
  assert.match(diveMapApp, /MARKER_FOCUS_CENTER_TOLERANCE = 0\.1/);
  assert.match(diveMapApp, /Math\.hypot\(deltaX, deltaY\)/);
  assert.match(diveMapApp, /maximumCenteredWidth/);
  assert.match(diveMapApp, /currentZoom \* MARKER_FOCUS_ZOOM_STEP/);
  assert.match(diveMapApp, /marker\.position\.x - width \/ 2/);
  assert.match(diveMapApp, /window\.setTimeout\(\(\) => \{/);
  assert.match(diveMapApp, /mappedPlacesGroupingHint/);
  assert.match(diveMapApp, /orderDiveMapMarkersForList/);
  assert.match(diveMapApp, /selectedMarkerId=\{selectedMarker\.id\}/);
  assert.match(diveMapApp, /mapData\.placeCount/);
  assert.match(diveMapApp, /subscribeLocalDataChanges/);
  assert.match(diveMapApp, /href={`\/\?dive=\$\{encodeURIComponent\(dive\.id\)\}`}/);
  assert.match(diveMapApp, /Fit|fitToDives/);
  assert.match(diveMapApp, /\/maps\/world-dive-map\.svg/);
  assert.match(diveMapApp, /useColorTheme/);
  const pointerDownSource = diveMapApp.slice(
    diveMapApp.indexOf("function handlePointerDown"),
    diveMapApp.indexOf("function handlePointerMove"),
  );
  const pointerMoveSource = diveMapApp.slice(
    diveMapApp.indexOf("function handlePointerMove"),
    diveMapApp.indexOf("function finishPointer"),
  );
  assert.doesNotMatch(pointerDownSource, /setPointerCapture/);
  assert.match(pointerMoveSource, /setPointerCapture/);
  assert.match(diveMapApp, /DETAIL_MAP_ZOOM = 8/);
  assert.match(diveMapApp, /BUTTON_ZOOM_LEVELS/);
  assert.match(diveMapApp, /new Image\(\)/);
  assert.match(diveMapApp, /if \(active\) setLoadedDetailMapAsset\(detailMapAsset\)/);
  assert.match(diveMapApp, /loadedDetailMapAsset === detailMapAsset/);
  assert.match(diveMapApp, /dive-map-detail-layer/);
  assert.doesNotMatch(diveMapApp, /fetch\s*\(/);
  assert.match(diveMapLogic, /UNKNOWN_DIVE_CLUSTER_RADIUS_KM = 0\.25/);
  assert.match(diveMapLogic, /userSiteCatalogId/);
  assert.match(diveMapLogic, /haversineDistanceKm/);
  assert.match(diveMapLogic, /gpsExitLat/);
  assert.doesNotMatch(diveMapLogic, /geocod|fetch\s*\(/i);
  assert.match(diveMapAudit, /exact user action|explicit user action/i);
  assert.match(diveMapAudit, /diveSiteAuditFingerprint/);
  assert.doesNotMatch(diveMapAudit, /fetch\s*\(/);
  assert.match(diveMapAsset, /viewBox="0 0 1200 600"/);
  assert.match(diveMapAsset, /world-atlas 2\.0\.2/);
  assert.match(diveMapAsset, /Natural Earth 4\.1\.0/);
  assert.match(diveMapAsset, /Hong Kong/);
  assert.match(diveMapAsset, /Puerto Galera/);
  assert.match(diveMapAsset, /class="label country inline"[^>]*>Australia<\/text>/);
  assert.match(diveMapAsset, /class="label country inline"[^>]*>Thailand<\/text>/);
  assert.match(diveMapAsset, /class="anchor"[^>]*\/>\s*<text class="label country"[^>]*>New Zealand<\/text>/);
  assert.match(diveMapLightAsset, /#cfe8ec/);
  assert.match(diveMapLightAsset, /#163a3f/);
  assert.match(diveMapDetailAsset, /Natural Earth's 1:50m/);
  assert.match(diveMapDetailAsset, /detailed country and coastline geometry/);
  assert.doesNotMatch(diveMapDetailAsset, /Hong Kong/);
  assert.match(diveMapDetailLightAsset, /#cfe8ec/);
  assert.match(diveMapDetailLightAsset, /Natural Earth's 1:50m/);
  assert.match(diveMapDocs, /public domain/i);
  assert.match(diveMapDocs, /world-atlas/);
  assert.match(diveMapGenerator, /d3-geo/);
  assert.match(diveMapGenerator, /topojson-client/);
  assert.match(diveMapGenerator, /countries-110m\.json/);
  assert.match(diveMapGenerator, /countries-50m\.json/);
  assert.match(diveMapGenerator, /world-dive-map-detail-light\.svg/);
  assert.match(diveMapGenerator, /label\.placement === "inline"/);
  assert.doesNotMatch(diveMapGenerator, /fetch\s*\(/);
  assert.match(diveMapSource, /"type":"Topology"/);
  assert.match(diveMapDetailSource, /"type":"Topology"/);
  assert.match(app, /MemoDiveMatchHints/);
  assert.match(app, /diveNeedsPlaceNameHint/);
  assert.match(app, /listMemosNearDive/);
  assert.match(app, /MEMO_MATCH_WINDOWS_MS\.widest/);
  assert.match(app, /listLocalDiveMemos/);
  assert.match(app, /mode="on-dive"/);
  assert.match(app, /dive-row-\$\{/);
  assert.match(app, /scrollIntoView/);
  {
    const hintRenderIdx = app.indexOf("<MemoDiveMatchHints");
    const detailHeroIdx = app.indexOf('className="detail-hero"');
    assert.ok(
      hintRenderIdx >= 0 &&
        detailHeroIdx >= 0 &&
        hintRenderIdx < detailHeroIdx,
      "gated memo match hints should render at the top of dive detail",
    );
  }
  assert.match(appI18nEn, /memoMatchTitle:\s*"Possible matching memo"/);
  {
    const memoMatchCss = await readFile("app/globals.css", "utf8");
    assert.match(memoMatchCss, /\.memo-match-callout\s*\{/);
    assert.match(memoMatchCss, /--memo-match-callout-bg/);
  }
  assert.match(appI18nEn, /diveMemosTitle:\s*"Jot a dive memo"/);
  assert.match(appI18nEn, /setInApp:\s*"Edited here"/);
  assert.match(composer, /depth-pressure-temperature/);
  assert.match(composer, /zh-Hant/);
  assert.match(composer, /OVERLAY_FONTS/);
  assert.doesNotMatch(composer, /templateTranslationKeys\[template\.id\]\.description/);
  assert.match(composer, /getLocalOverlayLogo/);
  assert.match(composer, /showLogo/);
  assert.match(composer, /logoOffsetX/);
  assert.match(composer, /logoOffsetY/);
  assert.match(composer, /AppTopbar/);
  assert.match(composer, /showImportCluster=\{false\}/);
  assert.match(composer, /composer-back-link/);
  assert.match(composer, /\?dive=\$/);
  assert.doesNotMatch(composer, /AndroidAppLink/);
  assert.doesNotMatch(composer, /className="composer-back"/);
  assert.match(composerSettings, /logoOffsetX: 0/);
  assert.match(composerSettings, /logoOffsetY: 0/);
  assert.match(composer, /normalizeComposerSettings/);
  assert.match(composer, /cropMode/);
  assert.match(composer, /onPointerMove/);
  assert.match(composer, /drawCropGuide/);
  assert.match(composer, /resetCrop/);
  assert.match(templates, /defaultChartHeight/);
  assert.match(templates, /defaultRatio/);
  assert.match(templates, /id: "bottom-profile"/);
  assert.match(templates, /id: "right-panel"/);
  assert.match(templates, /id: "bottom-stats-dock"/);
  assert.match(templates, /id: "solid-info-band"/);
  assert.doesNotMatch(templates, /id: "full-width-graph"/);
  assert.doesNotMatch(templates, /id: "landscape-dashboard"/);
  assert.doesNotMatch(templates, /id: "cinematic-split"/);
  assert.doesNotMatch(templates, /id: "minimal"/);
  assert.doesNotMatch(templates, /id: "poster"/);
  assert.match(composerSettings, /panelEdge: "bottom"/);
  assert.match(composerSettings, /panelFillMode: "none"/);
  assert.match(composerSettings, /panelDensity: "comfortable"/);
  assert.match(composerSettings, /textContrastBoost: false/);
  assert.match(composerSettings, /statsPresentation: "text-stack"/);
  assert.match(composerSettings, /statsDivider: false/);
  assert.match(composerSettings, /statsDividerOpacity: 0.28/);
  assert.match(composerSettings, /chartOffsetX: 0/);
  assert.match(composerSettings, /chartOffsetY: 0/);
  assert.match(imageComposer, /panelRect\(/);
  assert.match(imageComposer, /chartHomeRect\(/);
  assert.match(imageComposer, /drawComposerPanel/);
  assert.match(imageComposer, /drawComposerStats/);
  assert.match(imageComposer, /graphGradient/);
  assert.match(imageComposer, /drawGraphAreaGradient|createLinearGradient/);
  assert.doesNotMatch(imageComposer, /template\.layout === "graph"/);
  assert.doesNotMatch(imageComposer, /template\.layout === "dashboard"/);
  assert.doesNotMatch(imageComposer, /template\.layout === "split"/);
  assert.doesNotMatch(imageComposer, /lowerPanelY/);
  assert.match(composer, /\(\["site", "category", "date"\]/);
  assert.doesNotMatch(
    composer,
    /\(\["site", "category", "date", "chart", "statistics"\]/,
  );
  assert.match(composer, /normalizeComposerSettings\(\s*applyComposerPreset/);
  assert.match(imageComposer, /settings\.textColor/);
  assert.match(chart, /drawAxisLabels/);
  assert.match(chart, /strokeInset/);
  assert.match(chart, /depthFillMode === "fade"/);
  assert.match(composerSettings, /showAxisLabels: true/);
  assert.match(composerSettings, /depthFillMode: "fade"/);
  assert.match(settings, /useAppI18n/);
  assert.match(settings, /setLanguage/);
  assert.match(settings, /<option value="ja">/);
  assert.match(appI18nJa, /const ja: Record<keyof typeof en, string>/);
  assert.match(appI18nBarrel, /from "\.\/app-i18n\/en"/);
  assert.match(appI18nBarrel, /from "\.\/app-i18n\/zh-Hant"/);
  assert.match(appI18nBarrel, /from "\.\/app-i18n\/ja"/);
  assert.match(appI18n, /moreFilters:/);
  assert.match(appI18n, /computerFilterLabel:/);
  assert.match(appI18n, /allComputers:/);
  assert.match(settings, /getLocalAppPreferences/);
  assert.match(fonts, /Noto Sans TC/);
  assert.match(fonts, /Inter/);
  assert.match(fonts, /Outfit/);
  assert.match(fonts, /Space Mono/);
  assert.match(fonts, /Huninn/);
  assert.match(fonts, /Device Sans/);
  assert.doesNotMatch(fonts, /Noto Sans HK/);
  assert.doesNotMatch(fonts, /Noto Serif TC/);
  assert.doesNotMatch(fonts, /LXGW WenKai TC/);
  assert.match(composerSettings, /textColor: "#ffffff"/);
  assert.match(composerSettings, /outputSize: "social"/);
  assert.match(composerSettings, /format: "jpeg"/);
  assert.match(composer, /applyTemplateRecipe/);
  assert.match(composer, /composer-section-toggle/);
  assert.match(composer, /photo\.displayName \|\| photo\.fileName/);
  assert.match(composer, /!appPreferences\?\.bundledBackgroundHidden/);
  assert.match(settings, /BundledBackgroundTile/);
  assert.match(composer, /loadBundledBackground/);
  assert.match(composer, /removeBundledBackground/);
  assert.match(composer, /photo-choice-grid/);
  assert.match(composer, /transparentPhotoChoice/);
  assert.match(composer, /savedLooks/);
  assert.match(composer, /<option value="ja">/);
  assert.match(composer, /lastComposerOutputSize/);
  assert.match(storage, /lastComposerFormat/);
  assert.match(composer, /saveLocalComposerPreset/);
  assert.match(composer, /applyComposerPreset/);
  assert.match(composer, /deleteLocalComposerPreset/);
  assert.match(composerPresets, /DIVE_SPECIFIC_KEYS/);
  assert.match(composerPresets, /selectedPhotoId/);
  assert.match(composerPresets, /photoOffsetX/);
  assert.match(storage, /composerPresets/);
  assert.match(storage, /DATABASE_VERSION = 12/);
  assert.match(storage, /previousVersion < 8/);
  assert.match(storage, /supplementaryCatalog/);
  assert.doesNotMatch(
    storage,
    /previousVersion > 0 && previousVersion < DATABASE_VERSION/,
  );
  assert.match(storeManifest, /supplementaryCatalog/);
  assert.match(
    storeManifest,
    /supplementaryCatalog:[\s\S]*eraseAllData: true[\s\S]*eraseDiveDataOnly: false/,
  );
  assert.match(storeManifest, /diveMemos/);
  assert.match(
    storeManifest,
    /diveMemos:[\s\S]*eraseAllData: true[\s\S]*eraseDiveDataOnly: false/,
  );
  assert.match(storage, /createV8ObjectStores/);
  assert.match(storage, /createV9ObjectStores/);
  assert.match(storage, /createV10ObjectStores/);
  assert.match(storage, /createV11ObjectStores/);
  assert.match(storage, /createV12ObjectStores/);
  assert.match(storage, /listLocalDiveMemos/);
  assert.match(storage, /saveLocalDiveMemo/);
  assert.match(storage, /deleteLocalDiveMemo/);
  assert.match(storage, /deleteObjectStore/);
  assert.match(storage, /getLocalSupplementaryCatalog/);
  assert.match(storage, /saveLocalSupplementaryCatalog/);
  assert.match(storage, /clearLocalSupplementaryCatalog/);
  assert.match(storage, /persistBleImport/);
  assert.match(storage, /getLocalDeviceCheckpoint/);
  assert.match(storage, /clearLocalDeviceCheckpoint/);
  assert.match(storage, /rawDiveRecords/);
  assert.match(storage, /deviceCheckpoints/);
  assert.match(storage, /storeNamesForErase/);
  assert.match(storage, /export async function listLocalTrips/);
  assert.match(storage, /export async function createLocalTrip/);
  assert.match(storage, /export async function renameLocalTrip/);
  assert.match(storage, /export async function deleteLocalTrip/);
  assert.match(storage, /export async function setLocalDiveTripIds/);
  assert.match(storage, /export async function updateLocalDiveUserGps/);
  assert.match(storage, /putManualSiteContribution/);
  assert.match(storage, /resolveDiveMapCoordinates\(updated\)/);
  assert.match(storage, /export async function applyCatalogSiteCoordinatesToLocalDives/);
  assert.match(storage, /diveSiteAuditFingerprint\(current\)/);
  assert.match(storage, /shouldStoreSelectedCoordinates/);
  assert.match(storage, /"site-selection"/);
  assert.match(app, /from "@\/lib\/dive-gps"/);
  assert.match(app, /resolveDiveMapCoordinates/);
  assert.match(app, /from "@\/lib\/photo-exif-gps"/);
  assert.match(app, /readPhotoExifGps/);
  assert.match(app, /from "@\/lib\/coordinate-input"/);
  assert.match(app, /parseCoordinatePair/);
  assert.match(app, /from "@\/lib\/photo-location-capability"/);
  assert.match(app, /photoLocationCapability\.pickPhotoLocation/);
  assert.match(app, /onSaveUserGps/);
  assert.match(app, /onAddPhotoFiles/);
  assert.match(app, /"user-gps-editor"/);
  assert.match(app, /t\("editLocation"\)/);
  assert.match(app, /t\("useLocationFromPhoto"\)/);
  assert.match(app, /file\.arrayBuffer\(\)/);
  assert.match(app, /accept="\.jpg,\.jpeg,\.heic,\.heif,image\/jpeg,image\/heic,image\/heif"/);
  assert.match(app, /photo-location-help-backdrop/);
  assert.match(app, /appRouteHref\("\/android"\)/);
  assert.match(app, /photoLocationHelpSocial/);
  assert.match(app, /addLocationPhotoToDive/);
  assert.match(app, /photoLocationPermissionDenied/);
  assert.match(app, /photoGpsBusy/);
  assert.match(diveSiteSuggestions, /const loading/);
  assert.match(diveSiteSuggestions, /nearbySessionCatalogSites/);
  assert.match(catalogTools, /NEARBY_SITE_RADIUS_KM = 6/);
  assert.match(diveSiteSuggestions, /setTimeout\(\(\) => controller\.abort\(\), 10000\)/);
  assert.match(app, /source: "manual"/);
  assert.match(app, /source: "photo-exif"/);
  assert.match(app, /exportGpsPreference/);
  assert.match(app, /updateLocalDiveExportGpsPreference/);
  assert.match(app, /t\("preferUserCoordinates"\)/);
  assert.match(app, /t\("preferUserCoordinatesHint"\)/);
  assert.match(appI18n, /preferUserCoordinates:/);
  assert.match(appI18n, /preferUserCoordinatesHint:/);
  const diveGps = await readFile("lib/dive-gps.ts", "utf8");
  assert.match(diveGps, /export function resolveDiveMapCoordinates/);
  assert.match(diveGps, /validatedPair\(dive\.gpsEntryLat, dive\.gpsEntryLng\)/);
  assert.match(diveGps, /Math\.abs\(latitude\) <= 90/);
  const photoExifGps = await readFile("lib/photo-exif-gps.ts", "utf8");
  assert.match(photoExifGps, /export async function readJpegExifGps/);
  assert.match(photoExifGps, /export async function readPhotoExifGps/);
  assert.match(photoExifGps, /JPEG or HEIC\/HEIF/);
  assert.match(photoExifGps, /0x8825/);
  assert.match(app, /selectMode/);
  assert.match(app, /toggleSelectMode/);
  assert.match(app, /collapsedTripIds/);
  assert.match(app, /"dive-row-trip-member"/);
  assert.match(app, /className="trip-header"/);
  assert.match(app, /className="trip-header-rename"/);
  assert.match(app, /className="trip-header-rename-form"/);
  assert.match(app, /beginTripHeaderRename\(row\.trip\)/);
  assert.match(app, /submitTripHeaderRename/);
  assert.match(app, /className="trip-block"/);
  assert.match(app, /className="select-action-bar"/);
  assert.match(app, /className="filter-panel-chips"/);
  assert.match(app, /t\("shortDives"\)/);
  assert.match(app, /t\("selectShown"\)/);
  assert.match(app, /t\("clearSelection"\)/);
  assert.match(app, /t\("deleteSelectedDives"\)/);
  assert.match(app, /deleteSelectedConfirmOpen/);
  assert.match(app, /t\("deleteSelectedDivesTitle", \{ count: visibleSelectedCount \}\)/);
  assert.match(appI18n, /deleteSelectedDives:/);
  assert.match(appI18n, /deleteSelectedDivesTitle:/);
  assert.match(appI18n, /deleteSelectedDivesDescription:/);
  assert.match(appI18n, /maxDurationMinutes:/);
  assert.match(appI18n, /selectShown:/);
  assert.match(appI18n, /clearSelection:/);
  assert.match(app, /createLocalTripWithAssignments\(name, ids\)/);
  assert.match(app, /setLocalDiveTripIds\(ids, null\)/);
  assert.match(app, /deleteLocalTrip\(tripId, \{ clearAssignments: assignedCount > 0 \}\)/);
  assert.match(diveSiteSuggestions, /expandedAliasSiteId/);
  assert.match(diveSiteSuggestions, /setExpandedAliasSiteId/);
  assert.match(diveSiteSuggestions, /className="site-alias-expand"/);
  assert.match(diveSiteSuggestions, /className="site-alias-chip"/);
  assert.match(diveSiteSuggestions, /t\("showSiteAliases"\)/);
  assert.match(appI18n, /showSiteAliases/);
  assert.match(appI18n, /chooseSiteAlias/);
  assert.match(app, /t\("trip"\)/);
  assert.match(app, /t\("noTrip"\)/);
  assert.match(app, /t\("newTripOption"\)/);
  assert.match(appI18n, /newTripOption/);
  assert.match(appI18n, /deleteTripConfirmWithDives/);
  assert.match(app, /resetTripEditorDrafts/);
  assert.match(app, /requestAnimationFrame\(\(\) => \{\s*setTripDraft/);
  assert.match(app, /flattenDiveListRows\(diveListRows, collapsedTripIds\)/);
  assert.match(app, /selectedDiveIds\]\.filter\(\(id\) => visibleDivesById\.has\(id\)\)/);
  assert.match(app, /const ids = visibleSelectedIds;/);
  assert.match(app, /onClick=\{\(\) => void onDeleteTrip\(dive\.tripId as string\)\}/);
  assert.doesNotMatch(app, /onClick=\{\(\) => void onDeleteTrip\(tripDraft\)\}/);
  assert.match(app, /const tripName = trips\.find\(\(trip\) => trip\.id === tripId\)\?\.name/);
  assert.match(appI18n, /deleteTripConfirm: "Delete trip \\"\{name\}\\"/);
  assert.match(appI18n, /deleteTripConfirmWithDives: "Delete trip \\"\{name\}\\"/);
  assert.match(app, /const mapCoordinates = resolveDiveMapCoordinates\(dive\);/);
  assert.match(app, /const preferredCoordinates = resolvePreferredDiveCoordinates\(dive\);/);
  assert.match(app, /<DiveSiteSuggestions/);
  assert.match(app, /coordinates=\{preferredCoordinates\}/);
  const diveListModel = await readFile("lib/dive-list-model.ts", "utf8");
  assert.match(diveListModel, /userGpsLat/);
  assert.match(diveListModel, /function diveHasGps/);
  assert.match(diveListModel, /if \(gpsOnly && !diveHasGps\(dive\)\) \{/);
  assert.doesNotMatch(app, /<input type="checkbox" checked=\{isChecked\}/);
  assert.match(userGuide, /On the dive's map card, tap \*\*Edit location\*\*/);
  assert.doesNotMatch(userGuide, /Save user GPS/);
  assert.doesNotMatch(userGuide, /Clear user GPS/);
  assert.match(await readFile("lib/ble-import-session.ts", "utf8"), /nativeLimitForQuantity/);
  assert.match(await readFile("lib/ble-import-session.ts", "utf8"), /kind: "full"/);
  assert.match(app, /BleImportPanel/);
  {
    const topbar = await readFile("app/components/AppTopbar.tsx", "utf8");
    assert.match(topbar, /downloadFromComputer/);
    assert.match(topbar, /AndroidAppLink/);
  }
  assert.match(appI18n, /downloadFromComputer/);
  assert.match(androidLink, /appRouteHref\("\/android"\)/);
  assert.match(androidLink, /diveComputerCapability.isAvailable/);
  assert.match(androidPage, /getNativeAppInfo/);
  assert.match(androidPage, /FDROID_PACKAGE_URL|isFdroidApp/);
  assert.match(updateChannel, /releases\/download\/preview\/diveframe-preview\.apk/);
  assert.match(updateChannel, /f-droid\.org\/packages\/cc\.fishese\.divelog/);
  assert.match(androidPage, /androidAppPermissionsTitle/);
  assert.match(androidPage, /androidAppIosTitle/);
  assert.match(androidPage, /androidAppPcTitle/);
  assert.match(appI18n, /bleImportFullWarning/);
  assert.match(appI18n, /bleImportCancelConfirm/);
  assert.match(appI18n, /bleImportCancelledSaved/);
  assert.match(appI18n, /bleImportNewDivesLabel/);
  assert.match(appI18n, /bleImportSummaryFindHint/);
  assert.match(
    await readFile(new URL("../lib/ble-import-session.ts", import.meta.url), "utf8"),
    /formatBleDiveStamp/,
  );
  assert.match(
    await readFile(new URL("../lib/ble-import-session.ts", import.meta.url), "utf8"),
    /prepareBlePersistFromCapturedDive/,
  );
  assert.match(
    await readFile(new URL("../lib/ble-import-session.ts", import.meta.url), "utf8"),
    /Storage errors must reject the session/,
  );
  assert.match(
    await readFile(new URL("../lib/ble-import-session.ts", import.meta.url), "utf8"),
    /summarizeNewDiveDates/,
  );
  const bleImportPanel = await readFile(
    new URL("../app/components/BleImportPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(bleImportPanel, /async function requestClose/);
  assert.match(bleImportPanel, /async function stopDownload/);
  assert.match(bleImportPanel, /bleImportCancelConfirm/);
  assert.doesNotMatch(bleImportPanel, /window\.confirm/);
  assert.match(storage, /export async function applyLocalDiveMemoPlan/);
  assert.match(storage, /\[DIVES_STORE, SITE_CONTRIBUTIONS_STORE\]/);
  assert.match(
    bleImportPanel,
    /phase === "downloading"[\s\S]*await cancelDownload\(\);\s*return;/,
  );
  assert.doesNotMatch(
    bleImportPanel,
    /await stopDownload\(\);\s*\}?\s*onClose\(\)/,
  );
  assert.match(
    bleImportPanel,
    /className="button button-primary ble-history-download"/,
  );
  assert.match(backup, /BACKUP_VERSION = 5/);
  assert.match(backup, /diveMemos/);
  assert.match(backup, /rawBytesBase64/);
  assert.match(backup, /fingerprintBase64/);
  assert.match(backup, /composerPresets/);
  assert.doesNotMatch(settings, /overlayStyles/);
  assert.match(i18n, /Manage reusable backgrounds/);
  assert.match(catalogTools, /distanceKm/);
  assert.match(settings, /defaultCylinderPresetId/);
  assert.match(gasCalculations, /DEFAULT_CYLINDER_PRESET_ID = "al80"/);
  assert.match(gasCalculations, /averageAmbientPressureBar/);
  assert.match(gasCalculations, /normalizeShearwaterPressurePair/);
  assert.match(settings, /addDiveFrameSitesToSubsurface/);
  assert.match(settings, /-diveframe-updated\.ssrf/);
  assert.match(subsurfaceExport, /XMLSerializer/);
  assert.match(subsurfaceExport, /divesiteid/);
  assert.match(subsurfaceExport, /"buddy"/);
  assert.match(subsurfaceExport, /"notes"/);
  assert.match(storage, /listLocalSourceRecords/);
  assert.match(storage, /"en" \| "zh-Hant" \| "ja"/);
  assert.match(settings, /removeSessionCatalog/);
  assert.match(settings, /dive-site-catalog-ai-prompt\.md/);
  assert.match(settings, /appRouteHref\("\/catalog"\)/);
  assert.match(settings, /appRouteHref\("\/catalog\/device-additions"\)/);
  assert.match(settings, /appRouteHref\("\/catalog\/supplement"\)/);
  assert.doesNotMatch(settings, /reviewedSites|setReviewedSites|aliasesText/);
  assert.doesNotMatch(settingsPage, /DIVEFRAME_NATIVE_STATIC|routeSuffix/);
  assert.match(settings, /downloadCatalogPrompt/);
  assert.match(settings, /saveExportFile/);
  assert.match(catalogPage, /CatalogApp/);
  assert.match(deviceCatalogPage, /source="device"/);
  assert.match(supplementCatalogPage, /source="supplement"/);
  assert.match(catalogBrowser, /bundledDiveSiteCatalog/);
  assert.match(catalogBrowser, /getLocalSupplementaryCatalog/);
  assert.match(catalogBrowser, /listLocalSiteContributions/);
  assert.match(catalogBrowser, /saveExportFile/);
  assert.match(catalogBrowser, /const exportCatalog/);
  assert.match(catalogBrowser, /groupDiveSiteCatalog/);
  assert.match(catalogBrowser, /type="search"/);
  assert.match(catalogBrowser, /source === "built-in" \? "\/" : "\/catalog"/);
  assert.match(app, /searchParams\.set\("dive"/);
  assert.match(app, /history\.pushState/);
  assert.match(app, /useAppBackHandler/);
  assert.match(composer, /useAppBackParent/);
  assert.match(settings, /useAppBackParent/);
  assert.match(memoMatchHints, /matchesOpen/);
  assert.match(memoMatchHints, /aria-expanded=\{matchesOpen\}/);
  assert.match(memoMatchHints, /memo-match-content/);
  assert.match(appI18n, /DIVES WITH SIMILAR START TIMES/);
  assert.match(rootLayout, /diveframe-native-safe-area-/);
  assert.match(rootLayout, /--safe-area-inset-/);
  assert.match(rootLayout, /DIVEFRAME_NATIVE_STATIC/);
  assert.match(rootLayout, /AppRouteProvider/);
  assert.match(rootLayout, /APP_BACK_BOOTSTRAP|__diveFrameHandleBack/);
  assert.match(rootLayout, /AppBackProvider/);
  assert.match(settings, /catalogSharingInvitation/);
  assert.match(settings, /saveLocalSupplementaryCatalog|getLocalSupplementaryCatalog/);
  assert.doesNotMatch(settings, /saveSessionDiveSiteCatalog/);
  assert.match(app, /resolveActiveDiveSiteCatalog|getLocalSupplementaryCatalog/);
  assert.match(catalogTools, /sessionStorage/);
  assert.match(catalogTools, /combineDiveSiteCatalogs/);
  assert.match(catalogTools, /nearbySessionCatalogSites/);
  assert.match(catalogPrompt, /Return only the final UTF-8 JSON object/);
  assert.match(assetLicenses, /public\/backgrounds\/bubbles-bg\.jpg/);
  assert.match(assetLicenses, /CC BY-SA 4\.0/);
  assert.match(assetLicenses, /SIL Open Font License|Open Font License 1\.1|OFL/);
  assert.match(assetLicenses, /Noto Sans TC/);
  assert.match(assetLicenses, /Inter/);
  assert.match(assetLicenses, /Outfit/);
  assert.match(assetLicenses, /Space Mono/);
  assert.match(assetLicenses, /Huninn/);
  assert.match(app, /useAppI18n/);
  assert.doesNotMatch(app, /catalogNotesForDive/);
  assert.match(app, /photo-gallery-actions/);
  assert.match(app, /onHomeFront|goFrontOfApp|showHome=/);
  assert.doesNotMatch(app, /mobile-back/);
  assert.match(app, /from "@\/lib\/dive-list-model"/);
  assert.match(app, /buildDiveListRows/);
  assert.match(app, /diveMatchesListFilters/);
  assert.doesNotMatch(app, /function compareDives\(/);
  assert.match(app, /const \[dateFrom, setDateFrom\]/);
  assert.match(app, /const \[computerFilter, setComputerFilter\]/);
  assert.match(app, /const \[filtersOpen, setFiltersOpen\]/);
  assert.match(app, /className="filter-panel"/);
  assert.match(app, /t\("moreFilters"\)/);
  assert.match(app, /t\("dateFrom"\)/);
  assert.match(app, /t\("dateTo"\)/);
  assert.match(app, /t\("computerFilterLabel"\)/);
  assert.match(app, /t\("allComputers"\)/);
  assert.match(app, /computerModels\.map/);
  assert.match(app, /onClick=\{resetFilters\}/);
  assert.match(app, /disabled=\{!hasActiveFilters\}/);
  const resetFiltersBody =
    app.match(/const resetFilters = useCallback\(\(\) => \{[\s\S]+?\}, \[\]\);/)?.[0] ?? "";
  assert.match(resetFiltersBody, /setDateFrom\(null\)/);
  assert.match(resetFiltersBody, /setComputerFilter\(null\)/);
  assert.doesNotMatch(resetFiltersBody, /setQuery/);
  assert.match(app, /duration-desc/);
  assert.match(app, /depth-desc/);
  assert.match(app, /dive\.durationSeconds \?\? dive\.lengthText/);
  assert.match(app, /namedDives/);
  assert.match(app, /underwaterSeconds/);
  assert.match(app, /averageSac/);
  assert.match(app, /MINIMUM_AVERAGE_SAC_DURATION_SECONDS/);
  assert.match(app, /normalizeLocation/);
  assert.match(app, /sacRateForDive/);
  assert.match(app, /parseDiveSearch/);
  assert.match(app, /siteSuggestions/);
  assert.match(app, /locationDraft/);
  assert.match(storage, /details\.location/);
  assert.match(app, /const files = Array\.from\(event\.target\.files/);
  assert.match(manifest, /diveframe-maskable-512\.png/);
  assert.match(manifest, /"display": "standalone"/);
  assert.match(serviceWorker, /diveframe-shell-v19/);
  assert.match(serviceWorker, /"\/memo"/);
  assert.match(serviceWorker, /"\/catalog"/);
  assert.match(serviceWorker, /"\/catalog\/device-additions"/);
  assert.match(serviceWorker, /"\/catalog\/supplement"/);
  assert.match(serviceWorker, /backgrounds\/bubbles-bg\.jpg/);
  assert.match(serviceWorker, /examples\/sample-dive\.uddf/);
  assert.match(serviceWorker, /examples\/dive-site-catalog-ai-prompt\.md/);
  assert.match(serviceWorker, /request\.mode === "navigate"/);
  assert.match(serviceWorker, /async function cacheAppShell/);
  assert.match(serviceWorker, /function discoverShellAssets/);
  assert.match(pwaInstall, /beforeinstallprompt/);
  assert.match(pwaInstall, /navigator\.serviceWorker\.register/);
  assert.match(settings, /PwaInstallCard/);
  assert.match(
    settings,
    /fetchWhatsNewDocument|whatsNewCache/,
  );
  assert.match(settings, /onClick=\{\(\) => void refreshWhatsNew\(\)\}/);
  assert.match(settings, /t\("updatesRefreshFailed"\)/);
  assert.doesNotMatch(
    settings,
    /requestAnimationFrame\([\s\S]{0,120}refreshWhatsNew/,
  );
  assert.match(settings, /entry\.links|sanitizeWhatsNewHref/);
  assert.match(settings, /whatsNew\.entries\.slice\(0, 3\)\.map/);
  assert.match(settings, /automaticUpdateChecks/);
  assert.doesNotMatch(settings, /automaticUpdateDownloads/);
  assert.doesNotMatch(settings, /startPreviewUpdateDownload/);
  assert.match(settings, /whatsNewStatusHref/);
  assert.match(settings, /cachedUpdateAvailable/);
  assert.match(settings, /displayedWhatsNewStatusHref/);
  assert.match(settings, /updateDestinationForChannel/);
  assert.match(
    settings,
    /\{nativeAppInfo \? \([\s\S]*settings-card whats-new-settings/,
  );
  assert.match(betaNotice, /preferences\?\.automaticUpdateChecks/);
  assert.doesNotMatch(betaNotice, /automaticUpdateDownloads/);
  assert.doesNotMatch(betaNotice, /startPreviewUpdateDownload/);
  assert.match(betaNotice, /getNativeAppInfo\(\)/);
  assert.match(storage, /automaticUpdateChecks:[\s\S]*false/);
  assert.doesNotMatch(storage, /automaticUpdateDownloads/);
  assert.match(betaNotice, /betaNoticeShort/);
  assert.match(
    memosApp,
    /diveMemosLocation[\s\S]*memo-coords-row memo-span-2[\s\S]*memo-site-suggestions memo-span-2/,
  );
  assert.match(memosApp, /collapsibleLabel=\{t\("siteSelection"\)\}/);
  assert.match(memosApp, /hideWhenEmpty/);
  assert.match(diveSiteSuggestions, /className="site-selection-section"/);

  const globalStyles = await readFile(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );
  assert.match(globalStyles, /select option/);
  assert.doesNotMatch(globalStyles, /fonts\.googleapis\.com/);
  assert.doesNotMatch(globalStyles, /fonts\.gstatic\.com/);
  assert.doesNotMatch(globalStyles, /overlay-fonts\.css/);

  const overlayFontsCss = await readFile("public/overlay-fonts.css", "utf8");
  const composerFonts = await readFile("lib/composer-fonts.ts", "utf8");
  assert.match(composerFonts, /\/overlay-fonts\.css/);
  assert.match(serviceWorker, /"\/overlay-fonts\.css"/);
  for (const family of [
    "Noto Sans TC",
    "Inter",
    "Outfit",
    "Space Mono",
    "Huninn",
  ]) {
    assert.match(overlayFontsCss, new RegExp(`font-family:\\s*['"]${family}['"]`));
  }
  assert.match(overlayFontsCss, /src:\s*url\(["']?\/fonts\/[^)"']+\.woff2/);
  assert.doesNotMatch(overlayFontsCss, /fonts\.googleapis\.com|fonts\.gstatic\.com/);

  const { readdir } = await import("node:fs/promises");
  const fontFiles = await readdir("public/fonts");
  assert.ok(
    fontFiles.some((name) => name.endsWith(".woff2")),
    "expected committed WOFF2 files under public/fonts/",
  );
  assert.ok(
    fontFiles.some((name) => /^OFL-/i.test(name) && name.endsWith(".txt")),
    "expected OFL-*.txt license files under public/fonts/",
  );
  assert.match(globalStyles, /color-scheme: dark/);
  assert.match(globalStyles, /env\(safe-area-inset-top/);
  assert.match(globalStyles, /var\(--safe-area-inset-top/);
  assert.match(globalStyles, /\.app-safe-top\s*\{[^}]*position:\s*sticky/);
  assert.match(globalStyles, /\.beta-notice\s*\{[^}]*position:\s*relative/);
  assert.doesNotMatch(globalStyles, /\.beta-notice\s*\{[^}]*position:\s*sticky/);
  assert.match(
    globalStyles,
    /\.topbar\s*\{(?=[^}]*top:\s*var\(--safe-area-inset-top)(?=[^}]*position:\s*sticky)[^}]*\}/,
  );
  assert.doesNotMatch(
    globalStyles,
    /body:has\(\.beta-notice\)\s*\.(?:topbar|composer-topbar)/,
  );
  const layoutSource = await readFile("app/layout.tsx", "utf8");
  assert.match(layoutSource, /className="app-safe-top"/);
  assert.match(globalStyles, /\.mobile-home-button/);
  assert.match(globalStyles, /\.composer-preview-pane[\s\S]+position: sticky/);
  assert.match(globalStyles, /\.danger-option \.button[\s\S]+width: 100%/);

  const nearbyRoute = await readFile(
    new URL("../app/api/nearby-sites/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(nearbyRoute, /LOCAL_DIVE_SITES/);
  assert.match(nearbyRoute, /dive-sites\.json/);
  assert.match(nearbyRoute, /source: "openstreetmap"/);
  assert.match(nearbyRoute, /radiusKm = NEARBY_SITE_RADIUS_KM/);

  const geocodeRoute = await readFile(
    new URL("../app/api/geocode/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(geocodeRoute, /locationQueries/);
  assert.match(geocodeRoute, /@\/lib\/geocode-query/);
  const geocodeQuery = await readFile(
    new URL("../lib/geocode-query.ts", import.meta.url),
    "utf8",
  );
  assert.match(geocodeQuery, /parts\.slice\(1\)/);

  const sites = JSON.parse(catalog);
  assert.equal(sites.schemaVersion, 1);
  assert.ok(sites.sites.length > 300);
  assert.ok(sites.sites.every((site) => site.coordinates));
  assert.ok(sites.sites.every((site) => !("notes" in site)));

  const bindings = JSON.parse(hosting);
  assert.equal(bindings.d1, null);
  assert.equal(bindings.r2, null);

  const pwa = JSON.parse(manifest);
  assert.equal(pwa.name, "DiveFrame (Web)");
  assert.equal(pwa.short_name, "DiveFrame (Web)");
  assert.equal(pwa.display, "standalone");
  assert.ok(
    pwa.shortcuts.some((shortcut) => shortcut.url === "/memo"),
    "PWA manifest should include a /memo shortcut",
  );

  const layout = await readFile("app/layout.tsx", "utf8");
  assert.match(layout, /ThemeProvider/);
  assert.match(layout, /diveframe-color-theme/);
  assert.match(settings, /useColorTheme/);
  assert.match(settings, /colorTheme/);
  assert.match(appI18n, /colorThemeLight/);
  assert.match(appI18n, /shortcutMemos/);
  assert.match(storage, /colorTheme/);

  const sampleLog = await readFile("public/examples/sample-dive.uddf", "utf8");
  assert.match(sampleLog, /<name>Sample Dive<\/name>/);
  assert.match(sampleLog, /<latitude>1\.67241<\/latitude>/);
  assert.match(sampleLog, /<longitude>-91\.9906<\/longitude>/);
  assert.match(sampleLog, /sample dive log to test functions/);

});

test("settings sections and the mobile dive list use consistent safe spacing", async () => {
  const styles = await readFile("app/globals.css", "utf8");

  assert.match(styles, /\.backup-settings\s*\{\s*margin-top:\s*14px;/s);
  assert.match(
    styles,
    /\.settings-group\s*>\s*\.settings-card\s*\{\s*margin-top:\s*0;/s,
  );
  assert.match(
    styles,
    /\.dive-list\s*\{[\s\S]*?padding-bottom:\s*calc\([\s\S]*?--safe-area-inset-bottom/,
  );
});
