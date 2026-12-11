import {bindSummaryWriter} from "./summary-writer.js";
import {masterParts, panels} from "./surgery-master.js";
import {readPdf} from "./lab-pdf.js?v=layout-fix";
import {checkBeforePrinting} from "./precheck.js";
import {bindAiDrafting} from "./ai-draft.js";
import {aiProxyUrl, aiFreeTier} from "./ai-config.js";

const encoder = new TextEncoder();
function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}
function zip(files) {
  const body = [], directory = [];
  let offset = 0, directoryBytes = 0;
  function header(length, values) {
    const bytes = new Uint8Array(length), view = new DataView(bytes.buffer);
    for (const [position,value,width] of values) {
      if (width === 16) view.setUint16(position,value,true);
      else view.setUint32(position,value,true);
    }
    return bytes;
  }
  for (const [name,text] of Object.entries(files)) {
    const path = encoder.encode(name), data = encoder.encode(text), crc = crc32(data);
    const local = header(30,[[0,0x04034b50],[4,20,16],[12,33,16],[14,crc],[18,data.length],[22,data.length],[26,path.length,16]]);
    const entry = header(46,[[0,0x02014b50],[4,20,16],[6,20,16],[14,33,16],[16,crc],[20,data.length],[24,data.length],[28,path.length,16],[42,offset]]);
    body.push(local,path,data);
    directory.push(entry,path);
    offset += local.length + path.length + data.length;
    directoryBytes += entry.length + path.length;
  }
  const n = Object.keys(files).length;
  const end = header(22,[[0,0x06054b50],[8,n,16],[10,n,16],[12,directoryBytes],[16,offset]]);
  return new Blob([...body,...directory,end],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}

function escapeXml(value) {
  return String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"")
    .replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]);
}
function replaceFields(content, values) {
  return content.replace(/\{\{([a-zA-Z0-9]+)\}\}/g, (_,key) =>
    String(values[key] ?? "").split(/\r?\n/).map(escapeXml).join('</w:t><w:br/><w:t xml:space="preserve">'));
}
function wordDate(iso) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.split("-").reverse().join("/") : "";
}
const paragraph = text => new RegExp("<w:p\\b(?:(?!</w:p>)[\\s\\S])*?" + text + "[\\s\\S]*?</w:p>");
// Small fixes to the master layout: a FAMILY HISTORY heading, and no radiation oncology lines when unused.
export function adjustMaster(master, values) {
  let content = master.replace('<w:t xml:space="preserve">{{family}}</w:t>',
    '<w:t xml:space="preserve">FAMILY HISTORY: </w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Helvetica Neue" w:cs="Helvetica Neue" w:eastAsia="Helvetica Neue" w:hAnsi="Helvetica Neue"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:t xml:space="preserve">{{family}}</w:t>');
  // The heading run copies the bold style of PERSONAL HISTORY.
  content = content.replace(/(<w:r\b[^>]*><w:rPr>)((?:(?!<\/w:rPr>)[\s\S])*?)(<\/w:rPr><w:t xml:space="preserve">FAMILY HISTORY: )/,
    (_, open, props, close) => open + (props.includes("<w:b ") ? props : props.replace("<w:sz ", '<w:b w:val="1"/><w:bCs w:val="1"/><w:sz ')) + close);
  if (!String(values.oncologist || "").trim()) content = content.replace(paragraph("ADMITTING RADIATION ONCOLOGIST"), "");
  if (!String(values.oncologySignoff || "").trim()) content = content.replace(paragraph("SIGNATURE OF RADIATION ONCOLOGIST"), "");
  return content;
}
export function fillMaster(values, series = []) {
  const master = adjustMaster(masterParts["word/document.xml"], values);
  let content = master.replace(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g, row => {
    const panel = row.match(/\{\{(CBC|RFT|LFT)0\}\}/)?.[1];
    if (!panel) return row;
    const groups = series.filter(group => group.panel === panel)
      .sort((a,b) => (a.date + a.time).localeCompare(b.date + b.time));
    if (!groups.length) return row;
    return groups.map(group => {
      const fields = {[panel + "0"]:[wordDate(group.date),group.time].filter(Boolean).join(" ")};
      for (const [index,result] of Object.entries(group.values)) fields[panel + index] = result;
      return replaceFields(row,fields);
    }).join("");
  });
  if (values.otherLabs?.trim()) {
    const end = content.lastIndexOf("</w:tbl>") + "</w:tbl>".length;
    const extra = replaceFields('<w:p><w:r><w:t xml:space="preserve">Other investigations: {{otherLabs}}</w:t></w:r></w:p>',values);
    content = content.slice(0,end) + extra + content.slice(end);
  }
  return zip({...masterParts,"word/document.xml":replaceFields(content,values)});
}
const draftPrefix = "surgery-summary-patient-v2:";
const legacyDraftKey = "surgery-summary-draft-v1";
const cleanId = value => String(value || "").trim().toUpperCase().replace(/\s+/g,"");
function patientKey(fields) {
  const uhid = cleanId(fields.uhid);
  const ip = cleanId(fields.ip);
  if (uhid) return "UHID:" + uhid;
  return ip ? "IP:" + ip : "";
}
function progressFor(fields, confirmedCount) {
  const demographics = ["name","uhid","ip","admit"].filter(name=>String(fields[name] || "").trim()).length;
  const labs = ["CBC","RFT","LFT"].filter(panel =>
    fields[panel + "0"] && Object.keys(fields).some(name => name.startsWith(panel) &&
      name !== panel + "0" && String(fields[name] || "").trim())).length;
  return [
    "Patient details " + demographics + "/4",
    fields.history?.trim() ? "History added" : "History to add",
    (confirmedCount + labs) ? (confirmedCount + labs) + " lab row(s) entered" : "No lab rows entered",
    fields.treatment?.trim() ? "Inpatient treatment added" : "Inpatient treatment to add",
    fields.medicines?.trim() ? "Take-home medicines entered" : "SR take-home prescription pending"
  ];
}
const sections = [
  ["Patient details", [["name","Patient name"],["uhid","UHID"],["ip","IP number"],["ward","Ward"],["age","Age"],["sex","Sex"],["unit","Surgery unit"],["admit","Admission date","date"],["discharge","Discharge date","date"]]],
  ["Unit and clinical details", [["unitHead","Unit head"],["consultants","Admitting consultants"],["oncologist","Admitting radiation oncologist, if applicable"],["diagnosis","Diagnosis"],["complaints","Presenting complaints","long"],["history","History of presenting illness","long"],["past","Past history","long"],["personal","Personal history"],["family","Family history"],["exam","Examination","long"]]],
  ["Discharge and review", [["treatment","Treatment received during admission","long"],["course","Course in hospital","long"],["medicines","Take-home medicines confirmed by SR","long"],["advice","Discharge advice","long"],["followUp","Review / follow-up"],["condition","Condition at discharge"],["signers","Consultant names"],["roles","Consultant roles"],["oncologySignoff","Radiation oncology sign-off, if applicable"],["explained","Summary explained by"],["issued","Summary issued to"],["emergency","Emergency contact"]]]
];
function field(name,label,type) {
  const holder = document.createElement("label");
  holder.textContent = label;
  const input = document.createElement(type === "long" ? "textarea" : "input");
  if (type !== "long") input.type = type || "text";
  input.name = name;
  holder.append(input);
  return holder;
}
function block(container,title,fields) {
  const card = document.createElement("section");
  const heading = document.createElement("h2");
  heading.textContent = title;
  const grid = document.createElement("div");
  grid.className = "fields";
  for (const args of fields) grid.append(field(...args));
  card.append(heading,grid);
  container.append(card);
}
function setup() {
  const form = document.getElementById("summary");
  const target = document.getElementById("summary-fields");
  const messages = document.getElementById("summary-status");
  for (const [title,fields] of sections.slice(0,2)) block(target,title,fields);
  for (const [panel,columns] of Object.entries(panels)) {
    block(target,panel,columns.map((name,index)=>[panel+index,name,name==="Date" ? "date" : "text"]));
  }
  block(target,"Additional investigations",[["otherLabs","Other verified results, with date and units","long"]]);
  block(target,...sections[2]);
  const savedDrafts = document.getElementById("prep-drafts");
  const prepStatus = document.getElementById("prep-status");
  let openedKey = "";
  const selected = sessionStorage.getItem("surgery-summary-uhid");
  sessionStorage.removeItem("surgery-summary-uhid");
  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || "{}"); }
    catch { return {}; }
  }
  const requested = selected ? patientKey({uhid:selected}) :
    sessionStorage.getItem("surgery-summary-open-key") || "";
  sessionStorage.removeItem("surgery-summary-open-key");
  const legacy = readJson(legacyDraftKey);
  let draft = requested ? readJson(draftPrefix + requested) : legacy;
  if (requested && !patientKey(draft) && patientKey(legacy) === requested) draft = legacy;
  if (selected && !patientKey(draft)) draft = {uhid:selected};
  openedKey = patientKey(draft);
  for (const [key,value] of Object.entries(draft)) if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
  const series = Array.isArray(draft.labSeries) ? draft.labSeries : [];
  const summary = document.getElementById("confirmed-labs");
  const candidates = document.getElementById("report-review");
  const reportStatus = document.getElementById("report-status");
  const pdfInput = document.getElementById("lab-pdfs");
  const sourceUrls = [];
  let importedFor = series.length ? draft.uhid || draft.ip : "";
  const key = value => String(value || "").trim().toUpperCase().replace(/\s+/g,"");
  const ipKey = value => key(value).replace(/^(?:IP)+(?=\d)/,"");
  const currentPatient = () => {
    const fields = form.elements;
    return key(fields.namedItem("uhid").value) || key(fields.namedItem("ip").value);
  };
  const make = (tag,value) => {
    const element = document.createElement(tag);
    if (value !== undefined) element.textContent = value;
    return element;
  };
  function renderPrep() {
    const fields = Object.fromEntries(new FormData(form));
    prepStatus.replaceChildren(...progressFor(fields,series.length).map(label=>make("li",label)));
    const keys = [];
    for (let index=0; index<localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith(draftPrefix)) keys.push(key.slice(draftPrefix.length));
    }
    savedDrafts.replaceChildren();
    for (const key of keys.sort()) {
      const label = key.replace(":", " ");
      const item = make("button", key === openedKey ? label + " (open)" : "Open " + label);
      item.type = "button";
      item.disabled = key === openedKey;
      item.onclick = () => {
        if (dirty && !confirm("Open the other draft? Unsaved changes to this draft will be lost.")) return;
        sessionStorage.setItem("surgery-summary-open-key",key);
        location.reload();
      };
      savedDrafts.append(item);
    }
    if (!keys.length) savedDrafts.append(make("p","Saved drafts will appear here."));
  }
  let dirty = false;
  form.addEventListener("input", event => {
    if (!event.target.name) return;
    dirty = true;
    renderPrep();
  });
  document.getElementById("new-prep").onclick = () => {
    if (dirty && !confirm("Start a new draft? Unsaved changes to this draft will be lost.")) return;
    sessionStorage.setItem("surgery-summary-open-key","new");
    location.reload();
  };
  function renderSeries() {
    summary.replaceChildren();
    for (const group of [...series].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))) {
      const row = make("article");
      const details = Object.entries(group.values).map(([index,result])=>panels[group.panel][index] + " " + result);
      row.append(make("strong",group.panel + " - " + wordDate(group.date) + (group.time ? " " + group.time : "")),make("p",details.join(", ")));
      const remove = make("button","Remove confirmed row");
      remove.type = "button";
      remove.className = "secondary";
      remove.onclick = () => {series.splice(series.indexOf(group),1); dirty = true; renderSeries(); renderPrep();};
      row.append(remove);
      summary.append(row);
    }
    if (!series.length) summary.append(make("p","No imported or additional rows confirmed."));
  }
  function reviewRow(group, report, parent) {
    const card = make("div");
    card.className = "lab-review-row";
    const grid = make("div");
    grid.className = "fields";
    const dateField = field("review-date", "Collection date", "date");
    const timeField = field("review-time", "Collection time (optional)", "time");
    const dateInput = dateField.querySelector("input");
    const timeInput = timeField.querySelector("input");
    dateInput.value = group.date;
    timeInput.value = group.time || "";
    for (const input of [dateInput,timeInput]) {input.removeAttribute("name"); input.removeAttribute("required");}
    grid.append(dateField,timeField);
    const labInputs = panels[group.panel].slice(1).map((name,index) => {
      const item = field("review-value",name,"text");
      const input = item.querySelector("input");
      input.removeAttribute("name");
      input.value = group.values[index+1] || "";
      grid.append(item);
      return input;
    });
    const confirmLabel = make("label","I checked the patient, collection date, results, and units against the source.");
    const confirmBox = make("input");
    confirmBox.type = "checkbox";
    confirmLabel.prepend(confirmBox);
    const add = make("button","Add confirmed " + group.panel + " row");
    add.type = "button";
    add.onclick = () => {
      const patient = currentPatient();
      const fields = form.elements;
      const values = Object.fromEntries(labInputs.map((input,index)=>[index+1,input.value.trim()]).filter(([,value])=>value));
      if (!patient) return reportStatus.textContent = "Enter the draft UHID or IP number first.";
      if (importedFor && key(importedFor) !== patient && series.length) {
        return reportStatus.textContent = "Confirmed results belong to another identifier. Remove those rows before switching patients.";
      }
      if ((report.uhid && key(fields.namedItem("uhid").value) && key(report.uhid) !== key(fields.namedItem("uhid").value)) ||
          (report.ip && key(fields.namedItem("ip").value) && ipKey(report.ip) !== ipKey(fields.namedItem("ip").value))) {
        return reportStatus.textContent = "Report and draft identifiers differ. Check the source before continuing.";
      }
      if (!confirmBox.checked || !dateInput.value || !Object.keys(values).length) {
        return reportStatus.textContent = "Add a collection date and at least one result, then confirm you checked the source.";
      }
      importedFor = patient;
      series.push({panel:group.panel,date:dateInput.value,time:timeInput.value,values});
      dirty = true;
      card.remove();
      reportStatus.textContent = "Confirmed " + group.panel + " row added to the Word draft.";
      renderSeries();
      renderPrep();
    };
    card.append(make("h3",group.panel),grid,confirmLabel,add);
    parent.append(card);
  }
  document.getElementById("add-lab-row").onclick = () => {
    const panel = document.getElementById("lab-panel").value;
    reviewRow({panel,date:"",time:"",values:{}},{},candidates);
  };
  document.getElementById("import-labs").onclick = async event => {
    const files = [...pdfInput.files];
    if (!files.length) return reportStatus.textContent = "Select one or more lab PDFs.";
    event.currentTarget.disabled = true;
    const button = event.currentTarget;
    try {
      for (const file of files) {
        const reportCard = make("article");
        const link = make("a","Open original PDF");
        link.href = URL.createObjectURL(file);
        sourceUrls.push(link.href);
        link.target = "_blank";
        link.rel = "noopener";
        reportCard.append(make("h3",file.name),link);
        candidates.append(reportCard);
        try {
          const report = await readPdf(file);
          reportCard.append(make("p",[report.uhid && "Report UHID " + report.uhid,report.ip && "Report IP " + report.ip].filter(Boolean).join(" / ") || "Verify encounter identity from the original report."));
          if (report.ambiguous) reportCard.append(make("p","Conflicting rows were omitted. Check the PDF and add the correct values manually."));
          if (!report.rows.length) reportCard.append(make("p","No supported selectable-text rows found. Use the PDF and add results manually."));
          for (const row of report.rows) reviewRow(row,report,reportCard);
        } catch { reportCard.append(make("p","Could not extract this PDF. Use the original and add results manually.")); }
      }
      reportStatus.textContent = "Review each report and add only the confirmed rows.";
      pdfInput.value = "";
    } finally { button.disabled = false; }
  };
  window.addEventListener("pagehide",()=>sourceUrls.forEach(url=>URL.revokeObjectURL(url)));
  renderSeries();
  renderPrep();
  bindSummaryWriter(form);
  bindAiDrafting(form, aiProxyUrl, {
    addLabCandidate: row => reviewRow(row, {}, candidates),
    markAiDrafted: name => {
      const holder = form.elements.namedItem("aiDrafted");
      holder.value = [...new Set([...holder.value.split(",").filter(Boolean), name])].join(",");
      dirty = true;
      renderPrep();
    }
  }, aiFreeTier);
  document.getElementById("save-summary").onclick = () => {
    try {
      if (series.length && currentPatient() !== key(importedFor)) {
        messages.textContent = "The patient identifier changed. Check the confirmed lab rows before saving.";
        return;
      }
      const fields = Object.fromEntries(new FormData(form));
      const key = patientKey(fields);
      if (!key) { messages.textContent = "Enter a UHID or IP number to save this preparation draft."; return; }
      if (openedKey && openedKey !== key) {
        messages.textContent = "The identifier changed. Restore the original identifier or start a new preparation draft.";
        return;
      }
      localStorage.setItem(draftPrefix + key,JSON.stringify({...fields,labSeries:series}));
      openedKey = key;
      dirty = false;
      renderPrep();
      messages.textContent = "Preparation saved for " + key.replace(":", " ") + " in this browser.";
    } catch { messages.textContent = "Could not save the draft in this browser."; }
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (series.length && currentPatient() !== key(importedFor)) {
      messages.textContent = "The patient identifier changed. Check the confirmed lab rows before exporting.";
      return;
    }
    const data = Object.fromEntries(new FormData(form));
    if (openedKey && openedKey !== patientKey(data)) {
      messages.textContent = "Restore the original identifier or open a new draft before exporting.";
      return;
    }
    const manual = manualRows(data);
    if (typeof manual === "string") { messages.textContent = manual; return; }
    const fileId = String(data.uhid || data.ip || "draft").trim().toUpperCase().replace(/[^A-Z0-9-]+/g,"-");
    const fileName = "discharge-" + fileId + "-" + new Date().toLocaleDateString("en-CA") + ".docx";
    for (const name of ["admit","discharge","CBC0","RFT0","LFT0"]) {
      if (data[name]) data[name] = data[name].split("-").reverse().join("/");
    }
    const url = URL.createObjectURL(fillMaster(data,[...series,...manual]));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    messages.textContent = "Word draft downloaded as " + fileName + ". Check both sides in Word Print Preview after review.";
    offerDelete();
  };
  // Patient names should not stay on shared phones once the Word file is out.
  function offerDelete() {
    const savedKey = openedKey || patientKey(Object.fromEntries(new FormData(form)));
    if (!savedKey || !localStorage.getItem(draftPrefix + savedKey)) return;
    const remove = make("button","Delete this draft from the phone");
    remove.type = "button";
    remove.className = "danger";
    remove.onclick = () => {
      if (!confirm("Delete the saved draft for " + savedKey.replace(":"," ") + " from this device? Keep the downloaded Word file safe first.")) return;
      localStorage.removeItem(draftPrefix + savedKey);
      if (patientKey(readJson(legacyDraftKey)) === savedKey) localStorage.removeItem(legacyDraftKey);
      dirty = false;
      sessionStorage.setItem("surgery-summary-open-key","new");
      location.reload();
    };
    messages.append(document.createElement("br"),remove);
  }
  function manualRows(data) {
    const manual = [];
    for (const [panel,columns] of Object.entries(panels)) {
      const values = Object.fromEntries(columns.slice(1).map((_,index)=>[index+1,String(data[panel+(index+1)] || "").trim()]).filter(([,result])=>result));
      if (!Object.keys(values).length) continue;
      const date = data[panel + "0"];
      if (!date) return "Enter a collection date for the manual " + panel + " row.";
      manual.push({panel,date,time:"",values});
    }
    return manual;
  }
  document.getElementById("precheck").onclick = () => {
    const data = Object.fromEntries(new FormData(form));
    const manual = manualRows(data);
    const rows = [...series,...(Array.isArray(manual) ? manual : [])];
    const warnings = checkBeforePrinting(data,rows);
    if (typeof manual === "string") warnings.unshift({kind:"labs",text:manual});
    const area = document.getElementById("precheck-results");
    area.replaceChildren();
    area.hidden = false;
    area.append(make("p",warnings.length
      ? warnings.length + " thing" + (warnings.length === 1 ? "" : "s") + " to check before printing. These are warnings only; nothing has been changed."
      : "No problems found by the automatic checks. Still read the whole summary before printing."));
    const list = make("ul");
    list.className = "precheck-list";
    for (const warning of warnings) list.append(make("li",warning.text));
    if (warnings.length) area.append(list);
    const hide = make("button","Hide warnings");
    hide.type = "button";
    hide.className = "secondary";
    hide.onclick = () => { area.hidden = true; };
    area.append(hide);
  };
}
if (typeof document !== "undefined" && document.getElementById("summary")) setup();
