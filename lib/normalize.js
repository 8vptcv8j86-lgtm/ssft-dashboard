const LEGAL_SUFFIXES = /* @__PURE__ */ new Set([
  "LLC",
  "L L C",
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
  "PA"
]);
function normalizeName(value) {
  const cleaned = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/&/g, " AND ").replace(/[^A-Z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  const parts = cleaned.split(" ");
  while (parts.length > 1 && LEGAL_SUFFIXES.has(parts[parts.length - 1])) {
    parts.pop();
  }
  return parts.join(" ");
}
function tokens(value) {
  return normalizeName(value).split(" ").filter((part) => part.length > 1);
}
export {
  normalizeName,
  tokens
};
