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
