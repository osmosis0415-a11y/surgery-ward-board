import {masterParts, panels} from "./surgery-master.js";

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
export function fillMaster(values) {
  const content = masterParts["word/document.xml"].replace(/\{\{([a-zA-Z0-9]+)\}\}/g, (_,key) =>
    String(values[key] ?? "").split(/\r?\n/).map(escapeXml).join('</w:t><w:br/><w:t xml:space="preserve">'));
  return zip({...masterParts,"word/document.xml":content});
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
  block(target,...sections[2]);
  const draftKey = "surgery-summary-draft-v1";
  let draft = {};
  try { draft = JSON.parse(localStorage.getItem(draftKey) || "{}"); } catch {}
  const selected = sessionStorage.getItem("surgery-summary-uhid");
  sessionStorage.removeItem("surgery-summary-uhid");
  if (selected && draft.uhid !== selected) draft = {uhid:selected};
  for (const [key,value] of Object.entries(draft)) if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
  document.getElementById("save-summary").onclick = () => {
    try {
      localStorage.setItem(draftKey,JSON.stringify(Object.fromEntries(new FormData(form))));
      messages.textContent = "Draft saved in this browser.";
    } catch { messages.textContent = "Could not save the draft in this browser."; }
  };
  form.onsubmit = event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    for (const name of ["admit","discharge","CBC0","RFT0","LFT0"]) {
      if (data[name]) data[name] = data[name].split("-").reverse().join("/");
    }
    const url = URL.createObjectURL(fillMaster(data));
    const link = document.createElement("a");
    link.href = url;
    link.download = "surgery-discharge-draft.docx";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    messages.textContent = "Word draft downloaded. Check both sides in Word Print Preview after review.";
  };
}
if (typeof document !== "undefined") setup();
