import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import "../stages.js";
import "../specialties.js";
import "../unit-config.js";
import {parseStructuredNotes} from "../summary-writer.js";
import {buildPreviewHtml, buildPatientHandoutHtml, parseMedSchedule} from "../print-preview.js";
import {purgeExpiredDrafts} from "../surgery-summary.js";
import {panels} from "../surgery-master.js";
import {matchSlashMacros, nextPlaceholderRange, commonDrugs, medOptions} from "../surgery-chips.js";
import {findAbnormalLabs, formatAbnormalLabSummary, checkBeforePrinting} from "../precheck.js";
import {parseReport} from "../lab-pdf.js";
import {allPanels, formatExtraSeriesForWord, imagingMicroChips} from "../investigations.js";

test("parseStructuredNotes splits dictated clinical headings locally with zero cloud calls", () => {
  const raw = "Diagnosis: Right inguinal hernia. Complaints: Intermittent right groin swelling for 6 months. Course: Open Lichtenstein mesh repair done on 03/10/2026; uneventful postoperative recovery. Advice: Keep wound clean and dry. Follow-up: Surgery OPD on 14/10/2026.";
  const parsed = parseStructuredNotes(raw);
  assert.equal(parsed.diagnosis, "Right inguinal hernia");
  assert.equal(parsed.complaints, "Intermittent right groin swelling for 6 months");
  assert.match(parsed.course, /Lichtenstein mesh repair/);
  assert.equal(parsed.advice, "Keep wound clean and dry");
  assert.equal(parsed.followUp, "Surgery OPD on 14/10/2026.");
});

test("unit-config round-trips WhatsApp-shareable #unit= setup links and strips unknown fields", () => {
  const api = globalThis.UnitConfig;
  const url = api.encodeUnitLink(
    {unit:"Surgery Unit II", ward:"Male Ward 4", unitHead:"Prof. Dr. Rao", emergency:"080-2222", specialty:"surgery", secret:"ignored"},
    "https://osmosis0415-a11y.github.io/surgery-ward-board/"
  );
  assert.match(url, /^https:\/\/osmosis0415-a11y\.github\.io\/surgery-ward-board\/#unit=/);
  const decoded = api.decodeUnitHash(new URL(url).hash);
  assert.deepEqual(decoded, {
    unit:"Surgery Unit II",
    ward:"Male Ward 4",
    unitHead:"Prof. Dr. Rao",
    emergency:"080-2222",
    specialty:"surgery"
  });
  assert.equal(api.decodeUnitHash("#unit=!!!invalid!!!"), null);
});

test("buildPreviewHtml escapes HTML, omits empty oncology fields, and sorts lab rows by date", () => {
  const html = buildPreviewHtml(
    {name:"Test <script>alert(1)</script>", uhid:"DEMO-S07", admit:"2026-10-01", discharge:"2026-10-07", diagnosis:"Hernia"},
    [
      {panel:"CBC", date:"2026-10-05", time:"08:30", values:{3:"12.1 g/dL"}},
      {panel:"CBC", date:"2026-10-01", time:"08:30", values:{3:"12.8 g/dL"}}
    ],
    panels
  );
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /Radiation Oncologist/i);
  assert.ok(html.indexOf("01/10/2026 08:30") < html.indexOf("05/10/2026 08:30"));
});

test("ward-today.js registers specialty-select and unit-defaults-form exactly once", async () => {
  const src = await readFile(new URL("../ward-today.js", import.meta.url), "utf8");
  assert.equal((src.match(/byId\("specialty-select"\)/g) || []).length, 1);
  assert.equal((src.match(/byId\("unit-defaults-form"\)/g) || []).length, 1);
});

test("Figma 3-pane clinical UI preserves all required IDs, print-fit bar, and Night Shift default", async () => {
  const [summaryHtml, indexHtml, css, themeJs] = await Promise.all([
    readFile(new URL("../surgery-summary.html", import.meta.url), "utf8"),
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../style.css", import.meta.url), "utf8"),
    readFile(new URL("../theme.js", import.meta.url), "utf8")
  ]);
  for (const id of ["patient-ctx-card", "ctx-ready-badge", "rail-meta-patient", "print-fit-fill", "rail-copy-unit", "preview-summary", "local-voice-btn"]) {
    assert.match(summaryHtml, new RegExp(`id="${id}"`), `Missing #${id} in surgery-summary.html`);
  }
  assert.match(indexHtml, /class="brand-mark"/);
  assert.match(css, /grid-template-columns:252px minmax\(0,1fr\) 392px/);
  assert.match(themeJs, /return "night";/);
});

test("Canvas/Epic slash macros match clinical queries and Tab jumps [placeholder] slots", () => {
  const lap = matchSlashMacros("/lap");
  assert.ok(lap.some(m => m.cmd === "/lapappy"));
  assert.ok(lap.some(m => m.cmd === "/lapchole"));
  const text = "POD [day]: reviewed on [date], stable.";
  const first = nextPlaceholderRange(text, 0);
  assert.equal(text.slice(first.start, first.end), "[day]");
  const second = nextPlaceholderRange(text, first.end);
  assert.equal(text.slice(second.start, second.end), "[date]");
  const wrap = nextPlaceholderRange(text, second.end);
  assert.equal(text.slice(wrap.start, wrap.end), "[day]");
});

test("Eka/HealthPlix drug list and 1-tap frequency/duration chips are populated", () => {
  assert.ok(commonDrugs.length >= 20);
  assert.ok(commonDrugs.some(d => /Cefuroxime/i.test(d)));
  assert.ok(commonDrugs.some(d => /Pantoprazole/i.test(d)));
  assert.deepEqual(medOptions.quickFrequencies, ["OD", "BD", "TDS", "SOS"]);
  assert.deepEqual(medOptions.quickDurations, ["5 days", "7 days", "14 days", "Cont."]);
});

test("Elation-style findAbnormalLabs and formatAbnormalLabSummary flag & format chronologically", () => {
  const series = [
    {panel:"CBC", date:"2026-12-11", time:"08:00", values:{1:"8.1", 3:"10.4"}},
    {panel:"CBC", date:"2026-12-08", time:"09:00", values:{1:"14200", 2:"2.4 lakh", 3:"9.8"}},
    {panel:"RFT", date:"2026-12-08", time:"09:00", values:{2:"0.9", 3:"3.1"}}
  ];
  const abn = findAbnormalLabs(series);
  assert.equal(abn.length, 4);
  assert.equal(abn[0].name, "WBC");
  assert.equal(abn[0].direction, "high");
  const summary = formatAbnormalLabSummary(series);
  assert.match(summary, /^Abnormal labs — 08\/12\/2026: WBC 14200 \(high\), Hb 9\.8 \(low\), Potassium 3\.1 \(low\); 11\/12\/2026: Hb 10\.4 \(low\)\.$/);
});

test("lab-pdf parses all extended panels: COAG, SUGAR, INFLAM, THYROID, ABG, SEROLOGY, and URINE", () => {
  const reportText = [
    "UHID: DEMO-ALL1",
    "Collected on: 10/12/2026 / 07:45",
    "*Prothrombin Time - (CITRATE PLASMA) 18.4 sec",
    "*INR - (CITRATE PLASMA) 1.65",
    "*Random Blood Sugar - (FLUORIDE PLASMA) 246 mg/dL",
    "*HbA1c - (EDTA BLOOD) 8.4 %",
    "*Serum Amylase - (SERUM) 640 U/L",
    "*CRP - (SERUM) 92 mg/L",
    "*TSH - (SERUM) 6.8 uIU/mL",
    "*pH - (ARTERIAL BLOOD) 7.28",
    "*HCO3 - (ARTERIAL BLOOD) 16 mEq/L",
    "*HIV 1 & 2 - (SERUM) Non-Reactive",
    "*HBsAg - (SERUM) Reactive",
    "*Urine Ketones - (URINE) 3+"
  ].join("\n");
  const parsed = parseReport(reportText);
  assert.equal(parsed.reason, "");
  assert.equal(parsed.ambiguous, 0);
  const byPanel = Object.fromEntries(parsed.rows.map(r => [r.panel, r]));
  assert.equal(byPanel.COAG.values[1], "18.4 sec");
  assert.equal(byPanel.COAG.values[2], "1.65");
  assert.equal(byPanel.SUGAR.values[1], "246 mg/dL");
  assert.equal(byPanel.SUGAR.values[4], "8.4 %");
  assert.equal(byPanel.INFLAM.values[1], "640 U/L");
  assert.equal(byPanel.INFLAM.values[3], "92 mg/L");
  assert.equal(byPanel.THYROID.values[1], "6.8 uIU/mL");
  assert.equal(byPanel.ABG.values[1], "7.28");
  assert.equal(byPanel.ABG.values[4], "16 mEq/L");
  assert.equal(byPanel.SEROLOGY.values[1], "Non-Reactive");
  assert.equal(byPanel.SEROLOGY.values[2], "Reactive");
  assert.equal(byPanel.URINE.values[3], "3+");

  // Verify abnormal flagging (Reactive HBsAg flagged, Non-Reactive HIV NOT flagged!)
  const abn = findAbnormalLabs(parsed.rows);
  assert.ok(abn.some(a => a.name === "INR" && a.direction === "high"));
  assert.ok(abn.some(a => a.name === "Amylase" && a.direction === "high"));
  assert.ok(abn.some(a => a.name === "pH" && a.direction === "low"));
  assert.ok(abn.some(a => a.name === "HBsAg" && a.direction === "positive"));
  assert.ok(!abn.some(a => a.name === "HIV I & II"));
  assert.ok(abn.some(a => a.name === "Urine Ketones" && a.direction === "positive"));

  // Verify Word appendix & A4 Preview rendering for extended panels
  const wordAppendix = formatExtraSeriesForWord(parsed.rows);
  assert.match(wordAppendix, /Coagulation Profile.*INR: 1\.65/);
  assert.match(wordAppendix, /Viral & Infectious Serology.*HBsAg: Reactive/);
  const html = buildPreviewHtml({name:"Test", uhid:"DEMO-ALL1"}, parsed.rows, allPanels);
  assert.match(html, /Coagulation Profile/);
  assert.match(html, /Arterial Blood Gas/);
  assert.ok(imagingMicroChips.length >= 6);
  const warnings = checkBeforePrinting({name:"A", uhid:"1", ip:"1", admit:"2026-12-08", discharge:"2026-12-12", diagnosis:"Pancreatitis", complaints:"Pain", treatment:"IVF", course:"Managed conservatively.", medicines:"Tab PCM", advice:"Rest", followUp:"OPD", condition:"Stable", signers:"Dr X"}, parsed.rows);
  assert.ok(warnings.some(w => w.kind === "lab" && /HBsAg/i.test(w.text)));
});

test("DPDP 7-day purge deletes stale drafts while preserving recent drafts", () => {
  const now = Date.UTC(2026, 11, 12);
  const store = new Map([
    ["surgery-summary-patient-v2:UHID:OLD1", JSON.stringify({uhid:"OLD1", savedAt: now - 9 * 86400000})],
    ["surgery-summary-patient-v2:UHID:NEW1", JSON.stringify({uhid:"NEW1", savedAt: now - 2 * 86400000})],
    ["surgery-unit-v1", JSON.stringify({unit:"Surgery Unit 3"})]
  ]);
  const mockStorage = {
    get length() { return store.size; },
    key: i => [...store.keys()][i] ?? null,
    getItem: k => store.get(k) ?? null,
    removeItem: k => store.delete(k)
  };
  const removed = purgeExpiredDrafts(mockStorage, now, 7);
  assert.equal(removed, 1);
  assert.equal(store.has("surgery-summary-patient-v2:UHID:OLD1"), false);
  assert.equal(store.has("surgery-summary-patient-v2:UHID:NEW1"), true);
  assert.equal(store.has("surgery-unit-v1"), true);
});

test("NABH 1-0-1 patient handout renders English, Kannada, and Hindi schedules with NMC regNo and acknowledgement", () => {
  const meds = parseMedSchedule("Tab Cefuroxime 500 mg PO BD x 5 days\nCap Pantoprazole 40 mg PO OD x 7 days\nTab Paracetamol 650 mg PO SOS");
  assert.equal(meds.length, 3);
  assert.deepEqual([meds[0].morning, meds[0].afternoon, meds[0].night], ["1", "0", "1"]);
  assert.deepEqual([meds[1].morning, meds[1].afternoon, meds[1].night], ["1", "0", "0"]);
  assert.equal(meds[2].morning, "SOS");

  const sample = {name:"Ramesh K.", uhid:"DEMO-1", unit:"Surgery Unit 3", discharge:"2026-12-12", regNo:"KMC-98765", signers:"Dr. Rao", medicines:"Tab Cefuroxime 500 mg PO BD x 5 days", advice:"Keep wound dry", followUp:"OPD Mon", emergency:"080-2222"};
  const doctorHtml = buildPreviewHtml(sample, [], allPanels);
  assert.match(doctorHtml, /Reg No: KMC-98765/);
  assert.match(doctorHtml, /Patient \/ Attendant Acknowledgement/);

  const enHtml = buildPatientHandoutHtml(sample, "en");
  const knHtml = buildPatientHandoutHtml(sample, "kn");
  const hiHtml = buildPatientHandoutHtml(sample, "hi");
  assert.match(enHtml, /PATIENT DISCHARGE CARE GUIDE/);
  assert.match(knHtml, /ರೋಗಿಯ ಡಿಸ್ಚಾರ್ಜ್ ಆರೈಕೆ ಮಾರ್ಗದರ್ಶಿ/);
  assert.match(hiHtml, /रोगी डिस्चार्ज देखभाल मार्गदर्शिका/);
});
