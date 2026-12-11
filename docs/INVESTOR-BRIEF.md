# Investor & Hospital Technical Brief (Zero-Burn Free-Tier Architecture)

## 1. Thesis
**Surgery PG Buddy** is a bottom-up clinical workflow wedge for Indian hospital wards that converts resident adoption into hospital-level **NABH Discharge Turnaround Time (TAT)** and **bed-turnover velocity** — engineered to operate at **$0 / month fixed infrastructure cost** through multi-hospital pilot scale.

## 2. $0-Burn Free-Tier Stack
| Layer | Free-Tier Technology | Capacity at $0/mo | Real-Patient Safety |
|---|---|---|---|
| **App Hosting & CDN** | GitHub Pages (HTTPS + PWA) | Unlimited static traffic for pilots | 100% static assets; zero PHI on servers |
| **Offline Storage & Backup** | Browser `localStorage` + `IndexedDB` + JSON backup | Unlimited devices | Data never leaves the clinician's phone |
| **Lab PDF → Table Parser** | Client-side `pdfjs-dist` + `lab-pdf.js` | Unlimited PDFs | Runs locally in browser memory; UHID mismatch hard-block |
| **Live Voice & Notes Drafting** | Browser Web Speech API (`en-IN`/`hi-IN`/`kn-IN`) + local `parseStructuredNotes()` | Unlimited dictations | Zero cloud API cost, zero hallucinations, instant streaming |
| **Word `.docx` & A4 Print Preview** | In-browser gzipped XML master + custom ZIP/CRC32 + `print-preview.js` | Unlimited summaries | Zero document server; exact hospital layout |
| **Hospital Unit Onboarding** | `#unit=` base64url hash config (`unit-config.js`) | Unlimited wards | 1-tap WhatsApp setup link with zero backend database |
| **Multi-Device Team Sync** | Firebase Spark Free Tier (Auth + Firestore + `firestore.rules`) | 50K reads / 20K writes / day | Verified-email RBAC, tamper-proof PG verification |
| **CI & Quality Gate** | GitHub Actions (`node --test tests/*.test.mjs`) | Unlimited on public repos | Automated regression checks on every push & PR |

## 3. Why This Architecture Is Capital-Efficient
- **Near-zero CAC:** Residents install the offline PWA from a single WhatsApp `#unit=` setup link with zero hospital IT integration required.
- **Immediate Hospital CFO ROI:** Built-in **Unit TAT Analytics** measures median *Decision → Bed Free* time, `% cleared under 120 min (NABH target)`, and stage-by-stage bottlenecks, exporting de-identified 30-day CSVs directly for Medical Superintendents.
- **>85% Gross Margin Expansion Path:** Paid cloud infrastructure (Vertex AI zero-retention multilingual scribe + Firebase Blaze + ABDM/HIS connectors) is provisioned **only after** a hospital converts to a paid B2B SaaS contract.

## 4. Multi-Specialty Wedge
Built-in clinical profiles ship today for **General Surgery**, **Internal Medicine**, **OBG**, and **Orthopaedics** (`specialties.js`), proving horizontal expansion across every inpatient department in a multi-specialty hospital without code rewrites.
