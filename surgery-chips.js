// Surgery quick-insert templates and structured medication line builder.
// Pure helpers — nothing is auto-inserted without an explicit PG tap, and nothing overwrites typed text.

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

export const medOptions = {
  forms:["Tab","Inj","Cap","Syp","Oint"],
  routes:["PO","IV","IM","Topical"],
  frequencies:["OD","BD","TDS","QID","HS","SOS"],
  durations:["3 days","5 days","7 days","14 days","Cont."]
};

export function chipsForSpecialty(specialtyId) {
  const reg = globalThis.WARD_SPECIALTIES;
  const profile = reg ? reg.get(specialtyId) : null;
  return {
    courseChips: profile ? profile.courseChips : courseChips,
    adviceChips: profile ? profile.adviceChips : adviceChips
  };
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
