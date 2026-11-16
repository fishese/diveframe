import assert from "node:assert/strict";
import test from "node:test";
import { tsImport } from "tsx/esm/api";

const { buildPhotoMetadataExport, photoMetadataFilename } = await tsImport("../lib/photo-metadata-export.ts", import.meta.url);
const exportedAt = "2026-11-16T04:00:00Z";
const unknown = { basis: "unknown", local: null, utc: null, utc_offset_minutes: null };
function timed(id, value, basis = "utc", original = value) {
  return { id, diveDate: value, durationSeconds: 1800, timeProvenance: {
    version: 1, storedValue: value, basis, original, source: "synthetic-test", precision: "datetime",
  } };
}
function build(dives, options = {}) {
  return buildPhotoMetadataExport(dives, { exportedAt, ...options });
}
function record(dive, options) { return build([dive], options).document.dives[0]; }
function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test("one sparse selection uses the versioned envelope without requiring a profile", () => {
  const result = build([{ id: "sparse", diveNumber: 0 }]);
  assert.deepEqual(result.document, {
    format: "diveframe.photo-metadata", version: 1, exported_at: "2026-11-16T04:00:00.000Z",
    generator: { name: "DiveFrame" }, dives: [{ id: "sparse", number: 0, start: null,
      duration_seconds: null, site: { name: null, gps: null }, buddies: [], max_depth_m: null,
      description_language: "en", description: "Dive #0" }],
  });
  assert.deepEqual(result.warnings.sparse, ["missing_start", "missing_duration", "missing_site", "missing_gps"]);
  assert.equal(photoMetadataFilename(result.document), "diveframe-photo-metadata-2026-11-16-1dives.json");
  assert.deepEqual(build([]).document.dives, []);
});

test("IDs alone determine reproducible ordering and duplicate records are avoided", () => {
  const dives = [timed("z", "2020-01-01T00:00:00Z"), timed("a", "2030-01-01T00:00:00Z"), { id: "m" }];
  const one = build([...dives, dives[0]]).document;
  assert.deepEqual(one.dives.map((dive) => dive.id), ["a", "m", "z"]);
  assert.deepEqual(one, build([...dives].reverse()).document);
});

test("stored text and source membership alone never establish timestamp provenance", () => {
  for (const value of ["2026-10-30T23:45:00Z", "2026-10-30 23:45:00", "2026-10-30T10:00:00+09:00"]) {
    const dive = { id: "uncertain", diveDate: value, sources: [{ source: "fit" }, { source: "subsurface" }] };
    const output = build([dive]);
    assert.deepEqual(output.document.dives[0].start, unknown);
    assert.ok(output.warnings.uncertain.includes("unknown_time"));
    assert.ok(!JSON.stringify(output.document).includes("recorded"));
  }
});

test("explicit displayed-clock assumption is local and does not invent an offset", () => {
  const dive = { id: "legacy", diveDate: "2026-08-24 20:17:00" };
  const result = build([dive], { assumedLocalTimes: { legacy: "2026-08-24T20:17:00" } });
  assert.deepEqual(result.document.dives[0].start, { basis: "local_unverified", local: "2026-08-24T20:17:00", utc: null, utc_offset_minutes: null });
  assert.ok(result.warnings.legacy.includes("assumed_local"));
  assert.deepEqual(record(dive).start, unknown);
  assert.deepEqual(record(dive, { assumedLocalTimes: { legacy: "2026-08-24T20:17:00Z" } }).start, unknown);
});

test("verified FIT-style UTC components export only a UTC instant, without a guessed local offset", () => {
  const dive = timed("fit", "2026-10-30 23:45:00.000", "utc", "2026-10-30T23:45:00.000Z");
  assert.deepEqual(record(dive).start, { basis: "utc", local: null, utc: "2026-10-30T23:45:00Z", utc_offset_minutes: null });
});

test("surviving explicit offsets resolve midnight rollover without handset timezone conversion", () => {
  const dive = timed("offset", "2026-10-31 08:45:00", "offset_aware", "2026-10-31T08:45:00+09:00");
  assert.deepEqual(record(dive).start, { basis: "offset_aware", local: "2026-10-31T08:45:00", utc: "2026-10-30T23:45:00Z", utc_offset_minutes: 540 });
});

test("unverified wall times retain DST nonexistent/repeated clock components without resolving an instant", () => {
  for (const value of ["2026-03-08 02:30:00", "2026-11-01 01:30:00", "2024-02-29 12:00:00"]) {
    assert.deepEqual(record(timed("local", value, "local_unverified")).start, {
      basis: "local_unverified", local: value.replace(" ", "T"), utc: null, utc_offset_minutes: null,
    });
  }
});

test("calendar, clock and explicit offset validation reject normalization of impossible source values", () => {
  for (const value of ["2026-02-29T12:00:00Z", "2024-02-30T12:00:00Z", "2026-04-31T12:00:00Z", "2026-13-01T12:00:00Z", "2026-01-00T12:00:00Z", "2026-01-01T24:00:00Z", "2026-01-01T12:60:00Z", "2026-01-01T12:00:60Z"]) {
    const start = record(timed("invalid", value)).start;
    assert.ok(start === null || start.basis === "unknown", value);
  }
  for (const offset of ["+24:00", "+09:60", "+14:01", "-14:30"]) {
    const value = `2026-10-30T10:00:00${offset}`;
    const start = record(timed("bad-offset", value, "offset_aware")).start;
    assert.ok(start === null || start.basis === "unknown", value);
  }
});

test("date precision and stale record-level provenance cannot fabricate an anchor", () => {
  const dateOnly = timed("date", "2026-10-30 00:00:00", "local_unverified", "2026-10-30");
  dateOnly.timeProvenance.precision = "date";
  const output = build([dateOnly]);
  assert.equal(output.document.dives[0].start, null);
  assert.ok(output.warnings.date.includes("date_only"));
  const stale = timed("edited", "2026-10-30 10:00:00");
  stale.diveDate = "2026-10-31 10:00:00";
  assert.deepEqual(record(stale).start, unknown);
});

test("compatible UTC and offset-aware merged members produce one clock span including surface interval", () => {
  const members = [timed("one", "2026-10-30T01:00:00Z"), timed("two", "2026-10-30 11:00:00", "offset_aware", "2026-10-30T11:00:00+09:00")];
  const merged = { id: "merge:group", memberDiveIds: ["two", "one", "one"], durationSeconds: 99999 };
  const output = build([merged], { memberDives: members });
  assert.equal(output.document.dives.length, 1);
  assert.deepEqual(output.document.dives[0].member_dive_ids, ["one", "two"]);
  assert.equal(output.document.dives[0].duration_seconds, 5400);
  assert.equal(output.document.dives[0].start.utc, "2026-10-30T01:00:00Z");
});

test("mixed, missing, invalid-duration and stale merge members cannot certify a merged clock span", () => {
  const utc = timed("one", "2026-10-30T01:00:00Z");
  const second = timed("two", "2026-10-30T02:00:00Z");
  for (const [members, stale] of [
    [[utc, timed("two", "2026-10-30 02:00:00", "local_unverified")], false],
    [[utc], false], [[utc, { ...second, durationSeconds: 0 }], false], [[utc, second], true],
  ]) {
    const output = build([{ ...utc, id: "merge:old", memberDiveIds: ["one", "two"], mergeStale: stale }], { memberDives: members });
    assert.deepEqual(output.document.dives[0].start, unknown);
    assert.equal(output.document.dives[0].duration_seconds, null);
    assert.ok(output.warnings["merge:old"].includes("unresolved_merge"));
    if (stale) assert.ok(output.warnings["merge:old"].includes("stale_merge"));
  }
});

test("recreated merges retain canonical member correlation while exposing their new group identity", () => {
  const members = [timed("a", "2026-10-30T01:00:00Z"), timed("b", "2026-10-30T02:00:00Z")];
  const old = record({ id: "merge:old", memberDiveIds: ["b", "a"] }, { memberDives: members });
  const recreated = record({ id: "merge:new", memberDiveIds: ["a", "b"] }, { memberDives: members });
  assert.notEqual(old.id, recreated.id);
  assert.deepEqual(old.member_dive_ids, recreated.member_dive_ids);
});

test("GPS uses entry, exit then user precedence, preserving zero and independent origin/preference", () => {
  const base = { id: "gps", gpsEntryLat: 0, gpsEntryLng: 0, gpsExitLat: 3, gpsExitLng: 4, userGpsLat: 22.123456789, userGpsLng: 114.987654321, userGpsSource: "catalog" };
  assert.deepEqual(record(base).site.gps, { latitude: 0, longitude: 0, source: "computer", origin: "computer_entry", user_preference_enabled: false });
  assert.deepEqual(record({ ...base, exportGpsPreference: "user" }).site.gps, { latitude: 22.123457, longitude: 114.987654, source: "user", origin: "catalog", user_preference_enabled: true });
  assert.equal(record({ ...base, gpsEntryLat: 91 }).site.gps.origin, "computer_exit");
  assert.equal(record({ ...base, gpsEntryLng: null, gpsExitLat: NaN }).site.gps.source, "user");
  assert.equal(record({ ...base, exportGpsPreference: "user", userGpsLat: Infinity }).site.gps.origin, "computer_entry");
  assert.deepEqual(record({ id: "entry", gpsEntryLat: -90, gpsEntryLng: 180 }).site.gps, { latitude: -90, longitude: 180, source: "computer", origin: "computer_entry" });
  assert.equal(record({ id: "bad", gpsEntryLat: 0, gpsEntryLng: 181, userGpsLat: 0 }).site.gps, null);
});

test("Unicode descriptions split buddies, prefer edited site, and keep numeric depth metric for feet text", () => {
  const dive = { id: "unicode", diveNumber: 0, site: "old", userSite: " 清水\n珊瑚礁 ", buddy: "Ken, 美玲，太郎、 Élise", maxDepthM: 24.3 };
  for (const language of ["en", "zh-Hant", "ja"]) {
    const output = record(dive, { language, depthUnit: "ft" });
    assert.equal(output.description_language, language);
    assert.equal(output.site.name, "清水 珊瑚礁");
    assert.deepEqual(output.buddies, ["Ken", "美玲", "太郎", "Élise"]);
    assert.equal(output.max_depth_m, 24.3);
    assert.ok(output.description.includes("79.7 ft"));
    assert.ok(!/[\r\n]/u.test(output.description));
    assert.deepEqual(JSON.parse(Buffer.from(JSON.stringify(output), "utf8").toString("utf8")), output);
  }
});

test("privacy exclusions remove buddy and depth data throughout the serialized document", () => {
  const dive = { id: "privacy", buddy: "SECRET_BUDDY", maxDepthM: 123.456, notes: "SECRET_NOTE", profile: [{ private: "SECRET_PROFILE" }], attachments: ["SECRET_PHOTO"] };
  const output = build([dive], { includeBuddies: false, includeMaxDepth: false });
  assert.equal(output.document.dives[0].buddies, null);
  assert.equal(output.document.dives[0].max_depth_m, null);
  assert.equal(output.document.dives[0].description, "");
  assert.doesNotMatch(JSON.stringify(output), /SECRET|123\.456|profile|attachments|diagnostics/);
  assert.deepEqual(record({ id: "none" }).buddies, []);
  assert.equal(record({ id: "fallback", depth: "12.5" }).max_depth_m, 12.5);
  assert.equal(record({ id: "zero", maxDepthM: 0 }).max_depth_m, 0);
});

test("invalid numeric fields remain null and serializing does not mutate frozen inputs or options", () => {
  for (const value of [NaN, Infinity, -1, 0]) {
    assert.equal(record({ id: "invalid", durationSeconds: value }).duration_seconds, null);
  }
  assert.equal(record({ id: "invalid", maxDepthM: Infinity, depth: "NaN", diveNumber: -1 }).max_depth_m, null);
  const dives = freeze([timed("z", "2026-10-30T01:00:00Z"), { id: "a", memberDiveIds: ["z", "b"] }]);
  const options = freeze({ exportedAt, memberDives: [dives[0], timed("b", "2026-10-30T02:00:00Z")] });
  const before = JSON.stringify({ dives, options });
  buildPhotoMetadataExport(dives, options);
  assert.equal(JSON.stringify({ dives, options }), before);
});
