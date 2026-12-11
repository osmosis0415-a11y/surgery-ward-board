"use strict";
const demoMode = document.body.dataset.mode === "demo";
const storageKey = demoMode ? "surgery-ward-demo-v1" : "surgery-ward-board-v1";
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
function addDemoCases() {
  const demoCases = [
    {id:"DEMO-001", kind:"Investigation", detail:"CBC report ready to print", stage:5},
    {id:"DEMO-002", kind:"Consent", detail:"Signed consent collected and awaiting filing", stage:2},
    {id:"DEMO-003", kind:"Dressing", detail:"Dressing due on evening rounds", stage:0}
  ];
  for (const demo of demoCases) {
    const existing = state.patients.find(patient => patient.id === demo.id);
    if (existing) {
      existing.active = true;
      continue;
    }
    state.patients.push({id:demo.id, active:true, checked:""});
    state.tasks.push({
      patient:demo.id, kind:demo.kind, detail:demo.detail, stage:demo.stage,
      owner:"", due:"", verified:false, updated:new Date().toISOString()
    });
  }
  if (demoMode) {
    const examples = [
      ["DEMO-001","Investigation","Second report printed and awaiting filing",6,"Demo PG"],
      ["DEMO-002","Radiology","Collect the film and file the report",1,"Demo intern"],
      ["DEMO-002","Specialty fitness","Medicine fitness reviewed and awaiting filing",1,"Demo PG"],
      ["DEMO-002","PAE","Review the PAE sheet in the patient file",1,"Demo PG"],
      ["DEMO-002","OT list","Draft next day's list for senior review",0,"Demo PG"],
      ["DEMO-002","OT material","Collect the materials already ordered",1,"Demo intern"],
      ["DEMO-003","Discharge summary","Draft ready for SR take-home prescription",1,"Demo PG"]
    ];
    for (const [patient,kind,detail,stage,owner] of examples) {
      if (state.tasks.some(task => task.patient === patient && task.detail === detail)) continue;
      state.tasks.push({patient,kind,detail,stage,owner,due:"",verified:false,updated:new Date().toISOString()});
    }
  }
  state.demoPatientsAdded = true;
  persist();
}
// The real board never gets the fictional DEMO cases. Remove any that older versions added.
function removeDemoCases() {
  const isDemo = id => /^DEMO-/i.test(id || "");
  state.patients = state.patients.filter(patient => !isDemo(patient.id));
  state.tasks = state.tasks.filter(task => !isDemo(task.patient));
}
// Dressing now ends at "Done"; the PG verifies it like other tasks. Convert old "Verified" stages.
function migrateTasks() {
  for (const task of state.tasks) {
    if (task.kind === "Dressing" && task.stage > 1) Object.assign(task, {stage:1, verified:true});
  }
}
migrateTasks();
if (demoMode) {
  if (!state.demoPatientsAdded) addDemoCases();
} else if (!state.demoCleanupDone) {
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
  for (const id of new Set(ids.map(id => id.toUpperCase()))) {
    const patient = state.patients.find(item => item.id === id);
    if (patient) patient.active = true;
    else state.patients.push({id, active:true, checked:""});
  }
  form.reset();
  save();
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
};
function startDischarge(patientId) {
  if (state.tasks.some(task => task.patient === patientId && task.kind === "Discharge" && !complete(task))) {
    showDischarges();
    return;
  }
  const now = new Date().toISOString();
  state.tasks.push({patient:patientId, kind:"Discharge", detail:"", owner:"", due:"", stage:0, verified:false, updated:now, times:{0:now}});
  save();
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
  byId("discharges").textContent = "Discharges today (" + open.length + ")";
  const week = flow.weeklyMedian(state.tasks);
  byId("discharge-median").textContent = week.count
    ? "Last 7 days: median " + flow.formatMinutes(week.median) + " from discharge decision to bed free (" + week.count + " discharge" + (week.count === 1 ? "" : "s") + ")."
    : "Last 7 days: no completed discharges yet. Use Start discharge on a patient to time decision to bed free.";
  const area = byId("discharge-list");
  area.replaceChildren();
  if (area.hidden) return;
  if (!list.length) area.append(make("p", "No discharges started today. Tap Start discharge on a patient when the decision is made."));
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
  byId("filter").value = filter;
  byId("task-patient").value = "";
  renderTasks();
  byId("items").scrollIntoView({block:"start"});
}
function render() {
  const active = state.patients.filter(patient => patient.active);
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
  byId("today-unchecked").textContent = "Unchecked UHIDs (" + active.filter(p => p.checked !== day()).length + ")";
  byId("preparation").textContent = "Pre-op pending (" + activeTasks.filter(queues.preparation).length + ")";
  byId("dressing").textContent = "Dressings to verify (" + activeTasks.filter(queues.dressing).length + ")";
  const ready = activeTasks.filter(t => t.kind === "Investigation" && t.stage === 5).length;
  const unfiled = activeTasks.filter(t => t.kind === "Investigation" && t.stage === 6).length;
  byId("print").textContent = "Ready to print (" + ready + ")";
  byId("file").textContent = "Awaiting filing (" + unfiled + ")";
  byId("morning").textContent = ready + " ready to print (about " + ready * 4 + " min), " + unfiled + " awaiting filing";
  for (const patient of active.filter(p => p.id.includes(term) && (!unchecked || p.checked !== day()))) {
    const row = make("article");
    row.append(make("strong", patient.id));
    button(row, patient.checked === day() ? "Checked today  -  undo" : "Mark checked", () => {
      patient.checked = patient.checked === day() ? "" : day();
      save();
    });
    button(row, "Tasks", () => {
      taskForm.elements.patient.value = patient.id;
      byId("task-patient").value = patient.id;
      byId("filter").value = "all";
      renderTasks();
      byId("items").scrollIntoView({block:"start"});
    }, true);
    button(row, "Start discharge", () => startDischarge(patient.id), true);
    button(row, "Discharge draft", () => {
      sessionStorage.setItem("surgery-summary-uhid", patient.id);
      window.location.href = "./surgery-summary.html";
    }, true);
    button(row, "Archive patient", () => {
      if (!confirm("Remove this patient from the active ward list? Their tasks stay available.")) return;
      patient.active = false;
      save();
    }, true);
    ward.append(row);
  }
  renderDischarges();
  renderTasks();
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
      button(row, "Handover", () => {
        const owner = prompt("Incoming team member. Leave blank for anyone to pick up.", item.owner);
        if (owner !== null) update(item,{owner:owner.trim()});
      }, true);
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
byId("demo").onclick = () => {
  if (!demoMode) { window.location.href = "./demo.html"; return; }
  addDemoCases();
  render();
};
byId("discharges").onclick = () => {
  const area = byId("discharge-list");
  if (area.hidden) showDischarges();
  else { area.hidden = true; renderDischarges(); }
};
if (demoMode) {
  byId("reset-demo").onclick = () => {
    if (!confirm("Reset the fictional board to its starting state?")) return;
    state.patients = [];
    state.tasks = [];
    addDemoCases();
    byId("search").value = "";
    byId("unchecked").checked = false;
    byId("task-patient").value = "";
    byId("filter").value = "pending";
    render();
  };
}
for (const filter of ["print", "file", "preparation", "dressing"]) {
  byId(filter).onclick = () => openQueue(filter);
}
byId("today-unchecked").onclick = () => {
  byId("unchecked").checked = true;
  byId("search").value = "";
  render();
  byId("ward").scrollIntoView({block:"start"});
};
const exportBtn = byId("export-board");
const importInput = byId("import-board");
if (!demoMode && exportBtn && importInput) {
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
    } catch (err) {
      if (deviceStatus) deviceStatus.textContent = err?.message || "Could not restore that backup file.";
    }
  };
}
render();
if (!demoMode && "serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(console.warn);
