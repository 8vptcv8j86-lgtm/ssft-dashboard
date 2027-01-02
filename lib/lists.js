import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { emptyOfac, parseCsv } from "./csv.js";
import { loadCubaRestrictedList } from "./cubaList.js";
import { normalizeName } from "./normalize.js";
import { parseListRemarks } from "./remarks.js";
const USER_AGENT = "Mozilla/5.0 (compatible; SSFT-Screening/1.0; +https://ssft-dashboard.vercel.app)";
const DAY_MS = 24 * 60 * 60 * 1e3;
const OFAC_SDN = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.CSV";
const OFAC_ALT = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/ALT.CSV";
const OFAC_CONS = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/CONS_PRIM.CSV";
const OFAC_CONS_ALT = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/CONS_ALT.CSV";
const CSL_CSV = "https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv";
let cache = null;
let inflight = null;
async function fetchText(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/csv,text/plain,*/*" },
    redirect: "follow"
  });
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status}`);
  }
  const text = await response.text();
  const asOf = response.headers.get("last-modified") || response.headers.get("date") || (/* @__PURE__ */ new Date()).toISOString();
  return { text, asOf };
}
async function ofacAsOf(kind, fallback) {
  try {
    const response = await fetch(
      `https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/${kind}`,
      {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: "{}"
      }
    );
    if (!response.ok) return fallback;
    const rows = await response.json();
    const hit = rows.find((row) => row.lastUpdated);
    return hit?.lastUpdated || fallback;
  } catch {
    return fallback;
  }
}
function addAliases(map, rows) {
  for (const row of rows) {
    const id = emptyOfac(row[0]);
    const alias = emptyOfac(row[3]);
    if (!id || !alias) continue;
    const bucket = map.get(id);
    if (bucket) bucket.push(alias);
    else map.set(id, [alias]);
  }
}
function entry(name, aliases, source, listId, program, entryType, contacts = {}) {
  const normalized = normalizeName(name);
  if (!normalized) return null;
  const cleanAliases = aliases.map((alias) => alias.trim()).filter(Boolean);
  return {
    name,
    normalized,
    aliases: cleanAliases,
    normalizedAliases: cleanAliases.map(normalizeName).filter(Boolean),
    source,
    listId,
    program,
    entryType,
    addresses: contacts.addresses ?? [],
    phones: contacts.phones ?? [],
    emails: contacts.emails ?? [],
    remarks: contacts.remarks ?? "",
    sdnId: contacts.sdnId ?? "",
    title: contacts.title ?? "",
    dob: contacts.dob ?? "",
    pob: contacts.pob ?? "",
    nationality: contacts.nationality ?? "",
    ids: contacts.ids ?? [],
    vesselImo: contacts.vesselImo ?? "",
    vesselOwner: contacts.vesselOwner ?? "",
    vesselFlag: contacts.vesselFlag ?? "",
    callSign: contacts.callSign ?? "",
    linkedTo: contacts.linkedTo ?? []
  };
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
function phoneDigits(value) {
  return String(value ?? "").replace(/\D+/g, "");
}
function splitAddresses(value) {
  return String(value ?? "").split(";").map((part) => part.trim()).filter(Boolean);
}
// OFAC remarks look like "Website www.x.com; Email Address yk@x.com; Phone Number 8615815351839; ...".
function contactsFromRemarks(remarks) {
  const text = String(remarks ?? "");
  const emails = [...new Set((text.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase()))];
  const phones = [];
  for (const m of text.matchAll(/(?:Phone Number|Telephone|Tel\.?|Fax)\s*[:]?\s*([+\d][\d\s().-]{5,}\d)/gi)) {
    const digits = phoneDigits(m[1]);
    if (digits.length >= 7) phones.push(digits);
  }
  return { emails, phones: [...new Set(phones)] };
}
// CSL ids look like "Email Address, yk@yolimachine.com; Phone Number, 8615815351839; ...".
function contactsFromIds(ids) {
  const emails = [];
  const phones = [];
  for (const part of String(ids ?? "").split(";")) {
    const pieces = part.split(",").map((p) => p.trim());
    if (pieces.length < 2) continue;
    const label = pieces[0].toLowerCase();
    const value = pieces.slice(1).join(", ");
    if (label.includes("email")) {
      for (const e of value.match(EMAIL_RE) ?? []) emails.push(e.toLowerCase());
    } else if (label.includes("phone") || label.includes("telephone") || label.includes("fax")) {
      const digits = phoneDigits(value);
      if (digits.length >= 7) phones.push(digits);
    }
  }
  return { emails: [...new Set(emails)], phones: [...new Set(phones)] };
}
// OFAC address file: ent_num, address, city/state/province/postal, country, remarks.
const OFAC_ADD = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/ADD.CSV";
let sdnAddresses = null;
async function loadSdnAddresses() {
  try {
    const file = await fetchText(OFAC_ADD);
    const map = new Map();
    for (const row of parseCsv(file.text)) {
      const id = emptyOfac(row[0]);
      const parts = [emptyOfac(row[2]), emptyOfac(row[3]), emptyOfac(row[4])].filter(Boolean);
      if (!id || !parts.length) continue;
      const bucket = map.get(id);
      if (bucket) bucket.push(parts.join(", "));
      else map.set(id, [parts.join(", ")]);
    }
    return map;
  } catch {
    return null;
  }
}
function parseOfacPrimary(text, aliases, source, listId) {
  const entries = [];
  for (const row of parseCsv(text)) {
    const id = emptyOfac(row[0]);
    const name = emptyOfac(row[1]);
    const remarks = emptyOfac(row[11]);
    const fromRemarks = contactsFromRemarks(remarks);
    const details = parseListRemarks(remarks);
    const parsed = entry(name, aliases.get(id) ?? [], source, listId, emptyOfac(row[3]), emptyOfac(row[2]), {
      addresses: listId === "ofac-sdn" && sdnAddresses ? sdnAddresses.get(id) ?? [] : [],
      phones: fromRemarks.phones,
      emails: fromRemarks.emails,
      remarks,
      sdnId: id,
      title: emptyOfac(row[4]),
      dob: details.dob,
      pob: details.pob,
      nationality: details.nationality,
      ids: details.ids,
      vesselImo: details.vesselImo,
      vesselOwner: emptyOfac(row[10]),
      vesselFlag: emptyOfac(row[9]),
      callSign: emptyOfac(row[5]),
      linkedTo: details.linkedTo
    });
    if (parsed) entries.push(parsed);
  }
  return entries;
}
function parseCsl(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const headers = rows[0];
  const nameIdx = headers.indexOf("name");
  const altIdx = headers.indexOf("alt_names");
  const sourceIdx = headers.indexOf("source");
  const programIdx = headers.indexOf("programs");
  const typeIdx = headers.indexOf("type");
  const addressIdx = headers.indexOf("addresses");
  const idsIdx = headers.indexOf("ids");
  const remarksIdx = headers.indexOf("remarks");
  const entries = [];
  for (const row of rows.slice(1)) {
    const name = (row[nameIdx] ?? "").trim();
    const aliases = (row[altIdx] ?? "").split(";").map((part) => part.trim()).filter(Boolean);
    const remarks = remarksIdx >= 0 ? (row[remarksIdx] ?? "").trim() : "";
    const idsText = idsIdx >= 0 ? (row[idsIdx] ?? "").trim() : "";
    const details = parseListRemarks([remarks, idsText].filter(Boolean).join("; "));
    const parsed = entry(
      name,
      aliases,
      (row[sourceIdx] ?? "Trade.gov Consolidated Screening List").trim(),
      "trade-csl",
      (row[programIdx] ?? "").trim(),
      (row[typeIdx] ?? "").trim(),
      (() => {
        const fromIds = contactsFromIds(idsText);
        const fromRemarks = contactsFromRemarks(remarks);
        return {
          addresses: addressIdx >= 0 ? splitAddresses(row[addressIdx]) : [],
          phones: [...new Set([...fromIds.phones, ...fromRemarks.phones])],
          emails: [...new Set([...fromIds.emails, ...fromRemarks.emails])],
          remarks,
          ids: details.ids.length ? details.ids : idsText ? [idsText] : [],
          dob: details.dob,
          pob: details.pob,
          nationality: details.nationality,
          vesselImo: details.vesselImo,
          linkedTo: details.linkedTo
        };
      })()
    );
    if (parsed) entries.push(parsed);
  }
  return entries;
}
async function loadFresh() {
  const sources = [];
  const entries = [];
  const loadOfac = async (id, name, primaryUrl, aliasUrl, meta) => {
    try {
      const [primary, aliasFile] = await Promise.all([fetchText(primaryUrl), fetchText(aliasUrl)]);
      const aliasMap = /* @__PURE__ */ new Map();
      addAliases(aliasMap, parseCsv(aliasFile.text));
      if (id === "ofac-sdn") sdnAddresses = await loadSdnAddresses();
      const parsed = parseOfacPrimary(primary.text, aliasMap, name, id);
      const asOf = await ofacAsOf(meta, primary.asOf);
      collected[id].entries.push(...parsed);
      collected[id].sources.push({
        id,
        name,
        url: primaryUrl,
        asOf,
        recordCount: parsed.length,
        ok: true,
        contentHash: createHash("sha256").update(primary.text).digest("hex")
      });
    } catch (error) {
      collected[id].sources.push({
        id,
        name,
        url: primaryUrl,
        asOf: "",
        recordCount: 0,
        ok: false,
        error: error instanceof Error ? error.message : "Download failed"
      });
    }
  };
  const collected = { "ofac-sdn": { entries: [], sources: [] }, "ofac-cons": { entries: [], sources: [] }, "trade-csl": { entries: [], sources: [] } };
  const sdnLoad = loadOfac("ofac-sdn", "OFAC SDN list", OFAC_SDN, OFAC_ALT, "SdnList");
  const consLoad = loadOfac(
    "ofac-cons",
    "OFAC Consolidated (non-SDN) list",
    OFAC_CONS,
    OFAC_CONS_ALT,
    "ConsolidatedList"
  );
  const cslLoad = (async () => {
  try {
    const csl = await fetchText(CSL_CSV);
    const parsed = parseCsl(csl.text);
    collected["trade-csl"].entries.push(...parsed);
    collected["trade-csl"].sources.push({
      id: "trade-csl",
      name: "Trade.gov Consolidated Screening List",
      url: CSL_CSV,
      asOf: csl.asOf,
      recordCount: parsed.length,
      ok: true,
      contentHash: createHash("sha256").update(csl.text).digest("hex")
    });
  } catch (error) {
    collected["trade-csl"].sources.push({
      id: "trade-csl",
      name: "Trade.gov Consolidated Screening List",
      url: CSL_CSV,
      asOf: "",
      recordCount: 0,
      ok: false,
      error: error instanceof Error ? error.message : "Download failed"
    });
  }
  })();
  await Promise.all([sdnLoad, consLoad, cslLoad]);
  for (const id of ["ofac-sdn", "ofac-cons", "trade-csl"]) {
    entries.push(...collected[id].entries);
    sources.push(...collected[id].sources);
  }
  try {
    const cuba = await loadCubaRestrictedList();
    entries.push(...cuba.entries);
    sources.push(cuba.source);
  } catch (error) {
    sources.push({
      id: "cuba-crl",
      name: "State Department Cuba Restricted List",
      url: "https://www.state.gov/division-for-counter-threat-finance-and-sanctions/cuba-restricted-list",
      asOf: "",
      recordCount: 0,
      ok: false,
      error: error instanceof Error ? error.message : "Download failed"
    });
  }
  if (!sources.some((source) => source.ok)) {
    throw new Error("No official screening lists could be downloaded.");
  }
  const fingerprint = createHash("sha256")
    .update(sources.map((source) => [source.id, source.asOf, source.recordCount, source.contentHash || "", source.ok ? "1" : "0"].join("|")).join("\n"))
    .digest("hex");
  cache = { loadedAt: Date.now(), entries, sources, fingerprint };
  return cache;
}
const SNAPSHOT_VERSION = 1;
const SNAPSHOT_FILE = "lists-snapshot.json.gz";
const SNAPSHOT_BLOB_KEY = "lists-snapshot-v1";
let snapshotInfo = { source: "live", builtAt: null };
let refreshing = null;

function blobsAvailable() {
  if (process.env.SSFT_LISTS_BLOBS === "off") return false;
  return Boolean(process.env.NETLIFY === "true" || process.env.NETLIFY_LOCAL === "true" || process.env.NETLIFY_BLOBS_CONTEXT || process.env.SSFT_LISTS_BLOBS === "on");
}

async function blobStore() {
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "ssft-dashboard", consistency: "strong" });
}

function decodeSnapshot(gz) {
  const parsed = JSON.parse(gunzipSync(Buffer.from(gz)).toString("utf8"));
  if (!parsed || parsed.version !== SNAPSHOT_VERSION) return null;
  if (!Array.isArray(parsed.entries) || !parsed.entries.length || !Array.isArray(parsed.sources)) return null;
  if (!parsed.sources.some((source) => source && source.ok)) return null;
  return parsed;
}

function encodeSnapshot(lists) {
  return gzipSync(Buffer.from(JSON.stringify({
    version: SNAPSHOT_VERSION,
    builtAt: new Date().toISOString(),
    loadedAt: lists.loadedAt,
    fingerprint: lists.fingerprint || "",
    sources: lists.sources,
    entries: lists.entries,
  })), { level: 9 });
}

function snapshotCandidates() {
  let here = "";
  try {
    here = import.meta.url ? path.dirname(fileURLToPath(import.meta.url)) : "";
  } catch {
    here = "";
  }
  return [
    process.env.SSFT_LISTS_SNAPSHOT,
    path.join(process.cwd(), "data", SNAPSHOT_FILE),
    path.join(process.cwd(), "data", SNAPSHOT_FILE + ".b64"),
    here ? path.join(here, "..", "data", SNAPSHOT_FILE) : "",
    here ? path.join(here, "..", "data", SNAPSHOT_FILE + ".b64") : "",
    here ? path.join(here, "data", SNAPSHOT_FILE) : "",
    path.join("/var/task", "data", SNAPSHOT_FILE),
  ].filter(Boolean);
}

async function readBundledSnapshot() {
  for (const candidate of snapshotCandidates()) {
    try {
      let bytes = await readFile(candidate);
      if (candidate.endsWith(".b64")) bytes = Buffer.from(bytes.toString("utf8").replace(/\s+/g, ""), "base64");
      const parsed = decodeSnapshot(bytes);
      if (parsed) return { ...parsed, origin: "bundled" };
    } catch {
      // Try the next location.
    }
  }
  return null;
}

async function readBlobSnapshot() {
  if (!blobsAvailable()) return null;
  try {
    const store = await blobStore();
    const value = await store.get(SNAPSHOT_BLOB_KEY, { type: "arrayBuffer" });
    if (!value) return null;
    const parsed = decodeSnapshot(value);
    return parsed ? { ...parsed, origin: "blob" } : null;
  } catch {
    return null;
  }
}

async function writeBlobSnapshot(lists) {
  if (!blobsAvailable()) return false;
  try {
    const store = await blobStore();
    const gz = encodeSnapshot(lists);
    await store.set(SNAPSHOT_BLOB_KEY, gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength));
    return true;
  } catch (error) {
    console.warn("List snapshot blob write skipped:", error instanceof Error ? error.message : String(error));
    return false;
  }
}

function fromSnapshot(snapshot) {
  snapshotInfo = { source: snapshot.origin, builtAt: snapshot.builtAt || new Date(snapshot.loadedAt).toISOString() };
  return {
    loadedAt: Date.now(),
    snapshotBuiltAt: snapshot.builtAt || null,
    entries: snapshot.entries,
    sources: snapshot.sources,
    fingerprint: snapshot.fingerprint || "",
  };
}

function snapshotAgeMs(lists) {
  const built = Date.parse(lists.snapshotBuiltAt || "");
  return Number.isFinite(built) ? Date.now() - built : Infinity;
}

async function loadSnapshot() {
  const [blob, bundled] = await Promise.all([readBlobSnapshot(), readBundledSnapshot()]);
  const usable = [blob, bundled].filter(Boolean);
  if (!usable.length) return null;
  usable.sort((a, b) => (Date.parse(b.builtAt || "") || 0) - (Date.parse(a.builtAt || "") || 0));
  return fromSnapshot(usable[0]);
}

function refreshLive() {
  if (!inflight) {
    inflight = loadFresh().then(async (lists) => {
      snapshotInfo = { source: "live", builtAt: new Date(lists.loadedAt).toISOString() };
      lists.snapshotBuiltAt = snapshotInfo.builtAt;
      await writeBlobSnapshot(lists);
      return lists;
    }).finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

function refreshInBackground() {
  if (refreshing || inflight) return;
  refreshing = loadFresh().then(async (lists) => {
    // Only replace the served lists when every source that was loaded before is still loaded,
    // so a partial download never removes list coverage.
    const before = new Set((cache?.sources || []).filter((source) => source.ok).map((source) => source.id));
    const after = new Set(lists.sources.filter((source) => source.ok).map((source) => source.id));
    if ([...before].every((id) => after.has(id))) {
      snapshotInfo = { source: "live", builtAt: new Date(lists.loadedAt).toISOString() };
      lists.snapshotBuiltAt = snapshotInfo.builtAt;
      cache = lists;
      await writeBlobSnapshot(lists);
    }
  }).catch(() => {}).finally(() => {
    refreshing = null;
  });
}

async function getLists(force = false) {
  if (force) return refreshLive();
  if (cache && Date.now() - cache.loadedAt < DAY_MS) {
    if (snapshotAgeMs(cache) > DAY_MS) refreshInBackground();
    return cache;
  }
  if (cache) {
    refreshInBackground();
    cache = { ...cache, loadedAt: Date.now() };
    return cache;
  }
  if (process.env.SSFT_LISTS_SNAPSHOT !== "off") {
    const snapshot = await loadSnapshot();
    if (snapshot) {
      cache = snapshot;
      if (snapshotAgeMs(cache) > DAY_MS) refreshInBackground();
      return cache;
    }
  }
  return refreshLive();
}

function getListLoadInfo() {
  return { ...snapshotInfo, refreshing: Boolean(refreshing) };
}

async function refreshListSnapshot() {
  const lists = await refreshLive();
  return {
    fingerprint: lists.fingerprint,
    entries: lists.entries.length,
    sources: lists.sources.map((source) => ({ id: source.id, ok: source.ok, recordCount: source.recordCount, asOf: source.asOf })),
    storedInBlobs: blobsAvailable(),
  };
}

export {
  decodeSnapshot as decodeSnapshotForTest,
  encodeSnapshot,
  getListLoadInfo,
  getLists,
  refreshListSnapshot,
};
