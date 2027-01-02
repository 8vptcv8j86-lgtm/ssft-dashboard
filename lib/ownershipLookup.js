import { getLists } from "./lists.js";
import { buildExactIndex, matchName } from "./match.js";

const USER_AGENT = "SSFT-Screening/1.0 (+https://ssft-dashboard.netlify.app)";

function envGet(name) {
  if (typeof process !== "undefined" && process.env?.[name]) return process.env[name];
  try {
    return globalThis.Netlify?.env?.get?.(name) || "";
  } catch {
    return "";
  }
}

async function fetchJson(url, headers = {}) {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...headers },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(url + " returned " + response.status);
  return response.json();
}

function bandToPercent(natures) {
  const text = (natures || []).join(" ").toLowerCase();
  if (text.includes("75-to-100") || text.includes("75 to 100")) return 75;
  if (text.includes("50-to-75") || text.includes("50 to 75")) return 50;
  if (text.includes("25-to-50") || text.includes("25 to 50")) return 25;
  return 0;
}

async function markBlocked(name, lists, index) {
  if (!name) return false;
  const hit = matchName(name, lists.entries, index);
  return Boolean(hit && ["exact", "alias", "location", "reordered"].includes(hit.kind));
}

async function gleifParents(name) {
  if (!name?.trim()) return [];
  const search = await fetchJson(
    "https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=" + encodeURIComponent(name.trim()) + "&page[size]=1",
  );
  const record = search?.data?.[0];
  const lei = record?.id;
  if (!lei) return [];
  const parent = await fetchJson("https://api.gleif.org/api/v1/lei-records/" + encodeURIComponent(lei) + "/direct-parent");
  const parentName = parent?.data?.attributes?.entity?.legalName?.name;
  if (!parentName) return [];
  return [{
    owner: parentName,
    percent: 0,
    blocked: false,
    source: "GLEIF LEI Level 2 direct parent (CC0). Accounting-consolidating parent, not a beneficial-ownership percentage.",
    lei,
    parentLei: parent?.data?.id || "",
    subject: name,
  }];
}

async function companiesHousePscs(name) {
  const key = envGet("COMPANIES_HOUSE_API_KEY");
  if (!key || !name?.trim()) return [];
  const auth = "Basic " + Buffer.from(key + ":").toString("base64");
  const search = await fetchJson(
    "https://api.company-information.service.gov.uk/search/companies?q=" + encodeURIComponent(name.trim()) + "&items_per_page=1",
    { Authorization: auth },
  );
  const number = search?.items?.[0]?.company_number;
  if (!number) return [];
  const pscs = await fetchJson(
    "https://api.company-information.service.gov.uk/company/" + encodeURIComponent(number) + "/persons-with-significant-control?items_per_page=25&start_index=0",
    { Authorization: auth },
  );
  return (pscs?.items || [])
    .filter((item) => !item.ceased_on)
    .map((item) => ({
      owner: item.name || item.name_elements?.surname || "Unknown PSC",
      percent: bandToPercent(item.natures_of_control),
      blocked: false,
      source: "UK Companies House PSC (optional free API key). Share bands are ranges, not exact percentages.",
      subject: name,
      companyNumber: number,
    }));
}

function ofacLinkedOwners(manifest, lists) {
  const names = [manifest.shipper, manifest.consignee, manifest.vesselOwner, manifest.vesselManager, manifest.vesselName].filter(Boolean);
  const suggestions = [];
  for (const name of names) {
    const needle = String(name).trim().toLowerCase();
    const entry = lists.entries.find((row) => row.name.toLowerCase() === needle || (row.aliases || []).some((alias) => alias.toLowerCase() === needle));
    for (const linked of entry?.linkedTo || []) {
      suggestions.push({
        owner: linked,
        percent: 0,
        blocked: true,
        source: "OFAC/Trade.gov list remarks (Linked To / owned or controlled by). Percentage is not stated on the list.",
        subject: name,
      });
    }
    if (entry?.vesselOwner) {
      suggestions.push({
        owner: entry.vesselOwner,
        percent: 0,
        blocked: false,
        source: "OFAC vessel owner field on the matched list entry. Percentage is not stated.",
        subject: name,
      });
    }
  }
  return suggestions;
}

async function suggestOwnership(manifest) {
  const lists = await getLists();
  if (!lists.matchIndex || lists.matchIndexFor !== lists.entries) {
    lists.matchIndex = buildExactIndex(lists.entries);
    lists.matchIndexFor = lists.entries;
  }
  const subjects = [...new Set([manifest.vesselOwner, manifest.shipper, manifest.consignee].filter((value) => String(value || "").trim()))];
  const suggestions = [...ofacLinkedOwners(manifest, lists)];
  const notes = [];
  const timed = (promise, label) => Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(label + " timed out")), 3500)),
  ]);
  // Subjects and sources are looked up together, so the slowest single lookup bounds this step.
  const lookups = await Promise.all(subjects.slice(0, 3).map(async (subject) => {
    const found = [];
    const failed = [];
    const [gleif, companies] = await Promise.allSettled([
      timed(gleifParents(subject), "GLEIF"),
      timed(companiesHousePscs(subject), "Companies House"),
    ]);
    if (gleif.status === "fulfilled") found.push(...gleif.value);
    else failed.push("GLEIF lookup failed for " + subject + ": " + (gleif.reason instanceof Error ? gleif.reason.message : "request failed"));
    if (companies.status === "fulfilled") found.push(...companies.value);
    else failed.push("Companies House lookup failed for " + subject + ": " + (companies.reason instanceof Error ? companies.reason.message : "request failed"));
    return { found, failed };
  }));
  for (const lookup of lookups) {
    suggestions.push(...lookup.found);
    notes.push(...lookup.failed);
  }
  for (const row of suggestions) {
    if (!row.blocked) row.blocked = await markBlocked(row.owner, lists, lists.matchIndex);
  }
  const coverage = [
    "GLEIF LEI Level 2 parent relationships are free and CC0, but they report accounting-consolidating parents, not beneficial-ownership percentages.",
    envGet("COMPANIES_HOUSE_API_KEY")
      ? "UK Companies House PSC lookup is enabled with the optional free API key."
      : "UK Companies House PSC lookup is off until that optional free source is configured.",
    "OFAC and Trade.gov remarks can name a linked or owning party, usually without a percentage.",
    "OpenSanctions ownership data is not used because commercial screening requires a paid license.",
    "Reviewer-entered stakes remain the source used for the 50% calculation when a percentage is known.",
  ].join(" ");
  return { suggestions, notes, coverage };
}

export { bandToPercent, suggestOwnership };
