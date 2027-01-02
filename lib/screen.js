import { buildContactIndex, extractContacts, matchAddress, matchEmails, matchPhones } from "./contacts.js";
import { validateImo } from "./imo.js";
import { jurisdictionHits } from "./jurisdictions.js";
import { evaluateJonesAct } from "./jonesAct.js";
import { getLists } from "./lists.js";
import { buildExactIndex, matchName } from "./match.js";
import { isReadableVesselName, unreadVesselReason } from "./vesselName.js";
import { applyIncompleteChecks, incompleteCheckReasons } from "./verdict.js";

function nowStamp() {
  return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
}

function worse(current, next) {
  const rank = { "Not checked": 0, Clear: 0, "Needs review": 1, Blocked: 2 };
  return (rank[next] ?? 1) > (rank[current] ?? 0) ? next : current;
}

function uncheckedChecks(manifest) {
  const missing = [];
  if (!String(manifest.imo ?? "").trim()) missing.push("IMO");
  if (!String(manifest.vesselOwner ?? "").trim()) missing.push("vessel owner");
  if (!String(manifest.vesselManager ?? "").trim()) missing.push("vessel manager");
  if (!Array.isArray(manifest.ownershipStakes) || !manifest.ownershipStakes.length) missing.push("ownership percentages");
  return missing;
}

function clearReason(manifest) {
  const missing = uncheckedChecks(manifest);
  if (!missing.length) return "Vessel was read and the parties screened clean.";
  return "Vessel was read and the parties screened clean. Checks not run: " + missing.join(", ") + ".";
}

const BLOCKING_KINDS = /* @__PURE__ */ new Set(["exact", "alias", "location", "reordered"]);

function ROLE_CHECK(role) {
  return role + " sanctions screen";
}

function formatEntryLabel(entry) {
  const listLabel = entry.source + (entry.program ? " / " + entry.program : "");
  return listLabel + " — " + entry.name;
}

// Put Entity entries first so corporate matches are visible alongside linked individuals.
function sortMatchedEntries(entries) {
  const rank = (e) => {
    const t = String(e.entryType ?? "").toLowerCase();
    return t === "entity" ? 0 : t === "vessel" ? 1 : t === "individual" ? 2 : 1;
  };
  return [...entries].sort((a, b) => rank(a) - rank(b));
}

function partyLine(role, value, lists, exactIndex, checkedAt, contactHits = []) {
  if (!value?.trim()) {
    if (/notify/i.test(role)) {
      return {
        check: ROLE_CHECK(role),
        flag: "None",
        why: "Notify party is blank. A blank notify party is common on bills of lading and is not treated as a sanctions hit.",
        matched: "Internal completeness note — notify party",
        status: "Clear",
        note: "Notify party not on document.",
        checkedAt
      };
    }
    return {
      check: ROLE_CHECK(role),
      flag: "Name missing",
      why: role + " is blank, so the official lists cannot be checked for that party.",
      matched: lists.sources.filter((source) => source.ok).map((source) => source.name).join("; "),
      status: "Needs review",
      note: "Add the " + role.toLowerCase() + " name and rerun the screen.",
      checkedAt
    };
  }
  const hit = matchName(value, lists.entries, exactIndex, { corroboration: contactHits, role });
  const sourceLine = lists.sources.filter((source) => source.ok).map((source) => source.name + " as of " + source.asOf).join("; ");
  if (!hit) {
    return {
      check: ROLE_CHECK(role),
      flag: "None",
      why: role + " “" + value + "” did not match a primary name or alias on the loaded official lists.",
      matched: sourceLine,
      status: "Clear",
      note: "No list hit for this name. This is screening support only.",
      checkedAt
    };
  }
  const listLabel = hit.entry.source + (hit.entry.program ? " / " + hit.entry.program : "");
  if (hit.kind === "common-name") {
    return {
      check: ROLE_CHECK(role),
      flag: "Common-name match",
      why: role + " “" + value + "” matches " + (hit.matchedName === hit.entry.name ? "the listed name" : "an alias") + " “" + hit.matchedName + "” on an official screening list, but it is a common personal name and no phone, email, or address on this manifest confirms it.",
      matched: listLabel + " — " + hit.entry.name,
      status: "Needs review",
      note: "A common name alone is not enough to block. Compare address, phone, email, date of birth, or other identifiers before deciding.",
      checkedAt
    };
  }
  if (BLOCKING_KINDS.has(hit.kind)) {
    const label = {
      exact: "Exact list match",
      alias: "Alias match",
      location: "Exact list match with location",
      reordered: "Exact list match, different word order"
    }[hit.kind];
    const detail = {
      exact: "matches the listed name “" + hit.matchedName + "”",
      alias: "matches an alias “" + hit.matchedName + "”",
      location: "is the listed name “" + hit.matchedName + "” with a location added",
      reordered: "matches the listed name “" + hit.matchedName + "” with the same words in a different order"
    }[hit.kind];
    return {
      check: ROLE_CHECK(role),
      flag: label,
      why: role + " “" + value + "” " + detail + " on an official screening list.",
      matched: listLabel + " — " + hit.entry.name,
      status: "Blocked",
      note: "Do not treat this as cleared. A person should confirm the listed party before any further step.",
      checkedAt
    };
  }
  const partialWhy = {
    "distinctive-token": "shares a distinctive word with listed name “" + hit.entry.name + "”, which can happen when a listed party uses a new name",
    "contains-listed": "contains the listed name “" + hit.matchedName + "”",
    partial: "is part of the listed name “" + hit.matchedName + "”",
    spelling: "is close to listed name “" + hit.entry.name + "” but is not an exact match",
    tokens: "uses the same words as listed name “" + hit.matchedName + "”"
  }[hit.reason] ?? "is close to listed name “" + hit.entry.name + "” but is not an exact match";
  return {
    check: ROLE_CHECK(role),
    flag: hit.reason === "distinctive-token" ? "Distinctive-word match" : "Near-name match",
    why: role + " “" + value + "” " + partialWhy + ". Score " + hit.score.toFixed(2) + ".",
    matched: listLabel + " — " + hit.entry.name,
    status: "Needs review",
    note: "Hold for a person to compare the full legal name and identifiers.",
    checkedAt
  };
}

function contactLine(label, kind, value, entries, checkedAt, extra = {}) {
  const ordered = sortMatchedEntries(entries);
  const names = ordered.map((e) => e.name);
  const strong = kind !== "address" || Boolean(extra.exact);
  const partyText = names.length === 1
    ? "“" + names[0] + "”"
    : names.length + " listed parties (" + names.join("; ") + ")";
  const what = kind === "address"
    ? "the listed address “" + extra.address + "” for " + partyText
    : "a " + kind + " listed for " + partyText;
  return {
    check: label + " " + kind + " screen",
    flag: kind[0].toUpperCase() + kind.slice(1) + " match (" + label.toLowerCase() + " " + kind + ")",
    why: label + " " + kind + " “" + value + "” matches " + what + " on an official screening list.",
    matched: ordered.map(formatEntryLabel).join("; "),
    status: strong ? "Blocked" : "Needs review",
    note: strong
      ? "Do not treat this as cleared. A listed identifier matched even if the party name differs."
      : "The address is close to a listed address. Hold for a person to compare.",
    checkedAt
  };
}

function contactChecks(manifest, lists, checkedAt) {
  const lines = [];
  const hits = [];
  if (!lists.contactIndex) return { lines, hits };
  const parties = [
    ["Shipper", manifest.shipper, manifest.shipperPhone ?? manifest.phone, manifest.shipperEmail ?? manifest.email, manifest.shipperAddress ?? manifest.address],
    ["Consignee", manifest.consignee, manifest.consigneePhone, manifest.consigneeEmail, manifest.consigneeAddress],
    ["Notify party", manifest.notifyParty, manifest.notifyPartyPhone, manifest.notifyPartyEmail, manifest.notifyPartyAddress]
  ];
  for (const [role, name, phone, email, address] of parties) {
    const embedded = extractContacts(name);
    const emails = [...new Set([...(email ? [String(email).trim().toLowerCase()] : []), ...embedded.emails])];
    const phones = [...new Set([...(phone ? [String(phone)] : []), ...embedded.phones])];
    for (const value of emails) {
      const matched = matchEmails(value, lists.contactIndex);
      if (matched.length) {
        lines.push(contactLine(role, "email", value, matched, checkedAt));
        hits.push(...matched);
      }
    }
    for (const value of phones) {
      const matched = matchPhones(value, lists.contactIndex);
      if (matched.length) {
        lines.push(contactLine(role, "phone", value, matched, checkedAt));
        hits.push(...matched);
      }
    }
    if (address?.trim()) {
      const result = matchAddress(address, lists.contactIndex);
      if (result) {
        const matched = result.entries ?? [result.entry];
        lines.push(contactLine(role, "address", address, matched, checkedAt, { exact: result.exact, address: result.address }));
        hits.push(...matched);
      }
    }
  }
  return { lines, hits };
}

async function screenManifest(manifest) {
  const checkedAt = nowStamp();
  const lists = await getLists();
  if (!lists.matchIndex || lists.matchIndexFor !== lists.entries) {
    lists.matchIndex = buildExactIndex(lists.entries);
    lists.contactIndex = buildContactIndex(lists.entries);
    lists.matchIndexFor = lists.entries;
  }
  const exactIndex = lists.matchIndex;
  const jones = evaluateJonesAct(manifest);
  const contacts = contactChecks(manifest, lists, checkedAt);
  const lines = [
    {
      check: "Jones Act coastwise check",
      flag: jones.flag,
      why: jones.why,
      matched: jones.matched,
      status: jones.status,
      note: jones.note,
      checkedAt
    },
    isReadableVesselName(manifest.vesselName)
      ? partyLine("Vessel", manifest.vesselName, lists, exactIndex, checkedAt)
      : {
          check: "Vessel sanctions screen",
          flag: "Vessel unread",
          why: unreadVesselReason(),
          matched: "Internal vessel-name sanity check",
          status: "Needs review",
          note: unreadVesselReason(),
          checkedAt
        },
    partyLine("Shipper", manifest.shipper, lists, exactIndex, checkedAt, contacts.hits),
    partyLine("Consignee", manifest.consignee, lists, exactIndex, checkedAt, contacts.hits),
    partyLine("Notify party", manifest.notifyParty, lists, exactIndex, checkedAt, contacts.hits),
    ...contacts.lines
  ];
  if (!manifest.imo?.trim()) {
    lines.push({
      check: "Manifest completeness check",
      flag: "IMO not checked",
      why: "IMO not on document, so the vessel's IMO number was not checked.",
      matched: "Internal completeness note — vessel IMO",
      status: "Not checked",
      note: "Not checked",
      checkedAt
    });
  } else {
    const imo = validateImo(manifest.imo);
    lines.push(imo.valid ? {
      check: "Manifest completeness check",
      flag: "None",
      why: "IMO " + imo.digits + " is present and its check digit is valid.",
      matched: "Internal completeness rule — vessel IMO",
      status: "Clear",
      note: "IMO format and check digit are valid. This demo does not look up IMO registries.",
      checkedAt
    } : {
      check: "Manifest completeness check",
      flag: "Invalid IMO",
      why: "IMO “" + manifest.imo.trim() + "” is not a valid IMO number. " + imo.reason,
      matched: "Internal completeness rule — IMO check digit",
      status: "Needs review",
      note: "Confirm the vessel's IMO number before relying on the vessel identity.",
      checkedAt
    });
  }
  for (const hit of jurisdictionHits(manifest)) {
    lines.push({
      check: "Sanctioned jurisdiction check",
      flag: hit.label,
      why: hit.reason + ". A party, address, port, or cargo description refers to " + hit.label + ".",
      matched: "Comprehensive sanctions jurisdiction rule — " + hit.label,
      status: "Needs review",
      note: hit.reason,
      checkedAt
    });
  }
  const failedLists = lists.sources.filter((source) => !source.ok && source.id !== "cuba-crl");
  if (failedLists.length) {
    lines.push({
      check: "List load check",
      flag: "List download problem",
      why: "One or more official lists did not load: " + failedLists.map((source) => source.name).join(", ") + ".",
      matched: failedLists.map((source) => source.error || source.name).join("; "),
      status: "Needs review",
      note: "Do not treat a clear name result as complete while a required list is missing.",
      checkedAt
    });
  }
  const overall = lines.reduce((status, line) => worse(status, line.status), "Clear");
  const vesselRead = isReadableVesselName(manifest.vesselName);
  const screened = vesselRead ? overall : worse(overall, "Needs review");
  const finalOverall = applyIncompleteChecks(screened, manifest, { lines });
  const gaps = incompleteCheckReasons(manifest, { lines });
  return {
    manifest,
    overall: finalOverall,
    reason: finalOverall === "Clear"
      ? clearReason(manifest)
      : !vesselRead
        ? unreadVesselReason()
        : screened === "Clear" && gaps.length
          ? "Needs review because some checks did not happen: " + gaps.join(", ") + "."
          : "",
    checkedAt,
    lists: lists.sources,
    lines
  };
}

export {
  screenManifest
};
