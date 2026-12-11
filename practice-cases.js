export const cases = [
  {
    id:"DEMO-S07", days:7, title:"Planned hernia repair", admit:"2026-10-01", discharge:"2026-10-07",
    age:"46 years", sex:"Male", diagnosis:"Right inguinal hernia",
    complaints:"Intermittent right groin swelling and discomfort",
    admission:"The elective admission note records a reducible right groin swelling and planned repair.",
    procedure:"Open right inguinal hernia repair", procedureDay:3,
    events:[
      [1,"Admission case sheet","Admitted for planned repair. Reviewed the admission history and baseline examination."],
      [2,"PAE and consent sheets","The PAE sheet was reviewed. Signed consent was collected and filed before transfer to OT."],
      [3,"OT note","Open right inguinal hernia repair performed. The operative note was filed."],
      [4,"Ward round note","Postoperative wound and observations reviewed."],
      [6,"Dressing record","Dressing completed and verified on rounds."],
      [7,"SR discharge note","Discharge approved. Take-home prescription and follow-up reviewed with the SR."]
    ],
    reports:[
      {day:1, tests:[["Haemoglobin","12.8","g/dL"],["WBC COUNT","7.6","Thousands/cu.mm"],["Platelet","244","Thousands/cu.mm"],["Creatinine","0.9","mg/dL"]]},
      {day:5, offsetLayout:true, tests:[["Haemoglobin","12.1","g/dL"],["WBC COUNT","8.2","Thousands/cu.mm"],["RBC COUNT","4.4","mil/cu.mm"]]}
    ],
    course:"The postoperative ward notes document review of the wound and observations, followed by completion of the planned dressing. The SR reviewed the case for discharge on day 7.",
    treatment:"Operative repair and postoperative ward care as recorded in the fictional case file.",
    prescription:"Fictional SR order sheet records no new take-home medicines for this exercise.",
    condition:"Stable at the time of the fictional discharge assessment.",
    advice:"Bring the discharge summary and reports to the scheduled review.",
    followUp:"Surgery OPD on 14/10/2026, as recorded in the fictional discharge plan."
  },
  {
    id:"DEMO-S14", days:14, title:"Bowel obstruction and postoperative observation", admit:"2026-11-01", discharge:"2026-11-14",
    age:"63 years", sex:"Female", diagnosis:"Adhesive small-bowel obstruction",
    complaints:"Abdominal pain, distension, and vomiting",
    admission:"Admitted for evaluation of abdominal pain, distension, and vomiting. Prior abdominal surgery was recorded in the case sheet.",
    procedure:"Laparotomy and adhesiolysis", procedureDay:2,
    events:[
      [1,"Admission case sheet","Admitted with abdominal pain, distension, and vomiting. Baseline lab reports obtained."],
      [2,"PAE, signed consent and OT note","PAE and signed consent verified in the file. Laparotomy and adhesiolysis performed."],
      [4,"Ward round note","Ongoing postoperative observation documented while bowel function returned."],
      [7,"Investigation report","Repeat lab results reviewed and filed."],
      [10,"Ward round note","Bowel function and oral intake documented as improving."],
      [13,"Ward round note and dressing record","Wound reviewed and dressing verified. Discharge draft started."],
      [14,"SR discharge note","Discharge approved after review of the course, reports, and take-home prescription."]
    ],
    reports:[
      {day:1,tests:[["Haemoglobin","11.5","g/dL"],["WBC COUNT","13.1","Thousands/cu.mm"],["Creatinine","1.4","mg/dL"],["Sodium","133","mmol/L"]]},
      {day:7,tests:[["Haemoglobin","10.6","g/dL"],["WBC COUNT","9.8","Thousands/cu.mm"],["Creatinine","1.1","mg/dL"],["Sodium","136","mmol/L"]]},
      {day:13,tests:[["Haemoglobin","10.9","g/dL"],["WBC COUNT","7.8","Thousands/cu.mm"],["Creatinine","1.0","mg/dL"],["Sodium","138","mmol/L"]]}
    ],
    course:"Serial ward notes documented recovery of bowel function and improving oral intake. Repeat investigations and the wound were reviewed before discharge on day 14.",
    treatment:"Laparotomy and adhesiolysis followed by postoperative observation and ward care.",
    prescription:"Fictional SR order sheet records no new take-home medicines for this exercise.",
    condition:"Stable at the time of the fictional discharge assessment.",
    advice:"Bring the discharge summary and reports to the scheduled review.",
    followUp:"Surgery OPD on 21/11/2026, as recorded in the fictional discharge plan."
  },
  {
    id:"DEMO-S30", days:30, title:"Prolonged admission with postoperative wound review", admit:"2026-09-01", discharge:"2026-09-30",
    age:"55 years", sex:"Male", diagnosis:"Perforated appendicitis with a postoperative wound complication",
    complaints:"Abdominal pain and fever",
    admission:"The emergency admission note records abdominal pain and fever. The operative diagnosis was recorded in the subsequent operative note.",
    procedure:"Emergency laparotomy and appendicectomy", procedureDay:1,
    events:[
      [1,"Admission, anaesthesia and OT records","Emergency admission, preoperative documents checked, and operation recorded on the same day."],
      [5,"Postoperative ward note","The wound required additional review. Dressing tasks were recorded."],
      [9,"Ward review","Ongoing inpatient wound care documented with repeat investigations."],
      [15,"Dressing and handover records","Dressings continued with verification on rounds. Pending work transferred at handover."],
      [21,"Ward review and lab report","Repeat lab report filed. Wound progress documented."],
      [28,"Discharge preparation note","PG collected reports and drafted the admission course."],
      [30,"SR and consultant discharge review","Discharge documents and follow-up were reviewed for the fictional case."]
    ],
    reports:[
      {day:1,tests:[["Haemoglobin","12.3","g/dL"],["WBC COUNT","15.6","Thousands/cu.mm"],["Creatinine","1.3","mg/dL"],["Albumin","3.4","g/dL"]]},
      {day:9,tests:[["Haemoglobin","10.5","g/dL"],["WBC COUNT","12.2","Thousands/cu.mm"],["Creatinine","1.1","mg/dL"]]},
      {day:21,tests:[["Haemoglobin","10.8","g/dL"],["WBC COUNT","8.9","Thousands/cu.mm"],["Albumin","3.2","g/dL"]]},
      {day:28,tests:[["Haemoglobin","11.2","g/dL"],["WBC COUNT","7.7","Thousands/cu.mm"],["Creatinine","1.0","mg/dL"],["Albumin","3.6","g/dL"]]}
    ],
    course:"The ward notes document a postoperative wound complication and a longer inpatient course with serial wound reviews, dressings, and repeat investigations. The final ward review and discharge plan were recorded on day 30.",
    treatment:"Emergency operation, postoperative ward care, and serial wound dressings as recorded in the fictional file.",
    prescription:"Fictional SR order sheet records no new take-home medicines for this exercise.",
    condition:"Stable at the time of the fictional discharge assessment.",
    advice:"Bring the discharge summary and dressing records to the scheduled review.",
    followUp:"Surgery OPD on 07/10/2026, as recorded in the fictional discharge plan."
  }
];
export function caseDate(item, day) {
  const date = new Date(item.admit + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + day - 1);
  return date.toISOString().slice(0,10);
}
function lineText(text) {
  return String(text).replace(/[\\()]/g,"\\$&");
}
const encoder = new TextEncoder();
const byteLength = text => encoder.encode(text).length;
export function reportPdf(item, report) {
  const date = caseDate(item,report.day).split("-").reverse().join("-");
  const headerLines = [
    "FICTIONAL SURGERY LAB REPORT - TRAINING ONLY",
    "UHID: " + item.id,
    "Collected on: " + date + " / 08:30"
  ];
  const ops = [];
  let y = 780;
  for (const text of headerLines) {
    ops.push("BT /F1 11 Tf 1 0 0 1 48 " + y + " Tm (" + lineText(text) + ") Tj ET");
    y -= 18;
  }
  y -= 10;
  for (const [test, result, unit] of report.tests) {
    if (report.offsetLayout) {
      ops.push("BT /F1 11 Tf 1 0 0 1 48 " + y + " Tm (" + lineText("*" + test + " - (BLOOD)") + ") Tj ET");
      ops.push("BT /F1 11 Tf 1 0 0 1 240 " + (y - 4.5) + " Tm (" + lineText(result) + ") Tj ET");
      const wrap = unit.match(/^(Thousands\/cu|mil\/cu)(\.mm)$/i);
      if (wrap) {
        ops.push("BT /F1 11 Tf 1 0 0 1 300 " + (y - 4.5) + " Tm (" + lineText(wrap[1]) + ") Tj ET");
        ops.push("BT /F1 11 Tf 1 0 0 1 304 " + (y - 16.5) + " Tm (" + lineText(wrap[2]) + ") Tj ET");
        y -= 30;
      } else {
        ops.push("BT /F1 11 Tf 1 0 0 1 300 " + (y - 4.5) + " Tm (" + lineText(unit) + ") Tj ET");
        y -= 20;
      }
    } else {
      ops.push("BT /F1 11 Tf 1 0 0 1 48 " + y + " Tm (" + lineText("*" + test + " - (BLOOD) " + result + " " + unit) + ") Tj ET");
      y -= 18;
    }
  }
  const stream = ops.join("\n");
  const parts = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + byteLength(stream) + " >>\nstream\n" + stream + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  parts.forEach((part,index) => {offsets.push(byteLength(pdf)); pdf += (index+1) + " 0 obj\n" + part + "\nendobj\n";});
  const xref = byteLength(pdf);
  pdf += "xref\n0 " + offsets.length + "\n0000000000 65535 f \n" +
    offsets.slice(1).map(offset=>String(offset).padStart(10,"0") + " 00000 n \n").join("") +
    "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return new Blob([encoder.encode(pdf)],{type:"application/pdf"});
}
