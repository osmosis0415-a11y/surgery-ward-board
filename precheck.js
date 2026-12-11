// "Check before printing" and abnormal lab detector across all 12 hospital investigation panels.
// Warnings only: it never fills in or changes a value automatically.

export const mandatoryFields = [
  ["name","Patient name"],["uhid","UHID"],["ip","IP number"],["admit","Admission date"],["discharge","Discharge date"],
  ["diagnosis","Diagnosis"],["complaints","Presenting complaints"],["treatment","Treatment received during admission"],
  ["course","Course in hospital"],["medicines","Take-home medicines confirmed by SR"],["advice","Discharge advice"],
  ["followUp","Review / follow-up"],["condition","Condition at discharge"],["signers","Consultant names"]
];

// Adult reference ranges across all 12 panels. WBC and platelets in thousands/cu.mm.
const ranges = {
  CBC: {
    1:{name:"WBC",low:4,high:11,scale:1000,words:["wbc","tlc","leucocyt","leukocyt","leucopen","leukopen","infection","sepsis"]},
    2:{name:"Platelet",low:150,high:450,scale:1000,words:["platelet","thrombocyt"]},
    3:{name:"Hb",low:12,high:17,words:["hb","haemoglobin","hemoglobin","anaemi","anemi","transfus","prbc","blood loss"]},
    5:{name:"PCV",low:36,high:50,words:["pcv","haematocrit","hematocrit","anaemi","anemi"]}
  },
  RFT: {
    1:{name:"Urea",low:15,high:45,words:["urea","renal","kidney","aki","azotemi","dehydrat"]},
    2:{name:"Creatinine",low:0.6,high:1.3,words:["creatinine","renal","kidney","aki","ckd","nephro"]},
    3:{name:"Potassium",low:3.5,high:5.1,words:["potassium","k+","hypokal","hyperkal","kcl"]},
    4:{name:"Sodium",low:135,high:145,words:["sodium","na+","hyponat","hypernat"]}
  },
  LFT: {
    2:{name:"Albumin",low:3.5,high:5.2,words:["albumin","hypoalbumin","nutrition"]},
    5:{name:"Total Bilirubin",low:0.2,high:1.2,words:["bilirubin","jaundice","icterus","hyperbilirubin"]},
    6:{name:"Direct Bilirubin",low:0,high:0.3,words:["bilirubin","jaundice","icterus","obstruct"]},
    7:{name:"AST",low:0,high:40,words:["ast","sgot","transaminase","liver enzyme","deranged lft","hepatitis"]},
    8:{name:"ALT",low:0,high:41,words:["alt","sgpt","transaminase","liver enzyme","deranged lft","hepatitis"]},
    9:{name:"ALP",low:40,high:130,words:["alp","alkaline phosphatase","cholestat","obstruct"]},
    10:{name:"GGT",low:0,high:60,words:["ggt","cholestat","obstruct"]}
  },
  COAG: {
    1:{name:"PT",low:10,high:14.5,words:["pt","prothrombin","coagul","warfarin","acitrom","ffp","vit k","vitamin k"]},
    2:{name:"INR",low:0.8,high:1.25,words:["inr","coagul","warfarin","acitrom","ffp","vit k","vitamin k","anticoagul"]},
    3:{name:"aPTT",low:24,high:38,words:["aptt","ptt","heparin","coagul"]},
    4:{name:"D-Dimer",low:0,high:0.5,words:["d-dimer","d dimer","dvt","embol","thromb"]}
  },
  SUGAR: {
    1:{name:"RBS",low:70,high:160,words:["rbs","sugar","glucose","hyperglyc","hypoglyc","diabet","insulin","dm"]},
    2:{name:"FBS",low:70,high:105,words:["fbs","fasting","sugar","glucose","diabet","dm"]},
    3:{name:"PPBS",low:70,high:145,words:["ppbs","sugar","glucose","diabet","dm"]},
    4:{name:"HbA1c",low:4,high:6.4,words:["hba1c","glycated","diabet","dm","glycaemic","glycemic"]}
  },
  ELECTROLYTES: {
    1:{name:"Chloride",low:98,high:107,words:["chloride","cl-","acidosis","alkalosis","electrolyte"]},
    2:{name:"Calcium",low:8.5,high:10.5,words:["calcium","hypocalc","hypercalc","electrolyte"]},
    3:{name:"Ionized Ca",low:1.12,high:1.32,words:["calcium","ionized","ionised","hypocalc"]},
    4:{name:"Magnesium",low:1.7,high:2.4,words:["magnesium","mg","hypomag","electrolyte"]},
    5:{name:"Phosphorus",low:2.5,high:4.5,words:["phosphorus","phosphate","electrolyte"]},
    6:{name:"Uric Acid",low:2.5,high:7.2,words:["uric acid","gout","hyperuric"]}
  },
  INFLAM: {
    1:{name:"Amylase",low:25,high:115,words:["amylase","pancreatit"]},
    2:{name:"Lipase",low:10,high:70,words:["lipase","pancreatit"]},
    3:{name:"CRP",low:0,high:6,words:["crp","c-reactive","inflammat","infection","sepsis"]},
    4:{name:"ESR",low:0,high:20,words:["esr","inflammat","infection"]},
    5:{name:"Procalcitonin",low:0,high:0.5,words:["procalcitonin","pct","sepsis","infection","antibiotic"]},
    6:{name:"Lactate",low:0.5,high:2.2,words:["lactate","lactic","sepsis","shock","ischemi","ischaemi"]},
    7:{name:"Troponin I",low:0,high:0.04,words:["troponin","trop","mi","cardiac","acs","infarct"]},
    8:{name:"LDH",low:120,high:250,words:["ldh","haemoly","hemoly","malignan"]}
  },
  THYROID: {
    1:{name:"TSH",low:0.4,high:4.5,words:["tsh","thyroid","hypothyroid","hyperthyroid","thyroxine","eltroxin"]}
  },
  LIPID: {
    1:{name:"Total Cholesterol",low:0,high:200,words:["cholesterol","dyslipid","statin","atorvastatin"]},
    2:{name:"Triglycerides",low:0,high:150,words:["triglyceride","dyslipid","pancreatit","statin"]},
    4:{name:"LDL",low:0,high:130,words:["ldl","dyslipid","statin","atorvastatin"]}
  },
  ABG: {
    1:{name:"pH",low:7.35,high:7.45,words:["ph","acidosis","alkalosis","abg"]},
    2:{name:"pCO2",low:35,high:45,words:["pco2","paco2","hypercap","respiratory","abg"]},
    3:{name:"pO2",low:80,high:105,words:["po2","pao2","hypox","oxygen","abg"]},
    4:{name:"HCO3",low:22,high:26,words:["hco3","bicarbonate","acidosis","alkalosis","abg"]}
  },
  SEROLOGY: {
    1:{name:"HIV I & II",qualitative:"reactive",words:["hiv","retroviral","art","seropositive"]},
    2:{name:"HBsAg",qualitative:"reactive",words:["hbsag","hepatitis b","hbv","seropositive"]},
    3:{name:"Anti-HCV",qualitative:"reactive",words:["hcv","hepatitis c","seropositive"]},
    4:{name:"VDRL",qualitative:"reactive",words:["vdrl","syphilis","rpr"]},
    5:{name:"Dengue",qualitative:"reactive",words:["dengue","ns1","febrile"]}
  },
  URINE: {
    1:{name:"Urine Albumin",qualitative:"urine",words:["proteinuria","albuminuria","urine albumin","nephro","uti"]},
    2:{name:"Urine Sugar",qualitative:"urine",words:["glycosuria","urine sugar","diabet","dm"]},
    3:{name:"Urine Ketones",qualitative:"urine",words:["ketone","ketonuria","dka","starvation"]}
  }
};

const isoDate = value => {
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? match[3] + "-" + match[2] + "-" + match[1] : "";
};
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const display = iso => iso.split("-").reverse().join("/");

const durationPattern = /(?:[x×*]|\bfor)\s*(\d+)\s*(days?|d|weeks?|wks?)\b/gi;
export function durations(text) {
  const found = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    for (const match of line.matchAll(durationPattern)) {
      const count = Number(match[1]) * (/^w/i.test(match[2]) ? 7 : 1);
      found.push({line:line.trim(), days:count});
    }
  }
  return found;
}

function number(value) {
  const match = String(value || "").replace(/,/g,"").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function mentioned(words, text) {
  const lower = text.toLowerCase();
  return words.some(word => word.length <= 3
    ? new RegExp("(^|[^a-z])" + word.replace(/[+]/g,"\\+") + "([^a-z]|$)").test(lower)
    : lower.includes(word));
}

function isQualitativeAbnormal(kind, raw) {
  const text = String(raw || "").trim();
  if (!text) return false;
  if (kind === "reactive") {
    if (/\b(?:non[-\s]?reactive|negative|not\s+detected)\b/i.test(text)) return false;
    return /\b(?:reactive|positive|detected)\b/i.test(text);
  }
  if (kind === "urine") {
    return /^(?:[2-4]\+(?:\s|$)|(?:positive|present)\b)/i.test(text);
  }
  return false;
}

export function findAbnormalLabs(series = []) {
  const out = [];
  const sorted = [...series].sort((a, b) => String((a.date || "") + (a.time || "")).localeCompare(String((b.date || "") + (b.time || ""))));
  for (const row of sorted) {
    for (const [index, raw] of Object.entries(row.values || {})) {
      const range = ranges[row.panel]?.[index];
      if (!range) continue;
      if (range.qualitative) {
        if (!isQualitativeAbnormal(range.qualitative, raw)) continue;
        out.push({
          panel: row.panel,
          date: row.date || "",
          time: row.time || "",
          index: String(index),
          name: range.name,
          raw: String(raw).trim(),
          direction: "positive",
          words: range.words
        });
        continue;
      }
      let value = number(raw);
      if (value === null) continue;
      if (range.scale && /lakh/i.test(raw)) value = value * 100;
      else if (range.scale && value >= range.scale) value = value / range.scale;
      if (value >= range.low && value <= range.high) continue;
      out.push({
        panel: row.panel,
        date: row.date || "",
        time: row.time || "",
        index: String(index),
        name: range.name,
        raw: String(raw).trim(),
        direction: value < range.low ? "low" : "high",
        low: range.low,
        high: range.high,
        words: range.words
      });
    }
  }
  return out;
}

export function formatAbnormalLabSummary(series = []) {
  const abnormals = findAbnormalLabs(series);
  if (!abnormals.length) return "";
  const byDate = new Map();
  for (const item of abnormals) {
    const label = item.date ? display(item.date) : "Undated";
    if (!byDate.has(label)) byDate.set(label, []);
    byDate.get(label).push(item.name + " " + item.raw + " (" + item.direction + ")");
  }
  const parts = [...byDate.entries()].map(([date, list]) => date + ": " + list.join(", "));
  return "Abnormal labs — " + parts.join("; ") + ".";
}

const narrativeFields = [
  "diagnosis","complaints","history","past","personal","family","exam",
  "treatment","course","medicines","advice","followUp","otherLabs"
];
function wrappedLines(text, width = 88) {
  const clean = String(text || "").trim();
  if (!clean) return 0;
  return clean.split(/\r?\n/).reduce((sum, line) => sum + Math.max(1, Math.ceil(line.trim().length / width)), 0);
}

export function estimatePrintFit(fields = {}, series = []) {
  let lines = 32;
  for (const name of narrativeFields) lines += wrappedLines(fields[name]);
  const coreCounts = ["CBC","RFT","LFT"].reduce((sum, panel) => {
    const count = series.filter(row => row.panel === panel).length;
    return sum + Math.max(0, count - 1);
  }, 0);
  const extraPanelRows = series.filter(row => !["CBC","RFT","LFT"].includes(row.panel)).length;
  lines += coreCounts * 1.6 + extraPanelRows * 1.8;
  if (String(fields.oncologist || "").trim()) lines += 1.5;
  if (String(fields.oncologySignoff || "").trim()) lines += 1.5;
  const pages = Math.max(1, Math.round((lines / 46) * 10) / 10);
  const overLimit = pages > 2;
  const message = overLimit
    ? "Estimated Word length is ~" + pages.toFixed(1) + " pages — may spill onto page 3. Trim long notes or older lab rows and check Word Print Preview to stay front-and-back."
    : "Estimated Word length: ~" + pages.toFixed(1) + " / 2 pages (likely fits front-and-back; verify in Word Print Preview).";
  return {pages, lines:Math.round(lines), overLimit, message};
}

export function checkBeforePrinting(fields, series = []) {
  const warnings = [];
  const missing = mandatoryFields.filter(([name]) => !String(fields[name] || "").trim()).map(([,label]) => label);
  if (missing.length) warnings.push({kind:"missing", text:"Empty: " + missing.join(", ") + "."});

  const admit = isoDate(fields.admit), discharge = isoDate(fields.discharge);
  const stay = admit && discharge ? days(admit, discharge) : null;
  if (stay !== null && stay < 0) {
    warnings.push({kind:"dates", text:"Discharge date " + display(discharge) + " is before admission date " + display(admit) + "."});
  }
  if (stay !== null && stay >= 0) {
    const limit = Math.max(stay, 1);
    for (const item of durations(fields.treatment)) {
      if (item.days > limit) {
        warnings.push({kind:"duration", text:"Inpatient treatment lists " + item.days + " days on a " + stay + "-day stay: \"" + item.line + "\"."});
      }
    }
  }

  const narrative = [fields.course, fields.history, fields.treatment, fields.diagnosis, fields.otherLabs].join(" ");
  const flagged = new Set();
  for (const item of findAbnormalLabs(series)) {
    if (mentioned(item.words, narrative) || flagged.has(item.name)) continue;
    flagged.add(item.name);
    const when = item.date ? " on " + display(item.date) : "";
    const detail = item.direction === "positive"
      ? item.name + " " + item.raw + when + " is reactive/abnormal and is not mentioned in the course or history."
      : item.name + " " + item.raw + when + " is " + item.direction + " (usual " + item.low + "-" + item.high + ") and is not mentioned in the course or history.";
    warnings.push({kind:"lab", text:detail});
  }
  const fit = estimatePrintFit(fields, series);
  if (fit.overLimit) warnings.push({kind:"layout", text:fit.message});
  const aiFields = String(fields.aiDrafted || "").split(",").filter(Boolean);
  if (aiFields.length) {
    const labels = Object.fromEntries([...mandatoryFields, ["history","History of presenting illness"], ["past","Past history"],
      ["personal","Personal history"], ["family","Family history"], ["exam","Examination"]]);
    warnings.push({kind:"ai", text:"AI-drafted text in: " + aiFields.map(name => labels[name] || name).join(", ") + ". Check it against the chart before printing."});
  }
  return warnings;
}
