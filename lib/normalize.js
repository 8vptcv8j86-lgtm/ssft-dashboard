const LEGAL_SUFFIXES = /* @__PURE__ */ new Set([
  "LLC",
  "INC",
  "INCORPORATED",
  "LTD",
  "LIMITED",
  "CO",
  "COMPANY",
  "CORP",
  "CORPORATION",
  "SA",
  "SAS",
  "NV",
  "BV",
  "GMBH",
  "AG",
  "PLC",
  "LP",
  "LLP",
  "PC",
  "PA",
  "PTE",
  "PTY",
  "SDN",
  "BHD",
  "FZE",
  "FZCO",
  "FZ",
  "SRL",
  "SPA",
  "SL",
  "KG",
  "OY",
  "AB",
  "PVT",
  "JSC",
  "PJSC",
  "OJSC",
  "CJSC",
  "OAO",
  "ZAO",
  "OOO",
  "SARL",
  "LTDA",
  "CIA",
  "MFG"
]);
// Multi-token legal endings, checked before single-token ones.
const LEGAL_PHRASES = [
  ["SDN", "BHD"],
  ["PTE", "LTD"],
  ["PTY", "LTD"],
  ["CO", "LTD"],
  ["PVT", "LTD"],
  ["SA", "DE", "CV"],
  ["S", "DE", "RL"],
  ["PUBLIC", "JOINT", "STOCK", "COMPANY"],
  ["CLOSED", "JOINT", "STOCK", "COMPANY"],
  ["OPEN", "JOINT", "STOCK", "COMPANY"],
  ["JOINT", "STOCK", "COMPANY"],
  ["LIMITED", "LIABILITY", "COMPANY"]
];
// Single letters that can be glued back into an abbreviation (S A -> SA, L L C -> LLC).
const GLUEABLE = /* @__PURE__ */ new Set(["SA", "LLC", "NV", "BV", "AG", "LP", "SL", "KG", "AB", "PC", "PA", "CO", "INC", "LTD", "CORP", "SPA", "SRL", "PLC", "CIA"]);
function cleanText(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/&/g, " AND ").replace(/[^A-Z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function glueInitials(parts) {
  const out = [];
  let i = 0;
  while (i < parts.length) {
    if (parts[i].length === 1 && /[A-Z]/.test(parts[i])) {
      let j = i;
      while (j < parts.length && parts[j].length === 1 && /[A-Z]/.test(parts[j])) j += 1;
      const run = parts.slice(i, j).join("");
      // Only rejoin initials at the end of the name, where legal abbreviations sit.
      if (j === parts.length && j - i >= 2 && GLUEABLE.has(run)) out.push(run);
      else out.push(...parts.slice(i, j));
      i = j;
    } else {
      out.push(parts[i]);
      i += 1;
    }
  }
  return out;
}
function stripLegal(parts) {
  let changed = true;
  while (changed && parts.length > 1) {
    changed = false;
    for (const phrase of LEGAL_PHRASES) {
      if (parts.length > phrase.length && phrase.every((word, k) => parts[parts.length - phrase.length + k] === word)) {
        parts.splice(parts.length - phrase.length, phrase.length);
        changed = true;
        break;
      }
    }
    if (!changed && parts.length > 1 && LEGAL_SUFFIXES.has(parts[parts.length - 1])) {
      parts.pop();
      changed = true;
    }
  }
  return parts;
}
function normalizeName(value) {
  const cleaned = cleanText(value);
  if (!cleaned) return "";
  const parts = stripLegal(glueInitials(cleaned.split(" ")));
  return parts.join(" ");
}
function tokens(value) {
  return normalizeName(value).split(" ").filter((part) => part.length > 1);
}
// Split off parenthetical text: "Banco Nacional de Cuba (Havana)" -> base + ["Havana"].
function splitParentheticals(value) {
  const text = String(value ?? "");
  const inside = [];
  const base = text.replace(/\(([^)]*)\)|\[([^\]]*)\]/g, (_, a, b) => {
    inside.push(a ?? b ?? "");
    return " ";
  });
  return { base, inside };
}
export {
  LEGAL_SUFFIXES,
  cleanText,
  normalizeName,
  splitParentheticals,
  tokens
};
