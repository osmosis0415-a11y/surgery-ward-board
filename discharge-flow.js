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
  globalThis.DischargeFlow = {dischargesToday, weeklyMedian, median, formatMinutes, stampStage, LONG_WAIT:120};
})();
