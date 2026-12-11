const aliases = {
  "wbc count":["CBC",1],"wbc":["CBC",1],"total leucocyte count":["CBC",1],
  "platelet":["CBC",2],"platelet count":["CBC",2],"platelets":["CBC",2],
  "haemoglobin":["CBC",3],"hemoglobin":["CBC",3],"hb":["CBC",3],
  "rbc count":["CBC",4],"rbc":["CBC",4],"pcv":["CBC",5],"haematocrit":["CBC",5],"hematocrit":["CBC",5],
  "urea":["RFT",1],"blood urea":["RFT",1],"creatinine":["RFT",2],"serum creatinine":["RFT",2],
  "potassium":["RFT",3],"sodium":["RFT",4],
  "total protein":["LFT",1],"albumin":["LFT",2],"globulin":["LFT",3],"a/g ratio":["LFT",4],"a:g":["LFT",4],
  "total bilirubin":["LFT",5],"direct bilirubin":["LFT",6],"ast":["LFT",7],"sgot":["LFT",7],
  "alt":["LFT",8],"sgpt":["LFT",8],"alp":["LFT",9],"alkaline phosphatase":["LFT",9],"ggt":["LFT",10]
};
const unitPattern = /^(?:Thousands\s*\/\s*cu\s*\.?\s*mm|mil\s*\/\s*cu\s*\.?\s*mm|mg\s*\/\s*dL|g\s*\/\s*dL|gm%|mmol\s*\/\s*L|mEq\s*\/\s*L|IU\s*\/\s*L|U\s*\/\s*L|%)(?=\s|$)/i;
export function parseReport(text) {
  text = text.replace(/\(\s*BLOOD\s*\)/gi,"(BLOOD)");
  const draws = [...text.matchAll(/\bCollected\s+on\s*:\s*(\d{2})[\/-](\d{2})[\/-](\d{4})(?:\s*\/\s*(\d{2}:\d{2}))?/gi)];
  const distinctDraws = new Set(draws.map(match => match.slice(1).join("/")));
  const distinctIPs = new Set([...text.matchAll(/\bIP\s*(?:NO\.?|NUMBER)[ \t]*:[ \t]*((?:IP[ \t]*)*[A-Z]*[0-9][A-Z0-9-]*)\b/gi)].map(match => match[1].toUpperCase().replace(/\s+/g,"")));
  const distinctUHIDs = new Set([...text.matchAll(/\bUHID(?:\s*(?:NO\.?|NUMBER))?[ \t]*:[ \t]*([A-Z0-9-]+)\b/gi)].map(match => match[1].toUpperCase()));
  if (distinctDraws.size > 1 || distinctIPs.size > 1 || distinctUHIDs.size > 1) return {rows:[],ambiguous:1};
  const collected = draws[0];
  let date = "";
  if (collected) {
    const iso = [collected[3],collected[2],collected[1]].join("-");
    const time = new Date(iso);
    if (!Number.isNaN(time.getTime()) && time.toISOString().slice(0,10) === iso) date = iso;
  }
  const uhid = text.match(/\bUHID(?:\s*(?:NO\.?|NUMBER))?[ \t]*:[ \t]*([A-Z0-9-]+)\b/i)?.[1] || "";
  const ip = text.match(/\bIP\s*(?:NO\.?|NUMBER)[ \t]*:[ \t]*((?:IP[ \t]*)*[A-Z]*[0-9][A-Z0-9-]*)\b/i)?.[1] || "";
  const groups = new Map();
  const seen = new Map();
  const ambiguous = new Set();
  for (const line of text.split("\n")) {
    const row = line.trim().match(/^\*?\s*(.*?)\s*-?\s*\(BLOOD\)\s*([<>]?(?:\d+\.\d+|\d+))\s*[↑↓]?\s*(.*)$/i);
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
  return {uhid,ip,rows:[...groups.values()].filter(group=>Object.keys(group.values).length),ambiguous:ambiguous.size};
}
export function pageText(items) {
  const positioned = items.filter(item => item.str?.trim() && item.transform).map(item => ({
    x:item.transform[4], y:item.transform[5], text:item.str.trim()
  })).sort((a,b)=>b.y-a.y);
  const lines = [];
  for (const item of positioned) {
    const line = lines.at(-1);
    if (line && line.y - item.y <= 3.2) line.items.push(item);
    else lines.push({y:item.y,items:[item]});
  }
  for (let i=0;i<lines.length-1;i++) {
    const line = lines[i], following = lines[i+1];
    const split = line.items.find(item=>/^Thousands\s*\/\s*cu$/i.test(item.text));
    if (!split || line.y - following.y > 18) continue;
    const tail = following.items.find(item=>Math.abs(item.x-split.x)<5 && /^\.?\s*mm$/i.test(item.text));
    if (!tail) continue;
    split.text += tail.text.startsWith(".") ? tail.text : "." + tail.text;
    following.items = following.items.filter(item=>item!==tail);
  }
  return lines.map(line=>line.items.sort((a,b)=>a.x-b.x).map(item=>item.text).join(" ")).join("\n");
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
