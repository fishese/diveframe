import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import ts from "typescript";

async function transpileToTemp(relativePath, tempDir, cache = new Map()) {
  const abs = resolve(relativePath);
  if (cache.has(abs)) return cache.get(abs);

  const source = await readFile(abs, "utf8");
  let javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const dir = dirname(abs);
  const specifiers = [
    ...javascript.matchAll(/from\s+["']([^"']+)["']/g),
  ].map((match) => match[1]);

  for (const specifier of specifiers) {
    if (!specifier.startsWith(".") && !specifier.startsWith("@/")) continue;
    const base = specifier.startsWith("@/")
      ? resolve(specifier.slice(2))
      : resolve(dir, specifier);
    if (base.endsWith(".json")) {
      const jsonText = await readFile(base, "utf8");
      const jsonModPath = join(
        tempDir,
        `${base.replace(/[^a-zA-Z0-9]+/g, "_")}.mjs`,
      );
      await writeFile(jsonModPath, `export default ${jsonText};\n`);
      const jsonUrl = pathToFileURL(jsonModPath).href;
      javascript = javascript.replaceAll(
        new RegExp(
          `from\\s+["']${specifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`,
          "g",
        ),
        `from ${JSON.stringify(jsonUrl)}`,
      );
      continue;
    }
    const depTs = base.endsWith(".ts") ? base : `${base}.ts`;
    const depUrl = await transpileToTemp(depTs, tempDir, cache);
    javascript = javascript.replaceAll(
      new RegExp(
        `from\\s+["']${specifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`,
        "g",
      ),
      `from ${JSON.stringify(depUrl)}`,
    );
  }

  const outPath = join(
    tempDir,
    `${abs.replace(/[^a-zA-Z0-9]+/g, "_")}.mjs`,
  );
  await writeFile(outPath, javascript);
  const url = pathToFileURL(outPath).href;
  cache.set(abs, url);
  return url;
}

const tempDir = await mkdtemp(join(tmpdir(), "audit-fixes-"));
const cache = new Map();
const imageComposer = await import(
  await transpileToTemp("lib/image-composer.ts", tempDir, cache)
);
const chart = await import(
  await transpileToTemp("lib/chart-renderer.ts", tempDir, cache)
);
const nearbyRoute = await import(
  await transpileToTemp("app/api/nearby-sites/route.ts", tempDir, cache)
);
const osm = await import(
  await transpileToTemp("lib/osm-upstream.ts", tempDir, cache)
);
const composerSettings = await import(
  await transpileToTemp("lib/composer-settings.ts", tempDir, cache)
);

test("ComposerApp ratio selector binds option value={ratio} so Original does not store localized text", async () => {
  const source = await readFile("app/compose/ComposerApp.tsx", "utf8");
  assert.match(source, /<option key=\{ratio\} value=\{ratio\}>/);
});

test("image-composer ISO date format preserves wall-clock dive date without UTC day shift", () => {
  const capturedTexts = [];
  const gradient = { addColorStop() {} };
  const context = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    drawImage() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    rect() {},
    clip() {},
    stroke() {},
    fill() {},
    setLineDash() {},
    createLinearGradient: () => gradient,
    measureText: (text) => ({ width: String(text).length * 8 }),
    fillText(text) {
      capturedTexts.push(String(text));
    },
    strokeText() {},
    font: "16px sans-serif",
    fillStyle: "",
    strokeStyle: "",
    textAlign: "left",
    textBaseline: "top",
    shadowColor: "",
    shadowBlur: 0,
    shadowOffsetY: 0,
    lineWidth: 1,
    lineJoin: "round",
    lineCap: "round",
    globalAlpha: 1,
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
  };
  const image = { width: 1000, height: 800 };
  const dive = {
    id: "test-dive",
    site: { originalName: "Blue Corner", userName: null, latitude: null, longitude: null },
    category: "recreational",
    startDateTime: "2026-08-02 01:06:00",
    durationSeconds: 2400,
    maxDepthM: 18.5,
    averageDepthM: 12.1,
    waterTemperatureC: 27,
    gasMixes: [],
    tankPressuresStartBar: [],
    tankPressuresEndBar: [],
    computerModel: null,
    diveNumber: 1,
    samples: [],
  };
  const settings = {
    ...composerSettings.defaultComposerSettings("test-dive"),
    dateFormat: "iso",
    visibleFields: {
      ...composerSettings.defaultComposerSettings("test-dive").visibleFields,
      date: true,
      startTime: true,
    },
    hourCycle: "24",
    blockPositions: {
      ...composerSettings.defaultComposerSettings("test-dive").blockPositions,
      date: "top-right",
    },
  };
  imageComposer.renderComposition(canvas, image, dive, settings, 800, 1000);
  assert.ok(
    capturedTexts.some((text) => text.includes("2026-08-02")),
    `Expected wall-clock date 2026-08-02 in rendered text, got: ${JSON.stringify(capturedTexts)}`,
  );
  assert.ok(
    !capturedTexts.some((text) => text.includes("2026-08-01")),
    `Unexpected UTC-shifted date 2026-08-01 in: ${JSON.stringify(capturedTexts)}`,
  );
});

test("/api/nearby-sites rejects missing/empty coordinates with 400 and does not cache upstream outages", async () => {
  osm.clearOsmUpstreamForTests();
  const missingRes = await nearbyRoute.GET(
    new Request("https://divelog.fishese.cc/api/nearby-sites"),
  );
  assert.equal(missingRes.status, 400);

  const emptyRes = await nearbyRoute.GET(
    new Request("https://divelog.fishese.cc/api/nearby-sites?lat=&lng="),
  );
  assert.equal(emptyRes.status, 400);

  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    throw new Error("Simulated upstream outage");
  };
  try {
    // Open ocean coordinates far from bundled catalog sites
    const first = await nearbyRoute.GET(
      new Request("https://divelog.fishese.cc/api/nearby-sites?lat=0.1234&lng=-140.1234"),
    );
    assert.equal(first.status, 200);
    const firstPayload = await first.json();
    assert.deepEqual(firstPayload.sites, []);
    const countAfterFirst = fetchCount;
    assert.ok(countAfterFirst >= 2, "expected Overpass + Nominatim fallback attempts");

    const second = await nearbyRoute.GET(
      new Request("https://divelog.fishese.cc/api/nearby-sites?lat=0.1234&lng=-140.1234"),
    );
    assert.equal(second.status, 200);
    assert.ok(
      fetchCount > countAfterFirst,
      "transient upstream outages must not be cached as empty hits",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("buildPressureSeries handles 80,000 samples without call-stack overflow", () => {
  const samples = Array.from({ length: 80_000 }, (_, elapsedSeconds) => ({
    elapsedSeconds,
    depthM: 15,
    pressuresBar: [200, 190],
  }));
  const series = chart.buildPressureSeries(
    { samples },
    { pressureColor: "#ffb36b" },
  );
  assert.equal(series.length, 2);
});

test("previewLocalAppBackup uses getAllKeys without loading local photo blobs", async (context) => {
  const appBackup = await import(
    await transpileToTemp("lib/app-backup.ts", tempDir, cache)
  );
  const { DOMParser } = await import("linkedom");
  assert.ok(DOMParser);

  const originalIndexedDB = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  const attachmentGetAllCalls = [];
  const sampleBackup = {
    format: "diveframe-local-backup",
    version: 5,
    exportedAt: "2026-08-09T10:00:00.000Z",
    stores: {
      dives: [],
      sourceRecords: [],
      attachments: [],
      siteContributions: [],
      composerSettings: [],
      composerPresets: [],
      backgrounds: [],
      brandingAssets: [],
      appPreferences: [],
      rawDiveRecords: [],
      deviceCheckpoints: [],
      trips: [],
      supplementaryCatalog: [],
      diveMemos: [],
      diveMergeGroups: [],
    },
  };
  const unsigned = sampleBackup;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(unsigned)),
  );
  const docWithIntegrity = {
    ...unsigned,
    integrity: {
      algorithm: "SHA-256",
      digest: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(""),
    },
  };
  const req = (result) => {
    const op = { result };
    queueMicrotask(() => op.onsuccess?.());
    return op;
  };
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open: () =>
        req({
          transaction: () => ({
            objectStore: (name) => ({
              getAllKeys: () => req(name === "attachments" ? ["photo-1"] : []),
              getAll: () => {
                if (name === "attachments") attachmentGetAllCalls.push(name);
                return req([]);
              },
            }),
          }),
        }),
    },
  });
  context.after(() => {
    if (originalIndexedDB) Object.defineProperty(globalThis, "indexedDB", originalIndexedDB);
    else delete globalThis.indexedDB;
  });

  const file = new File([JSON.stringify(docWithIntegrity)], "backup.json", {
    type: "application/json",
  });
  const preview = await appBackup.previewLocalAppBackup(file);
  assert.equal(preview.stores.attachments.localOnlyRecords, 1);
  assert.deepEqual(attachmentGetAllCalls, []);
});

test("readUddfLog parses multi-dive UDDF profiles without querySelectorAll('*') scans", async () => {
  const { DOMParser } = await import("linkedom");
  const originalDomParser = globalThis.DOMParser;
  globalThis.DOMParser = DOMParser;
  try {
    const uddf = await import(
      await transpileToTemp("lib/parsers/uddf.ts", tempDir, cache)
    );
    const divesXml = Array.from({ length: 50 }, (_, idx) => `
      <dive id="dive-${idx}">
        <informationbeforedive>
          <datetime>2026-08-02T09:00:00</datetime>
          <divenumber>${idx + 1}</divenumber>
        </informationbeforedive>
        <samples>
          <waypoint><divetime>0</divetime><depth>0</depth><temperature>300.15</temperature></waypoint>
          <waypoint><divetime>600</divetime><depth>18.5</depth><temperature>299.15</temperature></waypoint>
        </samples>
      </dive>
    `).join("");
    const xml = `<uddf><gasdefinitions><mix id="air"><o2>0.21</o2><he>0</he></mix></gasdefinitions><profiledata>${divesXml}</profiledata></uddf>`;
    const parsed = uddf.readUddfLog(xml);
    assert.equal(parsed.length, 50);
    assert.equal(parsed[0].gasMixes[0]?.oxygenPercent, 21);
    assert.equal(parsed[49].maxDepthM, 18.5);
  } finally {
    globalThis.DOMParser = originalDomParser;
  }
});

test("readUddfLog matches mixed-case elements when lowercase siblings exist in the same document", async () => {
  const { DOMParser } = await import("linkedom");
  const originalDomParser = globalThis.DOMParser;
  globalThis.DOMParser = DOMParser;
  try {
    const uddf = await import(
      await transpileToTemp("lib/parsers/uddf.ts", tempDir, cache)
    );
    const xml = `
      <uddf>
        <profiledata>
          <dive id="lower">
            <informationbeforedive><datetime>2026-08-03T09:00:00</datetime></informationbeforedive>
            <informationafterdive><greatestdepth>14.2</greatestdepth></informationafterdive>
          </dive>
          <DIVE id="upper">
            <INFORMATIONBEFOREDIVE><DATETIME>2026-08-03T11:00:00</DATETIME></INFORMATIONBEFOREDIVE>
            <INFORMATIONAFTERDIVE><GREATESTDEPTH>22.8</GREATESTDEPTH></INFORMATIONAFTERDIVE>
          </DIVE>
        </profiledata>
      </uddf>
    `;
    const parsed = uddf.readUddfLog(xml);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].maxDepthM, 14.2);
    assert.equal(parsed[1].maxDepthM, 22.8);
  } finally {
    globalThis.DOMParser = originalDomParser;
  }
});
