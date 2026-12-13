import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function loadSession(overrides = {}) {
  const source = await readFile("lib/ble-import-session.ts", "utf8");
  let javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const stubs = {
    "./ble-persist":
      "data:text/javascript,export function deviceCheckpointId(d,s){return d+'\\0'+s.toUpperCase()}export function buildDeviceCheckpoint(){return null}export async function prepareBlePersistFromDownload(){return{dives:[],rawRecords:[],checkpoint:null,failedParseCount:0}}export async function prepareBlePersistFromCapturedDive(){return{dives:[],rawRecords:[],checkpoint:null,failedParseCount:0,diveDate:null}}",
    "./dive-computer-capability":
      "data:text/javascript,export const diveComputerCapability={isAvailable:()=>false,downloadDives:async()=>({cancelled:true,diveCount:0}),addListener:async()=>({remove:async()=>{}})}",
    "./indexed-db":
      "data:text/javascript,export async function getLocalDeviceCheckpoint(){return null}export async function clearLocalDeviceCheckpoint(){}export async function persistBleImport(){return{diveCount:0,newCount:0,alreadyPresentCount:0,checkpointAdvanced:false}}",
    ...overrides,
  };
  for (const [specifier, url] of Object.entries(stubs)) {
    javascript = javascript.replaceAll(
      new RegExp(
        `from\\s+["']${specifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`,
        "g",
      ),
      `from "${url}"`,
    );
  }
  return import(
    `data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`
  );
}

const session = await loadSession();

test("nativeLimitForQuantity maps Last N, Last 200, and Full", () => {
  assert.equal(session.nativeLimitForQuantity({ kind: "last-n", n: 15 }), 15);
  assert.equal(session.nativeLimitForQuantity({ kind: "last-n", n: 0 }), 1);
  assert.equal(session.nativeLimitForQuantity({ kind: "last-n", n: 999 }), 200);
  assert.equal(session.nativeLimitForQuantity({ kind: "last-200" }), 200);
  assert.equal(session.nativeLimitForQuantity({ kind: "full" }), 0);
});

test("checkpoint id stays descriptor + serial without account ids", () => {
  assert.equal(
    session.checkpointIdForDevice("Perdix 2", "a8e705bd"),
    "Perdix 2\u0000A8E705BD",
  );
});

test("summarizeNewDiveDates returns earliest and latest among valid dates", () => {
  assert.deepEqual(
    session.summarizeNewDiveDates([
      "2024-06-02T10:00:00",
      null,
      "2024-05-01T08:00:00",
      "2024-06-02T18:00:00",
      "",
    ]),
    {
      earliest: "2024-05-01T08:00:00",
      latest: "2024-06-02T18:00:00",
    },
  );
  assert.deepEqual(session.summarizeNewDiveDates([]), {
    earliest: null,
    latest: null,
  });
});

test("formatBleDiveStamp uses yyyy-mm-dd hh:mm without a T separator", () => {
  assert.equal(
    session.formatBleDiveStamp("2026-03-17T09:14:36"),
    "2026-03-17 09:14",
  );
  assert.equal(
    session.formatBleDiveStamp("2026-06-13 10:49:59"),
    "2026-06-13 10:49",
  );
});

test("streaming storage failures reject without advancing the checkpoint", async () => {
  globalThis.__bleCheckpointWrites = 0;
  const failingSession = await loadSession({
    "./ble-persist":
      "data:text/javascript,export function deviceCheckpointId(d,s){return d+'\\0'+s.toUpperCase()}export function buildDeviceCheckpoint(){return{id:'checkpoint'}}export async function prepareBlePersistFromDownload(){return{dives:[],rawRecords:[],checkpoint:null,failedParseCount:0}}export async function prepareBlePersistFromCapturedDive(){return{dives:[{id:'dive-1'}],rawRecords:[],checkpoint:null,failedParseCount:0,diveDate:'2026-08-09T10:00:00'}}",
    "./dive-computer-capability":
      "data:text/javascript,let capture;export const diveComputerCapability={isAvailable:()=>true,addListener:async(_event,listener)=>{capture=listener;return{remove:async()=>{}}},downloadDives:async()=>{capture({dataBase64:'AA==',fingerprintHex:'AA',product:'Perdix',serialHex:'01'});return{cancelled:false,diveCount:1,dives:[],product:'Perdix',serialHex:'01',newestFingerprintHex:'AA'}}}",
    "./indexed-db":
      "data:text/javascript,export async function getLocalDeviceCheckpoint(){return null}export async function clearLocalDeviceCheckpoint(){}export async function persistBleImport(payload){if(payload.checkpoint){globalThis.__bleCheckpointWrites+=1;return{diveCount:0,newCount:0,alreadyPresentCount:0,checkpointAdvanced:true}}throw new Error('quota exceeded')}",
  });
  await assert.rejects(
    failingSession.runBleImportSession({
      intent: "history",
      quantity: { kind: "last-n", n: 1 },
    }),
    /quota exceeded/,
  );
  assert.equal(globalThis.__bleCheckpointWrites, 0);
  delete globalThis.__bleCheckpointWrites;
});

test("passes omitDivesInResult and awaits persistChain cleanly if downloadDives rejects", async () => {
  let receivedOptions = null;
  let persistSettled = false;
  const rejectedSession = await loadSession({
    "./ble-persist":
      "data:text/javascript,export function deviceCheckpointId(d,s){return d+'\\0'+s.toUpperCase()}export function buildDeviceCheckpoint(){return null}export async function prepareBlePersistFromDownload(){return{dives:[],rawRecords:[],checkpoint:null,failedParseCount:0}}export async function prepareBlePersistFromCapturedDive(){return{dives:[{id:'dive-1'}],rawRecords:[],checkpoint:null,failedParseCount:0,diveDate:'2026-08-09T10:00:00'}}",
    "./dive-computer-capability":
      "data:text/javascript,let capture;export const diveComputerCapability={isAvailable:()=>true,addListener:async(_e,l)=>{capture=l;return{remove:async()=>{}}},downloadDives:async(opts)=>{globalThis.__bleOpts=opts;capture({dataBase64:'AA==',fingerprintHex:'AA',product:'Perdix',serialHex:'01'});throw new Error('link dropped');}}",
    "./indexed-db":
      "data:text/javascript,export async function getLocalDeviceCheckpoint(){return null}export async function clearLocalDeviceCheckpoint(){}export async function persistBleImport(){await new Promise((r)=>setTimeout(r,20));globalThis.__bleSettled=true;return{diveCount:1,newCount:1,alreadyPresentCount:0,checkpointAdvanced:false}}",
  });
  await assert.rejects(
    rejectedSession.runBleImportSession({
      intent: "history",
      quantity: { kind: "last-n", n: 1 },
    }),
    /link dropped/,
  );
  receivedOptions = globalThis.__bleOpts;
  persistSettled = Boolean(globalThis.__bleSettled);
  delete globalThis.__bleOpts;
  delete globalThis.__bleSettled;
  assert.equal(receivedOptions?.omitDivesInResult, true);
  assert.equal(persistSettled, true);
});

test("non-zero download status rejects without advancing the checkpoint", async () => {
  globalThis.__bleCheckpointWrites = 0;
  const erroredSession = await loadSession({
    "./ble-persist":
      "data:text/javascript,export function deviceCheckpointId(d,s){return d+'\\0'+s.toUpperCase()}export function buildDeviceCheckpoint(){return{id:'checkpoint'}}export async function prepareBlePersistFromDownload(){return{dives:[],rawRecords:[],checkpoint:null,failedParseCount:0}}export async function prepareBlePersistFromCapturedDive(){return{dives:[{id:'dive-1'}],rawRecords:[],checkpoint:null,failedParseCount:0,diveDate:'2026-08-09T10:00:00'}}",
    "./dive-computer-capability":
      "data:text/javascript,let capture;export const diveComputerCapability={isAvailable:()=>true,addListener:async(_event,listener)=>{capture=listener;return{remove:async()=>{}}},downloadDives:async()=>{capture({dataBase64:'AA==',fingerprintHex:'AA',product:'Perdix',serialHex:'01'});return{status:-3,message:'Out of memory',cancelled:false,diveCount:1,dives:[],product:'Perdix',serialHex:'01',newestFingerprintHex:'AA'}}}",
    "./indexed-db":
      "data:text/javascript,export async function getLocalDeviceCheckpoint(){return null}export async function clearLocalDeviceCheckpoint(){}export async function persistBleImport(payload){if(payload.checkpoint){globalThis.__bleCheckpointWrites+=1;return{diveCount:0,newCount:0,alreadyPresentCount:0,checkpointAdvanced:true}}return{diveCount:1,newCount:1,alreadyPresentCount:0,checkpointAdvanced:false}}",
  });
  await assert.rejects(
    erroredSession.runBleImportSession({
      intent: "history",
      quantity: { kind: "last-n", n: 1 },
    }),
    /Out of memory/,
  );
  assert.equal(globalThis.__bleCheckpointWrites, 0);
  delete globalThis.__bleCheckpointWrites;
});

test("parse failures do not advance the checkpoint on a zero-status download", async () => {
  globalThis.__bleCheckpointWrites = 0;
  const parseFailedSession = await loadSession({
    "./ble-persist":
      "data:text/javascript,export function deviceCheckpointId(d,s){return d+'\\0'+s.toUpperCase()}export function buildDeviceCheckpoint(){return{id:'checkpoint'}}export async function prepareBlePersistFromDownload(){return{dives:[],rawRecords:[],checkpoint:null,failedParseCount:0}}export async function prepareBlePersistFromCapturedDive(){return{dives:[],rawRecords:[],checkpoint:null,failedParseCount:1,diveDate:null}}",
    "./dive-computer-capability":
      "data:text/javascript,let capture;export const diveComputerCapability={isAvailable:()=>true,addListener:async(_event,listener)=>{capture=listener;return{remove:async()=>{}}},downloadDives:async()=>{capture({dataBase64:'AA==',fingerprintHex:'AA',product:'Perdix',serialHex:'01'});return{status:0,message:'Success',cancelled:false,diveCount:1,dives:[],product:'Perdix',serialHex:'01',newestFingerprintHex:'AA'}}}",
    "./indexed-db":
      "data:text/javascript,export async function getLocalDeviceCheckpoint(){return null}export async function clearLocalDeviceCheckpoint(){}export async function persistBleImport(payload){if(payload.checkpoint){globalThis.__bleCheckpointWrites+=1;return{diveCount:0,newCount:0,alreadyPresentCount:0,checkpointAdvanced:true}}return{diveCount:0,newCount:0,alreadyPresentCount:0,checkpointAdvanced:false}}",
  });
  const result = await parseFailedSession.runBleImportSession({
    intent: "new",
  });
  assert.equal(result.failedParseCount, 1);
  assert.equal(result.checkpointAdvanced, false);
  assert.equal(globalThis.__bleCheckpointWrites, 0);
  delete globalThis.__bleCheckpointWrites;
});
