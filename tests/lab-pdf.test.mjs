import test from "node:test";
import assert from "node:assert/strict";
import {parseReport, pageText} from "../lab-pdf.js";
import {cases, reportPdf} from "../practice-cases.js";

test("pageText merges vertically offset result values (downward and upward) without merging adjacent rows", () => {
  const items = [
    {str:"UHID: DEMO-S07", transform:[1,0,0,1,48,780]},
    {str:"Collected on: 01/10/2026 / 08:30", transform:[1,0,0,1,48,760]},
    // Downward offset (4.5 pt)
    {str:"*Haemoglobin - (BLOOD)", transform:[1,0,0,1,48,720]},
    {str:"12.8", transform:[1,0,0,1,240,715.5]},
    {str:"g/dL", transform:[1,0,0,1,300,715.5]},
    // Upward offset (4.5 pt)
    {str:"13.2", transform:[1,0,0,1,240,694.5]},
    {str:"Thousands/cu.mm", transform:[1,0,0,1,300,694.5]},
    {str:"*WBC COUNT - (BLOOD)", transform:[1,0,0,1,48,690]}
  ];
  const parsed = parseReport(pageText(items));
  assert.equal(parsed.uhid, "DEMO-S07");
  assert.equal(parsed.reason, "");
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].panel, "CBC");
  assert.equal(parsed.rows[0].date, "2026-10-01");
  assert.equal(parsed.rows[0].time, "08:30");
  assert.equal(parsed.rows[0].values[3], "12.8 g/dL");
  assert.equal(parsed.rows[0].values[1], "13.2 Thousands/cu.mm");
});

test("pageText stitches wrapped units: mil/cu+.mm, Thousands/cu.+mm, x-shifted tails, and next-line standalone units", () => {
  const items = [
    {str:"UHID: DEMO-S14", transform:[1,0,0,1,48,780]},
    {str:"Collected on: 07-11-2026 / 09:00", transform:[1,0,0,1,48,760]},
    {str:"*RBC COUNT - (BLOOD)", transform:[1,0,0,1,48,720]},
    {str:"4.6", transform:[1,0,0,1,240,720]},
    {str:"mil/cu", transform:[1,0,0,1,300,720]},
    {str:".mm", transform:[1,0,0,1,310,708]},
    {str:"*WBC COUNT - (BLOOD)", transform:[1,0,0,1,48,680]},
    {str:"7.6", transform:[1,0,0,1,240,680]},
    {str:"Thousands/cu.", transform:[1,0,0,1,300,680]},
    {str:"mm", transform:[1,0,0,1,302,668]},
    {str:"*Creatinine - (SERUM)", transform:[1,0,0,1,48,640]},
    {str:"1.4 H", transform:[1,0,0,1,240,640]},
    {str:"mg/dL", transform:[1,0,0,1,300,628]}
  ];
  const parsed = parseReport(pageText(items));
  assert.equal(parsed.reason, "");
  const cbc = parsed.rows.find(r => r.panel === "CBC");
  const rft = parsed.rows.find(r => r.panel === "RFT");
  assert.equal(cbc.values[4], "4.6 mil/cu.mm");
  assert.equal(cbc.values[1], "7.6 Thousands/cu.mm");
  assert.equal(rft.values[2], "1.4 mg/dL");
});

test("parseReport normalizes IP prefix variants and optional page-level time without false ambiguity", () => {
  const text = [
    "UHID: DEMO-S07",
    "IP NO: IP12345",
    "Collected on: 01/10/2026 / 08:30",
    "*Haemoglobin - (BLOOD) 12.8 g/dL",
    "IP NO: 12345",
    "Collected on: 01/10/2026",
    "*WBC COUNT - (BLOOD) 7.6 Thousands/cu.mm"
  ].join("\n");
  const parsed = parseReport(text);
  assert.equal(parsed.ambiguous, 0);
  assert.equal(parsed.reason, "");
  assert.equal(parsed.uhid, "DEMO-S07");
  assert.equal(parsed.rows[0].values[3], "12.8 g/dL");
  assert.equal(parsed.rows[0].values[1], "7.6 Thousands/cu.mm");
});

test("parseReport returns distinct reasons for scanned, unsupported, multi-draw, and id-conflict reports", () => {
  assert.equal(parseReport("   \n  ").reason, "scanned");

  const unsupported = parseReport("UHID: DEMO-S07\nDischarge Note: Routine follow up.");
  assert.equal(unsupported.reason, "unsupported");
  assert.equal(unsupported.uhid, "DEMO-S07");

  const multiDraw = parseReport([
    "UHID: DEMO-S07",
    "Collected on: 01/10/2026 / 08:30",
    "*Haemoglobin - (BLOOD) 12.8 g/dL",
    "Collected on: 05/10/2026 / 08:30",
    "*Haemoglobin - (BLOOD) 12.1 g/dL"
  ].join("\n"));
  assert.equal(multiDraw.reason, "multi-draw");
  assert.equal(multiDraw.uhid, "DEMO-S07");
  assert.equal(multiDraw.rows.length, 0);

  const idConflict = parseReport("UHID: DEMO-S07\nUHID: DEMO-S14\n*Haemoglobin - (BLOOD) 12.8 g/dL");
  assert.equal(idConflict.reason, "id-conflict");
  assert.equal(idConflict.uhid, "");
  assert.equal(idConflict.rows.length, 0);
});

test("practice cases have expected PDF counts and valid UTF-8 xref offsets including offset layout fixture", async () => {
  assert.deepEqual(cases.map(c => [c.id, c.reports.length]), [
    ["DEMO-S07", 2],
    ["DEMO-S14", 3],
    ["DEMO-S30", 4]
  ]);
  const offsetReport = cases[0].reports[1];
  assert.equal(offsetReport.offsetLayout, true);
  const blob = reportPdf(cases[0], offsetReport);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  assert.match(text, /^%PDF-1\.4/);
  assert.match(text, /%%EOF\n$/);
  assert.match(text, /\(Thousands\/cu\)/);
  assert.match(text, /\(\.mm\)/);
  const xrefOffset = Number(text.match(/startxref\n(\d+)\n%%EOF/)[1]);
  assert.equal(text.slice(xrefOffset, xrefOffset + 4), "xref");
});
