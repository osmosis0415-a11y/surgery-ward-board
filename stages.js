// One list of task stages for the personal board, the team board and firestore.rules.
// When you change a list here, update finalStages and the kind list in firestore.rules to match.
// The last stage of each kind is the "done" stage. A PG then verifies done tasks with the Verify button.
globalThis.WARD_STAGES = Object.freeze({
  Investigation: ["To bill", "Billed", "Request written", "At ward", "Collected", "Reported", "Printed", "Filed"],
  Radiology: ["Requested", "Report available", "Film and report filed"],
  "Specialty fitness": ["Requested", "Reviewed", "Filed"],
  PAE: ["Preparation pending", "Ready for review", "PAE checked in file"],
  Consent: ["Awaiting signature", "Signed", "Collected", "Filed"],
  Dressing: ["Pending", "Done"],
  "OT list": ["Draft", "Reviewed", "Printed", "Signed", "Submitted"],
  "OT material": ["To order", "Ordered", "Collected"],
  "Discharge summary": ["Planned", "Draft", "SR prescription added", "Signed by SR and consultant"],
  // Each Discharge step is timestamped so the board can show minutes from decision to bed free.
  Discharge: ["Decision made", "Summary drafted", "SR reviewed", "Consultant signed (paper)", "Bills cleared", "Patient left / bed free"]
});
