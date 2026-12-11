import test from "node:test";
import assert from "node:assert/strict";
import {adjustMaster} from "../surgery-summary.js";
import {masterParts} from "../surgery-master.js";

const text = xml => xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const master = masterParts["word/document.xml"];

test("Word master gets a FAMILY HISTORY heading", () => {
  assert.match(text(adjustMaster(master, {})), /PERSONAL HISTORY: \{\{personal\}\} FAMILY HISTORY: \{\{family\}\}/);
});
test("radiation oncology lines are left out when empty and kept when filled", () => {
  assert.doesNotMatch(text(adjustMaster(master, {})), /RADIATION/);
  const kept = text(adjustMaster(master, {oncologist:"Dr X", oncologySignoff:"Dr X"}));
  assert.match(kept, /ADMITTING RADIATION ONCOLOGIST/);
  assert.match(kept, /SIGNATURE OF RADIATION ONCOLOGIST/);
});
