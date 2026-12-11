// "Check before printing" for the discharge summary.
// Warnings only: it never fills in or changes a value.

export const mandatoryFields = [
  ["name","Patient name"],["uhid","UHID"],["ip","IP number"],["admit","Admission date"],["discharge","Discharge date"],
  ["diagnosis","Diagnosis"],["complaints","Presenting complaints"],["treatment","Treatment received during admission"],
  ["course","Course in hospital"],["medicines","Take-home medicines confirmed by SR"],["advice","Discharge advice"],
  ["followUp","Review / follow-up"],["condition","Condition at discharge"],["signers","Consultant names"]
];

// Adult reference ranges in the units the lab PDFs use. WBC and platelets in thousands/cu.mm.
// Words that count as "mentioned in the course" for each test.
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

// "x 5 days", "for 2 weeks", "* 10 d"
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

export function findAbnormalLabs(series = []) {
  const out = [];
  const sorted = [...series].sort((a, b) => String((a.date || "") + (a.time || "")).localeCompare(String((b.date || "") + (b.time || ""))));
  for (const row of sorted) {
    for (const [index, raw] of Object.entries(row.values || {})) {
      const range = ranges[row.panel]?.[index];
      let value = number(raw);
      if (!range || value === null) continue;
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
        high: range.high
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
// Rough line-budget estimate for keeping the Surgery master on 2 pages (front and back).
export function estimatePrintFit(fields = {}, series = []) {
  let lines = 32;
  for (const name of narrativeFields) lines += wrappedLines(fields[name]);
  const extraRows = ["CBC","RFT","LFT"].reduce((sum, panel) => {
    const count = series.filter(row => row.panel === panel).length;
    return sum + Math.max(0, count - 1);
  }, 0);
  lines += extraRows * 1.6;
  if (String(fields.oncologist || "").trim()) lines += 1.5;
  if (String(fields.oncologySignoff || "").trim()) lines += 1.5;
  const pages = Math.max(1, Math.round((lines / 46) * 10) / 10);
  const overLimit = pages > 2;
  const message = overLimit
    ? "Estimated Word length is ~" + pages.toFixed(1) + " pages — may spill onto page 3. Trim long notes or older lab rows and check Word Print Preview to stay front-and-back."
    : "Estimated Word length: ~" + pages.toFixed(1) + " / 2 pages (likely fits front-and-back; verify in Word Print Preview).";
  return {pages, lines:Math.round(lines), overLimit, message};
}

// fields: form values (dates as yyyy-mm-dd). series: confirmed lab rows [{panel,date,values:{index:value}}].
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
  for (const row of series) {
    for (const [index, raw] of Object.entries(row.values || {})) {
      const range = ranges[row.panel]?.[index];
      let value = number(raw);
      if (!range || value === null) continue;
      if (range.scale && /lakh/i.test(raw)) value = value * 100;
      else if (range.scale && value >= range.scale) value = value / range.scale;
      if (value >= range.low && value <= range.high) continue;
      if (mentioned(range.words, narrative) || flagged.has(range.name)) continue;
      flagged.add(range.name);
      const direction = value < range.low ? "low" : "high";
      const when = row.date ? " on " + display(row.date) : "";
      warnings.push({kind:"lab", text:range.name + " " + String(raw).trim() + when + " is " + direction +
        " (usual " + range.low + "-" + range.high + ") and is not mentioned in the course or history."});
    }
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
