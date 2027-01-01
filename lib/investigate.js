import { getLists } from "./lists.js";
import { normalizeName } from "./normalize.js";

function listedNameFromMatched(matched) {
  const text = String(matched ?? "");
  const parts = text.split("—");
  return (parts[parts.length - 1] || "").trim();
}

function findEntry(lists, line) {
  const listed = listedNameFromMatched(line.matched);
  const needle = normalizeName(listed);
  if (!needle) return null;
  return (
    lists.entries.find((entry) => entry.normalized === needle) ||
    lists.entries.find((entry) => entry.normalizedAliases?.includes(needle)) ||
    lists.entries.find((entry) => normalizeName(entry.name) === needle) ||
    null
  );
}

function partyFacts(manifest, role) {
  const key = String(role || "").toLowerCase();
  if (key.startsWith("vessel")) {
    return { name: manifest.vesselName, address: "", phone: "", email: "", imo: manifest.imo || "", dob: "", nationality: "" };
  }
  if (key.startsWith("shipper")) {
    return {
      name: manifest.shipper,
      address: manifest.shipperAddress || manifest.address || "",
      phone: manifest.shipperPhone || manifest.phone || "",
      email: manifest.shipperEmail || manifest.email || "",
      imo: "",
      dob: manifest.shipperDob || "",
      nationality: manifest.shipperNationality || "",
    };
  }
  if (key.startsWith("consignee")) {
    return {
      name: manifest.consignee,
      address: manifest.consigneeAddress || "",
      phone: manifest.consigneePhone || "",
      email: manifest.consigneeEmail || "",
      imo: "",
      dob: manifest.consigneeDob || "",
      nationality: manifest.consigneeNationality || "",
    };
  }
  return {
    name: manifest.notifyParty || "",
    address: manifest.notifyPartyAddress || "",
    phone: manifest.notifyPartyPhone || "",
    email: manifest.notifyPartyEmail || "",
    imo: "",
    dob: "",
    nationality: "",
  };
}

function compareField(label, manifestValue, listedValue) {
  const left = String(manifestValue ?? "").trim();
  const right = String(listedValue ?? "").trim();
  if (!left && !right) return { field: label, manifest: "—", listed: "—", result: "missing-both" };
  if (!left) return { field: label, manifest: "not on manifest", listed: right, result: "manifest-missing" };
  if (!right) return { field: label, manifest: left, listed: "not on list entry", result: "list-missing" };
  const same = normalizeName(left) === normalizeName(right) || left.toLowerCase() === right.toLowerCase();
  return { field: label, manifest: left, listed: right, result: same ? "match" : "differ" };
}

function recommend(line, comparisons, entry) {
  const reasons = [];
  const diffs = comparisons.filter((row) => row.result === "differ");
  const matches = comparisons.filter((row) => row.result === "match");
  const identifierMatch = matches.some((row) => ["Address", "Phone", "Email", "IMO", "Date of birth", "Nationality"].includes(row.field));
  const identifierDiffer = diffs.some((row) => ["Address", "Phone", "Email", "IMO", "Date of birth", "Nationality"].includes(row.field));

  if (line.flag === "Distinctive-word match" && comparisons.filter((row) => row.field === "Name" && row.result === "differ").length) {
    reasons.push("Only one word overlaps a listed name, and the rest of the company or vessel name is different.");
    reasons.push("This is a likely false match unless an address, phone, email, or IMO confirms the listed party.");
    return { recommendation: "likely false match", reasons };
  }
  if (line.flag === "Common-name match" && !identifierMatch) {
    reasons.push("The hit is a common personal name and the manifest does not corroborate it with address, phone, email, date of birth, or nationality.");
    if (entry?.dob) reasons.push("The listed party has date of birth " + entry.dob + ", which is not on the manifest.");
    reasons.push("A person still has to confirm this is not the listed individual.");
    return { recommendation: "likely false match", reasons };
  }
  if (identifierDiffer && !identifierMatch && line.status !== "Blocked") {
    reasons.push("Available identifiers on the manifest differ from the listed party.");
    reasons.push("Treat as a likely false match only after a person confirms the identifiers.");
    return { recommendation: "likely false match", reasons };
  }
  if (line.status === "Blocked" || identifierMatch) {
    reasons.push(line.why);
    if (identifierMatch) reasons.push("At least one identifier on the manifest matches the listed party.");
    if (entry?.program) reasons.push("Listed program: " + entry.program + ".");
    reasons.push("Escalate for human confirmation. The investigator cannot clear a hit.");
    return { recommendation: "escalate", reasons };
  }
  reasons.push(line.why || "The name is close to a listed party.");
  reasons.push("Identifiers are incomplete, so this stays with a person.");
  return { recommendation: "escalate", reasons };
}

async function investigateHits(screening) {
  const lists = await getLists();
  const manifest = screening.manifest ?? {};
  const lines = (screening.lines ?? []).filter((line) => line.status !== "Clear" && /sanctions|email|phone|address/i.test(line.check));
  const investigations = [];
  for (const line of lines) {
    const role = String(line.check || "").replace(/\s+(sanctions|email|phone|address) screen$/i, "");
    const facts = partyFacts(manifest, role);
    const entry = findEntry(lists, line);
    const comparisons = [
      compareField("Name", facts.name, entry?.name || listedNameFromMatched(line.matched)),
      compareField("Aliases", facts.name, (entry?.aliases || []).join("; ")),
      compareField("Address", facts.address, (entry?.addresses || []).join("; ")),
      compareField("Phone", facts.phone, (entry?.phones || []).join("; ")),
      compareField("Email", facts.email, (entry?.emails || []).join("; ")),
      compareField("Date of birth", facts.dob, entry?.dob || ""),
      compareField("Nationality", facts.nationality, entry?.nationality || ""),
      compareField("IMO", facts.imo, entry?.vesselImo || ""),
    ];
    const decision = recommend(line, comparisons, entry);
    investigations.push({
      partyRole: role,
      manifestName: facts.name,
      check: line.check,
      status: line.status,
      flag: line.flag,
      recommendation: decision.recommendation,
      reasons: decision.reasons,
      listedParty: entry
        ? {
            name: entry.name,
            aliases: entry.aliases,
            source: entry.source,
            program: entry.program,
            entryType: entry.entryType,
            sdnId: entry.sdnId,
            dob: entry.dob,
            pob: entry.pob,
            nationality: entry.nationality,
            addresses: entry.addresses,
            ids: entry.ids,
            remarks: entry.remarks,
            vesselImo: entry.vesselImo,
            vesselOwner: entry.vesselOwner,
          }
        : {
            name: listedNameFromMatched(line.matched),
            source: line.matched,
            note: "The listed entry could not be reloaded from the current lists; compare against the official source named in the hit.",
          },
      comparisons,
      humanDecisionRequired: true,
    });
  }
  return {
    investigations,
    summary:
      investigations.length === 0
        ? "No sanctions hits needed investigation."
        : investigations.filter((item) => item.recommendation === "escalate").length + " escalate, " +
          investigations.filter((item) => item.recommendation === "likely false match").length + " likely false match. A person makes the final call.",
  };
}

export { findEntry, investigateHits, listedNameFromMatched };
