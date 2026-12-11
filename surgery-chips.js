// Clinical quick-insert templates, Canvas/Epic-style slash macros, and Eka/HealthPlix-style medication helpers.
// Pure helpers — nothing is auto-inserted without an explicit PG tap or keystroke, and nothing overwrites typed text.

export const courseChips = [
  {label:"Uneventful post-op", text:"Postoperative recovery was uneventful with stable vitals, clean surgical wound, and progressive oral intake."},
  {label:"Wound & dressing", text:"Surgical wound inspected on rounds; wound clean and dry, sterile dressing completed."},
  {label:"SR & consultant review", text:"Case reviewed with Senior Resident and Consultant; cleared for discharge with follow-up plan."}
];

export const adviceChips = [
  {label:"Wound care", text:"Keep the surgical wound clean and dry; avoid soaking until OPD review."},
  {label:"Suture removal", text:"Attend Surgery OPD on [date] for wound inspection / suture removal."},
  {label:"Red-flag signs", text:"Report immediately to Emergency for fever, increasing pain, wound redness/discharge, persistent vomiting, or abdominal distension."},
  {label:"Diet & activity", text:"Take normal/soft diet as tolerated; avoid heavy lifting or strenuous activity for [duration]."}
];

export const slashMacros = [
  {cmd:"/lapappy", label:"Lap Appendicectomy", text:"Underwent laparoscopic appendicectomy on [date] under GA; inflamed appendix removed and haemostasis achieved. Postoperative recovery was uneventful with stable vitals, tolerating soft diet, and clean port sites."},
  {cmd:"/lapchole", label:"Lap Cholecystectomy", text:"Underwent laparoscopic cholecystectomy on [date] under GA; critical view of safety achieved, gallbladder extracted intact. Postoperative course uneventful; tolerating oral diet, wound clean and dry."},
  {cmd:"/hernia", label:"Inguinal Hernia Repair", text:"Underwent [side] open Lichtenstein tension-free mesh hernioplasty on [date] under SA. Postoperative period uneventful; ambulating comfortably, voiding well, wound clean and dry."},
  {cmd:"/id", label:"Incision & Drainage", text:"Underwent incision and drainage of [site] abscess on [date] under [anaesthesia]; pus drained and sent for culture/sensitivity, cavity packed with sterile gauze. Daily dressing done; wound healthy and granulating."},
  {cmd:"/normal", label:"Normal Systemic Exam", text:"Conscious, oriented, afebrile, haemodynamically stable (BP [BP] mmHg, PR [PR]/min, SpO2 [SpO2]% RA). CVS: S1 S2 normal; RS: bilateral air entry equal, clear; P/A: soft, non-tender, bowel sounds present."},
  {cmd:"/pod", label:"Uneventful POD Recovery", text:"POD [day]: Afebrile, haemodynamically stable, tolerating oral soft diet, passing flatus/stools, surgical wound clean and dry. Cleared for discharge."},
  {cmd:"/wound", label:"Wound Care Advice", text:"Keep the surgical wound clean and dry; change sterile dressing every [interval] days and avoid soaking until OPD review."},
  {cmd:"/suture", label:"Suture Removal OPD", text:"Review in Surgery OPD on [date] (POD [day]) with this discharge summary for wound inspection and suture removal."},
  {cmd:"/redflags", label:"Surgical Red Flags", text:"Report immediately to Casualty / Emergency for high-grade fever, worsening pain, redness or pus/discharge from wound, persistent vomiting, or abdominal distension."}
];

export const commonDrugs = [
  "Cefuroxime Axetil 500 mg",
  "Amoxicillin + Clavulanate (Augmentin) 625 mg",
  "Cefixime 200 mg",
  "Ceftriaxone 1 g",
  "Metronidazole 400 mg",
  "Piperacillin + Tazobactam 4.5 g",
  "Amikacin 500 mg",
  "Pantoprazole 40 mg",
  "Rabeprazole 20 mg",
  "Paracetamol 650 mg",
  "Aceclofenac 100 mg + Paracetamol 325 mg",
  "Tramadol 50 mg",
  "Diclofenac 50 mg",
  "Ondansetron 4 mg",
  "Trypsin + Chymotrypsin",
  "Serratiopeptidase 10 mg",
  "Lactulose 15 mL",
  "Enoxaparin 40 mg",
  "Tranexamic Acid 500 mg",
  "Ferrous Ascorbate + Folic Acid",
  "Multivitamin / B-Complex",
  "Metformin 500 mg",
  "Amlodipine 5 mg",
  "Atorvastatin 20 mg"
];

export const medOptions = {
  forms:["Tab","Inj","Cap","Syp","Oint"],
  routes:["PO","IV","IM","Topical"],
  frequencies:["OD","BD","TDS","QID","HS","SOS"],
  quickFrequencies:["OD","BD","TDS","SOS"],
  durations:["3 days","5 days","7 days","14 days","Cont."],
  quickDurations:["5 days","7 days","14 days","Cont."]
};

export function chipsForSpecialty(specialtyId) {
  const reg = globalThis.WARD_SPECIALTIES;
  const profile = reg ? reg.get(specialtyId) : null;
  return {
    courseChips: profile ? profile.courseChips : courseChips,
    adviceChips: profile ? profile.adviceChips : adviceChips
  };
}

export function matchSlashMacros(query, specialtyId = "surgery") {
  const raw = String(query || "").trim().toLowerCase().replace(/^\/+/, "");
  const active = chipsForSpecialty(specialtyId);
  const specExtras = [...active.courseChips, ...active.adviceChips].map(item => ({
    cmd: "/" + item.label.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12),
    label: item.label,
    text: item.text
  }));
  const seen = new Set();
  const pool = [];
  for (const m of [...slashMacros, ...specExtras]) {
    if (seen.has(m.cmd)) continue;
    seen.add(m.cmd);
    pool.push(m);
  }
  if (!raw) return pool.slice(0, 7);
  return pool.filter(m => m.cmd.slice(1).includes(raw) || m.label.toLowerCase().includes(raw)).slice(0, 7);
}

export function nextPlaceholderRange(text, fromIndex = 0) {
  const str = String(text || "");
  const slice = str.slice(Math.max(0, fromIndex));
  const m = slice.match(/\[[^\[\]\r\n]{1,32}\]/);
  if (m) return {start: Math.max(0, fromIndex) + m.index, end: Math.max(0, fromIndex) + m.index + m[0].length};
  if (fromIndex > 0) {
    const wrap = str.match(/\[[^\[\]\r\n]{1,32}\]/);
    if (wrap) return {start: wrap.index, end: wrap.index + wrap[0].length};
  }
  return null;
}

export function formatMedLine({form = "", drug = "", route = "", frequency = "", duration = ""} = {}) {
  const cleanDrug = String(drug || "").trim();
  if (!cleanDrug) return "";
  const dur = String(duration || "").trim();
  const durPart = !dur ? "" : /^cont/i.test(dur) ? dur : "x " + dur;
  return [
    String(form || "").trim(),
    cleanDrug,
    String(route || "").trim(),
    String(frequency || "").trim(),
    durPart
  ].filter(Boolean).join(" ");
}

export function appendLine(existing, line) {
  const addition = String(line || "").trim();
  if (!addition) return String(existing || "");
  const current = String(existing || "").trim();
  return current ? current + "\n" + addition : addition;
}
