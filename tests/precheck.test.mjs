import test from "node:test";
import assert from "node:assert/strict";
import {checkBeforePrinting, durations} from "../precheck.js";

const complete = {
  name:"FICTIONAL PATIENT", uhid:"DEMO-S07", ip:"DEMO-S07-IP", admit:"2026-01-01", discharge:"2026-01-06",
  diagnosis:"Inguinal hernia", complaints:"Swelling", treatment:"Inj ceftriaxone 1 g IV BD x 5 days",
  course:"Uneventful recovery.", medicines:"Tab paracetamol 650 mg TDS x 3 days", advice:"Wound care",
  followUp:"OPD in 7 days", condition:"Stable", signers:"Dr A"
};

test("a complete summary gives no warnings", () => {
  assert.deepEqual(checkBeforePrinting(complete, []), []);
});
test("empty mandatory fields are listed", () => {
  const [warning] = checkBeforePrinting({...complete, diagnosis:"", course:" "});
  assert.equal(warning.kind, "missing");
  assert.match(warning.text, /Diagnosis, Course in hospital/);
});
test("discharge before admission is flagged", () => {
  const kinds = checkBeforePrinting({...complete, discharge:"2025-12-30"}).map(w => w.kind);
  assert.deepEqual(kinds, ["dates"]);
});
test("inpatient treatment longer than the stay is flagged, take-home medicines are not", () => {
  const warnings = checkBeforePrinting({...complete, treatment:"Inj ceftriaxone x 10 days\nInj pan 40 mg OD x 2 weeks", medicines:"Tab x 30 days"});
  assert.deepEqual(warnings.map(w => w.kind), ["duration", "duration"]);
  assert.deepEqual(durations("x 5 days for 2 weeks").map(d => d.days), [5, 14]);
});
test("abnormal lab not mentioned in the course is flagged once", () => {
  const series = [{panel:"CBC", date:"2026-01-02", values:{1:"8500", 3:"8.1 g/dL"}}, {panel:"CBC", date:"2026-01-04", values:{3:"8.4 g/dL"}}];
  const warnings = checkBeforePrinting(complete, series);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].text, /^Hb 8.1 g\/dL on 02\/01\/2026 is low/);
  assert.deepEqual(checkBeforePrinting({...complete, course:"Anaemia treated with one unit PRBC."}, series), []);
});
test("platelets in lakh and thousands are both read", () => {
  const rows = v => [{panel:"CBC", date:"2026-01-02", values:{2:v}}];
  assert.equal(checkBeforePrinting(complete, rows("2.5 lakh")).length, 0);
  assert.equal(checkBeforePrinting(complete, rows("250 Thousands/cu.mm")).length, 0);
  assert.equal(checkBeforePrinting(complete, rows("90000")).length, 1);
});
