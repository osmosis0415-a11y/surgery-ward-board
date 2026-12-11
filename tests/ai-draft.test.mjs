import test from "node:test";
import assert from "node:assert/strict";
import {scrubText, groundSections, labRowsFromExtract, treatmentFromDrugs, clampBlackout} from "../ai-draft.js";

test("names, IDs, phones and Aadhaar-like numbers are removed before sending", () => {
  const out = scrubText("Ramesh Kumar UHID: AB12345 IP-778, call 98450 12345, aadhaar 1234 5678 9012, Hb 9.2",
    {name:"Ramesh Kumar", uhid:"AB12345", ip:"IP-778"});
  assert.doesNotMatch(out, /Ramesh|Kumar|AB12345|778|98450|5678/);
  assert.match(out, /Hb 9\.2/);
});
test("sections are kept only when the quote is in the input and no new numbers appear", () => {
  const input = "Pain abdomen for 3 days. Laparoscopic appendicectomy done. Discharged stable.";
  const {kept, dropped} = groundSections([
    {field:"chief_complaints", text:"Pain abdomen for 3 days", supporting_quote:"pain abdomen for 3 days"},
    {field:"course_in_hospital", text:"Appendicectomy on day 2", supporting_quote:"laparoscopic appendicectomy done"},
    {field:"condition_at_discharge", text:"Stable", supporting_quote:"discharged happy"},
    {field:"signature", text:"Dr X", supporting_quote:"discharged stable"}
  ], input);
  assert.deepEqual(kept.map(s => s.target), ["complaints"]);
  assert.equal(dropped.length, 3);
});
test("lab photo values are kept only when legible and present in the raw text", () => {
  const {rows, unsure, dated} = labRowsFromExtract({collected_on_raw:"Collected on: 3/1/2026", rows:[
    {test_code:"HB", raw_text:"Haemoglobin 9.8 g/dL", value:9.8, unit:"g/dL", legible:true},
    {test_code:"PLT", raw_text:"Platelets 2?0", value:250, unit:null, legible:false},
    {test_code:"CREAT", raw_text:"Creatinine 1.1", value:1.4, unit:"mg/dL", legible:true},
    {test_code:"K", raw_text:"Potassium 4.1 mmol/L", value:4.1, unit:"mmol/L", legible:true}
  ]});
  assert.ok(dated);
  assert.equal(unsure, 2);
  assert.deepEqual(rows, [
    {panel:"CBC", date:"2026-01-03", time:"", values:{3:"9.8 g/dL"}},
    {panel:"RFT", date:"2026-01-03", time:"", values:{3:"4.1 mmol/L"}}
  ]);
});
test("drug chart rows become a treatment draft without unsupported doses", () => {
  const {text, unsure} = treatmentFromDrugs({rows:[
    {raw_text:"Inj Ceftriaxone 1 g IV BD x 5 days", form:"Inj", name:"Ceftriaxone", dose_value:1, dose_unit:"g", route:"IV", frequency_raw:"BD", duration_raw:"x 5 days", legible:true},
    {raw_text:"Tab Pan 40 OD", form:"Tab", name:"Pantoprazole", dose_value:20, dose_unit:"mg", route:null, frequency_raw:"OD", duration_raw:null, legible:true},
    {raw_text:"illegible", name:null, legible:false}
  ]});
  assert.equal(text, "Inj Ceftriaxone 1 g IV BD x 5 days\nTab Pantoprazole OD");
  assert.equal(unsure, 1);
});
test("lab photo date parsing accepts ISO dates and rejects invalid calendar dates", () => {
  const iso = labRowsFromExtract({collected_on_raw:"2026-10-05", rows:[
    {test_code:"HB", raw_text:"Hb 12.1 g/dL", value:12.1, unit:"g/dL", legible:true}
  ]});
  assert.equal(iso.dated, true);
  assert.equal(iso.rows[0].date, "2026-10-05");

  const invalid = labRowsFromExtract({collected_on_raw:"31/02/2026", rows:[
    {test_code:"HB", raw_text:"Hb 12.1 g/dL", value:12.1, unit:"g/dL", legible:true}
  ]});
  assert.equal(invalid.dated, false);
  assert.equal(invalid.rows[0].date, "");
});
test("clampBlackout keeps photo header redaction within 0-40% with 15% default", () => {
  assert.equal(clampBlackout(22), 22);
  assert.equal(clampBlackout(-5), 0);
  assert.equal(clampBlackout(90), 40);
  assert.equal(clampBlackout("bad"), 15);
});
