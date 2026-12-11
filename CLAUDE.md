# Surgery PG Buddy handoff

## Goal

Continue the Surgery-first ward board and discharge builder. The PG should be able to review source records, prepare drafts for several admissions, write the clinical course from documented events, and finish a Word summary with SR and consultant review. The app works independently of the hospital information system.

## Start here

| File | Role |
|---|---|
| index.html, ward-today.js | Personal ward board, daily UHID checks, pending tasks, dated order photos |
| surgery-summary.html, surgery-summary.js | Saved preparations by UHID, reviewed lab rows, editable summary, Word export |
| lab-pdf.js | Browser-side PDF parsing and proposed lab values |
| summary-writer.js | Narrative drafted from facts entered by the PG |
| surgery-master.js | Sanitised master derived from the supplied Surgery Word document |
| discharge-practice.html, discharge-practice.js, practice-cases.js | Three fictional admission-to-discharge exercises |
| team.html, firestore.rules, FIREBASE-SETUP.md | Invite-only team board. Firebase configuration is still pending |

Live pages:
- https://osmosis0415-a11y.github.io/surgery-ward-board/
- https://osmosis0415-a11y.github.io/surgery-ward-board/discharge-practice.html
- https://osmosis0415-a11y.github.io/surgery-ward-board/surgery-summary.html

## Next development task

Work on a separate branch from main. Improve the lab-to-draft workflow first. Keep the existing static site architecture and use fictional test PDFs. Reproduce a PDF with result text at a slightly different vertical position from its label and a unit wrapped onto the next line. Make PDF selection, extraction, review, and dated Word insertion work together. Improve the empty-result and unsupported-report messages. Include the smallest tests needed to demonstrate the fix. Use the existing practice cases instead of creating a competing demo.

Use the supplied Surgery master as the sole output layout. It carries the original page settings and tables. Check the Word output for 7-, 14-, and 30-day practice stays. Record the actual page count when Word rendering is available. A long case may need PG editing to fit front and back. Keep the take-home prescription from the SR separate from inpatient treatment. Leave uncertain or missing facts open for verification.

## Acceptance checks

1. DEMO-S07 opens with 2 source PDFs, DEMO-S14 with 3, and DEMO-S30 with 4.
2. Result candidates can be checked against the source. When both identifiers are available, mismatches block confirmation. Unknown, ambiguous, or scanned values remain open for manual review.
3. Confirmed lab rows retain collection date and units and appear in the matching table in date order.
4. Two saved preparation drafts can be reopened without mixing patients or losing confirmed rows.
5. The writer drafts only from recorded facts. A PG can review and edit the text before applying it.
6. Practice finalisation requires report review, a Word draft, simulated SR and consultant review, and the remaining checklist steps.
7. The final DOCX contains the original Surgery layout and fictional case values. Report whether Word pagination was actually checked.

Use no real patient records or credentials in the repository, fixtures, logs, commits, or PR. Leave Firebase configuration to the owner. Begin with a draft PR describing changes, tests, and remaining blockers.

## Known bugs to fix (audit patch)

Fix these verified bugs on the working branch and include minimal tests covering the fixes:

### P0 - Blocking
1. **`surgery-summary.js` (lines 300-319): Saving any draft with confirmed lab rows always fails (TDZ `ReferenceError`)**
   - **Cause:** Inside `#save-summary` `onclick`, `const key = patientKey(fields)` (line 307) shadows the outer `key()` normalizer (line 152). Calling `key(importedFor)` on line 302 throws `ReferenceError: Cannot access 'key' before initialization` whenever `series.length > 0`, which is swallowed by `catch` as `"Could not save the draft in this browser."`.
   - **Patch:** Rename the local variable on lines 307-317 (e.g. `draftKey = patientKey(fields)`) so line 302 calls the outer `key()` helper.

### P1 - High (core lab-to-draft & ward board workflows)
2. **`lab-pdf.js` (lines 57-72): Vertical offsets > 3.2 pt and additional wrapped units drop valid lab rows**
   - **Cause:** `pageText()` splits text items onto separate lines whenever `line.y - item.y > 3.2`, so result/unit cells vertically offset by ~4-6 pt from the test label fail the single-line regex in `parseReport()`. Wrapped-unit stitching only handles `Thousands/cu` + `.mm` within `Math.abs(item.x - split.x) < 5`: it drops `mil/cu` + `.mm` (RBC), produces `Thousands/cu..mm` when line 1 ends with a dot (`Thousands/cu.` + `mm`), and misses wrapped units with larger x-shifts or other split units (`mg/dL`, `g/dL`, `mmol/L`, `IU/L`).
   - **Patch:** Improve row grouping / adjacent-line pairing for vertically offset values and generalize wrapped-unit stitching (handle `mil/cu`, trailing dots without doubling `.`, broader column tolerance, and full wrapped unit tokens). Add fictional PDF test fixtures reproducing both cases.

3. **`lab-pdf.js` (lines 15-19) & `surgery-summary.js` (lines 285-290): Over-broad ambiguity rejection and misleading empty/unsupported messages**
   - **Cause:** `distinctIPs` does not strip repeated `IP` prefixes (unlike `ipKey` in `surgery-summary.js` line 153), so `IP12345` and `12345` in the same PDF reject the whole file. `distinctDraws` rejects a PDF when one page includes collection time and another omits it. Returning `{rows:[], ambiguous:1}` also strips `uhid`/`ip` and triggers both the conflict message and `"No supported selectable-text rows found"`.
   - **Patch:** Normalize IPs with the same `IP`-prefix rule, avoid rejecting same-date draws when time is omitted on a page, preserve unambiguous `uhid`/`ip`, and return distinct status/reason info so `surgery-summary.js` distinguishes scanned/no-text PDFs, unsupported layouts, multi-draw PDFs, and identifier conflicts.

4. **`surgery-summary.js` (lines 151, 244, 254, 302, 322): Filling in UHID after confirming labs under an IP (or whitespace `draft.uhid`) locks out save/export**
   - **Cause:** `importedFor` stores only one identifier string from `currentPatient()` (`key(uhid) || key(ip)`). Adding a `uhid` later changes `currentPatient()` from IP to UHID and triggers a false patient-switch error. Also line 151 uses `draft.uhid || draft.ip` without trimming, so whitespace `uhid` sets `importedFor` to `""`.
   - **Patch:** Trim/normalize when initializing `importedFor` and track both `uhid` and `ip` (or allow adding a previously empty identifier when the existing identifier still matches).

5. **`surgery-summary.js` (lines 243-253, 346-350): Off-screen review errors and detached download anchor**
   - **Cause:** Confirmation/mismatch errors inside `reviewRow()` only update top-level `#report-status` (often scrolled out of view). Line 349 calls `link.click()` without appending `link` to `document.body` (unlike `discharge-practice.js` lines 60-62).
   - **Patch:** Show validation/mismatch feedback inline on the report card (in addition to `#report-status`) and append/remove the download `<a>` on `document.body` before clicking.

6. **`ward-today.js` (lines 97-100, 118-125, 163-171): Archived patients' tasks remain in "Today" counters and pending queues**
   - **Cause:** Archiving sets `patient.active = false`, but queue counters and `renderTasks()` iterate over all `state.tasks`.
   - **Patch:** Filter active-ward counters and default queues to active patients (keeping archived patients' tasks accessible via an explicit filter or search).

### P2 - Medium (reliability, PWA, team board & fixtures)
7. **`ward-today.js` (lines 21-22, 60-63): Local timezone mismatch and unguarded `localStorage` access**
   - **Patch:** Use `timeZone: "Asia/Kolkata"` for `day()` (matching `daily-orders.js` and `team-workflow-v2.js`) and wrap `localStorage` `JSON.parse`/`setItem` in `try/catch`.

8. **`sw.js` (lines 1-9): Stale offline cache, leaked old caches, and missing `daily-orders.js` / summary pages**
   - **Patch:** Add an `activate` handler to delete old cache versions, update cached entries on successful network fetches, and align cached paths (accounting for query-stringed scripts like `daily-orders.js`).

9. **`team-workflow-v2.js` (lines 77, 130, 145-163, 258, 265) & `firestore.rules` (lines 4-6, 47-57, 70-72): Team board edge cases** *(do not add Firebase credentials)*
   - **Patch:**
     - Lowercase `request.auth.token.email.lower()` in `firestore.rules` and `user.email.toLowerCase()` in `team-workflow-v2.js`.
     - Reset `byId("invite").elements.role.value = "intern"` when `role !== "pg"` so disabling the `pg` option does not leave `pg` selected.
     - Add an "Archive patient" action to `renderPatients()` matching the existing `active` field in `firestore.rules`.
     - In `firestore.rules`, prevent non-PGs from editing `detail`/`owner`/`due` on already-verified tasks without clearing `verified`, and optionally allow PGs to update `members/{email}` role.

10. **`practice-cases.js` (lines 106, 110-115): Fixture PDF `/Length` and `xref` use UTF-16 `.length` instead of UTF-8 byte length**
    - **Patch:** Compute byte offsets with `TextEncoder` so adding realistic non-ASCII characters (e.g. `↑`/`↓` flags) in test PDFs does not corrupt the PDF `xref` table.
