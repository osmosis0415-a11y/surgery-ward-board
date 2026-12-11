"use strict";
const storageKey = "surgery-ward-board-v1";
const stages = globalThis.WARD_STAGES;
const byId = id => document.getElementById(id);
const make = (tag, value) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
};
const day = () => new Intl.DateTimeFormat("en-CA", {
  timeZone:"Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit"
}).format(new Date());
function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) || '{"patients":[],"tasks":[]}');
    return {
      patients: Array.isArray(parsed?.patients) ? parsed.patients : [],
      tasks: Array.isArray(parsed?.tasks) ? parsed.tasks : [],
      demoPatientsAdded: Boolean(parsed?.demoPatientsAdded),
      demoCleanupDone: Boolean(parsed?.demoCleanupDone)
    };
  } catch {
    return {patients:[], tasks:[]};
  }
}
const state = loadState();
function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); return true; }
  catch { return false; }
}

let toastTimer;
function showToast(message, undoLabel, undoAction) {
  const box = byId("toast");
  if (!box) return;
  clearTimeout(toastTimer);
  box.replaceChildren(make("span", message));
  if (undoLabel && undoAction) {
    const btn = make("button", undoLabel);
    btn.type = "button";
    btn.className = "secondary";
    btn.onclick = () => {
      clearTimeout(toastTimer);
      box.hidden = true;
      undoAction();
    };
    box.append(btn);
  }
  box.hidden = false;
  toastTimer = setTimeout(() => { box.hidden = true; }, undoAction ? 6000 : 3000);
}

// Tab navigation (keeps Today, Ward, Tasks, Photos, Device each on 1 clean screen)
const tabButtons = [...document.querySelectorAll(".tab-btn[data-tab]")];
const tabPanels = [...document.querySelectorAll(".tab-panel[data-panel]")];
function showTab(name) {
  if (!tabPanels.length) return;
  for (const btn of tabButtons) btn.setAttribute("aria-selected", String(btn.dataset.tab === name));
  for (const panel of tabPanels) panel.hidden = panel.dataset.panel !== name;
}
for (const btn of tabButtons) btn.onclick = () => showTab(btn.dataset.tab);

function removeDemoCases() {
  const isDemo = id => /^DEMO-/i.test(id || "");
  state.patients = state.patients.filter(patient => !isDemo(patient.id));
  state.tasks = state.tasks.filter(task => !isDemo(task.patient));
}
function migrateTasks() {
  for (const task of state.tasks) {
    if (task.kind === "Dressing" && task.stage > 1) Object.assign(task, {stage:1, verified:true});
  }
}
migrateTasks();
if (!state.demoCleanupDone) {
  removeDemoCases();
  state.demoCleanupDone = true;
  persist();
}
function save() {
  if (!persist()) byId("progress").textContent = "Could not save changes in this browser.";
  render();
}
function button(parent, label, action, secondary = false) {
  const btn = make("button", label);
  btn.type = "button";
  if (secondary) btn.className = "secondary";
  btn.onclick = action;
  parent.append(btn);
  return btn;
}
function setPill(id, label, count, tone) {
  const el = byId(id);
  if (!el) return;
  el.textContent = label + " (" + count + ")";
  el.className = count === 0 ? "pill-zero" : "pill-" + tone;
}

const taskForm = byId("task");
for (const kind of Object.keys(stages)) taskForm.elements.kind.add(new Option(kind, kind));
byId("patients").onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const ids = form.elements.ids.value.trim().split(/[\s,;]+/);
  if (ids.some(id => !/^[a-z0-9-]{2,32}$/i.test(id))) {
    byId("progress").textContent = "Enter UHIDs using letters, numbers or hyphens.";
    return;
  }
  const unique = [...new Set(ids.map(id => id.toUpperCase()))];
  for (const id of unique) {
    const patient = state.patients.find(item => item.id === id);
    if (patient) patient.active = true;
    else state.patients.push({id, active:true, checked:""});
  }
  form.reset();
  save();
  showToast("Added " + unique.length + " patient" + (unique.length === 1 ? "" : "s") + " to ward.");
};
taskForm.onsubmit = event => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(taskForm));
  if (!state.patients.some(item => item.id === fields.patient && item.active)) return;
  const now = new Date().toISOString();
  const task = {...fields, stage:0, verified:false, updated:now};
  if (task.kind === "Discharge") task.times = {0:now};
  state.tasks.push(task);
  taskForm.reset();
  save();
  showToast("Added " + task.kind + " for " + task.patient + ".");
};
function quickAddTask(patientId, kind, detail = "") {
  const now = new Date().toISOString();
  const task = {patient:patientId, kind, detail, owner:"", due:"", stage:0, verified:false, updated:now};
  if (kind === "Discharge") task.times = {0:now};
  state.tasks.push(task);
  save();
  showToast("Added " + (detail || kind) + " for " + patientId + ".");
}
function startDischarge(patientId) {
  if (!state.tasks.some(task => task.patient === patientId && task.kind === "Discharge" && !complete(task))) {
    const now = new Date().toISOString();
    state.tasks.push({patient:patientId, kind:"Discharge", detail:"", owner:"", due:"", stage:0, verified:false, updated:now, times:{0:now}});
    save();
    showToast("Discharge timer started for " + patientId + ".");
  }
  showTab("today");
  showDischarges();
}
function activePatientIds() {
  return new Set(state.patients.filter(patient => patient.active).map(patient => patient.id));
}
function renderDischarges() {
  const flow = globalThis.DischargeFlow;
  const activeIds = activePatientIds();
  const list = flow.dischargesToday(state.tasks.filter(task => activeIds.has(task.patient) || task.stage === stages.Discharge.length - 1));
  const open = list.filter(entry => !entry.done);
  const anyLate = open.some(entry => entry.minutes > flow.LONG_WAIT);
  setPill("discharges", "Discharges today", open.length, anyLate ? "urgent" : "teal");
  const week = flow.weeklyMedian(state.tasks);
  byId("discharge-median").textContent = week.count
    ? "Last 7 days: median " + flow.formatMinutes(week.median) + " from discharge decision to bed free (" + week.count + " discharge" + (week.count === 1 ? "" : "s") + ")."
    : "Last 7 days: no completed discharges yet. Use Start discharge on a patient to time decision to bed free.";
  const area = byId("discharge-list");
  area.replaceChildren();
  if (area.hidden) return;
  if (!list.length) area.append(make("p", "No discharges started today. Open a patient in Ward and tap More -> Start discharge."));
  for (const entry of list) {
    const row = make("article");
    if (!entry.done && entry.minutes > flow.LONG_WAIT) row.className = "late";
    const text = make("div");
    text.append(make("strong", entry.task.patient + "  -  " + entry.step),
      make("p", (entry.done ? "Bed freed " : "") + flow.formatMinutes(entry.minutes) + " since decision" +
        (!entry.done && entry.minutes > flow.LONG_WAIT ? "  -  over 2 hours" : "")));
    row.append(text);
    if (!entry.done) {
      const next = stages.Discharge[entry.task.stage + 1];
      button(row, "Mark " + next.toLowerCase(), () => update(entry.task, {stage:entry.task.stage + 1, verified:false}));
    }
    area.append(row);
  }
}
function showDischarges() {
  byId("discharge-list").hidden = false;
  renderDischarges();
  byId("discharge-list").scrollIntoView({block:"nearest"});
}
const queues = {
  preparation: item => ["PAE", "Consent", "OT list", "OT material", "Radiology", "Specialty fitness"].includes(item.kind) && !complete(item),
  dressing: item => item.kind === "Dressing" && item.stage === 1 && !item.verified,
  discharge: item => item.kind === "Discharge" && !complete(item)
};
function openQueue(filter) {
  showTab("tasks");
  byId("filter").value = filter;
  byId("task-patient").value = "";
  renderTasks();
  byId("items").scrollIntoView({block:"start"});
}

const getQuickChips = () => (globalThis.WARD_SPECIALTIES
  ? globalThis.WARD_SPECIALTIES.get(globalThis.WARD_SPECIALTIES.currentId()).quickChips
  : [
    ["CBC", "Investigation", "CBC"],
    ["RFT / LFT", "Investigation", "RFT / LFT"],
    ["Dressing", "Dressing", ""],
    ["PAE", "PAE", ""],
    ["Consent", "Consent", ""],
    ["Radiology", "Radiology", ""],
    ["Fitness", "Specialty fitness", ""],
    ["OT list", "OT list", ""],
    ["OT material", "OT material", ""]
  ]);

function renderAnalytics() {
  const flow = globalThis.DischargeFlow;
  const kpiBox = byId("tat-kpis");
  const tableBox = byId("tat-breakdown");
  if (!flow || !kpiBox || !tableBox) return;
  const stats = flow.dischargeAnalytics(state.tasks, 7);
  const card = (label, value, sub) => {
    const el = make("div");
    el.className = "kpi-card";
    el.append(make("div", label), make("div", value), make("div", sub));
    el.children[0].className = "kpi-label";
    el.children[1].className = "kpi-value";
    el.children[2].className = "note";
    return el;
  };
  kpiBox.replaceChildren(
    card("7-Day Median TAT", stats.medianTotal !== null ? flow.formatMinutes(stats.medianTotal) : "—", stats.count + " completed discharge(s)"),
    card("Under 2 hr (NABH)", stats.under2hPct !== null ? stats.under2hPct + "%" : "—", stats.withinTarget + " of " + stats.count + " within 120 min"),
    card("Top Bottleneck", stats.bottleneck ? flow.formatMinutes(stats.bottleneck.medianMinutes) : "—", stats.bottleneck ? stats.bottleneck.from + " → " + stats.bottleneck.to : "Complete discharges to measure")
  );
  tableBox.replaceChildren();
  if (!stats.count) {
    tableBox.append(make("p", "No completed discharges in the last 7 days yet. Use More -> Start discharge on a patient card and advance steps through Patient left / bed free."));
    return;
  }
  const table = make("table");
  table.className = "tat-table";
  const thead = make("thead");
  const hr = make("tr");
  hr.append(make("th", "Stage transition"), make("th", "Samples"), make("th", "Median wait"));
  thead.append(hr);
  const tbody = make("tbody");
  for (const t of stats.transitions) {
    const tr = make("tr");
    if (stats.bottleneck && stats.bottleneck.from === t.from && stats.bottleneck.to === t.to) tr.className = "tat-row-bottleneck";
    tr.append(
      make("td", t.from + " → " + t.to),
      make("td", String(t.count)),
      make("td", t.medianMinutes !== null ? flow.formatMinutes(t.medianMinutes) : "—")
    );
    tbody.append(tr);
  }
  table.append(thead, tbody);
  tableBox.append(table);
}

function render() {
  const active = state.patients.filter(patient => patient.active);
  const onboarding = byId("empty-onboarding");
  if (onboarding) onboarding.hidden = active.length > 0;
  const ward = byId("ward");
  const selected = taskForm.elements.patient.value;
  ward.replaceChildren();
  taskForm.elements.patient.replaceChildren(...active.map(p => new Option(p.id, p.id)));
  if (active.some(p => p.id === selected)) taskForm.elements.patient.value = selected;
  taskForm.querySelector("button").disabled = active.length === 0;
  byId("progress").textContent = active.filter(p => p.checked === day()).length + " of " + active.length + " UHIDs checked today";
  const term = byId("search").value.trim().toUpperCase();
  const unchecked = byId("unchecked").checked;
  const activeIds = new Set(active.map(p => p.id));
  const activeTasks = state.tasks.filter(task => activeIds.has(task.patient));
  const uncheckedCount = active.filter(p => p.checked !== day()).length;
  const prepCount = activeTasks.filter(queues.preparation).length;
  const dressingCount = activeTasks.filter(queues.dressing).length;
  const ready = activeTasks.filter(t => t.kind === "Investigation" && t.stage === 5).length;
  const unfiled = activeTasks.filter(t => t.kind === "Investigation" && t.stage === 6).length;
  const pendingCount = activeTasks.filter(t => !complete(t)).length;
  const tabWard = byId("tab-ward");
  const tabTasks = byId("tab-tasks");
  if (tabWard) tabWard.textContent = active.length ? "Ward (" + active.length + ")" : "Ward";
  if (tabTasks) tabTasks.textContent = pendingCount ? "Tasks (" + pendingCount + ")" : "Tasks";
  setPill("today-unchecked", "Unchecked UHIDs", uncheckedCount, "warn");
  setPill("preparation", "Pre-op pending", prepCount, "warn");
  setPill("dressing", "Dressings to verify", dressingCount, "warn");
  setPill("print", "Ready to print", ready, "teal");
  setPill("file", "Awaiting filing", unfiled, "teal");
  const shiftBanner = byId("shift-banner");
  if (shiftBanner) {
    shiftBanner.hidden = active.length === 0;
    const overdueDisch = globalThis.DischargeFlow.dischargesToday(activeTasks).filter(d => d.late).length;
    const summaryParts = [
      active.length + " active",
      uncheckedCount + " unchecked",
      pendingCount + " open tasks",
      overdueDisch ? overdueDisch + " overdue discharge" : "0 overdue"
    ];
    shiftBanner.textContent = summaryParts.join(" · ") + "  |  Press / to find UHID";
  }
  byId("morning").textContent = ready + " ready to print (about " + ready * 4 + " min), " + unfiled + " awaiting filing";
  const shown = active.filter(p => p.id.includes(term) && (!unchecked || p.checked !== day()));
  if (!shown.length) ward.append(make("p", active.length ? "No matching UHIDs." : "No patients added yet. Paste UHIDs above to begin."));
  for (const patient of shown) {
    const card = make("article");
    card.className = "patient-card";
    const top = make("div");
    top.className = "patient-row";
    top.append(make("strong", patient.id));
    const isChecked = patient.checked === day();
    button(top, isChecked ? "Checked today" : "Mark checked", () => {
      patient.checked = isChecked ? "" : day();
      save();
    }, isChecked);
    const tray = make("div");
    tray.className = "chip-tray";
    tray.hidden = true;
    tray.append(make("span", "Quick-add task:"));
    for (const [label, kind, detail] of getQuickChips()) {
      const chip = make("button", "+ " + label);
      chip.type = "button";
      chip.className = "chip-btn";
      chip.onclick = () => quickAddTask(patient.id, kind, detail);
      tray.append(chip);
    }
    button(top, "+ Task", () => { tray.hidden = !tray.hidden; }, true);
    const more = make("details");
    more.className = "more-actions";
    const summary = make("summary", "More ▾");
    const menu = make("div");
    menu.className = "more-menu";
    button(menu, "View tasks", () => {
      showTab("tasks");
      taskForm.elements.patient.value = patient.id;
      byId("task-patient").value = patient.id;
      byId("filter").value = "all";
      renderTasks();
      byId("items").scrollIntoView({block:"start"});
    }, true);
    button(menu, "Start discharge", () => startDischarge(patient.id), true);
    button(menu, "Discharge draft", () => {
      sessionStorage.setItem("surgery-summary-uhid", patient.id);
      window.location.href = "./surgery-summary.html";
    }, true);
    button(menu, "Archive patient", () => {
      patient.active = false;
      save();
      showToast("Archived " + patient.id + " (tasks remain searchable).", "Undo", () => {
        patient.active = true;
        save();
      });
    }, true);
    more.append(summary, menu);
    top.append(more);
    card.append(top, tray);
    ward.append(card);
  }
  renderDischarges();
  renderTasks();
  renderAnalytics();
}
const complete = item => item.stage === stages[item.kind].length - 1;
function update(item, fields) {
  if (item.kind === "Discharge" && fields.stage !== undefined) fields.times = globalThis.DischargeFlow.stampStage(item, fields.stage);
  Object.assign(item, fields, {updated:new Date().toISOString()});
  save();
}
function renderTasks() {
  const filter = byId("filter").value;
  const area = byId("items");
  area.replaceChildren();
  const uhid = byId("task-patient").value.trim().toUpperCase();
  const activeIds = activePatientIds();
  const visible = state.tasks.filter(item => {
    if (!item.patient.includes(uhid)) return false;
    if (filter !== "all" && !uhid && !activeIds.has(item.patient)) return false;
    if (filter === "all") return true;
    if (Object.hasOwn(queues, filter)) return queues[filter](item);
    if (filter === "print") return item.kind === "Investigation" && item.stage === 5;
    if (filter === "file") return item.kind === "Investigation" && item.stage === 6;
    if (filter === "pending") return !complete(item);
    return complete(item) && !item.verified && item.kind !== "Discharge";
  });
  visible.sort((a,b) => (a.due || "\uffff").localeCompare(b.due || "\uffff"));
  if (!visible.length) area.append(make("p", "No tasks in this view."));
  for (const item of visible) {
    const row = make("article");
    const text = make("div");
    text.style.flex = "1";
    text.style.minWidth = "200px";
    text.append(make("strong", item.patient + "  -  " + item.kind),
      make("p", [item.detail, item.owner || "Unassigned", item.due && ("Due " + item.due.replace("T", " "))].filter(Boolean).join("  -  ")));
    if (item.kind === "Discharge" && item.times) {
      const steps = Object.entries(item.times).sort((a,b) => a[0] - b[0])
        .map(([stage, at]) => stages.Discharge[stage] + " " + new Date(at).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"}));
      text.append(make("p", steps.join("  -  ")));
    }
    row.append(text);
    const select = make("select");
    select.setAttribute("aria-label", "Status for " + item.patient + " " + item.kind);
    stages[item.kind].forEach((label,index) => select.add(new Option(label,index)));
    select.value = item.stage;
    select.onchange = () => update(item,{stage:Number(select.value),verified:false});
    row.append(select);
    if (!complete(item)) {
      const next = stages[item.kind][item.stage + 1];
      button(row, "Mark " + next.toLowerCase(), () => update(item,{stage:item.stage + 1,verified:false}));
      const handoverBox = make("div");
      handoverBox.className = "handover-box";
      handoverBox.hidden = true;
      const ownerInput = make("input");
      ownerInput.type = "text";
      ownerInput.placeholder = "Incoming team member (blank = anyone)";
      ownerInput.value = item.owner || "";
      ownerInput.style.flex = "1";
      button(handoverBox, "Save handover", () => {
        update(item, {owner:ownerInput.value.trim()});
        showToast("Handed over " + item.patient + " " + item.kind + ".");
      });
      button(handoverBox, "Cancel", () => { handoverBox.hidden = true; }, true);
      handoverBox.prepend(ownerInput);
      button(row, "Handover", () => {
        handoverBox.hidden = !handoverBox.hidden;
        if (!handoverBox.hidden) ownerInput.focus();
      }, true);
      row.append(handoverBox);
    } else if (item.kind !== "Discharge") {
      button(row, item.verified ? "Verified  -  undo" : "Mark verified", () => update(item,{verified:!item.verified}), true);
    }
    area.append(row);
  }
}
byId("filter").onchange = renderTasks;
byId("task-patient").oninput = renderTasks;
byId("search").oninput = render;
byId("unchecked").onchange = render;
const onboardingAdd = byId("onboarding-add");
if (onboardingAdd) {
  onboardingAdd.onclick = () => {
    showTab("ward");
    byId("patients").elements.ids.focus();
  };
}
byId("discharges").onclick = () => {
  const area = byId("discharge-list");
  if (area.hidden) showDischarges();
  else { area.hidden = true; renderDischarges(); }
};
for (const filter of ["print", "file", "preparation", "dressing"]) {
  byId(filter).onclick = () => openQueue(filter);
}
byId("today-unchecked").onclick = () => {
  showTab("ward");
  byId("unchecked").checked = true;
  byId("search").value = "";
  render();
  byId("ward").scrollIntoView({block:"start"});
};
const exportBtn = byId("export-board");
const importInput = byId("import-board");
if (exportBtn && importInput) {
  const deviceStatus = byId("device-status");
  exportBtn.onclick = () => {
    const payload = {version:1, exportedAt:new Date().toISOString(), patients:state.patients, tasks:state.tasks};
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const link = make("a");
    link.href = url;
    link.download = "surgery-board-backup-" + day() + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    if (deviceStatus) deviceStatus.textContent = "Board backup downloaded (" + state.patients.length + " patient(s), " + state.tasks.length + " task(s)). Photos and PIN are not included.";
    showToast("Board backup downloaded.");
  };
  importInput.onchange = async () => {
    const file = importInput.files[0];
    importInput.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      if (deviceStatus) deviceStatus.textContent = "Backup file is too large (max 2 MB).";
      return;
    }
    try {
      const restored = globalThis.DischargeFlow.validateBoardBackup(JSON.parse(await file.text()));
      if (!confirm("Replace the current personal board with this backup (" + restored.patients.length + " patient(s), " + restored.tasks.length + " task(s))?")) return;
      state.patients = restored.patients;
      state.tasks = restored.tasks;
      migrateTasks();
      save();
      if (deviceStatus) deviceStatus.textContent = "Board restored: " + state.patients.length + " patient(s), " + state.tasks.length + " task(s).";
      showToast("Backup restored (" + restored.patients.length + " patients).");
    } catch (err) {
      if (deviceStatus) deviceStatus.textContent = err?.message || "Could not restore that backup file.";
    }
  };
}
const importedUnit = globalThis.UnitConfig ? globalThis.UnitConfig.applyUnitFromHash() : null;
const specialtySelect = byId("specialty-select");
if (specialtySelect && globalThis.WARD_SPECIALTIES) {
  for (const p of globalThis.WARD_SPECIALTIES.list()) specialtySelect.add(new Option(p.label, p.id));
  specialtySelect.value = globalThis.WARD_SPECIALTIES.currentId();
  specialtySelect.onchange = () => {
    globalThis.WARD_SPECIALTIES.setCurrentId(specialtySelect.value);
    render();
    showToast("Specialty set to " + globalThis.WARD_SPECIALTIES.get(specialtySelect.value).label + ".");
  };
}
const unitForm = byId("unit-defaults-form");
const copyUnitBtn = byId("copy-unit-link");
if (unitForm && globalThis.UnitConfig) {
  const savedUnit = globalThis.UnitConfig.loadUnit();
  for (const [k, v] of Object.entries(savedUnit)) {
    if (unitForm.elements.namedItem(k)) unitForm.elements.namedItem(k).value = v;
  }
  unitForm.onsubmit = event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(unitForm));
    values.specialty = globalThis.WARD_SPECIALTIES ? globalThis.WARD_SPECIALTIES.currentId() : "surgery";
    globalThis.UnitConfig.saveUnit(values);
    showToast("Unit defaults saved — new discharge summaries will auto-fill.");
  };
  if (copyUnitBtn) {
    copyUnitBtn.onclick = async () => {
      const values = Object.fromEntries(new FormData(unitForm));
      values.specialty = globalThis.WARD_SPECIALTIES ? globalThis.WARD_SPECIALTIES.currentId() : "surgery";
      globalThis.UnitConfig.saveUnit(values);
      const url = globalThis.UnitConfig.encodeUnitLink(values, location.origin + location.pathname);
      try {
        await navigator.clipboard.writeText(url);
        showToast("Unit setup link copied! Share it in your unit WhatsApp group.");
      } catch {
        const st = byId("device-status");
        if (st) st.textContent = "Share this setup link: " + url;
      }
    };
  }
}
if (importedUnit) {
  showToast("Unit configured: " + (importedUnit.unit || "Hospital defaults applied") + ".");
}
const exportTatBtn = byId("export-tat-csv");
if (exportTatBtn) {
  exportTatBtn.onclick = () => {
    const csv = globalThis.DischargeFlow.analyticsCsv(state.tasks, 30);
    const blob = new Blob([csv], {type:"text/csv;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const link = make("a");
    link.href = url;
    link.download = "unit-discharge-tat-" + day() + ".csv";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast("De-identified 30-day TAT CSV exported.");
  };
}
window.addEventListener("keydown", event => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  event.preventDefault();
  showTab("ward");
  byId("search")?.focus();
});
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(console.warn);
