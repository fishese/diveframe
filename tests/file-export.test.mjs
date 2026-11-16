import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

// Exercise the production implementation; only the Capacitor boundary is substituted.
const calls = [];
let native = false;
let writeError = null;
let finishError = null;
let shareError = null;
const plugin = {
  async beginFile(options) { calls.push(["begin", options]); return { token: "token", fileName: options.fileName, location: "Downloads" }; },
  async writeChunk(options) { calls.push(["write", options]); if (writeError) throw writeError; return { bytesWritten: Buffer.from(options.dataBase64, "base64").length }; },
  async finishFile(options) { calls.push(["finish", options]); if (finishError) throw finishError; return { saved: true, fileName: "metadata.json", uri: "content://synthetic/export", location: "Downloads", shareable: true }; },
  async abortFile(options) { calls.push(["abort", options]); return { aborted: true }; },
  async shareFile(options) { calls.push(["share", options]); if (shareError) throw shareError; return { shared: true }; },
};
const boundaryKey = Symbol.for("diveframe.synthetic.file-export.test");
globalThis[boundaryKey] = { Capacitor: { getPlatform: () => native ? "android" : "web", isPluginAvailable: () => native }, registerPlugin: () => plugin };
const source = await readFile(new URL("../lib/file-export.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replace(/import \{ Capacitor, registerPlugin \} from "@capacitor\/core";/u, 'const { Capacitor, registerPlugin } = globalThis[Symbol.for("diveframe.synthetic.file-export.test")];');
const { saveExportFile, shareAfterExport } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);

function reset() { calls.length = 0; native = false; writeError = null; finishError = null; shareError = null; }
function globals(values) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  return () => {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  };
}
class SyntheticFileReader {
  readAsDataURL(blob) {
    blob.arrayBuffer().then((data) => {
      this.result = `data:application/json;base64,${Buffer.from(data).toString("base64")}`;
      this.onload();
    });
  }
}

test("browser export downloads the UTF-8 blob and share dismissal leaves the saved result intact", async () => {
  reset();
  const anchors = [];
  const revoked = [];
  let shared;
  const restore = globals({
    document: { createElement: (tag) => { assert.equal(tag, "a"); const anchor = { click() { this.clicked = true; } }; anchors.push(anchor); return anchor; } },
    URL: { createObjectURL: () => "blob:synthetic", revokeObjectURL: (url) => revoked.push(url) },
    setTimeout: (callback) => { callback(); return 1; },
    navigator: { canShare: () => true, share: async (payload) => { shared = payload; throw new DOMException("Cancelled", "AbortError"); } },
  });
  try {
    const blob = new Blob(['{"site":"清水"}'], { type: "application/json" });
    const saved = await saveExportFile(blob, "metadata.json", "application/json");
    assert.deepEqual(saved, { target: "browser", fileName: "metadata.json" });
    assert.equal(anchors[0].download, "metadata.json");
    assert.equal(anchors[0].clicked, true);
    assert.deepEqual(revoked, ["blob:synthetic"]);
    assert.equal(await shareAfterExport(saved, blob, "metadata.json", "application/json", "Metadata"), false);
    assert.equal(await shared.files[0].text(), '{"site":"清水"}');
    assert.deepEqual(saved, { target: "browser", fileName: "metadata.json" });
    assert.deepEqual(calls, []);
  } finally { restore(); }
});

test("unsupported browser sharing returns false after successful download", async () => {
  reset();
  const restore = globals({ navigator: { canShare: () => false, share: async () => { throw new Error("must not open"); } } });
  try {
    assert.equal(await shareAfterExport({ target: "browser", fileName: "metadata.json" }, new Blob(["{}"]), "metadata.json", "application/json"), false);
  } finally { restore(); }
});

test("native export writes chunks before finishing; dismissed share never aborts the saved file", async () => {
  reset(); native = true;
  const restore = globals({ FileReader: SyntheticFileReader });
  try {
    const contents = "清水" + "x".repeat(512 * 1024);
    const blob = new Blob([contents], { type: "application/json" });
    const saved = await saveExportFile(blob, "metadata.json");
    assert.equal(saved.target, "device");
    assert.deepEqual(calls.map(([name]) => name), ["begin", "write", "write", "finish"]);
    assert.equal(Buffer.concat(calls.filter(([name]) => name === "write").map(([, args]) => Buffer.from(args.dataBase64, "base64"))).toString("utf8"), contents);
    shareError = new Error("Share sheet dismissed");
    assert.equal(await shareAfterExport(saved, blob, "metadata.json", "application/json"), false);
    assert.ok(!calls.some(([name]) => name === "abort"));
    assert.equal(saved.uri, "content://synthetic/export");
  } finally { restore(); }
});

test("native write and finish failures abort incomplete output and preserve the original error", async () => {
  const restore = globals({ FileReader: SyntheticFileReader });
  try {
    for (const stage of ["write", "finish"]) {
      reset(); native = true;
      const error = new Error(`synthetic ${stage} failure`);
      if (stage === "write") writeError = error;
      else finishError = error;
      await assert.rejects(saveExportFile(new Blob(["{}"]), "metadata.json", "application/json"), (actual) => actual === error);
      assert.deepEqual(calls.at(-1), ["abort", { token: "token" }]);
      assert.ok(!calls.some(([name]) => name === "share"));
      if (stage === "write") assert.ok(!calls.some(([name]) => name === "finish"));
    }
  } finally { restore(); }
});

test("native share success returns true with the saved URI and requested MIME type", async () => {
  reset(); native = true;
  const saved = { target: "device", fileName: "metadata.json", location: "Downloads", uri: "content://synthetic/export", shareable: true };
  assert.equal(await shareAfterExport(saved, new Blob(["{}"]), "metadata.json", "application/json", "Metadata"), true);
  assert.deepEqual(calls, [["share", { uri: saved.uri, mimeType: "application/json", title: "Metadata" }]]);
});
