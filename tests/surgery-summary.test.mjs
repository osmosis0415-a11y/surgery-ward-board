import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {fillMaster, identifiersCompatible, patientKey} from "../surgery-summary.js";

test("patientKey normalizes UHID and IP cleanly", () => {
  assert.equal(patientKey({uhid:" demo-01 ", ip:"12345"}), "UHID:DEMO-01");
  assert.equal(patientKey({uhid:"   ", ip:" ip 12345 "}), "IP:IP12345");
  assert.equal(patientKey({uhid:"", ip:""}), "");
});

test("identifiersCompatible allows adding UHID after confirming labs under IP, while blocking switches", () => {
  const lockedByIp = {uhid:"", ip:"12345"};
  assert.equal(identifiersCompatible(lockedByIp, {uhid:"DEMO-S07", ip:"IP12345"}), true);
  assert.equal(identifiersCompatible(lockedByIp, {uhid:"DEMO-S07", ip:"99999"}), false);
  const lockedByUhid = {uhid:"DEMO-S07", ip:""};
  assert.equal(identifiersCompatible(lockedByUhid, {uhid:"DEMO-S07", ip:"12345"}), true);
  assert.equal(identifiersCompatible(lockedByUhid, {uhid:"DEMO-S14", ip:"12345"}), false);
  assert.equal(identifiersCompatible(lockedByUhid, {uhid:"", ip:""}), false);
});

test("save-summary handler does not shadow outer key() helper (regression for TDZ crash)", async () => {
  const src = await readFile(new URL("../surgery-summary.js", import.meta.url), "utf8");
  const saveBlock = src.match(/document\.getElementById\("save-summary"\)\.onclick = \(\) => \{[\s\S]*?\n  \};/)?.[0];
  assert.ok(saveBlock, "save-summary handler exists");
  assert.doesNotMatch(saveBlock, /\bconst\s+key\s*=/);
});

test("fillMaster inserts multiple dated lab rows in chronological order and replaces all placeholders", async () => {
  const blob = fillMaster(
    {
      name:"FICTIONAL CASE", uhid:"DEMO-S07", ip:"DEMO-S07-IP",
      admit:"01/10/2026", discharge:"07/10/2026",
      diagnosis:"Right inguinal hernia", course:"Line 1\nLine 2",
      otherLabs:"USG: Normal"
    },
    [
      {panel:"CBC", date:"2026-10-05", time:"08:30", values:{3:"12.1 g/dL", 1:"8.2 Thousands/cu.mm"}},
      {panel:"CBC", date:"2026-10-01", time:"08:30", values:{3:"12.8 g/dL", 1:"7.6 Thousands/cu.mm"}}
    ]
  );
  const raw = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
  assert.equal([...raw.matchAll(/\{\{[^}]+\}\}/g)].length, 0);
  const firstIdx = raw.indexOf("01/10/2026 08:30");
  const secondIdx = raw.indexOf("05/10/2026 08:30");
  assert.ok(firstIdx > 0 && secondIdx > firstIdx, "rows appear in ascending date order");
  assert.match(raw, /Other investigations: USG: Normal/);
});
