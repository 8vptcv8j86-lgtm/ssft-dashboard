import { validateImo } from "./imo.js";

const BOILERPLATE = /carrier has not verified|said to contain|shipper'?s load|particulars furnished by|weight, measure, quality|freight payable|clean on board|original|congenbill|to be used with charter/i;
const CARRIER_LOGO = /^(navieras|sea[- ]?star|crowley|seaboard|maersk|hapag)(\s+line)?$/i;
const TERMINALS = /puerto nuevo|terminal|pier\b/i;

const LABELS = {
  vesselName: ["vessel", "vessel name", "ocean vessel", "ship name", "exporting carrier", "carrier / vessel & voyage", "carrier / vessel", "essel"],
  shipper: ["shipper/exporter", "shipper exporter", "shipper", "exporter", "consignor"],
  consignee: ["consignee", "consigned to", "importer"],
  notifyParty: ["notify party", "notify address", "notify pty", "notify"],
  originPort: ["port of loading / export", "port of loading", "port of load", "loading port", "place of receipt"],
  destinationPort: ["foreign port of unloading", "port of discharge", "port of unloading", "discharge port"],
  cargo: ["description of commodities", "description of packages and goods", "description of goods", "shipper's description of goods", "cargo", "commodity"],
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

function isIdLabel(line) {
  return /\b(?:consignee|shipper|notify(?:\s+pty)?)\s*(?:no|number|#)\b/i.test(line);
}

function isColumnHeader(value) {
  return /^(?:voy(?:age)?\.?\s*no\.?(?:\s+flag)?|flag|voy\.?\s*no\s+flag|united states|n|no|pier|destination intermodal|vessel terminal|routing from discharge terminal)$/i.test(String(value ?? "").trim());
}

function isLabelLine(line) {
  if (isIdLabel(line)) return true;
  const key = line.toLowerCase().replace(/[^a-z/& ]/g, " ").replace(/\s+/g, " ").trim();
  if (Object.values(LABELS).flat().some((label) => key === label || key.startsWith(label + " "))) return true;
  return /^(?:\d+[a-z]?\.\s*)?(vessel|essel|shipper|exporter|consignee|consigned to|notify|port of|foreign port|carrier \/ vessel|place of receipt|description of|destination intermodal|flag,?\s*f[oe]rt of loading)/i.test(line);
}

function isSkippable(line) {
  return BOILERPLATE.test(line) || /^(congenbill|bill of lading|to be used|page \d|reference no|original|freight|charter party|case \d)/i.test(line);
}

function valueAfterLabel(text, labels, field = "") {
  const rows = linesOf(text);
  for (let i = 0; i < rows.length; i += 1) {
    const line = rows[i];
    for (const label of labels) {
      const same = line.match(new RegExp("^" + label + "\\s*[:\\-]\\s*(.+)$", "i"));
      if (same?.[1] && !isLabelLine(same[1])) return { value: cleanValue(same[1]), snippet: line };
      if (isIdLabel(line)) continue;
      const labelAtStart = new RegExp("^(?:\\d+[a-z]?\\.\\s*)?" + label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
      if (new RegExp("^(?:\\d+[a-z]?\\.\\s*)?" + label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*:?$", "i").test(line) || labelAtStart.test(line)) {
        const sameLine = cleanValue(line.replace(labelAtStart, "").replace(/^\([^)]*\)/, ""));
        if (sameLine && !/^\(.*\)$/.test(sameLine) && !isLabelLine(sameLine) && !isColumnHeader(sameLine) && !/complete name|address|zip code|voyage|voy\.?\s*no|see cl|by pre-carrier|^no\.?$/i.test(sameLine)) {
          return { value: sameLine, snippet: line };
        }
        for (let j = i + 1; j < Math.min(rows.length, i + 12); j += 1) {
          const next = rows[j];
          if (!next || isSkippable(next)) continue;
          if (field === "notifyParty" && (/^(also notify|pier|place of receipt|vessel|essel|port of|flag|carrier)\b/i.test(next) || /^\d+[a-z]?\.\s/.test(next) || isLabelLine(next))) break;
          if (isLabelLine(next) || isColumnHeader(next) || /^\d+[a-z]?\.\s/.test(next)) continue;
          if (/^(flag|voy(age)?\.?\s*no|united states|n|no|pier)$/i.test(next)) continue;
          if (/^b\/l\s*#/i.test(next)) continue;
          if (/^\d+\s*[A-Z]?$/.test(next) || /^B0\d+$/i.test(next)) continue;
          if (/carrier|services$/i.test(next) && rows[j + 1] && /\//.test(rows[j + 1])) continue;
          const candidate = cleanValue(next.replace(/^[!j]+/, ""));
          if (field && !rejectBad(field, candidate)) continue;
          return { value: candidate, snippet: line + " / " + next };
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
  if (/complete name|zip code|notify party|port of loading|consigned to|also notify|final destination|^stc:?$|^\(\d+\)$/i.test(text)) return "";
  if (/^B0\d{5,}$/i.test(text)) return "";
  if (field === "notifyParty" && (/^(pier|also notify|forwarding agent|san juan|fmc\s*:|mbl\s*:|crowley logistics)/i.test(text) || /^\d+[a-z]?\.\s/.test(text) || /document number|export references|point \(state\)/i.test(text) || /^[A-Z]{2,5}\d{4,}$/i.test(text))) return "";
  if ((field === "originPort" || field === "destinationPort") && (/^\d+\s*[A-Z]?$/.test(text) || isColumnHeader(text) || /destination intermodal|vessel terminal/i.test(text))) return "";
  if (field === "vesselName" && (CARRIER_LOGO.test(text) || isColumnHeader(text) || /voy\.?\s*no|\bflag\b|destination intermodal|port of|vessel terminal/i.test(text))) return "";
  if (field === "cargo" && (/^(gross weight|measurement|marks and numbers|no of pkgs|number of packages|unit no:?)$/i.test(text) || /^seal\b/i.test(text) || /^[A-Z]{4}\d{6,}$/i.test(text) || /^\d+\s+\d*[A-Z]{1,3}$/i.test(text) || /^\d+\s*(pc|pcs|pallets?)$/i.test(text))) return "";
  if ((field === "originPort" || field === "destinationPort") && TERMINALS.test(text) && !/juan|jacksonville|elizabeth|everglades|miami|kingston|haina|belize|yantian|angeles|cienfu/i.test(text)) {
    return "";
  }
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "");
  if ((field === "originPort" || field === "destinationPort") && /^(hawaii|el morro|el yunque|humacao|mayaguez|as samanta|seaboard gardenia|mol beacon|mvbalsa)/i.test(plain)) {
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
    const found = valueAfterLabel(text, labels, field);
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
  if (fields.vesselName) {
    fields.vesselName = fields.vesselName
      .replace(/\s*\/\s*[A-Z0-9]+$/i, "")
      .replace(/\s+\d{2,4}[A-Z]?(?:\s+[A-Z])?(?:\s+UNITED STATES)?$/i, "")
      .trim();
  }
  repairScannedForm(text, fields, snippets);
  if (fields.notifyParty && fields.vesselName && fields.notifyParty.toLowerCase() === fields.vesselName.toLowerCase()) {
    fields.notifyParty = "";
  }
  if (/^n\/?a$/i.test(fields.notifyParty || "")) fields.notifyParty = "";
  if (/^same as (above|consignee)$/i.test(fields.notifyParty || "") && fields.consignee) {
    fields.notifyParty = fields.consignee;
  }
  if (/^(sea star line|crowley logistics)/i.test(fields.shipper || "")) {
    const exporter = valueAfterLabel(text, ["shipper/exporter", "shipper exporter", "exporter"]);
    if (exporter.value && !/sea star|crowley/i.test(exporter.value)) {
      fields.shipper = rejectBad("shipper", exporter.value) || fields.shipper;
      snippets.shipper = exporter.snippet;
    }
  }
  return { fields, snippets };
}

function firstMatchLine(rows, pattern) {
  return rows.find((line) => pattern.test(line) && !isLabelLine(line) && !isColumnHeader(line)) || "";
}

function repairScannedForm(text, fields, snippets) {
  const rows = linesOf(text);
  const source = String(text ?? "");

  if (/sea star line/i.test(source)) {
    const header = rows.findIndex((line) => /^vessel\b/i.test(line));
    if (header >= 0) {
      const same = cleanValue(rows[header].replace(/^vessel\b/i, ""));
      const next = rows[header + 1] || "";
      const vesselLine = !isColumnHeader(same) && rejectBad("vesselName", same) ? same : next;
      const vessel = cleanValue(String(vesselLine).replace(/\s+\d{2,4}[A-Z]?(?:\s+[A-Z])?(?:\s+UNITED STATES)?$/i, ""));
      if (rejectBad("vesselName", vessel)) {
        fields.vesselName = vessel;
        snippets.vesselName = rows[header] + " / " + vesselLine;
      }
    }
    if (fields.notifyParty && fields.vesselName && compactName(fields.notifyParty).includes(compactName(fields.vesselName))) {
      fields.notifyParty = "";
    }
  }

  if (/navieras|host fax bill of lading/i.test(source)) {
    const consigneeAt = rows.findIndex((line) => /^consignee\s*\(/i.test(line));
    if (consigneeAt >= 0) {
      const name = rows.slice(consigneeAt + 1, consigneeAt + 4).find((line) => rejectBad("consignee", line) && !/^c\/o\b/i.test(line) && !isIdLabel(line));
      if (name) {
        fields.consignee = name;
        snippets.consignee = rows[consigneeAt] + " / " + name;
      }
    }
    const notifyAt = rows.findIndex((line) => /^notify\b/i.test(line) && !/notify pty/i.test(line));
    if (notifyAt >= 0) {
      const notifyLines = [];
      for (let i = notifyAt + 1; i < Math.min(rows.length, notifyAt + 4); i += 1) {
        if (/^(notify pty|forwarding agent|fmc no|originating carrier)/i.test(rows[i])) break;
        if (/^\d{3}[-.\s]?\d{3}/.test(rows[i])) break;
        if (rejectBad("notifyParty", rows[i])) notifyLines.push(rows[i].replace(/\s+at$/i, ""));
      }
      if (notifyLines.length) {
        fields.notifyParty = notifyLines.join(" ").replace(/\s+/g, " ").trim();
        snippets.notifyParty = rows[notifyAt] + " / " + fields.notifyParty;
      }
    }
    const vesselAt = rows.findIndex((line) => /^(?:v)?essel\b/i.test(line));
    if (vesselAt >= 0) {
      const vessel = rows.slice(vesselAt, vesselAt + 14).find((line) => rejectBad("vesselName", line) && /^[A-Z][A-Z .'-]{2,}$/.test(line) && !/san juan|elizabeth|jacksonville|memphis|montgomery|catano|nuevo|medical|baxter/i.test(line));
      if (vessel) {
        fields.vesselName = vessel;
        snippets.vesselName = rows[vesselAt] + " / " + vessel;
      }
    }
    const origin = firstMatchLine(rows, /^san juan(?:,?\s*pr)?$/i) || firstMatchLine(rows, /\bsan juan\b/i);
    if (origin) {
      fields.originPort = origin.match(/san juan(?:,?\s*pr)?/i)?.[0] || "SAN JUAN";
      snippets.originPort = origin;
    }
    const discharge = firstMatchLine(rows, /^(elizabeth|jacksonville|port elizabeth|port everglades)(?:,?\s*[A-Z]{2})?$/i);
    if (discharge) {
      fields.destinationPort = discharge;
      snippets.destinationPort = discharge;
    } else if (/destination intermodal/i.test(fields.destinationPort || "")) {
      fields.destinationPort = "";
    }
  }

  if (/^(fmc|mbl)\s*:/i.test(fields.notifyParty || "") || /^crowley logistics/i.test(fields.notifyParty || "") || /^[A-Z]{2,5}\d{4,}$/i.test(fields.notifyParty || "")) {
    fields.notifyParty = "";
  }
  if (/destination intermodal/i.test(fields.destinationPort || "")) fields.destinationPort = "";
  if (/destination intermodal|voy\.?\s*no/i.test(fields.vesselName || "")) fields.vesselName = "";
}

function compactName(value) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function hasShippingLabels(text) {
  return /\b(shipper|consignee|bill of lading|port of loading|port of discharge|notify party|vessel)\b/i.test(String(text ?? ""));
}

export { extractBillFields, extractImo, hasShippingLabels, snippetAround };
