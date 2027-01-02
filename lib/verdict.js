import { evaluateJonesAct } from "./jonesAct.js";
import { isReadableVesselName } from "./vesselName.js";

// Values that mean a field was not actually read from the document.
const NOT_STATED = /^(not stated( in source)?|not provided|not available|unknown|n\/a|na|none|null|undefined|-|—)$/i;

function isBlankField(value) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return !text || NOT_STATED.test(text);
}

// Reasons a report cannot be Clear because a required check did not happen.
// Each missing item still shows as "Not checked" on its own line; the overall
// verdict becomes "Needs review" so missing data is never presented as Clear.
function incompleteCheckReasons(manifest, screening) {
  const m = manifest || {};
  const reasons = [];
  if (!isReadableVesselName(m.vesselName)) reasons.push("vessel name not read");
  if (isBlankField(m.imo)) reasons.push("IMO not checked");
  if (isBlankField(m.vesselOwner)) reasons.push("vessel owner not checked");
  const lines = screening && Array.isArray(screening.lines) ? screening.lines : null;
  const jonesLine = lines ? lines.find((line) => /jones act/i.test(String(line.check || ""))) : undefined;
  if (lines && !jonesLine) {
    reasons.push("Jones Act check missing");
  } else if (jonesLine && jonesLine.status === "Not checked") {
    reasons.push("Jones Act not checked");
  }
  const jones = evaluateJonesAct({
    originPort: String(m.originPort ?? ""),
    destinationPort: String(m.destinationPort ?? ""),
    coastwiseQualified: m.coastwiseQualified ?? "unknown",
    vesselFlag: m.vesselFlag,
  });
  if (jones.status !== "Clear" && (!jonesLine || jonesLine.status === "Clear")) {
    reasons.push("Jones Act route needs review");
  }
  return reasons;
}

function applyIncompleteChecks(overall, manifest, screening) {
  if (overall !== "Clear") return overall;
  return incompleteCheckReasons(manifest, screening).length ? "Needs review" : overall;
}

export { applyIncompleteChecks, incompleteCheckReasons, isBlankField };
