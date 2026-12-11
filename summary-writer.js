function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}
function sentence(value) {
  const text = clean(value);
  return text && !/[.!?]$/.test(text) ? text + "." : text;
}
function dated(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value.split("-").reverse().join("/") : "";
}
export function draftNarrative(fields) {
  const admissionNotes = clean(fields.writerAdmission);
  const complaints = clean(fields.complaints);
  const procedure = clean(fields.writerProcedure);
  const procedureDate = dated(fields.writerProcedureDate);
  const updates = clean(fields.writerEvents);
  const advice = clean(fields.writerAdvice);
  const historyParts = [];
  if (complaints) historyParts.push("Presenting complaints: " + sentence(complaints));
  if (admissionNotes) historyParts.push(sentence(admissionNotes));
  const courseParts = [];
  if (procedure) courseParts.push("Procedure performed" + (procedureDate ? " on " + procedureDate : "") + ": " + sentence(procedure));
  if (updates) courseParts.push(sentence(updates));
  if (courseParts.length) {
    const admitted = dated(fields.admit);
    if (admitted) courseParts.unshift("The patient was admitted on " + admitted + ".");
    if (clean(fields.condition)) courseParts.push("Condition at discharge: " + sentence(fields.condition));
  }
  return {
    history:historyParts.join("\n\n"),
    course:courseParts.join("\n\n"),
    advice:advice.split(/\r?\n/).map(line=>clean(line).replace(/^(?:[-*]|\d+[.)])\s+/,"")).filter(Boolean).map(sentence).join("\n")
  };
}

// 100% local, zero-cost, zero-hallucination clinical heading parser for dictated or rough notes.
const headingAliases = [
  ["final diagnosis","diagnosis"],["provisional diagnosis","diagnosis"],["diagnosis","diagnosis"],
  ["presenting complaints","complaints"],["chief complaints","complaints"],["complaints","complaints"],
  ["history of presenting illness","history"],["hopi","history"],["hpi","history"],["history","history"],
  ["past history","past"],["examination","exam"],["exam","exam"],["o/e","exam"],
  ["inpatient treatment","treatment"],["treatment","treatment"],
  ["course in hospital","course"],["hospital course","course"],["course","course"],
  ["take-home medicines","medicines"],["take home medicines","medicines"],["discharge medicines","medicines"],["medicines","medicines"],["rx","medicines"],
  ["discharge advice","advice"],["advice","advice"],
  ["follow-up","followUp"],["follow up","followUp"],["review","followUp"],
  ["condition at discharge","condition"],["condition","condition"]
];
const headingPattern = new RegExp(
  "(?:^|[\\n.;])\\s*(" + headingAliases.map(([k]) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\s*[:\\-]\\s*",
  "gi"
);
const aliasMap = Object.fromEntries(headingAliases);

export function parseStructuredNotes(rawText) {
  const text = clean(rawText);
  if (!text) return {};
  const matches = [...text.matchAll(headingPattern)];
  if (!matches.length) return {};
  const result = {};
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const key = aliasMap[m[1].toLowerCase()];
    const start = m.index + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const value = clean(text.slice(start, end)).replace(/^[;.\s]+/, "");
    if (!key || !value) continue;
    result[key] = result[key] ? result[key] + "\n" + value : value;
  }
  return result;
}

const names = {
  diagnosis:"Diagnosis",
  complaints:"Presenting complaints",
  history:"History of presenting illness",
  past:"Past history",
  exam:"Examination",
  treatment:"Treatment received during admission",
  course:"Course in hospital",
  medicines:"Take-home medicines confirmed by SR",
  advice:"Discharge advice",
  followUp:"Review / follow-up",
  condition:"Condition at discharge"
};

function renderSuggestionCards(form, output, status, suggestions) {
  output.replaceChildren();
  for (const [destination, value] of Object.entries(suggestions)) {
    if (!value) continue;
    const card = document.createElement("article");
    const label = document.createElement("label");
    label.textContent = (names[destination] || destination) + " draft";
    const editable = document.createElement("textarea");
    editable.value = value;
    editable.rows = 3;
    editable.style.width = "100%";
    label.append(editable);
    const apply = document.createElement("button");
    apply.type = "button";
    apply.className = "secondary";
    apply.textContent = "Use in " + (names[destination] || destination);
    apply.onclick = () => {
      const reviewed = editable.value.trim();
      if (!reviewed) { status.textContent = "Enter or review the draft text first."; return; }
      const target = form.elements.namedItem(destination);
      if (!target) return;
      if (target.value.trim() && target.value.trim() !== reviewed &&
          !confirm("Replace the current text in " + (names[destination] || destination) + "?")) return;
      target.value = reviewed;
      target.dispatchEvent(new Event("input",{bubbles:true}));
      status.textContent = (names[destination] || destination) + " updated. Save draft or check print preview after review.";
    };
    card.append(label, apply);
    output.append(card);
  }
  status.textContent = Object.values(suggestions).some(Boolean)
    ? "Review the wording against the chart before applying."
    : "Add a heading (e.g. Diagnosis: ... Course: ... Advice: ...) or chart notes to generate a draft.";
}

export function bindSummaryWriter(form) {
  const button = document.getElementById("write-summary");
  const output = document.getElementById("write-results");
  const status = document.getElementById("write-status");
  if (!button || !output || !status) return;
  button.onclick = () => {
    const fields = Object.fromEntries(new FormData(form));
    renderSuggestionCards(form, output, status, draftNarrative(fields));
  };

  // Free-tier on-device live dictation (Web Speech API) + deterministic local heading parser
  const parseBtn = document.getElementById("parse-local-notes");
  const quickBox = document.getElementById("local-voice-notes");
  if (parseBtn && quickBox) {
    parseBtn.onclick = () => {
      const parsed = parseStructuredNotes(quickBox.value);
      renderSuggestionCards(form, output, status, parsed);
    };
  }
  const voiceBtn = document.getElementById("local-voice-btn");
  const voiceLang = document.getElementById("local-voice-lang");
  const SpeechApi = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (voiceBtn && quickBox) {
    if (!SpeechApi) {
      voiceBtn.disabled = true;
      voiceBtn.textContent = "Live dictation (Chrome/Edge)";
    } else {
      let recognition = null;
      voiceBtn.onclick = () => {
        if (recognition) {
          recognition.stop();
          return;
        }
        recognition = new SpeechApi();
        recognition.lang = voiceLang ? voiceLang.value : "en-IN";
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.onresult = event => {
          let chunk = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) chunk += event.results[i][0].transcript + " ";
          }
          if (chunk.trim()) {
            quickBox.value = (quickBox.value.trim() ? quickBox.value.trim() + " " : "") + chunk.trim();
          }
        };
        recognition.onerror = () => {
          status.textContent = "Could not capture live speech on this browser. Check mic permission or type notes below.";
        };
        recognition.onend = () => {
          recognition = null;
          voiceBtn.textContent = "Start live dictation (Free)";
        };
        try {
          recognition.start();
          voiceBtn.textContent = "Stop live dictation";
          status.textContent = "Listening (" + recognition.lang + "). Say headings like 'Diagnosis: ... Course: ... Advice: ...' then tap Parse notes.";
        } catch {
          recognition = null;
          status.textContent = "Could not start live dictation.";
        }
      };
    }
  }
}
