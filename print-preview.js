// Zero-server A4 Hospital Discharge Summary Print Preview + NABH PRE Multilingual 1-0-1 Patient Handout.
// Safe HTML escaping; 100% deterministic client-side (zero cloud API calls).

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
  const signerLine = [
    data.signers,
    data.roles,
    data.regNo ? "Reg No: " + data.regNo : ""
  ].filter(Boolean).join(" — ");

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
    section("Treating Doctor & Reg No.", signerLine),
    oncologySignoff,
    section("Explained By / Issued To", [data.explained, data.issued].filter(Boolean).join("  |  ")),
    section("Emergency Contact", data.emergency),
    '<p class="a4-ack">Patient / Attendant Acknowledgement: Discharge summary, medicines, follow-up, and warning signs explained in a language understood. Signature: ______________________</p>',
    "</div></div>"
  ].join("");
}

// Parses structured take-home medicine lines into a visual Morning-Afternoon-Night (1-0-1) schedule.
export function parseMedSchedule(medsText = "") {
  const rows = [];
  for (const raw of String(medsText || "").split(/\r?\n/)) {
    const line = raw.replace(/^\s*\d+[\).]\s*/, "").trim();
    if (!line) continue;
    const freqMatch = line.match(/\b(OD|BD|TDS|TID|QID|HS|SOS|PRN)\b/i);
    const freq = freqMatch ? freqMatch[1].toUpperCase() : "";
    const durMatch = line.match(/(?:[x×*]\s*\d+\s*(?:days?|d|weeks?|wks?)|\bfor\s+\d+\s*(?:days?|d|weeks?|wks?)|\bCont\.?)/i);
    const duration = durMatch ? durMatch[0].replace(/^[x×*]\s*/i, "").trim() : "As advised";
    const drug = line
      .replace(/\b(?:PO|IV|IM|Topical)\b/gi, "")
      .replace(/\b(?:OD|BD|TDS|TID|QID|HS|SOS|PRN)\b/gi, "")
      .replace(/(?:[x×*]\s*\d+\s*(?:days?|d|weeks?|wks?)|\bfor\s+\d+\s*(?:days?|d|weeks?|wks?)|\bCont\.?)/gi, "")
      .replace(/\s{2,}/g, " ")
      .replace(/[·\-–,]+$/, "")
      .trim() || line;
    let morning = "—", afternoon = "—", night = "—", note = "";
    if (freq === "OD") { morning = "1"; afternoon = "0"; night = "0"; }
    else if (freq === "BD") { morning = "1"; afternoon = "0"; night = "1"; }
    else if (freq === "TDS" || freq === "TID") { morning = "1"; afternoon = "1"; night = "1"; }
    else if (freq === "QID") { morning = "1"; afternoon = "1 + 1"; night = "1"; }
    else if (freq === "HS") { morning = "0"; afternoon = "0"; night = "1"; }
    else if (freq === "SOS" || freq === "PRN") { morning = "SOS"; afternoon = "SOS"; night = "SOS"; note = "Only if needed"; }
    rows.push({drug, freq, morning, afternoon, night, duration, note});
  }
  return rows;
}

const handoutCopy = {
  en: {
    title: "PATIENT DISCHARGE CARE GUIDE",
    sub: "Take-Home Medicines (1-0-1 Schedule) & Emergency Warning Signs",
    patient: "Patient",
    uhid: "UHID",
    date: "Discharge Date",
    medsTitle: "Your Take-Home Medicines",
    colDrug: "Medicine",
    colM: "Morning",
    colA: "Afternoon",
    colN: "Night",
    colDur: "Duration",
    sosNote: "SOS = Take only if needed (e.g., for fever or pain).",
    noMeds: "No take-home medicines listed — verify with your doctor before leaving.",
    adviceTitle: "Home Care & Follow-Up Instructions",
    followUp: "Next Hospital Review",
    redTitle: "RETURN TO EMERGENCY IMMEDIATELY IF YOU NOTICE:",
    redList: [
      "High fever or chills",
      "Increasing pain, swelling, redness, or pus/fluid from the surgical wound",
      "Persistent vomiting or inability to eat/drink",
      "Abdominal swelling, severe weakness, dizziness, or breathing difficulty"
    ],
    emergency: "Hospital Emergency / Casualty",
    ack: "I have received and understood these medicine timings, home care steps, and warning signs. Patient / Attendant Signature: ______________________"
  },
  kn: {
    title: "ರೋಗಿಯ ಡಿಸ್ಚಾರ್ಜ್ ಆರೈಕೆ ಮಾರ್ಗದರ್ಶಿ (PATIENT CARE GUIDE)",
    sub: "ಮನೆಗೆ ತೆಗೆದುಕೊಳ್ಳುವ ಔಷಧಿಗಳು (ಬೆಳಿಗ್ಗೆ - ಮಧ್ಯಾಹ್ನ - ರಾತ್ರಿ) ಮತ್ತು ತುರ್ತು ಸೂಚನೆಗಳು",
    patient: "ರೋಗಿಯ ಹೆಸರು",
    uhid: "UHID",
    date: "ಡಿಸ್ಚಾರ್ಜ್ ದಿನಾಂಕ",
    medsTitle: "ನಿಮ್ಮ ಔಷಧಿಗಳ ವೇಳಾಪಟ್ಟಿ",
    colDrug: "ಔಷಧಿ (Medicine)",
    colM: "ಬೆಳಿಗ್ಗೆ",
    colA: "ಮಧ್ಯಾಹ್ನ",
    colN: "ರಾತ್ರಿ",
    colDur: "ಅವಧಿ",
    sosNote: "SOS = ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ (ಜ್ವರ ಅಥವಾ ನೋವಿಗೆ).",
    noMeds: "ಔಷಧಿಗಳನ್ನು ನಮೂದಿಸಲಾಗಿಲ್ಲ — ಆಸ್ಪತ್ರೆಯಿಂದ ಹೊರಡುವ ಮೊದಲು ವೈದ್ಯರನ್ನು ಕೇಳಿ.",
    adviceTitle: "ಮನೆ ಆರೈಕೆ ಮತ್ತು ಫಾಲೋ-ಅಪ್ ಸೂಚನೆಗಳು",
    followUp: "ಮುಂದಿನ ಆಸ್ಪತ್ರೆ ಭೇಟಿ (OPD)",
    redTitle: "ಈ ಲಕ್ಷಣಗಳು ಕಂಡುಬಂದರೆ ತಕ್ಷಣ ತುರ್ತು ವಿಭಾಗಕ್ಕೆ (Emergency) ಬನ್ನಿ:",
    redList: [
      "ತೀವ್ರ ಜ್ವರ ಅಥವಾ ಚಳಿ",
      "ಗಾಯದಲ್ಲಿ ಹೆಚ್ಚುತ್ತಿರುವ ನೋವು, ಊತ, ಕೆಂಪಾಗುವಿಕೆ ಅಥವಾ ಕೀವು/ಸ್ರಾವ",
      "ನಿರಂತರ ವಾಂತಿ ಅಥವಾ ಆಹಾರ/ನೀರು ಸೇವಿಸಲು ಆಗದಿರುವುದು",
      "ಹೊಟ್ಟೆ ಉಬ್ಬರ, ತೀವ್ರ ನಿಶ್ಯಕ್ತಿ, ತಲೆತಿರುಗುವಿಕೆ ಅಥವಾ ಉಸಿರಾಟದ ತೊಂದರೆ"
    ],
    emergency: "ತುರ್ತು ಸಂಪರ್ಕ (Emergency)",
    ack: "ಔಷಧಿಗಳ ಸಮಯ ಮತ್ತು ತುರ್ತು ಸೂಚನೆಗಳನ್ನು ನನಗೆ ಅರ್ಥವಾಗುವ ಭಾಷೆಯಲ್ಲಿ ವಿವರಿಸಲಾಗಿದೆ. ರೋಗಿ / ಸಂಬಂಧಿಕರ ಸಹಿ: ______________________"
  },
  hi: {
    title: "रोगी डिस्चार्ज देखभाल मार्गदर्शिका (PATIENT CARE GUIDE)",
    sub: "घर की दवाइयाँ (सुबह - दोपहर - रात) एवं आपातकालीन चेतावनी संकेत",
    patient: "रोगी का नाम",
    uhid: "UHID",
    date: "डिस्चार्ज तिथि",
    medsTitle: "आपकी दवाइयों का समय (1-0-1)",
    colDrug: "दवाई (Medicine)",
    colM: "सुबह",
    colA: "दोपहर",
    colN: "रात",
    colDur: "अवधि",
    sosNote: "SOS = केवल आवश्यकता होने पर (जैसे बुखार या दर्द में)।",
    noMeds: "कोई दवाई दर्ज नहीं है — अस्पताल से जाने से पहले डॉक्टर से पुष्टि करें।",
    adviceTitle: "घर पर देखभाल और फॉलो-अप निर्देश",
    followUp: "अगली जांच (OPD)",
    redTitle: "निम्न लक्षण दिखने पर तुरंत इमरजेंसी (Emergency) में आएं:",
    redList: [
      "तेज बुखार या कंपकंपी",
      "घाव में बढ़ता दर्द, सूजन, लालिमा या मवाद/पानी आना",
      "लगातार उल्टी होना या खाना-पीना न ले पाना",
      "पेट फूलना, अत्यधिक कमजोरी, चक्कर या सांस लेने में कठिनाई"
    ],
    emergency: "आपातकालीन संपर्क (Emergency)",
    ack: "मुझे दवाइयों के समय, देखभाल और चेतावनी संकेतों को मेरी समझ में आने वाली भाषा में समझा दिया गया है। हस्ताक्षर: ______________________"
  }
};

export function buildPatientHandoutHtml(data = {}, lang = "en") {
  const t = handoutCopy[lang] || handoutCopy.en;
  const meds = parseMedSchedule(data.medicines);
  const medTable = meds.length
    ? '<table class="a4-table"><thead><tr><th>' + escapeHtml(t.colDrug) + "</th><th>" + escapeHtml(t.colM) +
      "</th><th>" + escapeHtml(t.colA) + "</th><th>" + escapeHtml(t.colN) + "</th><th>" + escapeHtml(t.colDur) +
      "</th></tr></thead><tbody>" +
      meds.map(m =>
        "<tr><td>" + escapeHtml(m.drug) + "</td><td><strong>" + escapeHtml(m.morning) + "</strong></td><td><strong>" +
        escapeHtml(m.afternoon) + "</strong></td><td><strong>" + escapeHtml(m.night) + "</strong></td><td>" +
        escapeHtml(m.duration) + "</td></tr>"
      ).join("") +
      "</tbody></table><p style='margin:.2rem 0 .6rem;font-size:11.5px;color:#334155'>" + escapeHtml(t.sosNote) + "</p>"
    : "<p>" + escapeHtml(t.noMeds) + "</p>";

  const redItems = t.redList.map(item => "<li>" + escapeHtml(item) + "</li>").join("");

  return [
    '<div class="a4-sheet">',
    '<div class="a4-header"><h2>' + escapeHtml(t.title) + "</h2><p>" + escapeHtml(data.unit || "Department of General Surgery") + " — " + escapeHtml(t.sub) + "</p></div>",
    '<table class="a4-demo"><tbody><tr><th>' + escapeHtml(t.patient) + "</th><td>" + escapeHtml(data.name || "—") +
      "</td><th>" + escapeHtml(t.uhid) + "</th><td>" + escapeHtml(data.uhid || "—") +
      "</td><th>" + escapeHtml(t.date) + "</th><td>" + escapeHtml(fmtDate(data.discharge) || "—") + "</td></tr></tbody></table>",
    '<div class="a4-labs"><h3>' + escapeHtml(t.medsTitle) + "</h3>" + medTable + "</div>",
    '<div class="a4-labs"><h3>' + escapeHtml(t.adviceTitle) + "</h3>",
    data.advice?.trim() ? '<div class="a4-sec">' + fmtBlock(data.advice) + "</div>" : "",
    data.followUp?.trim() ? '<div class="a4-sec"><strong>' + escapeHtml(t.followUp) + ":</strong> " + fmtBlock(data.followUp) + "</div>" : "",
    "</div>",
    '<div class="a4-redflags"><h3>' + escapeHtml(t.redTitle) + "</h3><ul>" + redItems + "</ul>",
    data.emergency?.trim() ? '<p style="margin:.35rem 0 0"><strong>' + escapeHtml(t.emergency) + ":</strong> " + escapeHtml(data.emergency) + "</p>" : "",
    "</div>",
    '<div class="a4-signoff"><p class="a4-ack">' + escapeHtml(t.ack) + "</p></div>",
    "</div>"
  ].join("");
}
