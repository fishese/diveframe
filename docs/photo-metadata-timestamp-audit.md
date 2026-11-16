# Photo metadata timestamp audit

Verified 2026-11-16 against this repository's importer/native source and generated,
in-memory test records. No personal dive files, databases, BLE captures, ignored
fixtures, signing material, or live saved logbook were inspected. Consequently this
audit proves the tested code paths, not the timestamp conventions of every vendor
export or of the user's historical records.

## Source matrix

Values below are synthetic. “Local” means a candidate clock, never a confirmed
geographic timezone. A known UTC instant does not establish a dive-site offset.

| Source input | Stored `diveDate` on new import | Candidate local | UTC instant | Evidence/confidence |
| --- | --- | --- | --- | --- |
| FIT `session.start_time` = epoch corresponding to `2026-10-30T23:45:00Z` | `2026-10-30 23:45:00.000` | Unknown | `2026-10-30T23:45:00Z` | Verified real FIT binary decoding with installed `fit-file-parser`; new record proof is `utc`. |
| FIT activity `local_timestamp` = `2026-10-31T08:55:00` clock components | Not used for dive start | Unknown | Not inferred from this field | The decoder also wraps this distinct local-clock field in a `Date`. That alone does not make it UTC evidence. The importer selects session `start_time`, session `timestamp`, or the first record's `timestamp` only. |
| Subsurface `date="2026-03-08" time="02:30:00"` | `2026-03-08 02:30:00` | `2026-03-08T02:30:00` | Unknown | Explicit XML clock retained as `local_unverified`; even a clock nonexistent in Los Angeles remains an unverified clock, without DST normalization. |
| Subsurface `date="2026-10-30"`, missing time | `2026-10-30` | None | None | Verified date precision; future imports no longer fabricate midnight. Export start is null. |
| UDDF `2026-10-30T10:00:00` | `2026-10-30 10:00:00` | `2026-10-30T10:00:00` | Unknown | `local_unverified`, source text retained. |
| UDDF `2026-10-30T10:00:00Z` | `2026-10-30 10:00:00` | Unknown | `2026-10-30T10:00:00Z` | `utc`, original explicit UTC marker retained in proof. Site offset remains null. |
| UDDF `2026-10-30T10:00:00+09:00` | `2026-10-30 10:00:00` | `2026-10-30T10:00:00` | `2026-10-30T01:00:00Z` | `offset_aware`, original numeric offset retained. |
| UDDF `2026-10-30` | `2026-10-30` | None | None | Date precision retained; no fabricated midnight. |
| Shearwater Cloud `DiveDate` = `2026-10-30T10:00:00Z` or naive text | Unchanged source text | Unknown | Unknown | Copying is tested with generated SQL. Vendor convention is unverified; even a suffix does not upgrade this path from `unknown`. |
| BLE decoded `datetime="2026-10-30T10:00:00"`, absent timezone / `DC_TIMEZONE_NONE` | Unchanged decoded text | Unknown | Unknown | `unknown`; decoder's use of `gmtime` does not independently prove that stored ticks represented UTC. |
| BLE same decoded text, native `datetimeTimezoneOffsetSeconds=32400` | Unchanged decoded text | `2026-10-30T10:00:00` | `2026-10-30T01:00:00Z` | `offset_aware`, explicitly supplied decoder offset survives native → JS → preview → persistence. Mapping tested synthetically; physical device validation remains separate. |
| Existing save without valid bound proof, any `sources[]` or date suffix | Unchanged | Unknown | Unknown | No retroactive inference. Historical offset/date-only evidence may already be lost. |

All supported file importer entry points were inspected:
[`fit.ts`](../lib/parsers/fit.ts), [`subsurface.ts`](../lib/parsers/subsurface.ts),
[`uddf.ts`](../lib/parsers/uddf.ts), and
[`shearwater.ts`](../lib/parsers/shearwater.ts). FIT `dateValue` now accepts a valid
decoder `Date` or an explicitly zoned string, avoiding handset-dependent parsing
of a naive string. No offset is derived from FIT activity `local_timestamp`.

## Native BLE findings

The library version is pinned by
[`libdivecomputer.pin`](../android/app/src/main/cpp/libdivecomputer.pin) to commit
`8e564eb5cf9fb4318af3d540895abb916e1809b0`.
The pinned public
[`datetime.h`](https://github.com/libdivecomputer/libdivecomputer/blob/8e564eb5cf9fb4318af3d540895abb916e1809b0/include/libdivecomputer/datetime.h)
defines `DC_TIMEZONE_NONE` as `INT_MIN`; timezone offsets use seconds east of UTC.
The pinned
[`shearwater_predator_parser_get_datetime`](https://github.com/libdivecomputer/libdivecomputer/blob/8e564eb5cf9fb4318af3d540895abb916e1809b0/src/shearwater_predator_parser.c)
decomposes the stored ticks using `dc_datetime_gmtime`. It supplies a timezone only
for Teric logs version 9 or later with the relevant header, using the stored
minute offset plus the DST flag. Other paths return `DC_TIMEZONE_NONE`.

Before this change,
[`diveframe_dc.c`](../android/app/src/main/cpp/diveframe_dc.c) formatted only the
six date/time components and discarded `dt.timezone`. The bridge now initializes
the sentinel and forwards a non-sentinel offset separately, through
[`DiveComputerNative.java`](../android/app/src/main/java/cc/fishese/divelog/DiveComputerNative.java)
and [`DiveComputerPlugin.java`](../android/app/src/main/java/cc/fishese/divelog/DiveComputerPlugin.java).
Existing `datetime`/`diveDate` values stay unchanged. Java omits the sentinel field.
The normalizer accepts only integer, whole-minute offsets within ±14 hours;
missing, sentinel, out-of-range, or fractional-minute offsets remain unknown.
[`ble-dive-normalizer.ts`](../lib/ble-dive-normalizer.ts) builds record proof and
[`ble-persist.ts`](../lib/ble-persist.ts) retains it.

This is a source-level check plus synthetic bridge-contract tests, not a claim
that every Shearwater model or decoded dive carries timezone information.

## Additive record evidence and compatibility

[`dive-time-provenance.ts`](../lib/dive-time-provenance.ts) defines an optional
`timeProvenance` object:

```ts
{
  version: 1,
  storedValue: string | null,
  basis: 'utc' | 'offset_aware' | 'local_unverified' | 'unknown',
  original: string | null,
  source: string,
  precision: 'datetime' | 'date'
}
```

The evidence is bound to `storedValue === diveDate`. The resolver checks the
original and stored calendar/clock components, basis, source-text zone and
precision. Invalid calendar dates, invalid 24-hour clocks, invalid numeric
offsets, and the RFC-style unknown offset `-00:00` cannot become matching anchors.
It computes an instant using only UTC setters and the explicit source offset.
It does not run a naive timestamp through `new Date()`.

[`indexed-db.ts`](../lib/indexed-db.ts) keeps evidence from exactly the record
whose date wins an import or stored-dive merge. Matching clock components from a
different import do not transfer proof. In particular, a preferred Cloud import
can replace a UTC FIT date with an unknown Cloud date; the old FIT evidence is
then removed. A null incoming date does not overwrite an existing date's proof.
Hydration validates the binding and leaves old records unresolved. Reimporting a
nonpreferred source does not retroactively prove an existing canonical date.

IndexedDB remains schema 12 and app backups remain format 5. No store migration,
reset, historical date rewrite, or bulk provenance backfill is performed.
Backups already serialize full dive records, so the optional field round-trips
without a format change. Existing records lacking it remain accepted. Invalid
or stale evidence is ignored when hydrated/resolved, without discarding the
dive. Preservation tests use synthetic current saves containing samples, user
metadata and GPS preferences, both proof-bearing and legacy mixed-source dives,
and exercise the actual format-5 serializer, integrity validation and preview
decoder with plain and encrypted backups.

The photo exporter must call `resolveDiveTime` for every merged member. A
synthetic presentation's first member does not prove a shared timeline. Only
verified UTC/offset-aware instants can establish a merged elapsed clock span;
local/unknown mixtures must stay unresolved and have no authoritative merged
duration. Historical ambiguous records still export as sessions for manual
assignment.

## Verification

[`dive-time-provenance.test.mjs`](../tests/dive-time-provenance.test.mjs) generates
XML, a CRC-valid FIT binary and a Cloud SQL database in memory. It also exercises
BLE offset/sentinel mapping and the real canonical merge/hydration functions.
[`backup-crypto.test.mjs`](../tests/backup-crypto.test.mjs) covers current backup
preservation with and without the new field. None of these tests reads optional
personal fixtures.

The timestamp/importer and backup tests passed under both `TZ=Asia/Hong_Kong`
and `TZ=America/Los_Angeles`. Cases include UTC midnight rollover, 2026 Los
Angeles spring-forward gaps and fall-back repeats, valid and invalid leap days,
numeric offset validation, date-only precision and conflicting source merges.
The broader Los Angeles focused run included existing BLE, Subsurface export
and native contract tests (47 passed). Physical Android/device behavior and
historical vendor-specific conventions remain unverified where explicitly
marked unknown above.
