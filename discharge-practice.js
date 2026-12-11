import {cases,caseDate,reportPdf} from "./practice-cases.js";
import {readPdf} from "./lab-pdf.js?v=layout-fix";
import {draftNarrative} from "./summary-writer.js";
import {fillMaster} from "./surgery-summary.js?v=practice";
import {panels} from "./surgery-master.js";

const get = id => document.getElementById(id);
const selector = get("practice-case");
const reportsArea = get("practice-reports");
const course = get("practice-course");
const finalProgress = get("final-progress");
const checks = [...document.querySelectorAll(".review-list input")];
const dates = value => value.split("-").reverse().join("/");
const caseStates = new Map();
const urls = [];
let selected;
let viewVersion = 0;
function node(tag,text) {
  const result = document.createElement(tag);
  if (text !== undefined) result.textContent = text;
  return result;
}
function activeState() { return caseStates.get(selected.id); }
function clearReview(state) {
  state.checked = [];
  state.finalised = false;
  if (state === activeState()) checks.forEach(check=>{check.checked=false;});
}
function renderProgress() {
  const state = activeState();
  const count = state.read.filter(item=>item?.confirmed).length;
  get("report-progress").textContent = count + " of " + selected.reports.length + " reports confirmed.";
  const ready = count === selected.reports.length && state.course.trim() && state.draft && checks.every(check=>check.checked);
  get("final-word").disabled = !ready;
  finalProgress.textContent = state.finalised ? "Practice copy finalised and downloaded." :
    ready ? "Ready to finalise this practice copy." :
    "Confirm every report, download a draft for Word review, and complete all four checks.";
}
function exportWord(final) {
  const item = selected;
  const state = activeState();
  if (!state.course.trim()) {
    finalProgress.textContent = "Write and review the hospital course first.";
    return;
  }
  const notes = draftNarrative({complaints:item.complaints,writerAdmission:item.admission,writerAdvice:item.advice});
  const values = {
    name:"FICTIONAL TRAINING CASE " + item.id,uhid:item.id,ip:item.id + "-IP",
    ward:"Training ward",unit:"SURGERY TRAINING",age:item.age,sex:item.sex,
    admit:dates(item.admit),discharge:dates(item.discharge),diagnosis:item.diagnosis,
    complaints:item.complaints,history:notes.history,treatment:item.treatment,course:state.course,
    medicines:item.prescription,advice:notes.advice,condition:item.condition,followUp:item.followUp,
    signers:final ? "Simulated SR and consultant review completed" : "Draft awaiting simulated review"
  };
  const rows = state.read.filter(report=>report?.confirmed).flatMap(report=>report.rows);
  const url = URL.createObjectURL(fillMaster(values,rows));
  const download = node("a");
  download.href = url;
  download.download = item.id + (final ? "-practice-final.docx" : "-practice-draft.docx");
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  if (final) state.finalised = true;
  else state.draft = true;
  renderProgress();
}
function renderReports() {
  const item = selected;
  const state = activeState();
  reportsArea.replaceChildren();
  item.reports.forEach((source,index) => {
    const card = node("article");
    card.className = "report-row";
    card.append(node("h3","Day " + source.day + " report - " + dates(caseDate(item,source.day))));
    const link = node("a","Open source PDF");
    link.href = state.sources[index].url;
    link.target = "_blank";
    link.rel = "noopener";
    card.append(link);
    const report = state.read[index];
    if (report?.error) card.append(node("p",report.error));
    if (report?.rows?.length) {
      for (const row of report.rows) {
        const result = Object.entries(row.values).map(([i,value])=>panels[row.panel][i] + " " + value).join(", ");
        card.append(node("p",row.panel + " - " + result));
      }
      const confirm = node("button",report.confirmed ? "Confirmed - undo" : "Confirm against PDF");
      confirm.type = "button";
      confirm.onclick = () => {
        report.confirmed = !report.confirmed;
        state.draft = false;
        clearReview(state);
        renderReports();
        renderProgress();
      };
      card.append(confirm);
    }
    reportsArea.append(card);
  });
}
function loadCase(item) {
  selected = item;
  viewVersion++;
  if (!caseStates.has(item.id)) {
    const sources = item.reports.map(report => {
      const blob = reportPdf(item,report);
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return {blob,url};
    });
    caseStates.set(item.id,{sources,read:[],course:"",draft:false,checked:[],finalised:false});
  }
  const state = activeState();
  get("case-dates").textContent = item.id + " - " + dates(item.admit) + " to " + dates(item.discharge);
  get("case-diagnosis").textContent = "Final diagnosis: " + item.diagnosis;
  get("case-complaints").textContent = "Presenting complaints: " + item.complaints;
  const timeline = get("case-timeline");
  timeline.replaceChildren();
  for (const [day,source,note] of item.events) {
    const event = node("li");
    event.className = "event";
    event.append(node("strong","Day " + day + " - " + dates(caseDate(item,day))),
      node("span",note),node("span",source));
    timeline.append(event);
  }
  course.value = state.course;
  checks.forEach((check,index)=>{check.checked=Boolean(state.checked[index]);});
  get("case-prescription").textContent = item.prescription;
  renderReports();
  renderProgress();
}
get("read-reports").onclick = async () => {
  const item = selected;
  const state = activeState();
  const version = viewVersion;
  const button = get("read-reports");
  button.disabled = true;
  get("report-progress").textContent = "Reading fictional PDF files...";
  try {
    for (const [index,source] of state.sources.entries()) {
      if (state.read[index]?.rows?.length) continue;
      try {
        const extracted = await readPdf(source.blob);
        if (extracted.uhid !== item.id || !extracted.rows.length) throw Error("Fixture did not match.");
        state.read[index] = {...extracted,confirmed:false};
      } catch {
        state.read[index] = {error:"Could not read this sample PDF. Check the connection and retry."};
      }
    }
  } finally {
    button.disabled = false;
    if (version === viewVersion) {renderReports(); renderProgress();}
  }
};
get("write-practice").onclick = () => {
  const item = selected;
  const state = activeState();
  state.course = draftNarrative({admit:item.admit,writerProcedure:item.procedure,
    writerProcedureDate:caseDate(item,item.procedureDay),writerEvents:item.course,condition:item.condition}).course;
  course.value = state.course;
  state.draft = false;
  clearReview(state);
  renderProgress();
};
course.oninput = () => {
  const state = activeState();
  state.course = course.value;
  state.draft = false;
  clearReview(state);
  renderProgress();
};
checks.forEach(check => {check.onchange = () => {
  const state = activeState();
  state.checked = checks.map(item=>item.checked);
  state.finalised = false;
  renderProgress();
};});
get("draft-word").onclick = () => exportWord(false);
get("final-word").onclick = () => {if (!get("final-word").disabled) exportWord(true);};
selector.onchange = () => loadCase(cases[Number(selector.value)]);
cases.forEach((item,index)=>selector.add(new Option(item.days + "-day stay - " + item.title,index)));
loadCase(cases[0]);
window.addEventListener("pagehide",()=>urls.forEach(url=>URL.revokeObjectURL(url)),{once:true});
