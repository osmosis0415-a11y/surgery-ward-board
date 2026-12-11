import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import "../stages.js";
import "../specialties.js";
import "../unit-config.js";
import {parseStructuredNotes} from "../summary-writer.js";
import {buildPreviewHtml} from "../print-preview.js";
import {panels} from "../surgery-master.js";
import {matchSlashMacros, nextPlaceholderRange, commonDrugs, medOptions} from "../surgery-chips.js";
import {findAbnormalLabs, formatAbnormalLabSummary} from "../precheck.js";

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
