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
const names = {history:"History of presenting illness",course:"Course in hospital",advice:"Discharge advice"};
export function bindSummaryWriter(form) {
  const button = document.getElementById("write-summary");
  const output = document.getElementById("write-results");
  const status = document.getElementById("write-status");
  if (!button || !output || !status) return;
  button.onclick = () => {
    const fields = Object.fromEntries(new FormData(form));
    const suggestions = draftNarrative(fields);
    output.replaceChildren();
    for (const [destination,value] of Object.entries(suggestions)) {
      if (!value) continue;
      const card = document.createElement("article");
      const label = document.createElement("label");
      label.textContent = names[destination] + " draft";
      const editable = document.createElement("textarea");
      editable.value = value;
      editable.rows = 4;
      editable.style.width = "100%";
      label.append(editable);
      const apply = document.createElement("button");
      apply.type = "button";
      apply.className = "secondary";
      apply.textContent = "Use this " + names[destination].toLowerCase();
      apply.onclick = () => {
        const reviewed = editable.value.trim();
        if (!reviewed) { status.textContent = "Enter or review the draft text first."; return; }
        const target = form.elements.namedItem(destination);
        if (!target) return;
        if (target.value.trim() && target.value.trim() !== reviewed &&
            !confirm("Replace the current text in " + names[destination] + "?")) return;
        target.value = reviewed;
        target.dispatchEvent(new Event("input",{bubbles:true}));
        status.textContent = names[destination] + " added to the summary. Save the draft or download Word after review.";
      };
      card.append(label,apply);
      output.append(card);
    }
    status.textContent = Object.values(suggestions).some(Boolean)
      ? "Review the wording against the chart before using it."
      : "Add a complaint or a few verified notes to generate a draft.";
  };
}
