import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import ts from "typescript";
import { DOMParser } from "linkedom";
import { FitEncoder, FitBaseType, default as FitParser } from "fit-file-parser";

// All records and binaries here are generated in memory. No optional/local fixtures.
globalThis.DOMParser = DOMParser;
const require = createRequire(import.meta.url);
const moduleCache = new Map();
async function moduleUrl(path) {
  const absolute = resolve(path);
  if (moduleCache.has(absolute)) return moduleCache.get(absolute);
  let javascript = ts.transpileModule(await readFile(absolute, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const match of [...javascript.matchAll(/from\s+["']([^"']+)["']/g)]) {
    const specifier = match[1];
    let url;
    if (specifier.startsWith(".")) url = await moduleUrl(resolve(dirname(absolute), `${specifier}.ts`));
    else if (specifier === "sql.js") {
      const wrapper = `import init from ${JSON.stringify(pathToFileURL(require.resolve("sql.js")).href)};
        import { readFileSync } from 'node:fs';
        export default () => init({wasmBinary:readFileSync(${JSON.stringify(resolve("vendor/sql.js/dist/sql-wasm.wasm"))})});`;
      url = `data:text/javascript;base64,${Buffer.from(wrapper).toString("base64")}`;
    } else url = import.meta.resolve(specifier);
    javascript = javascript.replace(match[0], `from "${url}"`);
  }
  const url = `data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`;
  moduleCache.set(absolute, url);
  return url;
}

const timeUrl = await moduleUrl("lib/dive-time-provenance.ts");
const time = await import(timeUrl);
const { readSubsurfaceLog } = await import(await moduleUrl("lib/parsers/subsurface.ts"));
const { readUddfLog } = await import(await moduleUrl("lib/parsers/uddf.ts"));
const { readFitDive } = await import(await moduleUrl("lib/parsers/fit.ts"));
const { readShearwaterDatabase } = await import(await moduleUrl("lib/parsers/shearwater.ts"));
const { normalizeBleDivePreview } = await import(await moduleUrl("lib/ble-dive-normalizer.ts"));
const { previewToImportedDive } = await import(await moduleUrl("lib/ble-persist.ts"));

function sourceDive(original, source = "uddf") {
  const parsed = time.parseSourceDateTime(original);
  const diveDate = parsed ? parsed.local.replace("T", " ") : original;
  return { diveDate, timeProvenance: time.sourceTimeProvenance(source, original, diveDate) };
}

test("strict calendar, clocks and source offsets never normalize invalid values", () => {
  for (const invalid of ["2026-02-29T12:00:00Z", "2024-02-30", "2026-04-31", "2026-13-01", "2026-00-01", "2026-10-30T24:00:00", "2026-10-30T12:60:00", "2026-10-30T12:00:60", "2026-10-30T12:00:00+14:01", "2026-10-30T12:00:00+09:60", "2026-10-30T12:00:00-00:00", "2026-10-30T12:00:00+24:00"]) {
    assert.equal(time.parseSourceDateTime(invalid), null, invalid);
    assert.equal(time.resolveDiveTime(sourceDive(invalid))?.basis, "unknown", invalid);
  }
  assert.equal(time.parseSourceDateTime("2024-02-29T10:00:00+09:00").utc, "2024-02-29T01:00:00Z");
  assert.equal(time.resolveDiveTime(sourceDive("2026-10-30")), null);
});

test("record evidence is required: suffixes, contributing sources, and stale proof are insufficient", () => {
  const expected = { basis: "unknown", local: null, utc: null, utc_offset_minutes: null };
  assert.deepEqual(time.resolveDiveTime({ diveDate: "2026-10-30T10:00:00Z", sources: ["fit"] }), expected);
  assert.deepEqual(time.resolveDiveTime({ diveDate: "2026-10-30 10:00:00", sources: ["subsurface", "fit"] }), expected);
  const dive = sourceDive("2026-10-30T10:00:00+09:00");
  assert.equal(time.resolveDiveTime(dive).basis, "offset_aware");
  dive.diveDate = "2026-10-31 10:00:00";
  assert.deepEqual(time.resolveDiveTime(dive), expected);
  assert.equal(time.readDiveTimeProvenance(dive), null);
  assert.equal(time.resolveDiveTime({ diveDate: null }), null);
});

test("UTC rollover, DST gaps/repeats and offsets do not use the handset timezone", () => {
  const utc = time.resolveDiveTime(sourceDive("2026-10-30T23:45:00Z", "fit"));
  assert.deepEqual(utc, { basis: "utc", local: null, utc: "2026-10-30T23:45:00Z", utc_offset_minutes: null });
  const aware = time.resolveDiveTime(sourceDive("2026-10-31T08:45:00+09:00"));
  assert.deepEqual(aware, { basis: "offset_aware", local: "2026-10-31T08:45:00", utc: utc.utc, utc_offset_minutes: 540 });
  for (const local of ["2026-03-08T02:30:00", "2026-11-01T01:30:00"]) {
    assert.deepEqual(time.resolveDiveTime(sourceDive(local)), { basis: "local_unverified", local, utc: null, utc_offset_minutes: null });
  }
  assert.equal(time.resolveDiveTime(sourceDive("2026-11-01T01:30:00-07:00")).utc, "2026-11-01T08:30:00Z");
  assert.equal(time.resolveDiveTime(sourceDive("2026-11-01T01:30:00-08:00")).utc, "2026-11-01T09:30:00Z");
});

function subsurface(date, clock = null) {
  return readSubsurfaceLog(`<divelog><dives><dive date="${date}"${clock ? ` time="${clock}"` : ""} number="0"><divecomputer /></dive></dives></divelog>`)[0];
}
function uddf(original) {
  return readUddfLog(`<uddf><profiledata><repetitiongroup><dive id="generated"><informationbeforedive><datetime>${original}</datetime></informationbeforedive></dive></repetitiongroup></profiledata></uddf>`)[0];
}

test("Subsurface keeps explicit candidate clocks and date-only precision", () => {
  const local = subsurface("2026-03-08", "02:30:00");
  assert.equal(local.diveDate, "2026-03-08 02:30:00");
  assert.equal(time.resolveDiveTime(local).local, "2026-03-08T02:30:00");
  const date = subsurface("2026-10-30");
  assert.equal(date.diveDate, "2026-10-30");
  assert.equal(date.timeProvenance.precision, "date");
  assert.equal(time.resolveDiveTime(date), null);
});

test("UDDF preserves naive, UTC and numeric offset evidence and date-only precision", () => {
  for (const [original, basis] of [["2026-10-30T10:00:00", "local_unverified"], ["2026-10-30T10:00:00Z", "utc"], ["2026-10-30T10:00:00+09:00", "offset_aware"]]) {
    const dive = uddf(original);
    assert.equal(dive.diveDate, "2026-10-30 10:00:00");
    assert.equal(dive.timeProvenance.original, original);
    assert.equal(time.resolveDiveTime(dive).basis, basis);
  }
  assert.equal(time.resolveDiveTime(uddf("2026-10-30T10:00:00+09:00")).utc, "2026-10-30T01:00:00Z");
  assert.equal(uddf("2026-10-30").diveDate, "2026-10-30");
  assert.equal(time.resolveDiveTime(uddf("2026-10-30")), null);
  assert.equal(time.resolveDiveTime(uddf("2026-02-29T10:00:00+09:00")).basis, "unknown");
});

function fitFile(iso) {
  const encoder = new FitEncoder();
  const timestamp = FitEncoder.toFitTimestamp(new Date(iso));
  encoder.writeMessage(18, [
    { number: 2, size: 4, baseType: FitBaseType.Uint32, value: timestamp },
    { number: 253, size: 4, baseType: FitBaseType.Uint32, value: timestamp + 600 },
    { number: 5, size: 1, baseType: FitBaseType.Enum, value: 53 },
    { number: 7, size: 4, baseType: FitBaseType.Uint32, value: 600_000 },
  ]);
  // Activity local_timestamp is a distinct FIT field. It must not change UTC start_time.
  encoder.writeMessage(34, [
    { number: 253, size: 4, baseType: FitBaseType.Uint32, value: timestamp + 600 },
    { number: 5, size: 4, baseType: FitBaseType.Uint32, value: timestamp + 9 * 3600 + 600 },
  ]);
  return new File([encoder.close()], "synthetic.fit");
}

test("real FIT binary decoding makes start_time a UTC Date; local_timestamp is separate", async () => {
  const file = fitFile("2026-10-30T23:45:00Z");
  const decoded = await new FitParser({ force: false, mode: "list" }).parseAsync(await file.arrayBuffer());
  assert.equal(decoded.sessions[0].start_time.toISOString(), "2026-10-30T23:45:00.000Z");
  assert.equal(decoded.activity.local_timestamp.toISOString(), "2026-10-31T08:55:00.000Z");
  const [dive] = await readFitDive(file);
  assert.equal(dive.diveDate, "2026-10-30 23:45:00.000");
  assert.deepEqual(time.resolveDiveTime(dive), { basis: "utc", local: null, utc: "2026-10-30T23:45:00Z", utc_offset_minutes: null });
});

test("synthetic Cloud SQL rows remain unknown, even if stored text has a Z suffix", async () => {
  const { default: initSqlJs } = await import("sql.js");
  const SQL = await initSqlJs({ wasmBinary: await readFile("vendor/sql.js/dist/sql-wasm.wasm") });
  const database = new SQL.Database();
  let bytes;
  try {
    database.run("CREATE TABLE dive_details (DiveId TEXT, DiveDate TEXT)");
    database.run("INSERT INTO dive_details VALUES (?, ?)", ["synthetic-cloud", "2026-10-30T10:00:00Z"]);
    bytes = database.export();
  } finally { database.close(); }
  const [dive] = await readShearwaterDatabase(new File([bytes], "synthetic.db"));
  assert.equal(dive.diveDate, "2026-10-30T10:00:00Z");
  assert.equal(time.resolveDiveTime(dive).basis, "unknown");
});

test("BLE preserves decoded offsets and treats absent/native no-timezone sentinel as unknown", () => {
  const device = { vendor: "Shearwater", product: "Synthetic", serial: 1, firmware: 1, model: 1 };
  for (const seconds of [undefined, -2147483648, 9 * 3600, 0, 15 * 3600, 1]) {
    const preview = normalizeBleDivePreview(device, { fingerprintHex: "AABB", size: 0,
      parsed: { parseStatus: 0, parseMessage: "Success", datetime: "2026-10-30T10:00:00", datetimeTimezoneOffsetSeconds: seconds, diveTimeSeconds: 600, diveMode: "OC", sampleCount: 0, gasmixes: [], tanks: [], profile: [] } });
    const dive = previewToImportedDive(preview);
    assert.equal(dive.diveDate, "2026-10-30T10:00:00");
    const start = time.resolveDiveTime(dive);
    assert.equal(start.basis, seconds === 9 * 3600 || seconds === 0 ? "offset_aware" : "unknown");
    if (seconds === 9 * 3600) assert.equal(start.utc, "2026-10-30T01:00:00Z");
    if (seconds === 0) assert.equal(start.utc_offset_minutes, 0);
  }
});

async function storageFunctions() {
  const source = await readFile("lib/indexed-db.ts", "utf8");
  const tree = ts.createSourceFile("indexed-db.ts", source, ts.ScriptTarget.Latest, true);
  const names = ["mergeDive", "mergeStoredDives", "hydrateDive", "nullableNumber", "normalizeStoredPressurePairs", "preferPopulatedArray", "preferRicherSamples"];
  const functions = tree.statements.filter((node) => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
  assert.equal(functions.length, names.length);
  let selected = `import {readDiveTimeProvenance} from "${timeUrl}";`;
  for (const [path, exports] of [
    ["dive-site-overrides", "inferLegacyLocationOverride,preferredImportedSite"],
    ["dive-gps", "normalizeExportGpsPreference"],
    ["gas-calculations", "normalizeShearwaterPressurePair"],
  ]) selected += `import {${exports}} from "${await moduleUrl(`lib/${path}.ts`)}";`;
  selected += functions.map((node) => node.getText(tree)).join("\n") + `\nexport {${names.join(",")}};`;
  const javascript = ts.transpileModule(selected, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);
}

test("canonical imports, reimports and stored-dive merges retain evidence only from the chosen date", async () => {
  const storage = await storageFunctions();
  const now = "2026-11-16T00:00:00Z";
  const localImport = subsurface("2026-10-30", "10:00:00");
  const [fitImport] = await readFitDive(fitFile("2026-10-30T10:00:00Z"));
  const local = storage.mergeDive("canonical", undefined, localImport, now);
  const merged = storage.mergeDive("canonical", local, fitImport, now);
  assert.equal(time.resolveDiveTime(merged).basis, "local_unverified");
  assert.deepEqual(new Set(merged.sources), new Set(["subsurface", "fit"]));
  const utc = storage.mergeDive("utc", undefined, fitImport, now);
  assert.equal(time.resolveDiveTime(storage.mergeDive("utc", utc, localImport, now)).basis, "utc");
  const cloud = { ...localImport, source: "shearwater", timeProvenance: null };
  const preferred = storage.mergeDive("utc", utc, cloud, now);
  assert.equal(time.resolveDiveTime(preferred).basis, "unknown");
  assert.equal(time.resolveDiveTime(storage.mergeStoredDives(local, utc, 0)).basis, "local_unverified");
  const missing = { ...local, diveDate: null, timeProvenance: null };
  assert.equal(time.resolveDiveTime(storage.mergeStoredDives(missing, utc, 0)).basis, "utc");
  const legacy = { ...utc };
  delete legacy.timeProvenance;
  assert.equal(time.resolveDiveTime(storage.hydrateDive(legacy)).basis, "unknown");
  assert.equal(time.resolveDiveTime(storage.mergeDive("legacy", legacy, localImport, now)).basis, "unknown");
  assert.equal(time.resolveDiveTime(storage.mergeDive("utc", utc, { ...cloud, diveDate: null }, now)).basis, "utc");
  const userDate = "2026-10-30 12:34:00";
  const edited = { ...utc, diveDate: userDate, timeProvenance: time.sourceTimeProvenance("user", userDate, userDate) };
  assert.equal(time.resolveDiveTime(storage.mergeDive("utc", edited, cloud, now)).local, "2026-10-30T12:34:00");
  assert.equal(time.resolveDiveTime(storage.mergeStoredDives(utc, edited, 0)).local, "2026-10-30T12:34:00");
  assert.deepEqual(storage.hydrateDive(JSON.parse(JSON.stringify(utc))).timeProvenance, utc.timeProvenance);
});

test("date-only dives and local clocks display without timezone or DST shifts", async () => {
  const { displayedDiveTime, formatLogbookDiveDate } = await import(await moduleUrl("lib/display-dive-time.ts"));
  const previousTZ = process.env.TZ;
  try {
    for (const [zone, expectedZoned] of [
      ["America/Los_Angeles", "2026-03-07T09:30:00"],
      ["Asia/Singapore", "2026-03-08T01:30:00"],
    ]) {
      process.env.TZ = zone;
      assert.equal(formatLogbookDiveDate("2026-03-08", "en", "Unknown"), "Mar 8, 2026");
      assert.equal(formatLogbookDiveDate("2026-03-08 02:30:00", "en", "Unknown"), "Mar 8, 2026, 02:30");
      assert.equal(displayedDiveTime("2026-03-08 02:30:00"), "2026-03-08T02:30:00");
      assert.equal(displayedDiveTime("2026-03-08T02:30:00+09:00"), expectedZoned);
      assert.equal(displayedDiveTime("2026-03-08"), null);
    }
  } finally {
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test("editing a dive stores a validated local clock without changing unrelated details", async () => {
  const source = await readFile("lib/indexed-db.ts", "utf8");
  const tree = ts.createSourceFile("indexed-db.ts", source, ts.ScriptTarget.Latest, true);
  const fn = tree.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "updateLocalDiveDetails");
  assert.ok(fn);
  const code = `import { parseSourceDateTime, sourceTimeProvenance } from "${timeUrl}";
    let dive = { id:'test', diveDate:'2026-10-30 10:00:00', buddy:'Lee', notes:'unchanged', location:null, locationSource:null, tankPressuresStartBar:[], tankPressuresEndBar:[] };
    function updateDive(id, edit) { dive = edit(dive); return dive; }
    function replaceFirstPressure() { throw Error('unexpected pressure edit'); }
    ${fn.getText(tree)}
    export { updateLocalDiveDetails };`;
  const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { updateLocalDiveDetails } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
  const saved = await updateLocalDiveDetails("test", { diveDate: "2026-10-30T10:00:00" });
  assert.equal(saved.buddy, "Lee");
  assert.equal(saved.notes, "unchanged");
  assert.deepEqual(time.resolveDiveTime(saved), { basis: "local_unverified", local: "2026-10-30T10:00:00", utc: null, utc_offset_minutes: null });
  await assert.rejects(updateLocalDiveDetails("test", { diveDate: "2026-02-30T10:00:00" }));
  await assert.rejects(updateLocalDiveDetails("test", { diveDate: "2026-10-30T10:00:00Z" }));
});

test("native bridge preserves decoder timezone seconds and omits the sentinel", async () => {
  const [native, java, plugin] = await Promise.all([
    readFile("android/app/src/main/cpp/diveframe_dc.c", "utf8"),
    readFile("android/app/src/main/java/cc/fishese/divelog/DiveComputerNative.java", "utf8"),
    readFile("android/app/src/main/java/cc/fishese/divelog/DiveComputerPlugin.java", "utf8"),
  ]);
  assert.match(native, /dt\.timezone = DC_TIMEZONE_NONE/);
  assert.match(native, /dt\.timezone != DC_TIMEZONE_NONE[\s\S]*set_datetime_timezone, \(jint\) dt\.timezone/);
  assert.match(java, /datetimeTimezoneOffsetSeconds = Integer\.MIN_VALUE/);
  assert.match(plugin, /datetimeTimezoneOffsetSeconds != Integer\.MIN_VALUE[\s\S]*out\.put\("datetimeTimezoneOffsetSeconds"/);
});
