# Indian Healthcare Regulatory, Privacy & Hospital Governance Compliance

> **Scope & Honesty Notice:** This document maps the technical safeguards built into **Surgery Ward Board** against Indian healthcare and data-protection frameworks. It is an engineering governance guide for Hospital IT, HODs, NABH coordinators, and investors — **not formal legal advice**. Every hospital unit must obtain institutional / HOD approval before deploying any workflow tool on live clinical wards.

---

## 1. DPDP Act 2023 (Digital Personal Data Protection Act, India)

| DPDP Principle | Built-In Technical Control | Code Location |
| :--- | :--- | :--- |
| **Data Minimization** | Personal Ward Board tracks **UHIDs and task stages only** — no phone numbers, Aadhaar numbers, addresses, or full clinical histories on the board. `#unit=` links store **zero PHI** (hospital unit/OPD metadata only). | `ward-today.js`, `unit-config.js` |
| **Zero Unconsented Third-Party Transfer** | 100% local-first execution in the browser (`localStorage` / `IndexedDB`, on-device `pdf.js`, browser `SpeechRecognition`, local `.docx` / A4 Print). Zero patient data leaves the device in the default free workflow. | `lab-pdf.js`, `summary-writer.js`, `print-preview.js` |
| **Free-Tier Cloud AI Safeguard** | `aiFreeTier = true` explicitly warns and blocks real-patient use on free-tier cloud AI where providers may retain prompts; names/IDs/phones/Aadhaar are scrubbed client-side and photo headers are blacked out before optional paid-tier use. | `ai-config.js`, `ai-draft.js` |
| **Storage Limitation (Auto-Purge)** | Daily order-sheet photos auto-purge after **3 days**; saved discharge drafts auto-purge after **7 days** (`purgeExpiredDrafts`). | `daily-orders.js`, `surgery-summary.js` |
| **Right to Erasure & Shared-Device Privacy** | Optional 4-digit PIN lock (`SHA-256` salted, 10-minute background auto-lock) + 1-tap **Clear this device** wiping all `surgery-*` storage, drafts, photos, PIN, and team sign-in. | `device-lock.js` |

---

## 2. NABH 5th Edition Hospital Accreditation Alignment

- **AAC & COP (Discharge Summary Completeness):** `precheck.js` flags any missing mandatory discharge field (name, UHID, IP, DOA/DOD, diagnosis, complaints, inpatient treatment, course, take-home meds, advice, follow-up, condition, consultant signers), impossible dates, and unmentioned abnormal lab results across all **12 investigation panels** before printing.
- **MOM (Medication Safety):** Structured Medication Builder enforces form, drug/dose, route, frequency, and duration, rendered in tabular `JetBrains Mono` so dosage errors stand out immediately.
- **PRE (Patient Rights & Education):** `Preview A4 / PDF` includes a 1-tap **Patient Discharge Care Guide (`1-0-1` Schedule)** in **English, ಕನ್ನಡ (Kannada), and हिन्दी (Hindi)** with plain-language red-flag emergency warning signs and a **Patient / Attendant Acknowledgement** signature line.
- **CQI / Discharge Turnaround Time (TAT):** `Unit TAT` tracks stage-by-stage median discharge wait against the **NABH ≤ 120 minute target** and exports **de-identified 30-day CSV** (zero UHIDs/names) for Quality / MS audits.

---

## 3. CDSCO Medical Device Rules 2017 (Non-SaMD Boundary)

Surgery Ward Board is strictly designed as an **administrative ward-workflow and clinical documentation aid — NOT Software as a Medical Device (SaMD)**:
- Performs **zero autonomous diagnosis, triage, risk scoring, or prescribing**.
- `precheck.js` produces **review warnings only** and never alters clinical text or lab values automatically.
- Every lab row parsed from PDF requires explicit clinician verification checkbox confirmation before entering a draft.
- Prominent **Clinical & AI Disclosure** footer requires treating Senior Resident / Consultant verification and physical/institutional sign-off before issue.

---

## 4. NMC Sign-Off & ABDM Readiness

- **NMC / State Medical Council Sign-Off:** Supports recording **Doctor NMC / State Registration Number (`regNo`)** in both Unit Defaults and Discharge Sign-off, rendered on both A4 Print and Word `.docx` output.
- **ABDM / NHA Readiness Path:** Structured UHID/IP, standardized 12 investigation panels, and structured medication rows map cleanly to **ABDM FHIR `DischargeSummary` bundles** and **ABHA ID** linkage when a hospital transitions from the `$0` offline pilot to an institutional HIS integration.

---

## 5. Rules for Running a Compliant Hospital Unit Pilot

1. Obtain **HOD / Unit Head** sign-off before sharing the `#unit=` link with residents.
2. Enable the **4-digit App PIN** on any shared ward phone or tablet (`Device & PIN`).
3. Use **on-device PDF parsing + Free Local Voice (`en-IN / hi-IN / kn-IN`)** for real patients — **never** send real patient data to free-tier external AI APIs.
4. Click **Delete this draft from the phone** (or let the 7-day auto-purge run) after the signed summary is printed and filed in the hospital record.
5. Before enabling live multi-device **Team Board** sync (`firebase-config.js`), deploy the repo's hardened `firestore.rules` on a hospital-owned Firebase project in an **India region (`asia-south1` / Mumbai)** with hospital-controlled accounts.
