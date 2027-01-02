import { validateImo } from "./imo.js";
import { lookupSanctionedVessel } from "./imoLookup.js";
import { getLists } from "./lists.js";
import { buildExactIndex, matchName } from "./match.js";
import { aggregateOwnership } from "./ownership.js";
import { isReadableVesselName, unreadVesselReason } from "./vesselName.js";

function worse(current, next) {
  const rank = { "Not checked": 0, Clear: 0, "Needs review": 1, Blocked: 2 };
  return (rank[next] ?? 1) > (rank[current] ?? 0) ? next : current;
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
  const imo = manifest.imo ? validateImo(manifest.imo) : { valid: false, digits: "", reason: "IMO not on document." };
  findings.push({
    check: "IMO checksum",
    status: !manifest.imo?.trim() ? "Not checked" : imo.valid ? "Clear" : "Needs review",
    note: !manifest.imo?.trim() ? "Not checked" : undefined,
    why: !manifest.imo?.trim()
      ? "IMO not on document, so the IMO number was not checked."
      : imo.valid ? "IMO " + imo.digits + " has a valid check digit." : imo.reason,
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

  if (imo.valid) {
    const compiled = await lookupSanctionedVessel(imo.digits);
    findings.push({
      check: "IMO sanctions compilation",
      status: compiled.listed ? "Blocked" : "Clear",
      why: compiled.reason + (compiled.listed ? " Confirm against the primary official list before acting." : " This is not a live ship-registry lookup."),
      matched: compiled.attribution || compiled.source,
    });
  }

  if (!isReadableVesselName(manifest.vesselName)) {
    findings.push({
      check: "Vessel name sanctions screen",
      status: "Needs review",
      why: unreadVesselReason(),
      matched: "Internal vessel-name sanity check",
    });
  } else {
    const vesselHit = matchName(manifest.vesselName, lists.entries, lists.matchIndex, { role: "vessel" });
    findings.push({
      check: "Vessel name sanctions screen",
      status: nameHitStatus(vesselHit),
      why: vesselHit
        ? "Vessel “" + manifest.vesselName + "” matched “" + vesselHit.matchedName + "” (" + vesselHit.entry.name + ")."
        : "Vessel “" + (manifest.vesselName || "") + "” did not match a listed vessel name or alias.",
      matched: vesselHit ? vesselHit.entry.source + " — " + vesselHit.entry.name : "",
    });
  }

  for (const [label, value] of [
    ["Vessel owner", manifest.vesselOwner],
    ["Vessel manager", manifest.vesselManager],
  ]) {
    if (!String(value ?? "").trim()) {
      findings.push({
        check: label + " sanctions screen",
        status: "Not checked",
        note: "Not checked",
        why: label + " was not provided, so that party was not screened.",
      });
      continue;
    }
    const hit = matchName(value, lists.entries, lists.matchIndex, { role: "entity" });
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
  const suggestions = options.ownershipSuggestions ?? [];
  const ownership = aggregateOwnership(stakes);
  const suggestedBlocked = suggestions.filter((row) => row.blocked);
  if (!ownership.stakes.length) {
    findings.push({
      check: "OFAC 50% rule",
      status: suggestedBlocked.length ? "Needs review" : "Not checked",
      note: suggestedBlocked.length ? "" : "Not checked",
      why: suggestedBlocked.length
        ? "A free ownership source named a blocked or listed party (" + suggestedBlocked.map((row) => row.owner).join("; ") + "), but no ownership percentage was available. A reviewer should enter the stakes before relying on the 50% rule."
        : "No ownership percentages were entered, so the 50% rule was not checked. " + (options.ownershipCoverage || ownership.coverage),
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
      registry: "No free commercial IMO ship registry is used. Equasis and similar sites are not scraped. IMO numbers are checked against OFAC/Trade.gov identifiers and the free Sanctioned Vessels compilation (CC BY 4.0).",
      ownershipSuggestions: suggestions,
    },
  };
}

export { checkVesselAndOwnership };
