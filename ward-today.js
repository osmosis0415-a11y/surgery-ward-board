"use strict";
const demoMode = document.body.dataset.mode === "demo";
const storageKey = demoMode ? "surgery-ward-demo-v1" : "surgery-ward-board-v1";
const stages = {
  Investigation: ["To bill", "Billed", "Request written", "At ward", "Collected", "Reported", "Printed", "Filed"],
  Radiology: ["Requested", "Report available", "Film and report filed"],
  "Specialty fitness": ["Requested", "Reviewed", "Filed"],
  PAE: ["Preparation pending", "Ready for review", "PAE verified in file"],
  Consent: ["Awaiting signature", "Signed", "Collected", "Filed"],
  Dressing: ["Pending", "Done", "Verified"],
  "OT list": ["Draft", "Reviewed", "Printed", "Signed", "Submitted"],
  "OT material": ["To order", "Ordered", "Collected"],
  "Discharge summary": ["Planned", "Draft", "SR prescription added", "Signed by SR and consultant"]
};
const byId = id => document.getElementById(id);
const make = (tag, value) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
};
const day = () => new Date().toLocaleDateString("en-CA");
const state = JSON.parse(localStorage.getItem(storageKey) || '{"patients":[],"tasks":[]}');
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
  localStorage.setItem(storageKey, JSON.stringify(state));
}
if (!state.demoPatientsAdded) addDemoCases();
function save() {
  localStorage.setItem(storageKey, JSON.stringify(state));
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
  state.tasks.push({...fields, stage:0, verified:false, updated:new Date().toISOString()});
  taskForm.reset();
  save();
};
const queues = {
  preparation: item => ["PAE", "Consent", "OT list", "OT material", "Radiology", "Specialty fitness"].includes(item.kind) && !complete(item),
  dressing: item => item.kind === "Dressing" && item.stage === 1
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
  byId("today-unchecked").textContent = "Unchecked UHIDs (" + active.filter(p => p.checked !== day()).length + ")";
  byId("preparation").textContent = "Pre-op pending (" + state.tasks.filter(queues.preparation).length + ")";
  byId("dressing").textContent = "Dressings to verify (" + state.tasks.filter(queues.dressing).length + ")";
  const ready = state.tasks.filter(t => t.kind === "Investigation" && t.stage === 5).length;
  const unfiled = state.tasks.filter(t => t.kind === "Investigation" && t.stage === 6).length;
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
  renderTasks();
}
const complete = item => item.stage === stages[item.kind].length - 1;
function update(item, fields) {
  Object.assign(item, fields, {updated:new Date().toISOString()});
  save();
}
function renderTasks() {
  const filter = byId("filter").value;
  const area = byId("items");
  area.replaceChildren();
  const uhid = byId("task-patient").value.trim().toUpperCase();
  const visible = state.tasks.filter(item => {
    if (!item.patient.includes(uhid)) return false;
    if (filter === "all") return true;
    if (Object.hasOwn(queues, filter)) return queues[filter](item);
    if (filter === "print") return item.kind === "Investigation" && item.stage === 5;
    if (filter === "file") return item.kind === "Investigation" && item.stage === 6;
    if (filter === "pending") return !complete(item);
    return complete(item) && !item.verified && stages[item.kind].at(-1) !== "Verified";
  });
  visible.sort((a,b) => (a.due || "\uffff").localeCompare(b.due || "\uffff"));
  if (!visible.length) area.append(make("p", "No tasks in this view."));
  for (const item of visible) {
    const row = make("article");
    const text = make("div");
    text.append(make("strong", item.patient + "  -  " + item.kind),
      make("p", [item.detail, item.owner || "Unassigned", item.due && ("Due " + item.due.replace("T", " "))].filter(Boolean).join("  -  ")));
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
    } else if (stages[item.kind].at(-1) !== "Verified") {
      button(row, item.verified ? "Verified  -  undo" : "Mark verified", () => update(item,{verified:!item.verified}), true);
    }
    area.append(row);
  }
}
byId("filter").onchange = renderTasks;
byId("task-patient").oninput = renderTasks;
byId("search").oninput = render;
byId("unchecked").onchange = render;
byId("demo").onclick = () => { addDemoCases(); render(); };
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
render();
if (!demoMode && "serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js?v=3").catch(console.warn);
