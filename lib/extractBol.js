import { validateImo } from "./imo.js";

const BOILERPLATE = /carrier has not verified|said to contain|shipper'?s load|particulars furnished by|weight, measure, quality|freight payable|clean on board|original|congenbill|to be used with charter/i;
const CARRIER_LOGO = /^(navieras|sea[- ]?star|crowley|seaboard|maersk|hapag)(\s+line)?$/i;
const TERMINALS = /puerto nuevo|terminal|pier\b/i;

const LABELS = {
  vesselName: ["vessel", "vessel name", "ocean vessel", "ship name", "exporting carrier"],
  shipper: ["shipper", "shipper/exporter", "exporter", "consignor"],
  consignee: ["consignee", "importer"],
  notifyParty: ["notify party", "notify address", "notify"],
  originPort: ["port of loading", "port of load", "loading port"],
  destinationPort: ["port of discharge", "port of unloading", "discharge port"],
  cargo: ["description of goods", "shipper's description of goods", "cargo", "commodity"],
};

function linesOf(text) {
  return String(text ?? "").split(/\r?\n/).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
}

function snippetAround(text, value) {
  const source = String(text ?? "");
  const idx = source.toLowerCase().indexOf(String(value ?? "").toLowerCase());
  if (idx < 0) return "";
  return source.slice(Math.max(0, idx - 40), Math.min(source.length, idx + String(value).length + 40)).replace(/\s+/g, " ").trim();
}

function cleanValue(value) {
  return String(value ?? "").replace(/^[\s:.\-]+/, "").replace(/[.;]+$/, "").trim();
}

function isLabelLine(line) {
  const key = line.toLowerCase().replace(/[^a-z ]/g, "").trim();
  return Object.values(LABELS).flat().includes(key) || /^(vessel|shipper|consignee|notify|port of)/i.test(line);
}

function isSkippable(line) {
  return BOILERPLATE.test(line) || /^(congenbill|bill of lading|to be used|page \d|reference no|original|freight|charter party|case \d)/i.test(line);
}

function valueAfterLabel(text, labels) {
  const rows = linesOf(text);
  for (let i = 0; i < rows.length; i += 1) {
    const line = rows[i];
    for (const label of labels) {
      const same = line.match(new RegExp("^" + label + "\\s*[:\\-]\\s*(.+)$", "i"));
      if (same?.[1] && !isLabelLine(same[1])) return { value: cleanValue(same[1]), snippet: line };
      if (new RegExp("^" + label + "\\s*:?$", "i").test(line) || new RegExp("^" + label + "\\b", "i").test(line) && line.length < label.length + 8) {
        for (let j = i + 1; j < Math.min(rows.length, i + 8); j += 1) {
          const next = rows[j];
          if (!next || isLabelLine(next) || isSkippable(next)) continue;
          return { value: cleanValue(next.replace(/^[!j]+/, "")), snippet: line + " / " + next };
        }
      }
    }
  }
  return { value: "", snippet: "" };
}

function extractImo(text) {
  const source = String(text ?? "");
  const labeled = source.match(/\bIMO\s*(?:No\.?|Number|#|:)?\s*(\d{7})\b/i);
  if (labeled && validateImo(labeled[1]).valid) {
    return { value: labeled[1], snippet: labeled[0] };
  }
  for (const match of source.matchAll(/(^|[^\d-])(\d{7})(?![\d-])/g)) {
    const digits = match[2];
    const start = match.index ?? 0;
    const window = source.slice(Math.max(0, start - 16), start + 20);
    if (/tel|phone|fax|seal|\d{3}[-.\s]\d{3}/i.test(window)) continue;
    if (!validateImo(digits).valid) continue;
    return { value: digits, snippet: window.trim() };
  }
  return { value: "", snippet: "" };
}

function rejectBad(field, value) {
  const text = cleanValue(value);
  if (!text) return "";
  if (BOILERPLATE.test(text)) return "";
  if (field === "vesselName" && CARRIER_LOGO.test(text)) return "";
  if ((field === "originPort" || field === "destinationPort") && TERMINALS.test(text) && !/juan|jacksonville|elizabeth|everglades|miami|kingston|haina|belize|yantian|angeles|cienfu/i.test(text)) {
    return "";
  }
  if ((field === "originPort" || field === "destinationPort") && /^(hawaii|el morro|el yunque|humacao|mayaguez|as samanta|seaboard gardenia|mol beacon|mvbalsa)/i.test(text)) {
    return "";
  }
  return text;
}

function unlabeledBlocks(text) {
  const rows = linesOf(text).filter((line) => !/^case\s+\d/i.test(line) && !/^page\s+\d/i.test(line));
  const fields = {};
  const snippets = {};
  const company = rows.find((line) => /\b(ltd|llc|inc|corp|co\.)\b/i.test(line) && !/gramter|notify/i.test(line));
  const companies = rows.filter((line) => /\b(ltd\.?|llc\.?|inc\.?|corp\.?)\b/i.test(line));
  if (companies[0]) {
    fields.shipper = companies[0].replace(/\s+[A-Z0-9]{6,}.*$/, "").trim();
    snippets.shipper = companies[0];
  }
  if (companies[1]) {
    fields.consignee = companies[1].replace(/\.$/, "");
    snippets.consignee = companies[1];
  }
  const notify = rows.find((line) => /same as consignee|notify/i.test(line));
  if (notify) {
    fields.notifyParty = notify.replace(/^same as consignee\s*/i, "").trim();
    snippets.notifyParty = notify;
  }
  const vessel = rows.find((line) => /\b(mol|msc|maersk|cosco|oocl|ever|cma)\b/i.test(line) || /\b\d{3}[A-Z]\b/.test(line));
  if (vessel) {
    fields.vesselName = vessel.replace(/\s+\d{3}[A-Z].*$/, "").replace(/\s+Tel:.*$/i, "").trim();
    snippets.vesselName = vessel;
  }
  const ports = rows.filter((line) => /china|angeles|miami|kingston|juan|haina|belize|cienfu|cuba/i.test(line));
  if (ports[0]) {
    fields.originPort = ports[0].split(/\s{2,}| \/ /)[0].replace(/\s*\/\s*china/i, ", China").trim();
    snippets.originPort = ports[0];
  }
  const discharge = rows.find((line) => /los angeles|kingston|jacksonville|elizabeth|everglades|belize/i.test(line));
  if (discharge) {
    fields.destinationPort = discharge.split(/\s{2,}/)[0].replace(/\s*\.\s*/, ", ").trim();
    snippets.destinationPort = discharge;
  }
  const cargo = rows.find((line) => /ctns|carton|crate|bulk|lighting|fertilizer|phosphate|goods/i.test(line));
  if (cargo) {
    fields.cargo = cargo;
    snippets.cargo = cargo;
  }
  return { fields, snippets, company };
}

function extractBillFields(text) {
  const fields = {};
  const snippets = {};
  for (const [field, labels] of Object.entries(LABELS)) {
    const found = valueAfterLabel(text, labels);
    const value = rejectBad(field, found.value);
    if (value) {
      fields[field] = value;
      snippets[field] = found.snippet || snippetAround(text, value);
    }
  }
  const imo = extractImo(text);
  if (imo.value) {
    fields.imo = imo.value;
    snippets.imo = imo.snippet;
  }
  const labeledCount = ["vesselName", "shipper", "consignee", "originPort", "destinationPort"].filter((key) => fields[key]).length;
  if (labeledCount < 3) {
    const guessed = unlabeledBlocks(text);
    for (const [key, value] of Object.entries(guessed.fields)) {
      if (!fields[key] && rejectBad(key, value)) {
        fields[key] = rejectBad(key, value);
        snippets[key] = guessed.snippets[key] || "";
      }
    }
  }
  if (fields.vesselName && fields.originPort && fields.vesselName.toLowerCase() === fields.originPort.toLowerCase()) {
    fields.originPort = "";
  }
  return { fields, snippets };
}

function hasShippingLabels(text) {
  return /\b(shipper|consignee|bill of lading|port of loading|port of discharge|notify party|vessel)\b/i.test(String(text ?? ""));
}

export { extractBillFields, extractImo, hasShippingLabels, snippetAround };
