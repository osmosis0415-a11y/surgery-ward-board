// Timing helpers for the Discharge task: decision made -> bed free.
// Classic script so ward-today.js can use it; tests import it as a module.
(() => {
  const DECISION = 0;
  const minutesBetween = (from, to) => Math.round((new Date(to) - new Date(from)) / 60000);
  const lastStep = () => globalThis.WARD_STAGES.Discharge.length - 1;
  function decisionTime(task) {
    return task.times?.[DECISION] || "";
  }
  const istDay = date => new Intl.DateTimeFormat("en-CA", {
    timeZone:"Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit"
  }).format(date);
  // Open discharges and those whose bed was freed today, oldest decision first.
  function dischargesToday(tasks, now = new Date()) {
    const today = istDay(now);
    return tasks
      .filter(task => task.kind === "Discharge" && decisionTime(task))
      .filter(task => task.stage < lastStep() ||
        istDay(new Date(task.times[lastStep()] || 0)) === today)
      .map(task => {
        const done = task.stage === lastStep();
        const end = done ? task.times[lastStep()] : now;
        return {task, step:globalThis.WARD_STAGES.Discharge[task.stage], done,
          minutes:minutesBetween(decisionTime(task), end)};
      })
      .sort((a,b) => decisionTime(a.task).localeCompare(decisionTime(b.task)));
  }
  function median(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a,b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  // Median minutes from decision to bed free, for beds freed in the last 7 days.
  function weeklyMedian(tasks, now = new Date()) {
    const since = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const minutes = tasks
      .filter(task => task.kind === "Discharge" && task.stage === lastStep())
      .filter(task => decisionTime(task) && task.times[lastStep()])
      .filter(task => new Date(task.times[lastStep()]).getTime() >= since)
      .map(task => minutesBetween(decisionTime(task), task.times[lastStep()]))
      .filter(value => value >= 0);
    return {count:minutes.length, median:median(minutes)};
  }
  function formatMinutes(total) {
    if (total < 60) return total + " min";
    return Math.floor(total / 60) + " h " + String(total % 60).padStart(2, "0") + " min";
  }
  // Record when each step was reached. Moving back clears the later steps' times.
  function stampStage(task, stage, at = new Date().toISOString()) {
    const times = {...(task.times || {})};
    for (const key of Object.keys(times)) if (Number(key) > stage) delete times[key];
    if (!times[stage]) times[stage] = at;
    return times;
  }
  // Validate and normalise an exported personal board JSON backup before restoring.
  function validateBoardBackup(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.patients) || !Array.isArray(raw.tasks)) {
      throw new Error("Backup file is not a valid Surgery Ward Board export.");
    }
    const stages = globalThis.WARD_STAGES;
    const seen = new Map();
    for (const item of raw.patients) {
      const id = String(item?.id || "").trim().toUpperCase();
      if (!/^[A-Z0-9-]{2,32}$/.test(id)) continue;
      seen.set(id, {
        id,
        active: Boolean(item.active),
        checked: typeof item.checked === "string" ? item.checked.slice(0, 12) : ""
      });
    }
    const tasks = [];
    for (const item of raw.tasks) {
      const patient = String(item?.patient || "").trim().toUpperCase();
      const kind = String(item?.kind || "");
      if (!/^[A-Z0-9-]{2,32}$/.test(patient) || !Object.hasOwn(stages, kind)) continue;
      if (!seen.has(patient)) seen.set(patient, {id:patient, active:false, checked:""});
      const maxStage = stages[kind].length - 1;
      const stageNum = Number(item.stage);
      const stage = Number.isInteger(stageNum) ? Math.min(maxStage, Math.max(0, stageNum)) : 0;
      const clean = {
        patient, kind,
        detail: String(item.detail || "").slice(0, 500),
        owner: String(item.owner || "").slice(0, 120),
        due: String(item.due || "").slice(0, 30),
        stage,
        verified: kind === "Discharge" ? false : Boolean(item.verified && stage === maxStage),
        updated: typeof item.updated === "string" ? item.updated.slice(0, 40) : new Date().toISOString()
      };
      if (kind === "Discharge" && item.times && typeof item.times === "object") {
        const times = {};
        for (const [k, v] of Object.entries(item.times)) {
          if (/^[0-5]$/.test(k) && typeof v === "string" && v.length <= 40) times[k] = v;
        }
        if (Object.keys(times).length) clean.times = times;
      }
      tasks.push(clean);
    }
    return {patients:[...seen.values()], tasks};
  }
  globalThis.DischargeFlow = {dischargesToday, weeklyMedian, median, formatMinutes, stampStage, validateBoardBackup, LONG_WAIT:120};
})();
