import test from "node:test";
import assert from "node:assert/strict";
import "../stages.js";
import "../discharge-flow.js";

const flow = globalThis.DischargeFlow;
const at = (h, m = 0) => new Date(2026, 0, 5, h, m).toISOString();

test("stamping a step keeps earlier times and clears later ones when moving back", () => {
  let times = flow.stampStage({times:{0:at(9)}}, 2, at(10));
  assert.deepEqual(times, {0:at(9), 2:at(10)});
  times = flow.stampStage({times}, 1, at(11));
  assert.deepEqual(times, {0:at(9), 1:at(11)});
});
test("discharges today shows minutes since decision, oldest first", () => {
  const tasks = [
    {patient:"B", kind:"Discharge", stage:1, times:{0:at(10)}},
    {patient:"A", kind:"Discharge", stage:5, times:{0:at(8), 5:at(11)}},
    {patient:"C", kind:"Dressing", stage:0}
  ];
  const list = flow.dischargesToday(tasks, new Date(2026, 0, 5, 12, 30));
  assert.deepEqual(list.map(e => [e.task.patient, e.minutes, e.done]), [["A", 180, true], ["B", 150, false]]);
});
test("weekly median counts beds freed in the last 7 days", () => {
  const done = (day, minutes) => ({kind:"Discharge", stage:5, times:{0:new Date(2026, 0, day, 9).toISOString(), 5:new Date(2026, 0, day, 9, minutes).toISOString()}});
  const result = flow.weeklyMedian([done(1, 500), done(4, 100), done(5, 200), done(6, 400)], new Date(2026, 0, 9, 12));
  assert.deepEqual(result, {count:3, median:200});
  assert.equal(flow.formatMinutes(200), "3 h 20 min");
});
test("stages match the final stages in firestore.rules", async () => {
  const {readFile} = await import("node:fs/promises");
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  const finals = Object.fromEntries([...rules.match(/finalStages = \{([^}]*)\}/)[1].matchAll(/'([^']+)':(\d+)/g)].map(m => [m[1], Number(m[2])]));
  const expected = Object.fromEntries(Object.entries(globalThis.WARD_STAGES).map(([kind, list]) => [kind, list.length - 1]));
  assert.deepEqual(finals, expected);
});
test("validateBoardBackup sanitises valid backups and rejects malformed files", () => {
  assert.throws(() => flow.validateBoardBackup({}), /valid Surgery Ward Board/);
  const cleaned = flow.validateBoardBackup({
    patients:[{id:" demo-01 ", active:true, checked:"2026-10-01"}, {id:"bad/id", active:true}],
    tasks:[
      {patient:"demo-01", kind:"Discharge", stage:5, verified:true, times:{"0":at(8), "5":at(10), bad:"x"}},
      {patient:"demo-01", kind:"UnknownKind", stage:0}
    ]
  });
  assert.deepEqual(cleaned.patients, [{id:"DEMO-01", active:true, checked:"2026-10-01"}]);
  assert.equal(cleaned.tasks.length, 1);
  assert.equal(cleaned.tasks[0].verified, false);
  assert.deepEqual(cleaned.tasks[0].times, {"0":at(8), "5":at(10)});
});
test("dischargeAnalytics calculates NABH under-2h rate, stage medians, top bottleneck and de-identified CSV", () => {
  const mk = (day, offsets) => {
    const base = new Date(2026, 0, day, 9, 0).getTime();
    const times = {};
    offsets.forEach((mins, idx) => { times[idx] = new Date(base + mins * 60000).toISOString(); });
    return {patient:"UHID-SECRET-" + day, kind:"Discharge", stage:5, times};
  };
  const tasks = [
    mk(6, [0, 15, 35, 50, 95, 110]),   // total 110 min (<=120), bills step 45 min
    mk(7, [0, 20, 40, 60, 140, 160]),  // total 160 min (>120), bills step 80 min
    mk(8, [0, 10, 25, 40, 100, 115])   // total 115 min (<=120), bills step 60 min
  ];
  const now = new Date(2026, 0, 9, 12);
  const stats = flow.dischargeAnalytics(tasks, 7, now);
  assert.equal(stats.count, 3);
  assert.equal(stats.medianTotal, 115);
  assert.equal(stats.withinTarget, 2);
  assert.equal(stats.under2hPct, 67);
  assert.equal(stats.bottleneck.from, "Consultant signed (paper)");
  assert.equal(stats.bottleneck.to, "Bills cleared");
  assert.equal(stats.bottleneck.medianMinutes, 60);

  const csv = flow.analyticsCsv(tasks, 30, now);
  assert.match(csv, /^date_ist,total_minutes,under_120m/);
  assert.doesNotMatch(csv, /UHID-SECRET/);
  assert.equal(csv.trim().split("\n").length, 4);
});
