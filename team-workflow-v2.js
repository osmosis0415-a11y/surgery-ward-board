import {firebaseConfig, wardId} from "./firebase-config.js";

const byId = id => document.getElementById(id);
const status = message => { byId("status").textContent = message; };
// Shared with the personal board and firestore.rules. See stages.js.
const stages = globalThis.WARD_STAGES;
function elem(tag, text) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}
function addButton(parent, label, action) {
  const btn = elem("button", label);
  btn.type = "button";
  btn.onclick = async () => {
    btn.disabled = true;
    try { await action(); }
    catch (err) { showError(err); }
    finally { btn.disabled = false; }
  };
  parent.append(btn);
}
function bind(form, action) {
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector("button");
    submit.disabled = true;
    try { await action(Object.fromEntries(new FormData(form))); }
    catch (err) { showError(err); }
    finally { submit.disabled = false; }
  };
}
function showError(err) {
  status("Could not complete the action" + (err.code ? " (" + err.code + ")." : "."));
}
function dailyKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone:"Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit"
  }).format(new Date());
}
function visibleTask(task, view, email) {
  const done = task.stage === stages[task.kind].length - 1;
  if (view === "all") return true;
  if (view === "mine") return task.owner === email && (task.kind === "Discharge" ? !done : !task.verified);
  if (view === "print") return task.kind === "Investigation" && task.stage === 5;
  if (view === "file") return task.kind === "Investigation" && task.stage === 6;
  if (view === "pre-op") return ["PAE", "Consent", "OT list", "OT material", "Radiology", "Specialty fitness"].includes(task.kind) && !done;
  if (view === "verify") return done && !task.verified && task.kind !== "Discharge";
  if (view === "discharge") return task.kind === "Discharge" && !done;
  return !done;
}
async function start() {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    status("Team sync is awaiting Firebase setup. Use the personal board for fictional practice.");
    return;
  }
  const sdk = "https://www.gstatic.com/firebasejs/11.10.0/";
  const [app, authApi, db] = await Promise.all([
    import(sdk + "firebase-app.js"), import(sdk + "firebase-auth.js"), import(sdk + "firebase-firestore.js")
  ]);
  const auth = authApi.getAuth(app.initializeApp(firebaseConfig));
  await authApi.setPersistence(auth, authApi.browserLocalPersistence);
  const store = db.getFirestore(auth.app);
  const collection = name => db.collection(store, "wards", wardId, name);
  const record = (name, id) => db.doc(collection(name), id);
  let actor, role, stopMembership;
  let boardListeners = [];
  let patients = [], tasks = [], members = [];
  const actorEmail = () => (actor?.email || "").trim().toLowerCase();
  const updates = () => ({updatedBy:actorEmail(), updatedAt:db.serverTimestamp()});
  async function changeTask(task, expected, changes) {
    const ref = record("tasks",task.id);
    const completed = await db.runTransaction(store, async txn => {
      const current = await txn.get(ref);
      const data = current.data();
      if (!data || Object.keys(expected).some(key => expected[key] !== data[key])) return false;
      txn.update(ref,{...changes,...updates()});
      return true;
    });
    status(completed ? "Task updated." : "Someone updated this task. Check its latest status and try again.");
  }
  const form = byId("team-task");
  for (const kind of Object.keys(stages)) form.elements.kind.add(new Option(kind,kind));

  const authForm = byId("sign-in");
  bind(authForm, async ({email,password}) => {
    await authApi.signInWithEmailAndPassword(auth,email.trim().toLowerCase(),password);
    authForm.reset();
  });
  byId("sign-up").onclick = async () => {
    if (!authForm.reportValidity()) return;
    try {
      const {email,password} = Object.fromEntries(new FormData(authForm));
      const result = await authApi.createUserWithEmailAndPassword(auth,email.trim().toLowerCase(),password);
      await authApi.sendEmailVerification(result.user);
      authForm.reset();
      await authApi.signOut(auth);
      status("Check your email for the verification link, then sign in.");
    } catch (err) { showError(err); }
  };
  byId("sign-out").onclick = () => authApi.signOut(auth).catch(showError);
  bind(byId("patient-form"), async ({uhid}) => {
    const id = uhid.trim().toUpperCase();
    await db.runTransaction(store, async txn => {
      const ref = record("patients",id);
      const saved = await txn.get(ref);
      if (!saved.exists()) txn.set(ref,{uhid:id,active:true,checkedDay:"",...updates()});
      else if (!saved.data().active) txn.update(ref,{active:true,...updates()});
    });
    byId("patient-form").reset();
  });
  bind(form, async fields => {
    const owner = fields.owner.trim().toLowerCase();
    if (owner && !members.some(member => member.id === owner)) {
      status("Use an invited member's email or leave assignment blank.");
      return;
    }
    const task = {...fields,owner,stage:0,verified:false,...updates()};
    if (task.kind === "Discharge") task.stageTimes = {"0":new Date().toISOString()};
    await db.addDoc(collection("tasks"),task);
    form.reset();
  });
  bind(byId("invite"), async fields => {
    const email = fields.email.trim().toLowerCase();
    await db.setDoc(record("members",email),{role:fields.role,invitedBy:actorEmail(),invitedAt:db.serverTimestamp()});
    byId("invite").reset();
    status("Account allowed. The team member can verify their email and sign in.");
  });
  byId("task-view").onchange = renderTasks;
  byId("task-search").oninput = renderTasks;
  byId("patient-search").oninput = renderPatients;
  for (const view of ["print","file","pre-op","verify","discharge"]) {
    byId("queue-" + view).onclick = () => {
      byId("task-view").value = view;
      byId("task-search").value = "";
      renderTasks();
      byId("team-tasks").scrollIntoView({block:"start"});
    };
  }
  const teamDischargesBtn = byId("team-discharges");
  if (teamDischargesBtn) {
    teamDischargesBtn.onclick = () => {
      const area = byId("team-discharge-list");
      area.hidden = !area.hidden;
      renderTeamDischarges();
      if (!area.hidden) area.scrollIntoView({block:"nearest"});
    };
  }
  async function startTeamDischarge(uhid) {
    const existing = tasks.some(task => task.patient === uhid && task.kind === "Discharge" && task.stage < stages.Discharge.length - 1);
    if (!existing) {
      const now = new Date().toISOString();
      await db.addDoc(collection("tasks"),{
        patient:uhid, kind:"Discharge", detail:"", owner:"", due:"",
        stage:0, verified:false, stageTimes:{"0":now}, ...updates()
      });
    }
    const area = byId("team-discharge-list");
    if (area) {
      area.hidden = false;
      renderTeamDischarges();
      area.scrollIntoView({block:"nearest"});
    }
  }
  function renderTeamDischarges() {
    const flow = globalThis.DischargeFlow;
    const btn = byId("team-discharges");
    const medianEl = byId("team-discharge-median");
    const area = byId("team-discharge-list");
    if (!flow || !btn || !medianEl || !area) return;
    const activeIds = new Set(patients.filter(p => p.active).map(p => p.uhid));
    const normalized = tasks.map(t => ({...t, times:t.stageTimes || {}}));
    const list = flow.dischargesToday(normalized.filter(t => !patients.length || activeIds.has(t.patient) || t.stage === stages.Discharge.length - 1));
    const open = list.filter(entry => !entry.done);
    btn.textContent = "Discharges today (" + open.length + ")";
    const week = flow.weeklyMedian(normalized);
    medianEl.textContent = week.count
      ? "Last 7 days: median " + flow.formatMinutes(week.median) + " from discharge decision to bed free (" + week.count + " discharge" + (week.count === 1 ? "" : "s") + ")."
      : "Last 7 days: no completed discharges yet. Use Start discharge on a patient to time decision to bed free.";
    area.replaceChildren();
    if (area.hidden) return;
    if (!list.length) area.append(elem("p", "No discharges started today. Tap Start discharge on a patient when the decision is made."));
    for (const entry of list) {
      const row = elem("article");
      if (!entry.done && entry.minutes > flow.LONG_WAIT) row.className = "late";
      const text = elem("div");
      text.append(elem("strong", entry.task.patient + " - " + entry.step),
        elem("p", (entry.done ? "Bed freed " : "") + flow.formatMinutes(entry.minutes) + " since decision" +
          (!entry.done && entry.minutes > flow.LONG_WAIT ? " - over 2 hours" : "")));
      row.append(text);
      if (!entry.done) {
        const nextStage = entry.task.stage + 1;
        const nextLabel = stages.Discharge[nextStage];
        addButton(row, "Mark " + nextLabel.toLowerCase(), () => {
          const times = flow.stampStage({times:entry.task.stageTimes}, nextStage);
          const stageTimes = Object.fromEntries(Object.entries(times).map(([k,v]) => [String(k),v]));
          return changeTask(entry.task, {stage:entry.task.stage, verified:entry.task.verified}, {stage:nextStage, verified:false, stageTimes});
        });
      }
      area.append(row);
    }
  }
  function renderPatients() {
    const list = byId("patient-list");
    const selected = form.elements.patient.value;
    const active = patients.filter(p => p.active);
    list.replaceChildren();
    form.elements.patient.replaceChildren(...active.map(p => new Option(p.uhid,p.uhid)));
    if (active.some(p => p.uhid === selected)) form.elements.patient.value = selected;
    form.querySelector("button").disabled = !active.length;
    const filter = byId("patient-search").value.trim().toUpperCase();
    byId("ward-count").textContent = active.filter(p => p.checkedDay === dailyKey()).length + " of " + active.length + " UHIDs checked today";
    for (const patient of active.filter(p => p.uhid.includes(filter))) {
      const card = elem("article");
      card.append(elem("strong",patient.uhid));
      const checked = patient.checkedDay === dailyKey();
      addButton(card, checked ? "Checked today" : "Mark checked", () =>
        db.updateDoc(record("patients",patient.id),{checkedDay:checked ? "" : dailyKey(),...updates()}));
      addButton(card, "Start discharge", () => startTeamDischarge(patient.uhid));
      addButton(card, "Archive patient", async () => {
        if (!confirm("Remove " + patient.uhid + " from the active ward list? Their tasks stay available.")) return;
        await db.updateDoc(record("patients",patient.id),{active:false,...updates()});
      });
      list.append(card);
    }
  }
  function renderTasks() {
    const list = byId("team-tasks");
    const view = byId("task-view").value;
    list.replaceChildren();
    if (!actor) return;
    const query = byId("task-search").value.trim().toUpperCase();
    const activeIds = new Set(patients.filter(p => p.active).map(p => p.uhid));
    const inActiveScope = task => !patients.length || activeIds.has(task.patient);
    const email = actorEmail();
    const labels = {print:"Ready to print",file:"Awaiting filing","pre-op":"Pre-op pending",verify:"Done, awaiting PG review",discharge:"Discharges in progress"};
    for (const [queue,label] of Object.entries(labels)) {
      const count = tasks.filter(task => inActiveScope(task) && visibleTask(task,queue,email)).length;
      byId("queue-" + queue).textContent = label + " (" + count + ")" + (queue === "print" && count ? " - about " + count * 4 + " min" : "");
    }
    const visible = tasks.filter(task => task.patient.includes(query) && (view === "all" || query || inActiveScope(task)) && visibleTask(task,view,email));
    visible.sort((a,b) => (a.due || "9999").localeCompare(b.due || "9999"));
    for (const task of visible) {
      const options = stages[task.kind];
      const card = elem("article");
      const details = elem("div");
      details.append(elem("strong",task.patient + " - " + task.kind),
        elem("p",[task.detail,task.owner || "Unassigned",task.due && "Due " + task.due.replace("T"," ")].filter(Boolean).join(" - ")),
        elem("p","Updated by " + task.updatedBy));
      card.append(details);
      const select = elem("select");
      select.setAttribute("aria-label","Status for " + task.patient + " " + task.kind);
      options.forEach((option,index) => select.add(new Option(option,index)));
      select.value = task.stage;
      select.onchange = async () => {
        select.disabled = true;
        const stage = Number(select.value);
        const changes = {stage,verified:false};
        if (task.kind === "Discharge") {
          const times = globalThis.DischargeFlow.stampStage({times:task.stageTimes},stage);
          changes.stageTimes = Object.fromEntries(Object.entries(times).map(([k,v]) => [String(k),v]));
        }
        try { await changeTask(task,{stage:task.stage,verified:task.verified},changes); }
        catch (err) { showError(err); }
        finally { renderTasks(); }
      };
      card.append(select);
      const owner = elem("select");
      owner.setAttribute("aria-label","Assignee for " + task.patient + " " + task.kind);
      owner.add(new Option("Anyone on shift",""));
      if (task.owner && !members.some(member => member.id === task.owner)) owner.add(new Option(task.owner,task.owner));
      for (const member of members) owner.add(new Option(member.id,member.id));
      owner.value = task.owner;
      card.append(owner);
      addButton(card,"Assign / hand over",() => changeTask(task,{owner:task.owner},{owner:owner.value}));
      if (!task.owner) addButton(card,"Pick up",() => changeTask(task,{owner:""},{owner:actorEmail()}));
      if (task.kind === "Discharge" && task.stageTimes) {
        const steps = Object.entries(task.stageTimes).sort((a,b) => a[0] - b[0])
          .map(([stage,at]) => options[stage] + " " + new Date(at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}));
        details.append(elem("p",steps.join(" - ")));
      }
      if (task.verified) card.append(elem("strong","PG verified"));
      else if (role === "pg" && task.stage === options.length - 1 && task.kind !== "Discharge") {
        addButton(card,"Verify",() => changeTask(task,{stage:task.stage,verified:false},{verified:true}));
      }
      list.append(card);
    }
    if (!visible.length) list.append(elem("p","No tasks in this view."));
    renderTeamDischarges();
  }
  function renderMembers() {
    const list = byId("members");
    list.replaceChildren();
    for (const member of members) {
      const row = elem("article");
      row.append(elem("strong",member.id + " - " + member.role));
      if (role === "pg" && member.id !== actorEmail()) {
        addButton(row,"Remove access",async () => {
          if (confirm("Remove ward access for " + member.id + "?")) await db.deleteDoc(record("members",member.id));
        });
      }
      list.append(row);
    }
  }
  function clearBoard() {
    boardListeners.forEach(stop => stop());
    boardListeners = [];
    patients = [];
    tasks = [];
    members = [];
    role = undefined;
    byId("team").hidden = true;
    for (const id of ["patient-list","team-tasks","members","team-discharge-list"]) {
      const el = byId(id);
      if (el) el.replaceChildren();
    }
  }
  authApi.onAuthStateChanged(auth, user => {
    if (stopMembership) stopMembership();
    stopMembership = undefined;
    clearBoard();
    actor = user;
    byId("auth").hidden = Boolean(user);
    byId("sign-out").hidden = !user;
    if (!user) return status("Sign in with the email invited to your ward.");
    if (!user.emailVerified) return status("Verify your email, then sign out and sign back in.");
    status("Checking ward access.");
    const error = err => {
      if (actor?.uid !== user.uid) return;
      clearBoard();
      if (err.code === "permission-denied") status("This email does not currently have ward access.");
      else showError(err);
    };
    function listen(name, handler) {
      boardListeners.push(db.onSnapshot(collection(name), snapshot => {
        if (actor?.uid === user.uid && role) handler(snapshot.docs.map(x => ({...x.data(),id:x.id})));
      }, error));
    }
    stopMembership = db.onSnapshot(record("members",(user.email || "").trim().toLowerCase()), snap => {
      if (actor?.uid !== user.uid) return;
      if (!snap.exists()) {
        clearBoard();
        return status("This email does not currently have ward access.");
      }
      role = snap.data().role;
      // Only a PG can invite members (firestore.rules enforces this too).
      byId("invite").hidden = role !== "pg";
      if (role !== "pg") byId("invite").elements.role.value = "intern";
      if (boardListeners.length) { renderMembers(); renderTasks(); return; }
      byId("team").hidden = false;
      status("Connected to the Surgery team board.");
      listen("patients", data => {patients = data; renderPatients(); renderTasks();});
      listen("tasks", data => {tasks = data; renderTasks();});
      listen("members", data => {members = data; renderMembers(); renderTasks();});
    }, error);
  });
}
start().catch(showError);
