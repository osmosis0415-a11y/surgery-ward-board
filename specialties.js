// Multi-specialty clinical workflow profiles (General Surgery, Internal Medicine, OBG, Orthopaedics).
// Classic script matching stages.js so both ward-today.js and ES modules can share one source of truth.
(() => {
  "use strict";
  const key = "surgery-specialty-v1";
  const profiles = Object.freeze({
    surgery: {
      id: "surgery",
      label: "General Surgery",
      quickChips: [
        ["CBC", "Investigation", "CBC"],
        ["RFT / LFT", "Investigation", "RFT / LFT"],
        ["Dressing", "Dressing", ""],
        ["PAE", "PAE", ""],
        ["Consent", "Consent", ""],
        ["Radiology", "Radiology", ""],
        ["Fitness", "Specialty fitness", ""],
        ["OT list", "OT list", ""],
        ["OT material", "OT material", ""]
      ],
      courseChips: [
        {label:"Uneventful post-op", text:"Postoperative recovery was uneventful with stable vitals, clean surgical wound, and progressive oral intake."},
        {label:"Wound & dressing", text:"Surgical wound inspected on rounds; wound clean and dry, sterile dressing completed."},
        {label:"SR & consultant review", text:"Case reviewed with Senior Resident and Consultant; cleared for discharge with follow-up plan."}
      ],
      adviceChips: [
        {label:"Wound care", text:"Keep the surgical wound clean and dry; avoid soaking until OPD review."},
        {label:"Suture removal", text:"Attend Surgery OPD on [date] for wound inspection / suture removal."},
        {label:"Red-flag signs", text:"Report immediately to Emergency for fever, increasing pain, wound redness/discharge, persistent vomiting, or abdominal distension."},
        {label:"Diet & activity", text:"Take normal/soft diet as tolerated; avoid heavy lifting or strenuous activity for [duration]."}
      ]
    },
    medicine: {
      id: "medicine",
      label: "Internal Medicine",
      quickChips: [
        ["CBC / ESR", "Investigation", "CBC / ESR"],
        ["RFT / Elec", "Investigation", "RFT / Electrolytes"],
        ["LFT / Coag", "Investigation", "LFT / PT-INR"],
        ["ABG / Cultures", "Investigation", "ABG / Cultures"],
        ["ECG / Echo", "Radiology", "ECG / 2D Echo"],
        ["Chest X-ray / CT", "Radiology", "Chest X-ray / CT"],
        ["Specialty consult", "Specialty fitness", "Specialty consult"],
        ["Discharge summary", "Discharge summary", ""]
      ],
      courseChips: [
        {label:"Clinical stabilisation", text:"Patient responded well to inpatient medical management with progressive clinical improvement and stable haemodynamics."},
        {label:"IV to oral switch", text:"Symptoms and inflammatory markers improved; transitioned from IV therapy to oral regimen."},
        {label:"Consultant clearance", text:"Reviewed by Senior Resident and Consultant; afebrile and haemodynamically stable for discharge."}
      ],
      adviceChips: [
        {label:"Medication adherence", text:"Take all prescribed medications strictly as advised; do not skip or stop doses without review."},
        {label:"Home monitoring", text:"Maintain daily [BP / blood sugar / weight] chart and bring it to OPD review."},
        {label:"Red-flag signs", text:"Report immediately to Emergency for breathlessness, chest pain, high fever, altered sensorium, or persistent vomiting."},
        {label:"OPD follow-up", text:"Review in Medicine OPD on [date] with repeat [labs] and this discharge summary."}
      ]
    },
    obg: {
      id: "obg",
      label: "OBG",
      quickChips: [
        ["CBC / Grouping", "Investigation", "CBC / Blood grouping"],
        ["USG Obs / Pelvis", "Radiology", "USG"],
        ["PAE", "PAE", ""],
        ["Consent", "Consent", "Informed surgical / LSCS consent"],
        ["Fitness", "Specialty fitness", "Paediatrics / Medicine fitness"],
        ["Dressing", "Dressing", "Wound / episiotomy inspection"],
        ["OT list", "OT list", ""],
        ["OT material", "OT material", ""]
      ],
      courseChips: [
        {label:"Post-LSCS / delivery", text:"Postnatal / postoperative period was uneventful with well-contracted uterus, normal lochia, and stable vitals."},
        {label:"Wound & lactation", text:"Abdominal wound clean and dry; ambulating well and breastfeeding established."},
        {label:"Discharge clearance", text:"Reviewed with Senior Resident and Consultant; mother and baby stable at discharge."}
      ],
      adviceChips: [
        {label:"Perineal / wound care", text:"Keep surgical / perineal wound clean and dry; attend OBG OPD on [date] for wound review."},
        {label:"Red-flag signs", text:"Report immediately to Emergency for heavy vaginal bleeding, foul-smelling discharge, fever, severe headache, visual blurring, or calf swelling."},
        {label:"Nutrition & spacing", text:"Continue iron/calcium supplements as prescribed; discuss contraception at postnatal review."},
        {label:"Newborn follow-up", text:"Follow up in Paediatrics OPD as scheduled for newborn immunisation and weight check."}
      ]
    },
    ortho: {
      id: "ortho",
      label: "Orthopaedics",
      quickChips: [
        ["CBC / Coag", "Investigation", "CBC / PT-INR"],
        ["X-ray / CT / MRI", "Radiology", "X-ray / CT"],
        ["PAE", "PAE", ""],
        ["Consent", "Consent", ""],
        ["Fitness", "Specialty fitness", ""],
        ["Implant / OT material", "OT material", "Implant & OT material indent"],
        ["OT list", "OT list", ""],
        ["Dressing / Cast", "Dressing", "Dressing / cast neurovascular check"]
      ],
      courseChips: [
        {label:"Post-fixation stable", text:"Postoperative recovery was uneventful with intact distal neurovascular status and satisfactory check X-ray."},
        {label:"Physiotherapy started", text:"Inpatient limb elevation, wound inspection, and supervised mobilisation/physiotherapy initiated."},
        {label:"Consultant review", text:"Reviewed with Senior Resident and Consultant; cleared for discharge with weight-bearing instructions."}
      ],
      adviceChips: [
        {label:"Limb & cast care", text:"Keep limb elevated when resting; keep cast/dressing dry and intact."},
        {label:"Weight bearing", text:"Follow [non-weight-bearing / partial weight-bearing] mobilisation with walker/crutches as demonstrated."},
        {label:"Red-flag signs", text:"Report immediately to Emergency for increasing pain, swelling, numbness, pale/cold toes or fingers, fever, or wound soakage."},
        {label:"OPD & check X-ray", text:"Review in Orthopaedics OPD on [date] for suture removal and check X-ray."}
      ]
    }
  });
  function currentId() {
    try {
      const saved = localStorage.getItem(key);
      if (saved && Object.hasOwn(profiles, saved)) return saved;
    } catch {}
    return "surgery";
  }
  function setCurrentId(id) {
    if (!Object.hasOwn(profiles, id)) return "surgery";
    try { localStorage.setItem(key, id); } catch {}
    return id;
  }
  globalThis.WARD_SPECIALTIES = Object.freeze({
    profiles,
    list: () => Object.values(profiles),
    get: id => profiles[id] || profiles.surgery,
    currentId,
    setCurrentId
  });
})();
