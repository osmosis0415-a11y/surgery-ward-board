// Complete hospital investigation panel definitions (12 structured lab panels + Imaging/Microbiology/HPE chips).
// Core Word Master tables remain CBC, RFT, LFT; all extended panels render cleanly in A4 Preview and append after Word tables.

export const corePanels = ["CBC", "RFT", "LFT"];

export const allPanels = {
  CBC: ["Date", "WBC", "Platelet", "Hb", "RBC", "PCV"],
  RFT: ["Date", "Urea", "Creatinine", "Potassium", "Sodium"],
  LFT: ["Date", "Total Protein", "Albumin", "Globulin", "A:G", "Total Bilirubin", "Direct Bilirubin", "AST", "ALT", "ALP", "GGT"],
  COAG: ["Date", "PT", "INR", "aPTT", "D-Dimer", "Fibrinogen"],
  SUGAR: ["Date", "RBS", "FBS", "PPBS", "HbA1c"],
  ELECTROLYTES: ["Date", "Chloride", "Calcium", "Ionized Ca", "Magnesium", "Phosphorus", "Uric Acid"],
  INFLAM: ["Date", "Amylase", "Lipase", "CRP", "ESR", "Procalcitonin", "Lactate", "Troponin I", "LDH"],
  THYROID: ["Date", "TSH", "Total T3", "Total T4", "Free T3", "Free T4"],
  LIPID: ["Date", "Total Cholesterol", "Triglycerides", "HDL", "LDL", "VLDL"],
  ABG: ["Date", "pH", "pCO2", "pO2", "HCO3", "Base Excess", "SpO2"],
  SEROLOGY: ["Date", "HIV I & II", "HBsAg", "Anti-HCV", "VDRL", "Dengue"],
  URINE: ["Date", "Albumin", "Sugar", "Ketones", "Pus Cells", "RBC"]
};

export const panelLabels = {
  CBC: "CBC",
  RFT: "RFT",
  LFT: "LFT",
  COAG: "Coagulation Profile (PT / INR / aPTT)",
  SUGAR: "Glycaemic Profile (RBS / FBS / HbA1c)",
  ELECTROLYTES: "Extended Electrolytes",
  INFLAM: "Pancreatic, Inflammatory & Cardiac Markers",
  THYROID: "Thyroid Profile",
  LIPID: "Lipid Profile",
  ABG: "Arterial Blood Gas (ABG)",
  SEROLOGY: "Viral & Infectious Serology",
  URINE: "Urine Routine & Microscopy"
};

export const imagingMicroChips = [
  {label:"USG Abdomen", text:"USG Abdomen & Pelvis ([date]): [findings]."},
  {label:"CECT Abdomen", text:"CECT Abdomen & Pelvis ([date]): [findings]."},
  {label:"CXR PA", text:"Chest X-Ray PA ([date]): Bilateral lung fields clear; cardiothoracic ratio normal; no free gas under diaphragm."},
  {label:"ECG", text:"12-Lead ECG ([date]): Normal sinus rhythm, rate [HR]/min, no acute ST-T changes."},
  {label:"Culture & Sens.", text:"[Sample] Culture & Sensitivity ([date]): [organism / no growth after 48h]; sensitive to [antibiotics]."},
  {label:"Histopathology", text:"Histopathology / Biopsy ([date]): [specimen] — [impression]; report awaited / reviewed."},
  {label:"2D Echo", text:"2D Echo ([date]): LVEF [EF]%, no regional wall motion abnormality, normal valves."},
  {label:"Tumor Markers", text:"Tumor Markers ([date]): CEA [val] ng/mL, CA 19-9 [val] U/mL, AFP [val] ng/mL."}
];

function fmtDate(iso) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.split("-").reverse().join("/") : String(iso || "");
}

// Formats confirmed non-CBC/RFT/LFT panel rows into clean chronological lines for the Word .docx appendix.
export function formatExtraSeriesForWord(series = []) {
  const extras = series
    .filter(row => row && !corePanels.includes(row.panel) && allPanels[row.panel])
    .sort((a, b) => String((a.date || "") + (a.time || "")).localeCompare(String((b.date || "") + (b.time || ""))));
  if (!extras.length) return "";
  return extras.map(row => {
    const cols = allPanels[row.panel];
    const when = [fmtDate(row.date), row.time].filter(Boolean).join(" ");
    const vals = Object.entries(row.values || {})
      .filter(([, v]) => String(v || "").trim())
      .map(([idx, v]) => (cols[Number(idx)] || ("Item " + idx)) + ": " + String(v).trim());
    if (!vals.length) return "";
    return (panelLabels[row.panel] || row.panel) + (when ? " (" + when + ")" : "") + " — " + vals.join(", ");
  }).filter(Boolean).join("\n");
}
