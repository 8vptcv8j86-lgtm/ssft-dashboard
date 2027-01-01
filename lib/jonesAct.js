const USVI_MARKERS = [
  "USVI",
  "VIRGIN ISLANDS",
  "ST CROIX",
  "SAINT CROIX",
  "ST THOMAS",
  "SAINT THOMAS",
  "ST JOHN",
  "SAINT JOHN",
  "CHRISTIANSTED",
  "FREDERIKSTED",
  "CHARLOTTE AMALIE",
  "USSTX",
  "USSTT",
  "USSTJ",
  "VISTX",
  "VISTT"
];
const PR_MARKERS = [
  "PUERTO RICO",
  "SAN JUAN",
  "PONCE",
  "MAYAGUEZ",
  "USSJU",
  "USJSA",
  "USPSE",
  "USMAZ",
  "USBQN",
  "PRSJU"
];
const MAINLAND_MARKERS = [
  "MIAMI",
  "JACKSONVILLE",
  "SAVANNAH",
  "NEW YORK",
  "HOUSTON",
  "NEW ORLEANS",
  "LOS ANGELES",
  "LONG BEACH",
  "BALTIMORE",
  "CHARLESTON",
  "NORFOLK",
  "PHILADELPHIA",
  "BOSTON",
  "SEATTLE",
  "TACOMA",
  "MOBILE",
  "TAMPA",
  "USMIA",
  "USJAX",
  "USSAV",
  "USNYC",
  "USHOU",
  "USMSY",
  "USLAX",
  "USLGB",
  "USBAL",
  "USCHS",
  "USORF",
  "USPHL",
  "USBOS",
  "USSEA",
  "USTIW",
  "USMOB",
  "USTPA",
  "ELIZABETH",
  "PORT ELIZABETH",
  "EVERGLADES",
  "PORT EVERGLADES",
  "NEWARK",
  "WILMINGTON",
  "OAKLAND",
  "MEMPHIS",
  "MONTGOMERY"
];
const US_STATE = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|IA|ID|IL|IN|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)\b/;
function compact(port) {
  return port.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}
function classifyPort(port) {
  const value = compact(port);
  if (!value) return "unknown";
  if (USVI_MARKERS.some((marker) => value.includes(marker))) return "usvi";
  if (PR_MARKERS.some((marker) => value.includes(marker))) return "puerto-rico";
  if (MAINLAND_MARKERS.some((marker) => value.includes(marker))) return "mainland";
  if (US_STATE.test(value)) return "mainland";
  if (value.startsWith("US") && value.length >= 5) return "mainland";
  if (/^[A-Z]{5}$/.test(value.replace(/\s/g, "")) && !value.startsWith("US")) return "foreign";
  if (value.length >= 3) return "foreign";
  return "unknown";
}
function isCoastwisePoint(portClass) {
  return portClass === "mainland" || portClass === "puerto-rico";
}
function evaluateJonesAct(input) {
  const origin = classifyPort(input.originPort);
  const destination = classifyPort(input.destinationPort);
  const qualified = input.coastwiseQualified ?? "unknown";
  if (!input.originPort.trim() || !input.destinationPort.trim() || origin === "unknown" || destination === "unknown") {
    return {
      status: "Needs review",
      flag: "Missing route information",
      why: "The origin or destination port is missing or could not be classified, so the coastwise rule cannot be applied.",
      matched: "46 U.S.C. 55102 \u2014 coastwise merchandise rule",
      note: "Add a clear origin port and destination port, then rerun the screen."
    };
  }
  if (origin === "usvi" || destination === "usvi") {
    return {
      status: "Clear",
      flag: "None",
      why: "One end of this voyage is in the U.S. Virgin Islands. Coastwise laws do not apply to the Virgin Islands, so this is not a Jones Act movement.",
      matched: "46 U.S.C. 55101(b) \u2014 coastwise laws do not apply to the Virgin Islands",
      note: "Cleared for Jones Act purposes. Other screening checks still apply."
    };
  }
  if (!(isCoastwisePoint(origin) && isCoastwisePoint(destination))) {
    return {
      status: "Clear",
      flag: "None",
      why: "This voyage is not between two U.S. coastwise points, so the Jones Act coastwise merchandise rule does not apply.",
      matched: "46 U.S.C. 55102 \u2014 coastwise merchandise rule",
      note: "No Jones Act coastwise flag on this route."
    };
  }
  const routeLabel = origin === "puerto-rico" || destination === "puerto-rico" ? "mainland United States and Puerto Rico" : "two mainland United States ports";
  if (qualified === "yes") {
    return {
      status: "Clear",
      flag: "None",
      why: `This is a coastwise movement between ${routeLabel}, and the manifest says the vessel is coastwise-qualified.`,
      matched: "46 U.S.C. 55102 \u2014 coastwise merchandise rule",
      note: "Coastwise qualification was provided as yes. Confirm the vessel documents before loading."
    };
  }
  if (qualified === "no") {
    return {
      status: "Needs review",
      flag: "Jones Act coastwise flag",
      why: `This cargo moves between ${routeLabel} on a vessel marked not coastwise-qualified. Coastwise merchandise generally must move on a qualified vessel.`,
      matched: "46 U.S.C. 55102 \u2014 coastwise merchandise rule",
      note: "Hold for a person to confirm vessel qualification and the route before loading."
    };
  }
  const flagHint = input.vesselFlag?.trim() ? ` Vessel flag on the manifest: ${input.vesselFlag.trim()}. Flag alone does not prove coastwise qualification.` : "";
  return {
    status: "Needs review",
    flag: "Coastwise qualification missing",
    why: `This cargo moves between ${routeLabel}, so the Jones Act may apply. The manifest does not say whether the vessel is coastwise-qualified.${flagHint}`,
    matched: "46 U.S.C. 55102 \u2014 coastwise merchandise rule",
    note: "Missing information: coastwise qualification of the vessel. Add yes or no, then rerun the screen."
  };
}
export {
  classifyPort,
  evaluateJonesAct
};
