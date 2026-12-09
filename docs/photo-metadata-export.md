# Photo metadata export v1

The selected-dives action exports one offline UTF-8 JSON file, including for a
single selection. It is a read-only projection and needs no profile samples.
The review dialog shows omissions and time uncertainty before saving. Browser
and PWA use the existing download helper. Android saves to Downloads on Android
10 or later, or to an app folder on Android 7–9, and offers sharing in both cases.
A dismissed share sheet does not undo a successful save.

## Contract

`format` is `diveframe.photo-metadata`, `version` is `1`, `exported_at` is the
export UTC instant, and `generator` is `{ "name": "DiveFrame" }`. `dives` is
deduplicated and ordered by ID for reproducibility. **Array order has no
chronological or matching meaning.** The filename uses the export date in UTC.

Each record contains:

| Field | Meaning |
| --- | --- |
| `id` | Canonical dive ID, or `merge:<group UUID>` |
| `number` | Non-negative integer or null; zero is valid |
| `member_dive_ids` | Only on merged presentations; underlying canonical IDs |
| `start` | Time object described below, or null |
| `duration_seconds` | Positive finite duration or null |
| `site.name` | User site, imported site, or null |
| `site.gps` | Valid WGS84 pair rounded to six decimals, or null |
| `buddies` | Names array; empty if absent, null if excluded |
| `max_depth_m` | Non-negative finite metres, or null if absent/excluded |
| `description_language` | `en`, `zh-Hant`, or `ja` |
| `description` | Single-line Unicode text; missing parts omitted |

The time object always contains `basis`, `local`, `utc`, and
`utc_offset_minutes`. `local_unverified` supplies a candidate wall clock only;
`utc` supplies a confirmed instant with local time and local offset null;
`offset_aware` supplies original local components, UTC instant and the original
numeric local-minus-UTC offset. `unknown` sets all three value fields to null.
Date-only or unusable missing dates give `start: null`. There is no raw or
`recorded` field. No timezone is inferred from source lists, stored suffixes,
GPS, or the current device timezone. See the [timestamp audit](photo-metadata-timestamp-audit.md).

The review dialog defaults to using the displayed logbook clock for unresolved
individual dives as `local_unverified`, with a warning and an option to disable
the assumption. This is user-directed, not source provenance: the displayed
clock uses the current device timezone for strings with offsets, and historical
midnight may have been fabricated. Known UTC and offset-aware records retain
their evidence. Editing a dive's date and time saves a user-provided local clock,
which survives reimport; neither operation claims a geographic timezone.

Merged sessions inspect every member. This version conservatively requires
verified UTC/offset-aware instants and positive member durations to recompute
the earliest start and latest end, including gaps. Unverified local members,
missing members, or stale groups yield unresolved start and null duration.
The existing presentation's device-local clock-span calculation is never used
as proof. Unmerging and merging again can change the group ID; member IDs help
correlation but do not promise identity across canonical-ID promotions.

GPS selection reuses `resolvePreferredDiveCoordinates`: valid explicitly
preferred user GPS, computer entry, computer exit, then saved user GPS.
`source` is `computer` or `user`; `origin` distinguishes `computer_entry`,
`computer_exit`, or the recorded user source. When a valid user pair exists,
`user_preference_enabled` reports the separate explicit preference. A catalogue
origin alone does not enable it. No catalogue lookup or geocoding occurs here.
GPS describes an approximate site/entry location, not an underwater photo position.

Warnings are review information returned alongside the document by the pure
builder, not extra interchange fields. Unknown records are retained for manual
assignment. The payload excludes notes, samples, pressures, attachments and
backup data. Excluding buddies/depth also removes their description text.
Description feet affect text only; numeric depth remains metres.

## Synthetic example

```json
{
  "format": "diveframe.photo-metadata",
  "version": 1,
  "exported_at": "2026-11-16T04:00:00.000Z",
  "generator": { "name": "DiveFrame" },
  "dives": [{
    "id": "example-214",
    "number": 214,
    "start": {
      "basis": "offset_aware",
      "local": "2026-10-30T10:00:00",
      "utc": "2026-10-30T01:00:00Z",
      "utc_offset_minutes": 540
    },
    "duration_seconds": 3120,
    "site": { "name": "Example Reef", "gps": null },
    "buddies": ["Ken"],
    "max_depth_m": 24.3,
    "description_language": "en",
    "description": "Dive #214 · Example Reef · Buddy: Ken · Max depth: 24.3 m"
  }]
}
```

## Consumer responsibilities and deferred work

The future standalone editor must confirm timezones for UTC dives before
comparing them with camera wall clocks, distinguish camera clock error from
timezone offset, and permit manual matching for unresolved records. Photo
loading, matching, EXIF/XMP writing, renaming, and metadata read-back are outside
DiveFrame. Unicode descriptions should be handled with an appropriate Unicode
metadata field by that editor, not assumed safe in legacy EXIF ImageDescription.

Physical Android checks remain necessary: offline export, system Back while the
dialog is open, saved Downloads file, native sharing and cancellation, and
UTF-8 read-back in a receiving app. Automated bridge mocks cannot certify these.

## Implementation verification — 2026-11-16

- `npm test`: web build and TypeScript passed; 320 tests passed, 3 optional
  personal-fixture tests skipped, zero failures. Fixture environment variables
  were removed for this run.
- Focused exporter/importer/backup/save-share/UI tests: 41 passed in each of
  `TZ=Asia/Hong_Kong` and `TZ=America/Los_Angeles`, zero skips/failures.
- ESLint passed with private documentation directories explicitly excluded.
- `npm run native:sync` passed. One sandboxed rerun skipped every prerender
  route and correctly refused to copy assets; an unsandboxed rerun produced
  all 12 static routes and synchronized successfully.
- Local unsigned `assembleRelease` and `assemblePreview` compiled the native
  timezone bridge and packaged the shared assets. No signing or publication was
  performed. Android SDK/Gradle deprecation warnings remain tooling warnings.
- UI tests include actual React static rendering in all three languages;
  save/share tests mock platform boundaries. They do not replace physical
  Android or interactive browser testing.

Implementation files: `lib/photo-metadata-export.ts` (pure projection),
`lib/dive-time-provenance.ts` (strict time resolution), the four file importers,
BLE normalizer/persistence/native bridge, `lib/indexed-db.ts` (date ownership),
`app/components/PhotoMetadataExportDialog.tsx`, the existing selected-dives
actions, styles and three translation dictionaries. Tests are registered in
`package.json`; backup preservation coverage extends the current format-5 test.
