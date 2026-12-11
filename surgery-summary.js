import {bindSummaryWriter} from "./summary-writer.js";
import {masterParts, panels} from "./surgery-master.js";
import {allPanels, panelLabels, imagingMicroChips, formatExtraSeriesForWord} from "./investigations.js";
import {readPdf} from "./lab-pdf.js?v=all-labs";
import {checkBeforePrinting, estimatePrintFit, findAbnormalLabs, formatAbnormalLabSummary} from "./precheck.js";
import {bindAiDrafting} from "./ai-draft.js";
import {aiProxyUrl, aiFreeTier} from "./ai-config.js";
import {chipsForSpecialty, medOptions, commonDrugs, matchSlashMacros, nextPlaceholderRange, formatMedLine, appendLine} from "./surgery-chips.js";
import {buildPreviewHtml, buildPatientHandoutHtml} from "./print-preview.js";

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
  const merged = {...values};
  if (String(merged.regNo || "").trim() && !String(merged.signers || "").includes(String(merged.regNo).trim())) {
    merged.signers = [String(merged.signers || "").trim(), "Reg No: " + String(merged.regNo).trim()].filter(Boolean).join(" | ");
  }
  const master = adjustMaster(masterParts["word/document.xml"], merged);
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
  const extraText = [formatExtraSeriesForWord(series), String(values.otherLabs || "").trim()].filter(Boolean).join("\n");
  if (extraText) {
    const end = content.lastIndexOf("</w:tbl>") + "</w:tbl>".length;
    const extra = replaceFields('<w:p><w:r><w:t xml:space="preserve">Other investigations: {{otherLabsCombined}}</w:t></w:r></w:p>', {otherLabsCombined: extraText});
    content = content.slice(0,end) + extra + content.slice(end);
  }
  return zip({...masterParts,"word/document.xml":replaceFields(content,merged)});
}
const draftPrefix = "surgery-summary-patient-v2:";
const legacyDraftKey = "surgery-summary-draft-v1";
export function purgeExpiredDrafts(storage, nowMs = Date.now(), maxAgeDays = 7) {
  if (!storage) return 0;
  const maxAgeMs = maxAgeDays * 86400000;
  const expired = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k || !k.startsWith(draftPrefix)) continue;
    try {
      const parsed = JSON.parse(storage.getItem(k) || "{}");
      if (parsed.savedAt && nowMs - Number(parsed.savedAt) > maxAgeMs) expired.push(k);
    } catch {}
  }
  for (const k of expired) storage.removeItem(k);
  return expired.length;
}
const cleanId = value => String(value || "").trim().toUpperCase().replace(/\s+/g,"");
const cleanIp = value => cleanId(value).replace(/^(?:IP)+(?=\d)/,"");
function istDay() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone:"Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit"
  }).format(new Date());
}
export function patientKey(fields) {
  const uhid = cleanId(fields?.uhid);
  const ip = cleanId(fields?.ip);
  if (uhid) return "UHID:" + uhid;
  return ip ? "IP:" + ip : "";
}
export function identifiersCompatible(locked, fields) {
  if (!locked || (!locked.uhid && !locked.ip)) return true;
  const uhid = cleanId(fields?.uhid);
  const ip = cleanIp(fields?.ip);
  if (!uhid && !ip) return false;
  if (locked.uhid && uhid && locked.uhid !== uhid) return false;
  if (locked.ip && ip && locked.ip !== ip) return false;
  return Boolean((locked.uhid && uhid === locked.uhid) || (locked.ip && ip === locked.ip));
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
  ["patient", "Patient details", [["name","Patient name"],["uhid","UHID"],["ip","IP number"],["ward","Ward"],["age","Age"],["sex","Sex"],["unit","Surgery unit"],["admit","Admission date","date"],["discharge","Discharge date","date"]]],
  ["patient", "Unit & consultants", [["unitHead","Unit head"],["consultants","Admitting consultants"],["oncologist","Admitting radiation oncologist, if applicable"]]],
  ["clinical", "Clinical history & course", [["diagnosis","Diagnosis"],["complaints","Presenting complaints","long"],["history","History of presenting illness","long"],["past","Past history","long"],["personal","Personal history"],["family","Family history"],["exam","Examination","long"],["course","Course in hospital","long"]]],
  ["discharge", "Treatment, take-home meds & sign-off", [["treatment","Treatment received during admission","long"],["medicines","Take-home medicines confirmed by SR","long"],["advice","Discharge advice","long"],["followUp","Review / follow-up"],["condition","Condition at discharge"],["signers","Consultant names"],["roles","Consultant roles"],["regNo","Doctor NMC / State Reg No."],["oncologySignoff","Radiation oncology sign-off, if applicable"],["explained","Summary explained by"],["issued","Summary issued to"],["emergency","Emergency contact"]]]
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
function attachQuickChips(container, targetName, chips) {
  const target = container.querySelector('[name="' + targetName + '"]');
  if (!target) return;
  const old = target.parentElement.querySelector(".quick-chips");
  if (old) old.remove();
  const bar = document.createElement("div");
  bar.className = "quick-chips";
  bar.style.marginTop = ".35rem";
  const lbl = document.createElement("span");
  lbl.className = "note";
  lbl.textContent = "Quick insert:";
  bar.append(lbl);
  for (const item of chips) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip-btn";
    btn.textContent = "+ " + item.label;
    btn.onclick = () => {
      target.value = appendLine(target.value, item.text);
      target.dispatchEvent(new Event("input", {bubbles:true}));
      target.focus();
    };
    bar.append(btn);
  }
  target.parentElement.append(bar);
}
function ensureDrugDatalist() {
  if (document.getElementById("common-drugs-list")) return;
  const list = document.createElement("datalist");
  list.id = "common-drugs-list";
  for (const drug of commonDrugs) {
    const opt = document.createElement("option");
    opt.value = drug;
    list.append(opt);
  }
  document.body.append(list);
}
function attachSlashCommands(textarea, getSpecialty) {
  if (!textarea || textarea.dataset.slashBound) return;
  textarea.dataset.slashBound = "1";
  if (!textarea.placeholder) {
    textarea.placeholder = "Type / for clinical macros (e.g. /lapappy, /normal, /pod) · Tab jumps [placeholders]";
  }
  const host = textarea.parentElement;
  host.style.position = "relative";
  const menu = document.createElement("div");
  menu.className = "slash-menu";
  menu.setAttribute("role", "listbox");
  menu.hidden = true;
  host.append(menu);

  let items = [];
  let activeIndex = 0;
  let slashStart = -1;

  const close = () => {
    menu.hidden = true;
    items = [];
    slashStart = -1;
  };
  const applyMacro = macro => {
    if (!macro || slashStart < 0) return;
    const pos = textarea.selectionStart ?? textarea.value.length;
    const before = textarea.value.slice(0, slashStart);
    const after = textarea.value.slice(pos);
    textarea.value = before + macro.text + after;
    const insertedEnd = before.length + macro.text.length;
    close();
    textarea.dispatchEvent(new Event("input", {bubbles:true}));
    textarea.focus();
    const ph = nextPlaceholderRange(textarea.value, before.length);
    if (ph && ph.end <= insertedEnd) textarea.setSelectionRange(ph.start, ph.end);
    else textarea.setSelectionRange(insertedEnd, insertedEnd);
  };
  const renderMenu = () => {
    menu.replaceChildren();
    if (!items.length) { close(); return; }
    items.forEach((macro, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = idx === activeIndex ? "slash-item active" : "slash-item";
      btn.setAttribute("role", "option");
      const cmd = document.createElement("span");
      cmd.className = "slash-cmd";
      cmd.textContent = macro.cmd;
      const lbl = document.createElement("span");
      lbl.className = "slash-lbl";
      lbl.textContent = macro.label;
      btn.append(cmd, lbl);
      btn.onmousedown = event => { event.preventDefault(); applyMacro(macro); };
      menu.append(btn);
    });
    menu.hidden = false;
  };

  textarea.addEventListener("input", () => {
    const pos = textarea.selectionStart ?? 0;
    const before = textarea.value.slice(0, pos);
    const match = before.match(/(?:^|[\s\n])(\/[a-z0-9]*)$/i);
    if (!match) { close(); return; }
    slashStart = pos - match[1].length;
    items = matchSlashMacros(match[1], getSpecialty());
    activeIndex = 0;
    renderMenu();
  });

  textarea.addEventListener("keydown", event => {
    if (!menu.hidden && items.length) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        activeIndex = (activeIndex + 1) % items.length;
        renderMenu();
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        activeIndex = (activeIndex - 1 + items.length) % items.length;
        renderMenu();
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        applyMacro(items[activeIndex]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
    }
    if (event.key === "Tab" && !event.shiftKey) {
      const ph = nextPlaceholderRange(textarea.value, textarea.selectionEnd ?? 0);
      if (ph) {
        event.preventDefault();
        textarea.setSelectionRange(ph.start, ph.end);
      }
    }
  });
  textarea.addEventListener("blur", () => setTimeout(close, 150));
}
function attachMedBuilder(container, targetName, heading) {
  const target = container.querySelector('[name="' + targetName + '"]');
  if (!target) return;
  ensureDrugDatalist();
  const bar = document.createElement("div");
  bar.className = "med-builder";
  const makeSelect = (label, options, blank) => {
    const sel = document.createElement("select");
    sel.setAttribute("aria-label", label);
    if (blank) sel.add(new Option(blank, ""));
    for (const opt of options) sel.add(new Option(opt, opt));
    return sel;
  };
  const formSel = makeSelect(heading + " form", medOptions.forms);
  const drugInput = document.createElement("input");
  drugInput.type = "text";
  drugInput.setAttribute("list", "common-drugs-list");
  drugInput.placeholder = "Type drug (e.g. Cefuroxime, Pantoprazole, Paracetamol)";
  const routeSel = makeSelect(heading + " route", medOptions.routes);
  const freqSel = makeSelect(heading + " frequency", medOptions.frequencies);
  const durSel = makeSelect(heading + " duration", medOptions.durations, "Duration");
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "secondary";
  addBtn.textContent = "+ Add";
  const commit = () => {
    const line = formatMedLine({
      form: formSel.value, drug: drugInput.value,
      route: routeSel.value, frequency: freqSel.value, duration: durSel.value
    });
    if (!line) { drugInput.focus(); return; }
    target.value = appendLine(target.value, line);
    target.dispatchEvent(new Event("input", {bubbles:true}));
    drugInput.value = "";
    drugInput.focus();
  };
  addBtn.onclick = commit;
  drugInput.addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); commit(); }
  });
  const quickStrip = document.createElement("div");
  quickStrip.className = "med-quick-strip";
  const bindChipGroup = (values, selectEl, shortFn) => {
    const buttons = [];
    const sync = () => buttons.forEach(b => b.classList.toggle("active", b.dataset.val === selectEl.value));
    for (const val of values) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "med-chip";
      b.dataset.val = val;
      b.textContent = shortFn ? shortFn(val) : val;
      b.onclick = () => { selectEl.value = val; sync(); drugInput.focus(); };
      buttons.push(b);
      quickStrip.append(b);
    }
    selectEl.addEventListener("change", sync);
    sync();
  };
  bindChipGroup(medOptions.quickFrequencies, freqSel);
  const sep = document.createElement("span");
  sep.className = "med-chip-sep";
  sep.textContent = "·";
  quickStrip.append(sep);
  bindChipGroup(medOptions.quickDurations, durSel, v => v.replace(" days", "d"));
  bar.append(formSel, drugInput, routeSel, freqSel, durSel, addBtn, quickStrip);
  target.parentElement.insertBefore(bar, target);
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
  return card;
}
function setup() {
  const form = document.getElementById("summary");
  const target = document.getElementById("summary-fields");
  const messages = document.getElementById("summary-status");
  const purgedCount = purgeExpiredDrafts(localStorage);
  if (purgedCount && messages) {
    messages.textContent = purgedCount + " saved draft(s) older than 7 days were auto-cleared for patient privacy (DPDP storage limit).";
  }
  const stepPanels = {};
  for (const name of ["patient","clinical","labs","discharge"]) {
    const panel = document.createElement("div");
    panel.className = "tab-panel";
    panel.dataset.stepPanel = name;
    panel.hidden = name !== "patient";
    target.append(panel);
    stepPanels[name] = panel;
  }
  let clinicalCard, dischargeCard;
  const currentSpecialty = () => globalThis.WARD_SPECIALTIES ? globalThis.WARD_SPECIALTIES.currentId() : "surgery";
  const refreshSpecialtyChips = () => {
    const active = chipsForSpecialty(currentSpecialty());
    if (clinicalCard) attachQuickChips(clinicalCard, "course", active.courseChips);
    if (dischargeCard) attachQuickChips(dischargeCard, "advice", active.adviceChips);
  };
  for (const [step, title, fields] of sections) {
    const card = block(stepPanels[step], title, fields);
    if (step === "clinical") {
      clinicalCard = card;
      for (const fieldName of ["complaints","history","exam","course"]) {
        attachSlashCommands(card.querySelector('[name="' + fieldName + '"]'), currentSpecialty);
      }
    }
    if (step === "discharge") {
      dischargeCard = card;
      attachSlashCommands(card.querySelector('[name="advice"]'), currentSpecialty);
      attachMedBuilder(card, "treatment", "Inpatient treatment");
      attachMedBuilder(card, "medicines", "Take-home medicine");
    }
  }
  refreshSpecialtyChips();
  const specialtySel = document.getElementById("summary-specialty");
  if (specialtySel && globalThis.WARD_SPECIALTIES) {
    for (const p of globalThis.WARD_SPECIALTIES.list()) specialtySel.add(new Option(p.label, p.id));
    specialtySel.value = currentSpecialty();
    specialtySel.onchange = () => {
      globalThis.WARD_SPECIALTIES.setCurrentId(specialtySel.value);
      refreshSpecialtyChips();
    };
  }
  const jumpBtn = document.getElementById("jump-assistant");
  const sideDrawer = document.querySelector(".summary-side");
  const mainPane = document.querySelector(".summary-main");
  if (jumpBtn && sideDrawer && mainPane) {
    let atAssistant = false;
    jumpBtn.onclick = () => {
      atAssistant = !atAssistant;
      (atAssistant ? sideDrawer : mainPane).scrollIntoView({behavior:"smooth", block:"start"});
      jumpBtn.textContent = atAssistant ? "Back to Form ▴" : "PDFs & AI ▾";
    };
  }
  for (const [panel,columns] of Object.entries(panels)) {
    block(stepPanels.labs, panel + " (manual row)", columns.map((name,index)=>[panel+index,name,name==="Date" ? "date" : "text"]));
  }
  const extraCard = block(stepPanels.labs, "Imaging, Microbiology, Histopathology & Other Investigations", [["otherLabs","USG, CT, X-Ray, ECG, Culture/Sensitivity, Biopsy/HPE, Tumor Markers or any custom lab","long"]]);
  attachQuickChips(extraCard, "otherLabs", imagingMicroChips);
  attachSlashCommands(extraCard.querySelector('[name="otherLabs"]'), currentSpecialty);

  const stepTabs = [...document.querySelectorAll("[data-step]")];
  const showStep = name => {
    for (const btn of stepTabs) btn.setAttribute("aria-selected", String(btn.dataset.step === name));
    for (const [key, panel] of Object.entries(stepPanels)) panel.hidden = key !== name;
  };
  for (const btn of stepTabs) btn.onclick = () => showStep(btn.dataset.step);

  const toolTabs = [...document.querySelectorAll(".tab-btn[data-tool]")];
  const toolPanels = [...document.querySelectorAll(".tab-panel[data-tool-panel]")];
  const showTool = name => {
    for (const btn of toolTabs) btn.setAttribute("aria-selected", String(btn.dataset.tool === name));
    for (const panel of toolPanels) panel.hidden = panel.dataset.toolPanel !== name;
  };
  for (const btn of toolTabs) btn.onclick = () => showTool(btn.dataset.tool);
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
  if (globalThis.UnitConfig) {
    globalThis.UnitConfig.applyUnitFromHash();
    const defaults = globalThis.UnitConfig.loadUnit();
    for (const [k, v] of Object.entries(defaults)) {
      if (k !== "specialty" && !String(draft[k] || "").trim()) draft[k] = v;
    }
  }
  openedKey = patientKey(draft);
  for (const [key,value] of Object.entries(draft)) if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
  const series = Array.isArray(draft.labSeries) ? draft.labSeries : [];
  const summary = document.getElementById("confirmed-labs");
  const candidates = document.getElementById("report-review");
  const reportStatus = document.getElementById("report-status");
  const pdfInput = document.getElementById("lab-pdfs");
  const pdfMeta = document.getElementById("pdf-file-meta");
  if (pdfInput && pdfMeta) {
    pdfInput.addEventListener("change", () => {
      const count = pdfInput.files.length;
      pdfMeta.textContent = count ? count + " PDF(s) selected" : ".pdf";
    });
  }
  const sourceUrls = [];
  let importedIds = series.length ? {uhid:cleanId(draft.uhid), ip:cleanIp(draft.ip)} : {uhid:"", ip:""};
  const key = cleanId;
  const ipKey = cleanIp;
  const currentFields = () => ({
    uhid: form.elements.namedItem("uhid").value,
    ip: form.elements.namedItem("ip").value
  });
  const currentPatient = () => {
    const fields = currentFields();
    return key(fields.uhid) || key(fields.ip);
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
    const fitBox = document.getElementById("print-fit");
    const manual = manualRows(fields);
    const rows = [...series, ...(Array.isArray(manual) ? manual : [])];
    if (fitBox) {
      const fit = estimatePrintFit(fields, rows);
      fitBox.textContent = fit.message;
      fitBox.className = fit.overLimit ? "print-fit warn" : "print-fit";
      const fillBar = document.getElementById("print-fit-fill");
      if (fillBar) {
        const pct = Math.max(8, Math.min(100, Math.round((fit.lines / 96) * 100)));
        fillBar.style.width = pct + "%";
        fillBar.className = fit.overLimit ? "print-fit-fill warn" : "print-fit-fill";
      }
    }
    const ctxName = document.getElementById("ctx-name");
    if (ctxName) {
      const ageSex = [fields.age, fields.sex].filter(Boolean).join("");
      ctxName.textContent = (fields.name?.trim() || "New Patient Draft") + (ageSex ? " · " + ageSex : "");
      const ctxIds = document.getElementById("ctx-ids");
      if (ctxIds) {
        const parts = [fields.uhid?.trim() && "UHID " + cleanId(fields.uhid), fields.ip?.trim() && "IP " + cleanId(fields.ip)].filter(Boolean);
        ctxIds.textContent = parts.length ? parts.join(" · ") : "Enter UHID or IP to lock draft";
      }
      const ctxStay = document.getElementById("ctx-stay");
      if (ctxStay) {
        const dates = [fields.admit && "DOA " + wordDate(fields.admit), fields.discharge && "DOD " + wordDate(fields.discharge)].filter(Boolean).join(" → ");
        const loc = [fields.unit?.trim(), fields.ward?.trim()].filter(Boolean).join(" · ");
        ctxStay.textContent = [loc, dates].filter(Boolean).join(" | ") || "Unit & admission dates will appear here";
      }
      const saveBadge = document.getElementById("ctx-save-badge");
      if (saveBadge) {
        saveBadge.textContent = dirty ? "UNSAVED EDITS" : (openedKey ? "DRAFT SAVED" : "NEW DRAFT");
        saveBadge.className = dirty ? "badge badge-warn" : (openedKey ? "badge badge-ok" : "badge badge-neutral");
      }
      const readyBadge = document.getElementById("ctx-ready-badge");
      if (readyBadge) {
        const warnings = checkBeforePrinting(fields, rows);
        readyBadge.textContent = warnings.length ? warnings.length + " TO CHECK" : "0 WARNINGS · READY";
        readyBadge.className = warnings.length ? "badge badge-warn" : "badge badge-ok";
      }
      const demoDone = ["name","uhid","ip","admit"].filter(n => String(fields[n] || "").trim()).length;
      const setMeta = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      setMeta("rail-meta-patient", demoDone === 4 ? "✓" : demoDone + "/4");
      setMeta("rail-meta-clinical", (fields.diagnosis?.trim() && fields.course?.trim()) ? "✓" : (fields.diagnosis?.trim() || fields.course?.trim() ? "…" : "—"));
      setMeta("rail-meta-labs", String(rows.length));
      setMeta("rail-meta-discharge", (fields.medicines?.trim() && fields.advice?.trim()) ? "✓" : (fields.medicines?.trim() ? "Rx" : "—"));
    }
    const headerSub = document.getElementById("header-unit-sub");
    if (headerSub && fields.unit?.trim()) {
      headerSub.textContent = fields.unit.trim() + " · Offline PWA — verify every value before printing";
    }
  }
  const railCopyUnit = document.getElementById("rail-copy-unit");
  if (railCopyUnit && globalThis.UnitConfig) {
    railCopyUnit.onclick = async () => {
      const saved = globalThis.UnitConfig.loadUnit();
      const fields = Object.fromEntries(new FormData(form));
      const payload = Object.keys(saved).length ? saved : {
        unit: fields.unit, ward: fields.ward, unitHead: fields.unitHead,
        consultants: fields.consultants, followUp: fields.followUp, emergency: fields.emergency
      };
      const link = globalThis.UnitConfig.encodeUnitLink(payload, location.href.replace(/surgery-summary\.html.*$/, ""));
      try {
        await navigator.clipboard.writeText(link);
        railCopyUnit.textContent = "Copied #unit= link ✓";
        setTimeout(() => { railCopyUnit.textContent = "Copy #unit= setup link"; }, 2200);
      } catch {
        prompt("Copy and share this #unit= link in your WhatsApp group:", link);
      }
    };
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
  const insertAbnBtn = document.getElementById("insert-abnormal-labs");
  if (insertAbnBtn) {
    insertAbnBtn.onclick = () => {
      const manual = manualRows(Object.fromEntries(new FormData(form)));
      const allRows = [...series, ...(Array.isArray(manual) ? manual : [])];
      const text = formatAbnormalLabSummary(allRows);
      if (!text) return;
      const courseEl = form.elements.namedItem("course");
      if (!courseEl) return;
      courseEl.value = appendLine(courseEl.value, text);
      courseEl.dispatchEvent(new Event("input", {bubbles:true}));
      showStep("clinical");
      courseEl.focus();
      reportStatus.textContent = "Abnormal labs inserted into Course in hospital.";
    };
  }
  function renderSeries() {
    summary.replaceChildren();
    const abnormals = findAbnormalLabs(series);
    if (insertAbnBtn) insertAbnBtn.hidden = !abnormals.length;
    for (const group of [...series].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))) {
      const row = make("article");
      const cols = allPanels[group.panel] || panels[group.panel] || [];
      const details = Object.entries(group.values).map(([index,result])=>(cols[index] || ("Item " + index)) + " " + result);
      const rowAbn = findAbnormalLabs([group]);
      row.append(make("strong",(panelLabels[group.panel] || group.panel) + " - " + wordDate(group.date) + (group.time ? " " + group.time : "")));
      if (rowAbn.length) {
        const flags = document.createElement("div");
        flags.className = "summary-actions";
        flags.style.width = "100%";
        for (const item of rowAbn) {
          const arrow = item.direction === "high" ? " ▲" : (item.direction === "low" ? " ▼" : " !");
          const pill = make("span", item.name + " " + item.raw + arrow);
          pill.className = "badge badge-urgent";
          flags.append(pill);
        }
        row.append(flags);
      }
      row.append(make("p",details.join(", ")));
      const remove = make("button","Remove");
      remove.type = "button";
      remove.className = "secondary";
      remove.onclick = () => {
        series.splice(series.indexOf(group),1);
        if (!series.length) importedIds = {uhid:"", ip:""};
        dirty = true;
        renderSeries();
        renderPrep();
      };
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
    const cols = allPanels[group.panel] || panels[group.panel] || [];
    const labInputs = cols.slice(1).map((name,index) => {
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
    const cardStatus = make("p");
    cardStatus.setAttribute("role","status");
    const add = make("button","Add confirmed " + group.panel + " row");
    add.type = "button";
    const fail = message => {
      cardStatus.textContent = message;
      reportStatus.textContent = message;
    };
    add.onclick = () => {
      const patient = currentPatient();
      const fields = currentFields();
      const values = Object.fromEntries(labInputs.map((input,index)=>[index+1,input.value.trim()]).filter(([,value])=>value));
      if (!patient) return fail("Enter the draft UHID or IP number first.");
      if (series.length && !identifiersCompatible(importedIds, fields)) {
        return fail("Confirmed results belong to another identifier. Remove those rows before switching patients.");
      }
      if ((report.uhid && key(fields.uhid) && key(report.uhid) !== key(fields.uhid)) ||
          (report.ip && key(fields.ip) && ipKey(report.ip) !== ipKey(fields.ip))) {
        return fail("Report and draft identifiers differ. Check the source before continuing.");
      }
      if (!confirmBox.checked || !dateInput.value || !Object.keys(values).length) {
        return fail("Add a collection date and at least one result, then confirm you checked the source.");
      }
      const duplicate = series.some(existing =>
        existing.panel === group.panel && existing.date === dateInput.value &&
        (existing.time || "") === (timeInput.value || "") &&
        JSON.stringify(existing.values) === JSON.stringify(values));
      if (duplicate) return fail("This exact " + group.panel + " row is already confirmed.");
      importedIds = {
        uhid: importedIds.uhid || key(fields.uhid),
        ip: importedIds.ip || ipKey(fields.ip)
      };
      series.push({panel:group.panel,date:dateInput.value,time:timeInput.value,values});
      dirty = true;
      card.remove();
      reportStatus.textContent = "Confirmed " + group.panel + " row added to the Word draft.";
      renderSeries();
      renderPrep();
    };
    card.append(make("h3", panelLabels[group.panel] || group.panel),grid,confirmLabel,cardStatus,add);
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
          if (report.reason === "id-conflict") {
            reportCard.append(make("p","Multiple patient UHIDs or IP numbers were found in this PDF. Check the original PDF and add rows manually."));
          } else if (report.reason === "multi-draw") {
            reportCard.append(make("p","Multiple collection dates or times were found in this PDF. Open the original PDF and add each dated row manually."));
          } else if (report.reason === "scanned") {
            reportCard.append(make("p","No selectable text was found (this looks like a scanned or image-only PDF). Open the original PDF and add results manually."));
          } else if (!report.rows.length) {
            reportCard.append(make("p","Selectable text was read, but no supported lab rows matched. Open the original PDF and add results manually or under Imaging & Other Investigations."));
          }
          if (report.ambiguous && report.rows.length) {
            reportCard.append(make("p","Conflicting values for the same test were omitted. Check the original PDF and enter the verified value manually."));
          }
          for (const row of report.rows) reviewRow(row,report,reportCard);
        } catch (err) {
          reportCard.append(make("p",(err && err.message ? err.message + " " : "") + "Could not extract this PDF. Use the original and add results manually."));
        }
      }
      reportStatus.textContent = "Review each report and add only the confirmed rows.";
      pdfInput.value = "";
      if (pdfMeta) pdfMeta.textContent = ".pdf";
    } finally { button.disabled = false; }
  };
  window.addEventListener("pagehide",()=>sourceUrls.forEach(url=>URL.revokeObjectURL(url)));
  renderSeries();
  renderPrep();
  bindSummaryWriter(form);
  bindAiDrafting(form, aiProxyUrl, {
    addLabCandidate: row => {
      showTool("pdfs");
      reviewRow(row, {}, candidates);
    },
    markAiDrafted: name => {
      const holder = form.elements.namedItem("aiDrafted");
      holder.value = [...new Set([...holder.value.split(",").filter(Boolean), name])].join(",");
      dirty = true;
      renderPrep();
    }
  }, aiFreeTier);
  document.getElementById("save-summary").onclick = () => {
    try {
      const fields = Object.fromEntries(new FormData(form));
      if (series.length && !identifiersCompatible(importedIds, fields)) {
        messages.textContent = "The patient identifier changed. Check the confirmed lab rows before saving.";
        return;
      }
      const draftKey = patientKey(fields);
      if (!draftKey) { messages.textContent = "Enter a UHID or IP number to save this preparation draft."; return; }
      if (openedKey && openedKey !== draftKey) {
        messages.textContent = "The identifier changed. Restore the original identifier or start a new preparation draft.";
        return;
      }
      localStorage.setItem(draftPrefix + draftKey,JSON.stringify({...fields,labSeries:series,savedAt:Date.now()}));
      openedKey = draftKey;
      if (series.length) {
        importedIds = {
          uhid: importedIds.uhid || key(fields.uhid),
          ip: importedIds.ip || ipKey(fields.ip)
        };
      }
      dirty = false;
      renderPrep();
      messages.textContent = "Preparation saved for " + draftKey.replace(":", " ") + " in this browser.";
    } catch { messages.textContent = "Could not save the draft in this browser."; }
  };
  form.onsubmit = event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (series.length && !identifiersCompatible(importedIds, data)) {
      messages.textContent = "The patient identifier changed. Check the confirmed lab rows before exporting.";
      return;
    }
    if (openedKey && openedKey !== patientKey(data)) {
      messages.textContent = "Restore the original identifier or open a new draft before exporting.";
      return;
    }
    const manual = manualRows(data);
    if (typeof manual === "string") { messages.textContent = manual; return; }
    const fileId = String(data.uhid || data.ip || "draft").trim().toUpperCase().replace(/[^A-Z0-9-]+/g,"-");
    const fileName = "discharge-" + fileId + "-" + istDay() + ".docx";
    for (const name of ["admit","discharge","CBC0","RFT0","LFT0"]) {
      if (data[name]) data[name] = data[name].split("-").reverse().join("/");
    }
    const url = URL.createObjectURL(fillMaster(data,[...series,...manual]));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url),5000);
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
  const precheckSheet = document.getElementById("precheck-sheet");
  const closePrecheck = document.getElementById("close-precheck");
  const previewSheet = document.getElementById("preview-sheet");
  const closePreview = document.getElementById("close-preview");
  const printPreviewBtn = document.getElementById("print-preview-btn");
  if (closePrecheck && precheckSheet) {
    closePrecheck.onclick = () => { precheckSheet.hidden = true; };
    precheckSheet.onclick = event => { if (event.target === precheckSheet) precheckSheet.hidden = true; };
  }
  if (closePreview && previewSheet) {
    closePreview.onclick = () => { previewSheet.hidden = true; };
    previewSheet.onclick = event => { if (event.target === previewSheet) previewSheet.hidden = true; };
  }
  if (printPreviewBtn) printPreviewBtn.onclick = () => window.print();
  window.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      document.getElementById("save-summary")?.click();
      return;
    }
    if (event.key !== "Escape") return;
    if (precheckSheet && !precheckSheet.hidden) precheckSheet.hidden = true;
    if (previewSheet && !previewSheet.hidden) previewSheet.hidden = true;
  });
  const previewBtn = document.getElementById("preview-summary");
  const previewMode = document.getElementById("preview-mode");
  const renderPreviewContent = () => {
    const data = Object.fromEntries(new FormData(form));
    const manual = manualRows(data);
    const rows = [...series, ...(Array.isArray(manual) ? manual : [])];
    const body = document.getElementById("preview-body");
    if (!body) return;
    const mode = previewMode ? previewMode.value : "doctor";
    body.innerHTML = mode === "doctor"
      ? buildPreviewHtml(data, rows, allPanels)
      : buildPatientHandoutHtml(data, mode);
  };
  if (previewMode) previewMode.onchange = renderPreviewContent;
  if (previewBtn && previewSheet) {
    previewBtn.onclick = () => {
      renderPreviewContent();
      previewSheet.hidden = false;
      closePreview?.focus();
    };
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
    if (precheckSheet) {
      precheckSheet.hidden = false;
      closePrecheck?.focus();
    }
  };
}
if (typeof document !== "undefined" && document.getElementById("summary")) setup();
