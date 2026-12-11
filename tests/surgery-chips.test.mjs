import test from "node:test";
import assert from "node:assert/strict";
import "../stages.js";
import "../specialties.js";
import {courseChips, adviceChips, chipsForSpecialty, formatMedLine, appendLine} from "../surgery-chips.js";

test("formatMedLine builds clean clinical medication lines without blank gaps", () => {
  assert.equal(
    formatMedLine({form:"Tab", drug:"Paracetamol 650 mg", route:"PO", frequency:"TDS", duration:"5 days"}),
    "Tab Paracetamol 650 mg PO TDS x 5 days"
  );
  assert.equal(
    formatMedLine({form:"Tab", drug:"Atorvastatin 20 mg", route:"PO", frequency:"HS", duration:"Cont."}),
    "Tab Atorvastatin 20 mg PO HS Cont."
  );
  assert.equal(
    formatMedLine({form:"Inj", drug:"Ceftriaxone 1 g", route:"IV", frequency:"BD", duration:""}),
    "Inj Ceftriaxone 1 g IV BD"
  );
  assert.equal(formatMedLine({form:"Tab", drug:"   "}), "");
});

test("appendLine never overwrites existing notes", () => {
  assert.equal(appendLine("", "Line 1"), "Line 1");
  assert.equal(appendLine("Line 1", "Line 2"), "Line 1\nLine 2");
  assert.equal(appendLine("Line 1", "   "), "Line 1");
});

test("surgery quick-insert chips are non-empty and never embed patient identifiers", () => {
  assert.ok(courseChips.length >= 3);
  assert.ok(adviceChips.length >= 3);
  for (const item of [...courseChips, ...adviceChips]) {
    assert.ok(item.label.trim().length > 0);
    assert.ok(item.text.trim().length > 10);
    assert.doesNotMatch(item.text, /UHID|DEMO-/i);
  }
});
test("multi-specialty registry covers Surgery, Medicine, OBG, and Orthopaedics with valid task kinds", () => {
  const reg = globalThis.WARD_SPECIALTIES;
  const list = reg.list();
  assert.deepEqual(list.map(p => p.id), ["surgery", "medicine", "obg", "ortho"]);
  for (const profile of list) {
    assert.ok(profile.quickChips.length >= 6);
    for (const [, kind] of profile.quickChips) {
      assert.ok(Object.hasOwn(globalThis.WARD_STAGES, kind), "valid stage kind: " + kind);
    }
    const chips = chipsForSpecialty(profile.id);
    assert.ok(chips.courseChips.length >= 3);
    assert.ok(chips.adviceChips.length >= 3);
  }
});
