// Zero-server A4 Hospital Discharge Summary Print Preview.
// Safe HTML escaping; matches the Surgery unit Word master layout and chronological lab sorting.

import {panelLabels} from "./investigations.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtBlock(value) {
  return escapeHtml(String(value || "").trim()).replace(/\r?\n/g, "<br>");
}

function fmtDate(value) {
  const text = String(value || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text.split("-").reverse().join("/") : text;
}

export function buildPreviewHtml(data = {}, series = [], panels = {}) {
  const rowsByPanel = panel =>
    series
      .filter(group => group.panel === panel)
      .sort((a, b) => ((a.date || "") + (a.time || "")).localeCompare((b.date || "") + (b.time || "")));

  const renderPanelTable = panel => {
    const cols = panels[panel];
    const groups = rowsByPanel(panel);
    if (!cols || !groups.length) return "";
    const head = cols.map(col => "<th>" + escapeHtml(col) + "</th>").join("");
    const body = groups.map(group => {
      const dateCell = [fmtDate(group.date), group.time].filter(Boolean).join(" ");
      const cells = [dateCell, ...cols.slice(1).map((_, i) => group.values?.[i + 1] || "")];
      return "<tr>" + cells.map(c => "<td>" + escapeHtml(c) + "</td>").join("") + "</tr>";
    }).join("");
    return '<div class="a4-panel"><h4>' + escapeHtml(panelLabels[panel] || panel) + '</h4><table class="a4-table"><thead><tr>' +
      head + "</tr></thead><tbody>" + body + "</tbody></table></div>";
  };

  const section = (label, value) =>
    String(value || "").trim()
      ? '<div class="a4-sec"><strong>' + escapeHtml(label) + ":</strong> <span>" + fmtBlock(value) + "</span></div>"
      : "";

  const labTables = Object.keys(panels).map(renderPanelTable).filter(Boolean).join("");
  const oncologist = String(data.oncologist || "").trim()
    ? section("Admitting Radiation Oncologist", data.oncologist) : "";
  const oncologySignoff = String(data.oncologySignoff || "").trim()
    ? section("Radiation Oncology Sign-off", data.oncologySignoff) : "";

  return [
    '<div class="a4-sheet">',
    '<div class="a4-header"><h2>DISCHARGE SUMMARY</h2><p>' + escapeHtml(data.unit || "Department of General Surgery") + "</p></div>",
    '<table class="a4-demo"><tbody>',
    "<tr><th>Patient Name</th><td>" + escapeHtml(data.name || "—") + "</td><th>IP No</th><td>" + escapeHtml(data.ip || "—") + "</td><th>Ward</th><td>" + escapeHtml(data.ward || "—") + "</td></tr>",
    "<tr><th>Age / Sex</th><td>" + escapeHtml([data.age, data.sex].filter(Boolean).join(" / ") || "—") + "</td><th>UHID</th><td>" + escapeHtml(data.uhid || "—") + "</td><th>DOA</th><td>" + escapeHtml(fmtDate(data.admit) || "—") + "</td></tr>",
    "<tr><th>Unit Head</th><td>" + escapeHtml(data.unitHead || "—") + "</td><th>Consultants</th><td>" + escapeHtml(data.consultants || "—") + "</td><th>DOD</th><td>" + escapeHtml(fmtDate(data.discharge) || "—") + "</td></tr>",
    "</tbody></table>",
    oncologist,
    section("FINAL DIAGNOSIS", data.diagnosis),
    section("PRESENTING COMPLAINTS", data.complaints),
    section("HISTORY OF PRESENTING ILLNESS", data.history),
    section("PAST HISTORY", data.past),
    section("PERSONAL HISTORY", data.personal),
    section("FAMILY HISTORY", data.family),
    section("EXAMINATION", data.exam),
    labTables ? '<div class="a4-labs"><h3>INVESTIGATIONS</h3>' + labTables + "</div>" : "",
    section("OTHER INVESTIGATIONS", data.otherLabs),
    section("TREATMENT RECEIVED DURING ADMISSION", data.treatment),
    section("COURSE IN HOSPITAL", data.course),
    section("TAKE-HOME MEDICINES (CONFIRMED BY SR)", data.medicines),
    section("DISCHARGE ADVICE", data.advice),
    section("REVIEW / FOLLOW-UP", data.followUp),
    section("CONDITION AT DISCHARGE", data.condition),
    '<div class="a4-signoff">',
    section("Consultants", [data.signers, data.roles].filter(Boolean).join(" — ")),
    oncologySignoff,
    section("Explained By / Issued To", [data.explained, data.issued].filter(Boolean).join("  |  ")),
    section("Emergency Contact", data.emergency),
    "</div></div>"
  ].join("");
}
