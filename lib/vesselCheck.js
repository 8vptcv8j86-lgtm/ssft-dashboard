import { validateImo } from "./imo.js";
import { getLists } from "./lists.js";
import { buildExactIndex, matchName } from "./match.js";
import { aggregateOwnership } from "./ownership.js";

function worse(current, next) {
  const rank = { Clear: 0, "Needs review": 1, Blocked: 2 };
  return rank[next] > rank[current] ? next : current;
}

function nameHitStatus(hit) {
  if (!hit) return "Clear";
  if (["exact", "alias", "location", "reordered"].includes(hit.kind)) return "Blocked";
  return "Needs review";
}

async function checkVesselAndOwnership(manifest, options = {}) {
  const lists = await getLists();
  if (!lists.matchIndex || lists.matchIndexFor !== lists.entries) {
    lists.matchIndex = buildExactIndex(lists.entries);
    lists.matchIndexFor = lists.entries;
  }
  const findings = [];
  const imo = manifest.imo ? validateImo(manifest.imo) : { valid: false, digits: "", reason: "IMO number is missing." };
  findings.push({
    check: "IMO checksum",
    status: imo.valid ? "Clear" : "Needs review",
    why: imo.valid ? "IMO " + imo.digits + " has a valid check digit." : imo.reason,
  });

  const imoHits = imo.valid
    ? lists.entries.filter((entry) => entry.vesselImo === imo.digits || String(entry.remarks || "").includes("IMO " + imo.digits))
    : [];
  if (imoHits.length) {
    findings.push({
      check: "IMO sanctions screen",
      status: "Blocked",
      why: "IMO " + imo.digits + " appears on an official list entry: " + imoHits.map((entry) => entry.source + " — " + entry.name).join("; ") + ".",
      matched: imoHits.map((entry) => entry.name).join("; "),
    });
  } else if (imo.valid) {
    findings.push({
      check: "IMO sanctions screen",
      status: "Clear",
      why: "IMO " + imo.digits + " was not found on the loaded OFAC/Trade.gov vessel identifiers.",
    });
  }

  const vesselHit = manifest.vesselName ? matchName(manifest.vesselName, lists.entries, lists.matchIndex) : null;
  findings.push({
    check: "Vessel name sanctions screen",
    status: nameHitStatus(vesselHit),
    why: vesselHit
      ? "Vessel “" + manifest.vesselName + "” matched “" + vesselHit.matchedName + "” (" + vesselHit.entry.name + ")."
      : "Vessel “" + (manifest.vesselName || "") + "” did not match a listed vessel name or alias.",
    matched: vesselHit ? vesselHit.entry.source + " — " + vesselHit.entry.name : "",
  });

  for (const [label, value] of [
    ["Vessel owner", manifest.vesselOwner],
    ["Vessel manager", manifest.vesselManager],
  ]) {
    if (!String(value ?? "").trim()) {
      findings.push({
        check: label + " sanctions screen",
        status: "Needs review",
        why: label + " was not provided. Ownership cannot be screened until a reviewer adds the name.",
      });
      continue;
    }
    const hit = matchName(value, lists.entries, lists.matchIndex);
    findings.push({
      check: label + " sanctions screen",
      status: nameHitStatus(hit),
      why: hit
        ? label + " “" + value + "” matched “" + hit.matchedName + "” (" + hit.entry.name + ")."
        : label + " “" + value + "” did not match a primary name or alias on the loaded official lists.",
      matched: hit ? hit.entry.source + " — " + hit.entry.name : "",
    });
  }

  const stakes = options.ownershipStakes ?? manifest.ownershipStakes ?? [];
  const ownership = aggregateOwnership(stakes);
  if (!ownership.stakes.length) {
    findings.push({
      check: "OFAC 50% rule",
      status: "Needs review",
      why: "No ownership stakes were entered. OpenSanctions commercial ownership data is not licensed for this product, so a reviewer must enter owners and percentages. " + ownership.coverage,
    });
  } else if (ownership.triggered) {
    findings.push({
      check: "OFAC 50% rule",
      status: "Blocked",
      why: "Blocked owners together hold " + ownership.blockedPercent + "% (" + ownership.blockedOwners.map((row) => row.owner + " " + row.percent + "%").join("; ") + "). An entity owned 50% or more in aggregate by blocked persons is blocked even if it is not named on a list.",
    });
  } else {
    findings.push({
      check: "OFAC 50% rule",
      status: "Clear",
      why: "Entered blocked ownership totals " + ownership.blockedPercent + "%, which is below the 50% aggregate threshold. This uses reviewer-entered stakes only.",
    });
  }

  const overall = findings.reduce((status, line) => worse(status, line.status), "Clear");
  return {
    overall,
    imo,
    findings,
    ownership,
    coverage: {
      lists: "Vessel names, owner names, and IMO numbers found in OFAC SDN/Consolidated remarks and Trade.gov CSL identifiers.",
      ownership: ownership.coverage,
      registry: "This tool does not query a live IMO ship registry.",
    },
  };
}

export { checkVesselAndOwnership };
