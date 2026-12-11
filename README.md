# Surgery Ward Board

A phone-first ward board and discharge summary builder for a surgery unit. It is a static site (plain HTML and JavaScript, no build step) served by GitHub Pages.

**Use fictional or de-identified data only.** This repository is public. Never commit patient names, UHIDs, photos, reports or credentials.

## What it does

- **Personal board** (`index.html`): daily UHID checks, tasks with stages (investigations, consent, PAE, dressings, OT list and more), handover, and dated order-sheet photos. Data stays in this browser.
- **Discharges today**: tap *Start discharge* on a patient when the decision is made. Each step is timed (decision made, summary drafted, SR reviewed, consultant signed on paper, bills cleared, patient left / bed free). The board shows minutes since the decision, highlights patients waiting over 2 hours, and shows the weekly median time from decision to bed free.
- **Discharge summary builder** (`surgery-summary.html`): one saved draft per UHID, lab PDF review with dated rows, a notes-to-draft writer, *Check before printing* warnings, and a Word file in the unit's Surgery layout named `discharge-<UHID>-<date>.docx`.
- **Team board** (`team.html`): shared Firebase board for invited PGs and interns. See `FIREBASE-SETUP.md`. Only a PG can invite members.
- **Practice** (`discharge-practice.html`) and **demo** (`demo.html`): fictional cases for training. Demo cases never appear on the real board.

Live: https://osmosis0415-a11y.github.io/surgery-ward-board/ · Demo: https://osmosis0415-a11y.github.io/surgery-ward-board/demo.html

## Privacy on shared phones

- Optional 4-digit app PIN (home page, *This device*). It is asked for when the app opens and after 10 minutes in the background. It hides the screen; it does not encrypt browser storage.
- Order-sheet photos are deleted automatically after 3 days.
- *Clear this device* wipes the board, all discharge drafts, photos, the PIN and any team-board sign-in.
- After downloading a Word file you can delete that patient's draft from the phone.

## Files

| File | Role |
|---|---|
| `stages.js` | The one list of task stages, shared by both boards and matched in `firestore.rules` |
| `ward-today.js`, `discharge-flow.js` | Personal board and discharge timing |
| `daily-orders.js` | Order-sheet photos (IndexedDB, 3-day retention) |
| `device-lock.js` | App PIN and Clear this device |
| `surgery-summary.js`, `surgery-master.js`, `precheck.js` | Summary builder, Word master, pre-print warnings |
| `lab-pdf.js`, `summary-writer.js` | Lab PDF reading and the notes-to-draft writer |
| `team-workflow-v2.js`, `firestore.rules` | Team board and its security rules |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Offline cache and installable app |

## Tests

`node --test tests/*.test.mjs` (Node 20 or later).
