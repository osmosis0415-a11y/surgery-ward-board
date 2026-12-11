import {firebaseConfig, wardId} from "./firebase-config.js";

const byId = id => document.getElementById(id);
const status = message => { byId("status").textContent = message; };
const stages = {
  Investigation:["To bill","Billed","Request written","At ward","Collected","Reported","Printed","Filed"],
  PAE:["Preparation pending","Ready for review","PAE checked in file"],
  Consent:["Awaiting signature","Signed","Collected","Filed"],
  Dressing:["Pending","Done"],
  "OT list":["Draft","Reviewed","Printed","Signed","Submitted"],
  "OT material":["To order","Ordered","Collected"],
  "Discharge summary":["Planned","Draft","SR prescription added","Signed"]
};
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
  await authApi.setPersistence(auth, authApi.browserSessionPersistence);
  const store = db.getFirestore(auth.app);
  const collection = name => db.collection(store, "wards", wardId, name);
  const record = (name, id) => db.doc(collection(name), id);
  let actor, role, unsubscribers = [];
  let patients = [], tasks = [], members = [];
  const updates = () => ({updatedBy:actor.email, updatedAt:db.serverTimestamp()});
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
    await db.setDoc(record("patients",id),{uhid:id,active:true,checkedDay:"",...updates()},{merge:true});
    byId("patient-form").reset();
  });
  bind(form, async fields => {
    const owner = fields.owner.trim().toLowerCase();
    if (owner && !members.some(member => member.id === owner)) {
      status("Use an invited member's email or leave assignment blank.");
      return;
    }
    await db.addDoc(collection("tasks"),{...fields,owner,stage:0,verified:false,...updates()});
    form.reset();
  });
  bind(byId("invite"), async fields => {
    const email = fields.email.trim().toLowerCase();
    await db.setDoc(record("members",email),{role:fields.role,invitedBy:actor.email,invitedAt:db.serverTimestamp()});
    byId("invite").reset();
    status("Account allowed. The team member can verify their email and sign in.");
  });
  byId("task-view").onchange = renderTasks;
  function renderPatients() {
    const list = byId("patient-list");
    const selected = form.elements.patient.value;
    const active = patients.filter(p => p.active);
    list.replaceChildren();
    form.elements.patient.replaceChildren(...active.map(p => new Option(p.uhid,p.uhid)));
    if (active.some(p => p.uhid === selected)) form.elements.patient.value = selected;
    form.querySelector("button").disabled = !active.length;
    for (const patient of active) {
      const card = elem("article");
      card.append(elem("strong",patient.uhid));
      const checked = patient.checkedDay === dailyKey();
      addButton(card, checked ? "Checked today" : "Mark checked", () =>
        db.updateDoc(record("patients",patient.id),{checkedDay:checked ? "" : dailyKey(),...updates()}));
      list.append(card);
    }
  }
  function renderTasks() {
    const list = byId("team-tasks");
    const view = byId("task-view").value;
    list.replaceChildren();
    const visible = tasks.filter(task => view === "all" || (view === "mine" ? task.owner === actor.email && !task.verified : !task.verified));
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
      select.onchange = () => db.updateDoc(record("tasks",task.id),{stage:Number(select.value),verified:false,...updates()}).catch(showError);
      card.append(select);
      const owner = elem("select");
      owner.setAttribute("aria-label","Assignee for " + task.patient + " " + task.kind);
      owner.add(new Option("Anyone on shift",""));
      if (task.owner && !members.some(member => member.id === task.owner)) owner.add(new Option(task.owner,task.owner));
      for (const member of members) owner.add(new Option(member.id,member.id));
      owner.value = task.owner;
      card.append(owner);
      addButton(card,"Assign / hand over",() => db.updateDoc(record("tasks",task.id),{owner:owner.value,...updates()}));
      if (!task.owner) addButton(card,"Pick up",() =>
        db.runTransaction(store,async txn => {
          const ref = record("tasks",task.id);
          const current = await txn.get(ref);
          if (current.data()?.owner) return status("A team member has already picked up this task.");
          txn.update(ref,{owner:actor.email,...updates()});
        }));
      if (task.verified) card.append(elem("strong","PG verified"));
      else if (role === "pg" && task.stage === options.length - 1) {
        addButton(card,"Verify",() => db.updateDoc(record("tasks",task.id),{verified:true,...updates()}));
      }
      list.append(card);
    }
    if (!visible.length) list.append(elem("p","No tasks in this view."));
  }
  function renderMembers() {
    const list = byId("members");
    list.replaceChildren();
    for (const member of members) {
      const row = elem("article");
      row.append(elem("strong",member.id + " - " + member.role));
      if (role === "pg" && member.id !== actor.email) {
        addButton(row,"Remove access",async () => {
          if (confirm("Remove ward access for " + member.id + "?")) await db.deleteDoc(record("members",member.id));
        });
      }
      list.append(row);
    }
  }
  authApi.onAuthStateChanged(auth, async user => {
    unsubscribers.forEach(stop => stop());
    unsubscribers = [];
    actor = user;
    byId("team").hidden = true;
    byId("auth").hidden = Boolean(user);
    byId("sign-out").hidden = !user;
    if (!user) return status("Sign in with the email invited to your ward.");
    if (!user.emailVerified) return status("Verify your email, then sign out and sign back in.");
    status("Checking ward access.");
    const listen = (query, handler) => unsubscribers.push(db.onSnapshot(query, handler, err => {
      byId("team").hidden = true;
      if (err.code === "permission-denied") status("This email does not currently have ward access.");
      else showError(err);
    }));
    listen(record("members",user.email), snap => {
      if (!snap.exists() || byId("team").hidden === false) return;
      role = snap.data().role;
      byId("invite").elements.role.querySelector('[value="pg"]').disabled = role !== "pg";
      byId("team").hidden = false;
      status("Connected to the Surgery team board.");
      listen(collection("patients"), data => {patients = data.docs.map(x => ({...x.data(),id:x.id})); renderPatients();});
      listen(collection("tasks"), data => {tasks = data.docs.map(x => ({...x.data(),id:x.id})); renderTasks();});
      listen(collection("members"), data => {
        members = data.docs.map(x => ({...x.data(),id:x.id}));
        renderMembers();
        renderTasks();
      });
    });
  });
}
start().catch(showError);
