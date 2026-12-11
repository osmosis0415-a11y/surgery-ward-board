const aliases = {
  "wbc count":["CBC",1],"wbc":["CBC",1],"total leucocyte count":["CBC",1],"tlc":["CBC",1],
  "platelet":["CBC",2],"platelet count":["CBC",2],"platelets":["CBC",2],
  "haemoglobin":["CBC",3],"hemoglobin":["CBC",3],"hb":["CBC",3],
  "rbc count":["CBC",4],"rbc":["CBC",4],"pcv":["CBC",5],"haematocrit":["CBC",5],"hematocrit":["CBC",5],
  "urea":["RFT",1],"blood urea":["RFT",1],"creatinine":["RFT",2],"serum creatinine":["RFT",2],
  "potassium":["RFT",3],"sodium":["RFT",4],
  "total protein":["LFT",1],"albumin":["LFT",2],"globulin":["LFT",3],"a/g ratio":["LFT",4],"a:g":["LFT",4],
  "total bilirubin":["LFT",5],"direct bilirubin":["LFT",6],"ast":["LFT",7],"sgot":["LFT",7],
  "alt":["LFT",8],"sgpt":["LFT",8],"alp":["LFT",9],"alkaline phosphatase":["LFT",9],"ggt":["LFT",10]
};
const specimenTag = /\(\s*(?:(?:EDTA|WHOLE|HEPARIN)\s+)?(?:BLOOD|SERUM|PLASMA)\s*\)/gi;
const hasSpecimenTag = /\(\s*(?:(?:EDTA|WHOLE|HEPARIN)\s+)?(?:BLOOD|SERUM|PLASMA)\s*\)/i;
const unitPattern = /^(?:Thousands\s*\/\s*cu\s*\.?\s*mm|mil\s*\/\s*cu\s*\.?\s*mm|mg\s*\/\s*dL|g\s*\/\s*dL|gm%|mmol\s*\/\s*L|mEq\s*\/\s*L|IU\s*\/\s*L|U\s*\/\s*L|%)(?=\s|$)/i;
const standaloneUnitPattern = /^(?:Thousands\s*\/\s*cu\s*\.?\s*mm|mil\s*\/\s*cu\s*\.?\s*mm|mg\s*\/\s*dL|g\s*\/\s*dL|gm%|mmol\s*\/\s*L|mEq\s*\/\s*L|IU\s*\/\s*L|U\s*\/\s*L|%)$/i;
const wrappedUnitPairs = [
  [/^(?:Thousands|mil)\s*\/\s*cu\.?$/i, /^\.?\s*mm$/i, (a, b) => a.replace(/\.$/, "") + "." + b.replace(/^\.?\s*/, "")],
  [/^(?:Thousands|mil)\s*\/$/i, /^cu\s*\.?\s*mm$/i, (a, b) => a.replace(/\s+/g, "") + b.replace(/\s+/g, "")],
  [/^(?:mg|g)\s*\/$/i, /^dL$/i, (a, b) => a.replace(/\s+/g, "") + b],
  [/^(?:mmol|mEq|IU|U)\s*\/$/i, /^L$/i, (a, b) => a.replace(/\s+/g, "") + b]
];
const normalizeIp = value => String(value || "").toUpperCase().replace(/\s+/g,"").replace(/^(?:IP)+(?=\d)/,"");

export function parseReport(text) {
  const raw = String(text || "");
  if (!raw.trim()) return {uhid:"", ip:"", rows:[], ambiguous:0, reason:"scanned"};
  text = raw.replace(specimenTag, "(SPECIMEN)");
  const draws = [...text.matchAll(/\bCollected\s+on\s*:\s*(\d{2})[\/-](\d{2})[\/-](\d{4})(?:\s*\/\s*(\d{2}:\d{2}))?/gi)];
  const distinctDates = new Set(draws.map(match => [match[3], match[2], match[1]].join("-")));
  const distinctTimes = new Set(draws.map(match => match[4]).filter(Boolean));
  const rawIPs = [...text.matchAll(/\bIP\s*(?:NO\.?|NUMBER)[ \t]*:[ \t]*((?:IP[ \t]*)*[A-Z]*[0-9][A-Z0-9-]*)\b/gi)];
  const distinctIPs = new Set(rawIPs.map(match => normalizeIp(match[1])));
  const rawUHIDs = [...text.matchAll(/\bUHID(?:\s*(?:NO\.?|NUMBER))?[ \t]*:[ \t]*([A-Z0-9-]+)\b/gi)];
  const distinctUHIDs = new Set(rawUHIDs.map(match => match[1].toUpperCase()));
  if (distinctIPs.size > 1 || distinctUHIDs.size > 1) {
    return {uhid:"", ip:"", rows:[], ambiguous:1, reason:"id-conflict"};
  }
  const uhid = rawUHIDs[0]?.[1] || "";
  const ip = rawIPs[0]?.[1] || "";
  if (distinctDates.size > 1 || distinctTimes.size > 1) {
    return {uhid, ip, rows:[], ambiguous:1, reason:"multi-draw"};
  }
  const collected = draws.find(match => match[4]) || draws[0];
  let date = "";
  if (collected) {
    const iso = [collected[3], collected[2], collected[1]].join("-");
    const time = new Date(iso);
    if (!Number.isNaN(time.getTime()) && time.toISOString().slice(0,10) === iso) date = iso;
  }
  const groups = new Map();
  const seen = new Map();
  const ambiguous = new Set();
  for (const line of text.split("\n")) {
    const row = line.trim().match(/^\*?\s*(.*?)\s*-?\s*\(SPECIMEN\)\s*([<>]?(?:\d+\.\d+|\d+))\s*(?:[↑↓*]|[HL](?=\s))?\s*(.*)$/i);
    if (!row) continue;
    const label = row[1].trim().replace(/-\s*$/,"").trim().toLowerCase();
    const mapping = Object.hasOwn(aliases,label) ? aliases[label] : null;
    const unit = row[3].match(unitPattern)?.[0];
    if (!mapping || !unit) continue;
    const [panel,index] = mapping;
    const value = row[2] + " " + unit.replace(/\s*\/\s*/g,"/").replace(/\s*\.\s*/g,".").trim();
    const key = panel + ":" + index;
    if (seen.has(key) && seen.get(key) !== value) ambiguous.add(key);
    seen.set(key,value);
    if (!groups.has(panel)) groups.set(panel,{panel,date,time:collected?.[4] || "",values:{}});
    groups.get(panel).values[index] = value;
  }
  for (const key of ambiguous) {
    const [panel,index] = key.split(":");
    delete groups.get(panel).values[index];
  }
  const rows = [...groups.values()].filter(group => Object.keys(group.values).length);
  return {uhid, ip, rows, ambiguous:ambiguous.size, reason:rows.length ? "" : "unsupported"};
}

const lineText = line => line.items.slice().sort((a,b) => a.x - b.x).map(item => item.text).join(" ");
const minX = line => Math.min(...line.items.map(item => item.x));
const hasSpecimenWithoutValue = text => {
  const tagged = text.replace(specimenTag, "(SPECIMEN)");
  return /\(SPECIMEN\)\s*$/i.test(tagged.trim());
};
const startsWithResult = text => /^[<>]?(?:\d+\.\d+|\d+)(?:\s|$)/.test(text.trim()) && !hasSpecimenTag.test(text);

export function pageText(items) {
  const positioned = items.filter(item => item.str?.trim() && item.transform).map(item => ({
    x:item.transform[4], y:item.transform[5], text:item.str.trim()
  })).sort((a,b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const item of positioned) {
    const line = lines.at(-1);
    if (line && line.y - item.y <= 3.5) line.items.push(item);
    else lines.push({y:item.y, items:[item]});
  }
  // Merge vertically offset result/unit fragments (up to 8 pt above or below their specimen label)
  // when the result sits in a separate right-hand column.
  for (let i = 0; i < lines.length - 1; i++) {
    const upper = lines[i], lower = lines[i + 1];
    if (!upper.items.length || !lower.items.length || upper.y - lower.y > 8) continue;
    const upperText = lineText(upper), lowerText = lineText(lower);
    if (hasSpecimenWithoutValue(upperText) && startsWithResult(lowerText) && minX(lower) > minX(upper) + 20) {
      upper.items.push(...lower.items);
      lower.items = [];
    } else if (hasSpecimenWithoutValue(lowerText) && startsWithResult(upperText) && minX(upper) > minX(lower) + 20) {
      lower.items.push(...upper.items);
      upper.items = [];
    }
  }
  const active = lines.filter(line => line.items.length);
  // Stitch wrapped unit tokens across adjacent lines (e.g. "Thousands/cu" + ".mm", "mil/cu" + ".mm",
  // "Thousands/cu." + "mm", or a full unit wrapped onto the next line).
  for (let i = 0; i < active.length - 1; i++) {
    const line = active[i], following = active[i + 1];
    if (!line.items.length || !following.items.length || line.y - following.y > 20) continue;
    let stitched = false;
    for (const [prefixRe, tailRe, join] of wrappedUnitPairs) {
      const split = line.items.find(item => prefixRe.test(item.text));
      if (!split) continue;
      const tail = following.items.find(item => Math.abs(item.x - split.x) <= 24 && tailRe.test(item.text));
      if (!tail) continue;
      split.text = join(split.text, tail.text);
      following.items = following.items.filter(item => item !== tail);
      stitched = true;
      break;
    }
    if (!stitched && line.y - following.y <= 18) {
      const nextText = lineText(following).trim();
      const curText = lineText(line);
      if (standaloneUnitPattern.test(nextText) && /\(SPECIMEN\)\s*[<>]?(?:\d+\.\d+|\d+)\s*(?:[↑↓*]|[HL])?$/i.test(curText.replace(specimenTag, "(SPECIMEN)").trim())) {
        line.items.push(...following.items);
        following.items = [];
      }
    }
  }
  return active.filter(line => line.items.length).map(lineText).join("\n");
}

let engine;
async function pdfEngine() {
  if (engine) return engine;
  const base = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/";
  engine = import(base + "build/pdf.mjs").then(pdf => {
    pdf.GlobalWorkerOptions.workerSrc = base + "build/pdf.worker.mjs";
    return pdf;
  }).catch(err => {engine = undefined; throw err;});
  return engine;
}
export async function readPdf(file) {
  if (file.size > 15 * 1024 * 1024) throw new Error("PDF exceeds the 15 MB limit.");
  const pdf = await pdfEngine();
  const load = pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,enableXfa:false});
  try {
    const doc = await load.promise;
    if (doc.numPages > 25) throw new Error("Use PDFs with up to 25 pages.");
    const pages = [];
    for (let n=1;n<=doc.numPages;n++) pages.push(pageText((await (await doc.getPage(n)).getTextContent()).items));
    return parseReport(pages.join("\n"));
  } finally { await load.destroy(); }
}
