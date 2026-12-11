# Surgery PG Buddy — Ward Board & Discharge Operating System

An offline-first clinical workflow PWA and **2-page print-ready discharge summary builder** built for high-volume Indian hospitals — starting in **General Surgery** and configurable across **Internal Medicine, OBG, and Orthopaedics**.

Live site: https://osmosis0415-a11y.github.io/surgery-ward-board/

## Why Hospitals & Residents Use It
- **Hospital ROI (NABH Discharge TAT):** Tracks every discharge from *Decision made → Summary drafted → SR reviewed → Consultant signed → Bills cleared → Bed free*, surfaces the exact stage-by-stage bottleneck, tracks `% cleared under 120 minutes`, and exports **de-identified 30-day TAT CSVs** (zero patient identifiers).
- **Zero-Retype Lab PDF → Word Pipeline:** Parses hospital LIS PDFs (`CBC`, `RFT`, `LFT`) client-side with `pdfjs-dist` (handling vertically offset values and wrapped units), hard-blocks UHID/IP mismatches, and populates the unit's exact `.docx` master in chronological order.
- **2 AM Resident Ergonomics:** Night-Shift Dark Mode (`#0F172A` / `#2DD4BF`) + Daylight Ward toggle, tabular monospace labs/meds/UHIDs, sticky 1-screen ward tabs, 2-tap `+ Task` quick-chips, 2-pane desktop / 4-step mobile discharge editor, specialty quick-insert chips, inline Medication Builder, live 2-page print-fit estimator, and *Check before printing* warnings.
- **Multilingual AI Drafting (Draft-Only Safety Rails):** Kannada, Hindi, and English dictation + lab/drug photo reading via a stateless proxy (`ai-config.js`) with on-device PII scrubbing, adjustable `0–40%` photo header blackout slider, verbatim-quote + no-new-numbers grounding, and append-only insertion.
- **Privacy & Offline Resilience:** Zero-login personal board in browser storage, 3-day automatic photo purge, optional 4-digit salted SHA-256 PIN (10-min auto-lock), validated JSON board backup/restore, 1-tap *Clear this device*, and hardened invite-only Firebase Team Board (`firestore.rules`).

## Pages & Architecture
Zero build step, zero external runtime frameworks, installable offline PWA (`sw.js` v9):

| Page | Purpose |
|---|---|
| `index.html` | Personal Ward Board: Today's queues, Ward list (`+ Task` quick-chips), Tasks, 3-day Order Photos, Unit TAT Analytics + CSV export, Specialty & Privacy settings |
| `surgery-summary.html` | 2-pane Discharge Summary builder: multi-patient drafts, Lab PDF extraction, AI Drafting, Notes Writer, Specialty chips, Med Builder, Pre-Print check & `.docx` export |
| `team.html` | Invite-only Firebase Team Board (`pg` vs `intern` RBAC, transactional updates, Discharges Today >2h timer & 7-day median) |
| `discharge-practice.html` | Three fictional admission-to-discharge PG training stays (`DEMO-S07`, `DEMO-S14`, `DEMO-S30`) |

## Running Tests Locally
Requires Node.js 20+:
```bash
node --test tests/*.test.mjs
```

## Production Deployment Gates (Before Real-Patient Hospital Rollout)
1. Move the AI proxy (`ai-config.js`) from the free-tier test key (`aiFreeTier = true`) to a paid zero-data-retention Gemini / Vertex AI key with hospital approval.
2. Add the hospital's Firebase Web config to `firebase-config.js` and deploy `firestore.rules` (see `FIREBASE-SETUP.md`).
3. Verify native Microsoft Word 2-page pagination against the unit's master template.
