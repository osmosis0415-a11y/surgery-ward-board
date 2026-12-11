import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import "../stages.js";
import "../specialties.js";
import "../unit-config.js";
import {parseStructuredNotes} from "../summary-writer.js";
import {buildPreviewHtml} from "../print-preview.js";
import {panels} from "../surgery-master.js";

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
