import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { typescriptUrl } from "./helpers/import-typescript.mjs";

const source = await readFile("lib/backup-crypto.ts", "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const backupCrypto = await import(
  `data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`
);

test("encrypts and decrypts a backup with a short numeric password", async () => {
  const plaintext = JSON.stringify({
    format: "diveframe-local-backup",
    privateDiveData: "22.36326, 114.29319",
  });
  const envelope = await backupCrypto.encryptBackupText(plaintext, "1234");
  assert.equal(
    backupCrypto.isEncryptedBackupEnvelope(envelope),
    true,
  );
  assert.notEqual(envelope.ciphertextBase64, plaintext);
  assert.equal(
    await backupCrypto.decryptBackupEnvelope(envelope, "1234"),
    plaintext,
  );
});

test("requires the password when opening an encrypted backup", async () => {
  const envelope = await backupCrypto.encryptBackupText("backup", "2468");
  await assert.rejects(
    backupCrypto.decryptBackupEnvelope(envelope),
    (error) => error.name === "BackupPasswordRequiredError",
  );
});

test("rejects an incorrect password or modified ciphertext", async () => {
  const envelope = await backupCrypto.encryptBackupText("backup", "2468");
  await assert.rejects(
    backupCrypto.decryptBackupEnvelope(envelope, "0000"),
    (error) => error.name === "BackupPasswordIncorrectError",
  );

  const altered = {
    ...envelope,
    ciphertextBase64: `${envelope.ciphertextBase64.slice(0, -4)}AAAA`,
  };
  await assert.rejects(
    backupCrypto.decryptBackupEnvelope(altered, "2468"),
    (error) => error.name === "BackupPasswordIncorrectError",
  );
});

test("rejects an encrypted envelope with an excessive KDF work factor", async () => {
  const envelope = await backupCrypto.encryptBackupText("backup", "2468");
  envelope.encryption.iterations = 20_000_000;
  assert.equal(backupCrypto.isEncryptedBackupEnvelope(envelope), false);
});

test("current v5 backups round-trip dive samples, per-dive GPS preference and memos", async () => {
  // Exercise the real serializer, integrity check, decoding and validation;
  // substitute only the IndexedDB boundary with a synthetic current save.
  const empty = Object.fromEntries(["dives", "sourceRecords", "siteContributions", "composerSettings", "composerPresets", "attachments", "backgrounds", "brandingAssets", "appPreferences", "rawDiveRecords", "deviceCheckpoints", "trips", "supplementaryCatalog", "diveMemos", "diveMergeGroups"].map((name) => [name, []]));
  const now = "2026-09-05T12:00:00.000Z";
  const snapshot = { ...empty,
    dives: [{ id: "fixture-dive", importedAt: now, photoCount: 0, sources: ["subsurface"], diveDate: "2026-09-05 10:00:00", timeProvenance: { version: 1, storedValue: "2026-09-05 10:00:00", original: "2026-09-05 10:00:00", source: "subsurface", basis: "local_unverified", precision: "datetime" }, site: "Source site", userSite: "Edited site", gpsEntryLat: 1, gpsEntryLng: 2, userGpsLat: 3, userGpsLng: 4, exportGpsPreference: "user", buddy: "Saved buddy", notes: "Saved notes", samples: [{ elapsedSeconds: 0, depthM: 2, temperatureC: 24, pressuresBar: [200, null] }, { elapsedSeconds: 10, depthM: 8, pressuresBar: [190, 170] }] }, { id: "legacy-v12-dive", importedAt: now, photoCount: 0, sources: ["uddf", "fit"], diveDate: "2026-09-05 00:00:00", notes: "Existing saved data without provenance" }],
    diveMemos: [{ id: "fixture-memo", heading: "Dive memo", date: "2026-09-05", hour: 10, minute: 0, meridiem: "AM", siteName: "Memo site", lat: 3, lng: 4, buddies: "Memo buddy", notes: "Memo notes", createdAt: now, updatedAt: now }],
  };
  const storage = `export async function exportLocalBackupSnapshot() { return ${JSON.stringify(snapshot)}; }
    export async function importLocalBackupSnapshot() { throw new Error("Unexpected write during backup preview"); }`;
  const storageUrl = `data:text/javascript;base64,${Buffer.from(storage).toString("base64")}`;
  let javascript = ts.transpileModule(await readFile("lib/app-backup.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  javascript = javascript.replaceAll('from "./indexed-db"', `from "${storageUrl}"`);
  for (const path of ["backup-crypto", "backup-record-validation"]) javascript = javascript.replaceAll(`from "./${path}"`, `from "${await typescriptUrl(`lib/${path}.ts`)}"`);
  const backup = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);
  for (const password of [undefined, "2468"]) {
    const exported = await backup.createLocalAppBackup(password);
    if (!password) assert.equal(JSON.parse(await exported.blob.text()).version, 5);
    const preview = await backup.previewLocalAppBackup(new File([exported.blob], "current-save.json"), password);
    assert.equal(preview.integrity, "verified");
    assert.deepEqual(preview.snapshot, snapshot);
  }
});

test("backup merge rejects overlapping groups before writing and permits valid replacements", async (context) => {
  const { createLocalAppBackup, previewLocalAppBackup, restorePreparedAppBackup } =
    await import(await typescriptUrl("lib/app-backup.ts"));
  const { ALL_STORE_NAMES } = await import(await typescriptUrl("lib/store-manifest.ts"));
  const now = "2026-09-05T12:00:00Z";
  const dives = Array.from({ length: 4 }, (_, index) => ({
    id: `dive-${index}`,
    diveDate: `2026-09-05 10:${String(index * 11).padStart(2, "0")}:00`,
    importedAt: now,
    photoCount: 0,
    sources: ["subsurface"],
    durationSeconds: 600,
    maxDepthM: 10,
  }));
  function group(id, members) {
    return {
      id,
      createdAt: now,
      updatedAt: now,
      memberDiveIds: members.map((dive) => dive.id),
      memberRevision: members.map((dive) => ({
        diveId: dive.id,
        diveDate: dive.diveDate,
        importedAt: dive.importedAt,
        durationSeconds: dive.durationSeconds,
        maxDepthM: dive.maxDepthM,
      })),
    };
  }
  const local = group("local", dives.slice(0, 2));
  const overlapping = group("incoming", dives.slice(0, 2));
  const disjoint = group("incoming", dives.slice(2));
  const sameIdReplacement = group("local", dives.slice(2));
  let stores;
  let writes = 0;
  let aborts = 0;

  function setDevice(groups) {
    stores = new Map(ALL_STORE_NAMES.map((name) => {
      const records = name === "dives" ? dives : name === "diveMergeGroups" ? groups : [];
      return [name, new Map(records.map((record) => [record.id, record]))];
    }));
    writes = 0;
    aborts = 0;
  }

  function request(result) {
    const operation = { result };
    queueMicrotask(() => operation.onsuccess());
    return operation;
  }

  // Substitute the storage boundary and count writes when they are queued.
  const originalIndexedDB = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open: () => request({
        transaction() {
          let aborted = false;
          const transaction = {
            abort() {
              aborted = true;
              aborts += 1;
            },
            objectStore(name) {
              const store = stores.get(name);
              return {
                getAll: () => request([...store.values()]),
                put(record) {
                  writes += 1;
                  store.set(record.key ?? record.id, record);
                },
                clear() {
                  writes += 1;
                  store.clear();
                },
              };
            },
          };
          setImmediate(() => {
            if (aborted) transaction.onabort?.();
            else transaction.oncomplete?.();
          });
          return transaction;
        },
      }),
    },
  });
  context.after(() => {
    if (originalIndexedDB) Object.defineProperty(globalThis, "indexedDB", originalIndexedDB);
    else delete globalThis.indexedDB;
  });
  context.mock.method(globalThis, "BroadcastChannel", function () {
    return { postMessage() {} };
  });

  async function previewFrom(incoming) {
    setDevice(incoming);
    const { blob } = await createLocalAppBackup();
    setDevice([local]);
    return previewLocalAppBackup(new File([blob], "merge-groups.json"));
  }

  const conflict = await previewFrom([overlapping]);
  await assert.rejects(restorePreparedAppBackup(conflict, "merge"), {
    name: "BackupMergeGroupConflictError",
  });
  assert.equal(aborts, 1);
  assert.equal(writes, 0);
  assert.deepEqual([...stores.get("diveMergeGroups").values()], [local]);

  const separateGroups = await previewFrom([disjoint]);
  await restorePreparedAppBackup(separateGroups, "merge");
  assert.deepEqual([...stores.get("diveMergeGroups").values()], [local, disjoint]);

  const overwrite = await previewFrom([sameIdReplacement, overlapping]);
  await restorePreparedAppBackup(overwrite, "merge");
  assert.deepEqual([...stores.get("diveMergeGroups").values()], [sameIdReplacement, overlapping]);

  for (const mode of ["replace", "replace-dives"]) {
    const replacement = await previewFrom([overlapping]);
    await restorePreparedAppBackup(replacement, mode);
    assert.deepEqual([...stores.get("diveMergeGroups").values()], [overlapping]);
  }
});
