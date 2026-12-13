import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

test("install caches hashed assets referenced by shell HTML", async () => {
  const listeners = new Map();
  const cached = new Set();
  const cache = {
    async put(request) {
      cached.add(typeof request === "string" ? request : request.url);
    },
  };
  const html =
    '<link rel="stylesheet" href="/assets/app-123.css">' +
    '<link rel="modulepreload" href="/assets/chunk-456.js">' +
    '<script src="/assets/app-789.js"></script>';
  const context = vm.createContext({
    caches: {
      async open() {
        return cache;
      },
      async keys() {
        return [];
      },
    },
    fetch: async (path) =>
      path === "/sqljs-provenance.json"
        ? new Response(JSON.stringify({ wasmPath: "/sql-wasm." + "a".repeat(64) + ".wasm" }), {
            headers: { "content-type": "application/json" },
          })
        :
      new Response(
        String(path).startsWith("/assets/") ? "asset" : html,
        {
          status: 200,
          headers: {
            "content-type": String(path).startsWith("/assets/")
              ? "application/javascript"
              : "text/html",
          },
        },
      ),
    Response,
    URL,
    Set,
    Error,
    Promise,
    self: {
      location: { origin: "https://divelog.example" },
      clients: { async claim() {} },
      async skipWaiting() {},
      addEventListener(type, listener) {
        listeners.set(type, listener);
      },
    },
  });
  vm.runInContext(await readFile("public/sw.js", "utf8"), context);

  let installPromise;
  listeners.get("install")({
    waitUntil(promise) {
      installPromise = promise;
    },
  });
  await installPromise;

  assert.ok(cached.has("/sql-wasm." + "a".repeat(64) + ".wasm"));
  assert.ok(cached.has("/android"));
  assert.ok(cached.has("/compose"));
  assert.ok(cached.has("/map"));
  assert.ok(cached.has("/catalog"));
  assert.ok(cached.has("/catalog/device-additions"));
  assert.ok(cached.has("/catalog/supplement"));
  assert.ok(cached.has("/maps/world-dive-map.svg"));
  assert.ok(cached.has("/maps/world-dive-map-light.svg"));
  assert.ok(cached.has("/maps/world-dive-map-detail.svg"));
  assert.ok(cached.has("/maps/world-dive-map-detail-light.svg"));
  assert.ok(cached.has("/assets/app-123.css"));
  assert.ok(cached.has("/assets/chunk-456.js"));
  assert.ok(cached.has("/assets/app-789.js"));
});

test("activating the new shell evicts stale caches without accessing saved logbook data", async () => {
  const listeners = new Map();
  const deleted = [];
  const context = vm.createContext({
    caches: {
      async keys() { return ["diveframe-shell-v18", "diveframe-shell-v19", "unrelated-cache"]; },
      async delete(name) { deleted.push(name); },
    },
    get indexedDB() { throw new Error("Shell activation must not access IndexedDB"); },
    Promise,
    self: {
      clients: { async claim() {} },
      addEventListener(type, listener) { listeners.set(type, listener); },
    },
  });
  vm.runInContext(await readFile("public/sw.js", "utf8"), context);
  let activation;
  listeners.get("activate")({ waitUntil(promise) { activation = promise; } });
  await activation;
  assert.deepEqual(deleted, ["diveframe-shell-v18"]);
});

test("failed install deletes the new cache without touching the prior cache", async () => {
  const listeners = new Map();
  const store = new Map([
    ["diveframe-shell-v18", new Set(["/"])],
  ]);
  const deleted = [];
  const html = '<script src="/assets/app-789.js"></script>';
  const context = vm.createContext({
    caches: {
      async open(name) {
        if (!store.has(name)) store.set(name, new Set());
        const entries = store.get(name);
        return {
          async put(request) {
            entries.add(typeof request === "string" ? request : request.url);
          },
          async match(request) {
            const key = typeof request === "string" ? request : request.url;
            return entries.has(key) ? new Response("ok", { status: 200 }) : undefined;
          },
        };
      },
      async keys() {
        return [...store.keys()];
      },
      async delete(name) {
        deleted.push(name);
        return store.delete(name);
      },
    },
    fetch: async (path) => {
      if (path === "/assets/app-789.js") {
        return new Response("missing", { status: 500 });
      }
      if (path === "/sqljs-provenance.json") {
        return new Response(JSON.stringify({ wasmPath: "/sql-wasm." + "a".repeat(64) + ".wasm" }), {
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(html, {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    },
    Response,
    URL,
    Set,
    Error,
    Promise,
    self: {
      location: { origin: "https://divelog.example" },
      clients: { async claim() {} },
      async skipWaiting() {},
      addEventListener(type, listener) {
        listeners.set(type, listener);
      },
    },
  });
  vm.runInContext(await readFile("public/sw.js", "utf8"), context);

  let installPromise;
  listeners.get("install")({
    waitUntil(promise) {
      installPromise = promise;
    },
  });
  await assert.rejects(installPromise, /Unable to cache app asset/);
  assert.deepEqual(deleted, ["diveframe-shell-v19"]);
  assert.equal(store.has("diveframe-shell-v19"), false);
  assert.equal(store.has("diveframe-shell-v18"), true);
});
