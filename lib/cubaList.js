import { createHash } from "node:crypto";
import { normalizeName } from "./normalize.js";

const CRL_URL = "https://www.state.gov/division-for-counter-threat-finance-and-sanctions/cuba-restricted-list";
const USER_AGENT = "Mozilla/5.0 (compatible; SSFT-Screening/1.0; +https://ssft-dashboard.netlify.app)";
const CRL_FALLBACK = "https://www.federalregister.gov/documents/2025/07/14/2025-13149/updating-cuba-restricted-list";

function parseCubaRestrictedList(html) {
  const text = String(html ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&amp;/g, "&")
    .replace(/&#8217;|&rsquo;/g, "'");
  const start = text.search(/LIST OF RESTRICTED ENTITIES/i);
  const body = start >= 0 ? text.slice(start) : text;
  const names = [];
  for (const raw of body.split(/\n+/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line || line.length < 3 || line.length > 120) continue;
    if (/^(ministries|holding companies|hotels|tourists|stores|entities|additional|list of|as of|below is|cuba restricted|skip to|an official|here's how|official websites|\.gov|website belongs|secure \.gov|lock )/i.test(line)) continue;
    if (/effective |province|also “|also "/i.test(line) && line.length < 40) continue;
    if (/[.?!]$/.test(line) && line.split(" ").length > 8) continue;
    const cleaned = line.replace(/\s+Effective.*$/i, "").trim();
    const parts = cleaned.split(/\s+[—–-]\s+/).map((part) => part.trim()).filter(Boolean);
    const name = parts.length > 1 ? parts[parts.length - 1] : parts[0];
    if (!name || name.length < 3) continue;
    if (!/[A-Za-z]/.test(name)) continue;
    if (/^(newsroom|business|employees|students|travelers|passports|visas|facebook|instagram|youtube|flickr|https:|twitter|linkedin)$/i.test(name)) continue;
    names.push(name);
    if (parts.length > 1 && parts[0].length >= 2) names.push(parts[0]);
  }
  return [...new Set(names)];
}

async function loadCubaRestrictedList() {
  let response = await fetch(CRL_URL, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" } });
  if (!response.ok) {
    response = await fetch(CRL_FALLBACK, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" } });
  }
  if (!response.ok) throw new Error("Cuba Restricted List returned " + response.status);
  const html = await response.text();
  const names = parseCubaRestrictedList(html);
  const entries = [...new Set(names)].map((name) => ({
    name,
    normalized: normalizeName(name),
    aliases: [],
    normalizedAliases: [],
    source: "State Department Cuba Restricted List",
    listId: "cuba-crl",
    program: "CUBA-CRL",
    entryType: "entity",
    addresses: [],
    phones: [],
    emails: [],
    remarks: "Cuba Restricted List",
    sdnId: "",
    title: "",
    dob: "",
    pob: "",
    nationality: "Cuba",
    ids: [],
    vesselImo: "",
    vesselOwner: "",
    vesselFlag: "",
    callSign: "",
    linkedTo: [],
  })).filter((entry) => entry.normalized);
  return {
    entries,
    source: {
      id: "cuba-crl",
      name: "State Department Cuba Restricted List",
      url: CRL_URL,
      asOf: "2025-07-14",
      recordCount: entries.length,
      ok: entries.length > 0,
      contentHash: createHash("sha256").update(html).digest("hex"),
    },
  };
}

export { loadCubaRestrictedList, parseCubaRestrictedList };
