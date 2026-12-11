// AI drafting helpers for the discharge builder. The AI only drafts: every result is shown
// for the PG to check, unsure values stay blank, and nothing is applied without a tap.
// Pure functions are exported for tests; bindAiDrafting wires up the page.

export const sectionTargets = {
  chief_complaints:"complaints", history:"history", past_history:"past", personal_history:"personal",
  family_history:"family", examination:"exam", final_diagnosis:"diagnosis", provisional_diagnosis:"diagnosis",
  course_in_hospital:"course", treatment:"treatment", advice_on_discharge:"advice", follow_up:"followUp",
  condition_at_discharge:"condition"
};
const labTargets = {
  TLC:["CBC",1], PLT:["CBC",2], HB:["CBC",3], RBC:["CBC",4], PCV:["CBC",5],
  UREA:["RFT",1], CREAT:["RFT",2], K:["RFT",3], NA:["RFT",4],
  TP:["LFT",1], ALB:["LFT",2], TBIL:["LFT",5], DBIL:["LFT",6], SGOT:["LFT",7], SGPT:["LFT",8], ALP:["LFT",9], GGT:["LFT",10]
};

const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Remove the patient's name, UHID, IP number, phone, Aadhaar-like numbers and emails before text leaves the phone.
export function scrubText(text, fields = {}) {
  let result = String(text || "");
  for (const id of [fields.uhid, fields.ip].map(v => String(v || "").trim()).filter(v => v.length >= 3)) {
    result = result.replace(new RegExp(escapeRegex(id), "gi"), "[redacted]");
  }
  const nameParts = String(fields.name || "").split(/\s+/).filter(part => part.length >= 3);
  for (const part of nameParts) result = result.replace(new RegExp("\\b" + escapeRegex(part) + "\\b", "gi"), "[redacted]");
  return result
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[redacted]")
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, "[redacted]")
    .replace(/(?:\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, "[redacted]")
    .replace(/\b(?:UHID|IP)\s*(?:NO\.?|NUMBER)?\s*[:#-]?\s*[A-Z0-9-]{3,}\b/gi, "[redacted]");
}

const normalise = text => String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const numbers = text => String(text || "").match(/\d+(?:\.\d+)?/g) || [];
// Keep an AI section only if its quote is really in what was sent and it adds no new numbers.
export function groundSections(sections, inputUsed) {
  const source = " " + normalise(inputUsed) + " ";
  const sourceNumbers = new Set(numbers(inputUsed));
  const kept = [], dropped = [];
  for (const section of Array.isArray(sections) ? sections : []) {
    const target = sectionTargets[section?.field];
    const text = String(section?.text || "").trim();
    const quote = normalise(section?.supporting_quote);
    const grounded = target && text && quote && source.includes(" " + quote + " ") &&
      numbers(text).every(value => sourceNumbers.has(value));
    (grounded ? kept : dropped).push({...section, target, text});
  }
  return {kept, dropped};
}

function validIso(y, m, d) {
  const iso = y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  const parsed = new Date(iso + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso ? iso : "";
}
function isoFromRaw(raw) {
  const text = String(raw || "");
  const isoMatch = text.match(/\b(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})\b/);
  if (isoMatch) return validIso(isoMatch[1], isoMatch[2], isoMatch[3]);
  const dmyMatch = text.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/);
  if (!dmyMatch) return "";
  return validIso(dmyMatch[3], dmyMatch[2], dmyMatch[1]);
}
// Lab photo result -> candidate rows for the existing review-and-confirm step.
export function labRowsFromExtract(response) {
  const date = isoFromRaw(response?.collected_on_raw);
  const byPanel = {};
  let unsure = 0;
  for (const row of Array.isArray(response?.rows) ? response.rows : []) {
    const target = labTargets[row?.test_code];
    if (!target) continue;
    const value = row.value === null || row.value === undefined ? "" : String(row.value).trim();
    const trusted = row.legible === true && value && numbers(value).every(n => numbers(row.raw_text).includes(n));
    if (!trusted) { unsure++; continue; }
    const [panel, index] = target;
    byPanel[panel] ??= {panel, date, time:"", values:{}};
    byPanel[panel].values[index] = value + (row.unit ? " " + String(row.unit).trim() : "");
  }
  return {rows:Object.values(byPanel), unsure, dated:Boolean(date)};
}
// Drug chart or order-sheet photo -> a draft for "Treatment received during admission".
export function treatmentFromDrugs(response) {
  const lines = [];
  let unsure = 0;
  for (const row of Array.isArray(response?.rows) ? response.rows : []) {
    if (row?.legible !== true || !row.name) { unsure++; continue; }
    const dose = row.dose_value !== null && row.dose_value !== undefined &&
      numbers(String(row.dose_value)).every(n => numbers(row.raw_text).includes(n))
      ? row.dose_value + (row.dose_unit ? " " + row.dose_unit : "") : "";
    lines.push([row.form, row.name, dose, row.route, row.frequency_raw, row.duration_raw].filter(Boolean).join(" "));
  }
  return {text:lines.join("\n"), unsure};
}

// Drafts can take about 30 seconds on the free tier, so wait up to 2 minutes.
export async function callProxy(baseUrl, wardCode, path, body, timeoutMs = 120000) {
  let response;
  try {
    response = await fetch(baseUrl.replace(/\/+$/, "") + path, {
      method:"POST", headers:{"Content-Type":"application/json", "X-Ward-Code":wardCode}, body:JSON.stringify(body),
      signal:AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    throw new Error(error?.name === "TimeoutError" ? "The AI service took too long. Try again in a minute." : "The AI service could not be reached. Check the connection.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reasons = {401:"The ward code was not accepted.", 403:"This page is not allowed to use the AI service.", 413:"The file is too large.", 429:"Too many requests. Wait a minute and try again."};
    throw new Error(reasons[response.status] || data.detail || "The AI service could not be reached.");
  }
  return data;
}

const toBase64 = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
// Downscale to 1800 px and black out the top strip (configurable 0-40%, default 15%) before a photo leaves the phone.
export function clampBlackout(percent) {
  const value = Number(percent);
  if (!Number.isFinite(value)) return 15;
  return Math.min(40, Math.max(0, Math.round(value)));
}
async function renderPhoto(bitmap, blackoutPercent = 15) {
  const pct = clampBlackout(blackoutPercent);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (pct > 0) {
    context.fillStyle = "#000";
    context.fillRect(0, 0, canvas.width, Math.round(canvas.height * (pct / 100)));
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not prepare that photo.");
  return {blob, url:URL.createObjectURL(blob)};
}

const wardCodeKey = "surgery-ai-ward-code";
// hooks: {addLabCandidate(row), markAiDrafted(field)}
export function bindAiDrafting(form, proxyUrl, hooks, freeTier = false) {
  const area = document.getElementById("ai-drafting");
  if (!area) return;
  const get = id => document.getElementById(id);
  const status = get("ai-status");
  const results = get("ai-results");
  const make = (tag, text) => { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; return el; };
  const fields = () => Object.fromEntries(new FormData(form));
  const codeInput = get("ai-ward-code");
  codeInput.value = localStorage.getItem(wardCodeKey) || "";
  codeInput.onchange = () => {
    const code = codeInput.value.trim();
    if (code) localStorage.setItem(wardCodeKey, code); else localStorage.removeItem(wardCodeKey);
  };
  if (freeTier) {
    const warning = make("p", "Test mode: the AI service uses a free Gemini key, so Google may keep what is sent. Use fictional patients only.");
    warning.className = "ai-free-tier-warn";
    status.before(warning);
  }
  if (!proxyUrl) {
    status.textContent = "AI drafting is not switched on yet. It needs the shared AI service address in ai-config.js.";
    area.querySelectorAll("button, input, select, textarea").forEach(el => { el.disabled = true; });
    return;
  }
  const ready = () => {
    if (!codeInput.value.trim()) { status.textContent = "Enter the ward code first."; return false; }
    return true;
  };
  async function run(button, work) {
    if (!ready()) return;
    button.disabled = true;
    status.textContent = "Working. This can take up to a minute...";
    try { await work(); }
    catch (error) { status.textContent = error.message || "Something went wrong."; }
    finally { button.disabled = false; }
  }
  const call = (path, body) => callProxy(proxyUrl, codeInput.value.trim(), path, body);

  function showSections(kept, dropped) {
    results.replaceChildren();
    for (const section of kept) {
      const card = make("article");
      const label = make("label", "AI draft for " + section.target + " (check against the chart)");
      const editable = make("textarea");
      editable.value = section.text;
      editable.rows = 4;
      editable.style.width = "100%";
      label.append(editable);
      const target = form.elements.namedItem(section.target);
      const filled = Boolean(target?.value.trim());
      const apply = make("button", filled ? "Add below the current text" : "Use this draft");
      apply.type = "button";
      apply.className = "secondary";
      apply.onclick = () => {
        const text = editable.value.trim();
        if (!text || !target) return;
        target.value = target.value.trim() ? target.value.trim() + "\n" + text : text;
        target.dispatchEvent(new Event("input", {bubbles:true}));
        hooks.markAiDrafted(section.target);
        card.remove();
        status.textContent = "Added. AI-drafted fields stay listed in Check before printing as a reminder to check them against the chart.";
      };
      card.append(label, apply);
      results.append(card);
    }
    status.textContent = (kept.length ? kept.length + " section(s) drafted. Review each one before using it." : "No section could be drafted from that input.") +
      (dropped.length ? " " + dropped.length + " section(s) were left out because they were not supported word for word by what you said or wrote." : "");
  }
  async function draftSections(text, mode) {
    const scrubbed = scrubText(text, fields());
    if (!scrubbed.trim()) { status.textContent = "Nothing to send."; return; }
    const response = await call("/v1/sections", {text:scrubbed, mode, sections:[...new Set(Object.keys(sectionTargets))]});
    const {kept, dropped} = groundSections(response.sections, response.input_used ?? scrubbed);
    showSections(kept, dropped);
  }

  // Dictation: record -> transcript (editable) -> sections.
  let recorder, chunks = [];
  const recordButton = get("ai-record");
  const transcript = get("ai-transcript");
  recordButton.onclick = async () => {
    if (recorder?.state === "recording") { recorder.stop(); return; }
    if (!ready()) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      recorder = new MediaRecorder(stream);
      chunks = [];
      recorder.ondataavailable = event => chunks.push(event.data);
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        recordButton.textContent = "Record dictation";
        run(recordButton, async () => {
          const blob = new Blob(chunks, {type:recorder.mimeType || "audio/webm"});
          const response = await call("/v1/transcribe", {audio_b64:await toBase64(blob), mime_type:blob.type.split(";")[0]});
          transcript.value = scrubText(response.transcript, fields());
          status.textContent = "Check the transcript, correct it, then tap Draft sections.";
        });
      };
      recorder.start();
      recordButton.textContent = "Stop recording";
      status.textContent = "Recording. Do not say the patient's name, UHID or phone number.";
    } catch { status.textContent = "Could not use the microphone on this device."; }
  };
  get("ai-dictation-sections").onclick = event => run(event.currentTarget, () => draftSections(transcript.value, "dictation"));
  get("ai-cleanup").onclick = event => run(event.currentTarget, () => draftSections(get("ai-notes").value, "notes"));

  // Photos: lab report -> candidate lab rows; drug chart / order sheet -> treatment draft.
  const photoInput = get("ai-photo");
  const blackoutInput = get("ai-photo-blackout");
  const blackoutValue = get("ai-photo-blackout-value");
  const preview = get("ai-photo-preview");
  let prepared, currentBitmap;
  let renderSeq = 0;
  function releasePhoto() {
    if (prepared) URL.revokeObjectURL(prepared.url);
    prepared = undefined;
    if (currentBitmap) currentBitmap.close();
    currentBitmap = undefined;
  }
  window.addEventListener("pagehide", releasePhoto);
  async function redrawPreview() {
    const pct = clampBlackout(blackoutInput ? blackoutInput.value : 15);
    if (blackoutValue) blackoutValue.textContent = pct + "%";
    if (!currentBitmap) return;
    const seq = ++renderSeq;
    const next = await renderPhoto(currentBitmap, pct);
    if (seq !== renderSeq) { URL.revokeObjectURL(next.url); return; }
    if (prepared) URL.revokeObjectURL(prepared.url);
    prepared = next;
    preview.replaceChildren();
    const img = make("img");
    img.src = prepared.url;
    img.alt = "Photo as it will be sent, with the top " + pct + "% blacked out";
    img.style.cssText = "max-width:100%;max-height:260px;display:block";
    preview.append(img, make("p", "This is what will be sent (top " + pct + "% blacked out). Adjust the slider if any name, UHID or phone number is still visible."));
  }
  if (blackoutInput) {
    blackoutInput.oninput = () => {
      const checked = get("ai-photo-checked");
      if (checked) checked.checked = false;
      redrawPreview().catch(() => { status.textContent = "Could not update the photo preview."; });
    };
  }
  photoInput.onchange = async () => {
    releasePhoto();
    preview.replaceChildren();
    const checked = get("ai-photo-checked");
    if (checked) checked.checked = false;
    const file = photoInput.files[0];
    const meta = get("ai-photo-meta");
    if (meta) meta.textContent = file ? file.name : "JPG / PNG";
    if (!file) return;
    try {
      currentBitmap = await createImageBitmap(file);
      await redrawPreview();
    } catch { status.textContent = "Could not read that photo."; }
  };
  get("ai-read-photo").onclick = event => run(event.currentTarget, async () => {
    if (!prepared) { status.textContent = "Choose a photo first."; return; }
    if (!get("ai-photo-checked").checked) { status.textContent = "Confirm that no patient identifiers are visible in the photo."; return; }
    const body = {image_b64:await toBase64(prepared.blob), mime_type:"image/jpeg"};
    if (get("ai-photo-kind").value === "labs") {
      const {rows, unsure, dated} = labRowsFromExtract(await call("/v1/extract-labs", body));
      rows.forEach(hooks.addLabCandidate);
      status.textContent = (rows.length ? rows.length + " lab panel(s) proposed in Lab report PDFs below. Check each value against the photo and confirm." : "No readable CBC, RFT or LFT values found.") +
        (unsure ? " " + unsure + " unclear value(s) were left blank." : "") + (rows.length && !dated ? " Add the collection date." : "");
    } else {
      const {text, unsure} = treatmentFromDrugs(await call("/v1/extract-drugs", body));
      if (!text) { status.textContent = "No readable medicines found."; return; }
      showSections([{target:"treatment", text}], []);
      status.textContent = "Treatment draft below. Check every drug, dose and duration against the chart." + (unsure ? " " + unsure + " unclear line(s) were left out." : "");
    }
  });
}
